import { writeFileSync } from 'node:fs'
import { test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A measurement, not a check (#969): how long the review's "Next" keeps the page
 * from painting, with 20 heavy cards (9 lines of formulas each) and the CPU
 * slowed 4×, at a wide and a phone width. The click's Event Timing duration,
 * from the input to the next frame painted, per press; the median is printed.
 * Also the longest task in the 1.5 s after that frame: what was moved out of the
 * click to after the turn, when the student may already tap an answer.
 *
 * Skipped unless asked for, so that before and after are measured the same way:
 *
 *   npx vite build
 *   STOA_BENCH_969=<file.json> npx playwright test --config=playwright.dist.config.ts reviewNextBench969 --workers=1
 */
const out = process.env.STOA_BENCH_969
const RUNS = Number(process.env.STOA_BENCH_969_RUNS ?? 3)
const PRESSES = 6

const line = (k: number) => `$$\\frac{x^{${k}} + ${k}x - 4}{x - ${k}} = \\sqrt{\\frac{a_{${k}}}{b_{${k}}}} + \\sum_{i=1}^{n} i^{2} \\cdot \\left(\\frac{1}{${k}}\\right)^{3}$$`
const prompt = (n: number) => `Question ${n}: which is right?\n${Array.from({ length: 9 }, (_, k) => line(k + 1)).join('\n')}`

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]

const results: Record<string, { median: number; samples: number[]; later: { median: number; samples: number[] } }> = {}

for (const viewport of [
  { name: 'wide', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
].filter(({ name }) => !process.env.STOA_BENCH_969_ONLY || process.env.STOA_BENCH_969_ONLY === name)) {
  test(`review "Next", 20 heavy cards, CPU 4× slower, ${viewport.name}`, async ({ page, backend }) => {
    test.skip(!out, 'a measurement: set STOA_BENCH_969 to run it')
    test.setTimeout(600_000)
    const samples: number[] = []
    const later: number[] = []
    for (let run = 0; run < RUNS; run++) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      new StudentWorld(backend).install()
      backend.on('GET', '/practice/review/due', () => ({
        status: 200,
        body: {
          items: Array.from({ length: 20 }, (_, index) => ({
            challengeId: `heavy-${index + 1}`,
            lessonId: 'reducing-1',
            subjectId: 'math',
            topicId: 'fractions',
            prompt: prompt(index + 1),
            options: ['$\\frac{1}{2}$', '$\\sqrt{2}$', '$x^{2}$', '$x_{2}$'],
            type: 'multiple_choice',
            dueAt: '2026-09-28T08:00:00Z',
            lapses: 0,
            reps: 1,
          })),
          dueCount: 20,
          generatedAt: '2026-09-29T08:00:00Z',
        },
      }))
      backend.on('POST', '/practice/challenges/{challenge_id}/answer', ({ pathname }) => ({
        status: 200,
        body: {
          attemptId: 'a1',
          challengeId: /\/practice\/challenges\/([^/]+)\//.exec(pathname)![1],
          correct: true,
          standardAnswer: '$\\frac{1}{2}$',
          explanation: line(1),
          feedback: 'Right.',
          retryAllowed: false,
          attemptsRemaining: 0,
        },
      }))
      await page.addInitScript(() => {
        const clicks: number[] = []
        const ends: number[] = []
        const tasks: { start: number; duration: number }[] = []
        Object.assign(window, { __clicks: clicks, __ends: ends, __tasks: tasks })
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            if (entry.name === 'click') {
              clicks.push(entry.duration)
              ends.push(entry.startTime + entry.duration)
            }
        }).observe({ type: 'event', durationThreshold: 16, buffered: true } as PerformanceObserverInit)
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) tasks.push({ start: entry.startTime, duration: entry.duration })
        }).observe({ type: 'longtask', buffered: true })
      })
      if (run === 0) await signInAsStudent(page)
      await page.goto('/review/reducing')
      await page.locator('[data-review-card]:not([hidden])').first().waitFor({ timeout: 60_000 })
      await page.waitForTimeout(1500)
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      for (let press = 0; press < PRESSES; press++) {
        const card = page.locator('[data-review-card]:not([hidden])')
        await card.locator('label').first().click()
        await card.getByRole('button', { name: 'Check answer' }).click()
        const next = card.locator('[data-review-next]')
        await next.waitFor({ timeout: 30_000 })
        await page.waitForTimeout(1500)
        const before = await page.evaluate(() => (window as unknown as { __clicks: number[] }).__clicks.length)
        // STOA_BENCH_969_TRACE=<dir>: a Chrome trace of the third press of the first run, to see where the time goes.
        const trace = process.env.STOA_BENCH_969_TRACE && run === 0 && press === 2 ? `${process.env.STOA_BENCH_969_TRACE}/${viewport.name}.json` : null
        if (trace) await page.context().browser()!.startTracing(page, { path: trace, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing'] })
        await next.click()
        await page.waitForFunction((n) => (window as unknown as { __clicks: number[] }).__clicks.length > n, before, { timeout: 30_000 })
        if (trace) await page.context().browser()!.stopTracing()
        samples.push(await page.evaluate(() => (window as unknown as { __clicks: number[] }).__clicks.at(-1)!))
        await page.waitForTimeout(1500)
        // What is left for after the turn: the longest task from the click's frame on, to 1.5 s after it.
        later.push(
          await page.evaluate(() => {
            const { __ends: ends, __tasks: tasks } = window as unknown as { __ends: number[]; __tasks: { start: number; duration: number }[] }
            const end = ends.at(-1)!
            return Math.round(Math.max(0, ...tasks.filter((task) => task.start >= end && task.start < end + 1500).map((task) => task.duration)))
          }),
        )
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      await cdp.detach()
    }
    results[viewport.name] = { median: median(samples), samples, later: { median: median(later), samples: later } }
    console.log(`#969 ${viewport.name}: median ${median(samples)} ms  [${samples.join(', ')}]`)
    console.log(`#969 ${viewport.name}, longest task after the click: median ${median(later)} ms  [${later.join(', ')}]`)
    writeFileSync(out!, JSON.stringify(results, null, 2))
  })
}
