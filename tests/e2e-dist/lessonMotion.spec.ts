import type { Page } from '@playwright/test'
import { SIZES, letGo, step, type Size } from './support/bubbles'
import { expect, test } from './support/fixtures'
import { installFlow, LESSON_QUIZ_PATH, openFlow, STAR_QUIZ_PATH } from './support/lessonFlow'

/**
 * From one question to the next, on the page's own clock held still: every step is a known number of ms, and what is
 * measured is where things stand, never pixels.
 */

/** Longer than any of these takes, in ms of the held clock. */
const SETTLED = 1200
const PRIMARY = '[data-stage-primary]:not([data-motion-copy] *)'
const LIVE = '[data-stage-exercise]:not([data-motion-copy] *)'
const CARD = `${LIVE} [data-stage-feedback]:not([data-motion-copy] *) > *`
const HINT = `${LIVE} [data-stage-hint] > *`

const hold = (page: Page) => page.evaluate('__hold()')
const press = (page: Page) => page.locator(PRIMARY).click({ noWaitAfter: true })
const pick = (page: Page, name: string) => page.locator(LIVE).getByText(name, { exact: true }).click()
const skip = (page: Page) => page.getByRole('button', { name: 'Skip', exact: true }).click({ noWaitAfter: true })
const top = (page: Page, selector: string) => page.evaluate((of) => document.querySelector(of)?.getBoundingClientRect().top ?? null, selector)
/** The tops of these in one frame; null, it is not there. */
const tops = (page: Page, selectors: string[]) => page.evaluate((all) => all.map((of) => document.querySelector(of)?.getBoundingClientRect().top ?? null), selectors)
/** The same, where they stand in what the stage scrolls: the stage's own scrolling taken out (#979 review). */
const inStage = (page: Page, selectors: string[]) =>
  page.evaluate((all) => {
    const scroller = document.querySelector('[data-stage-scroll]:not([data-motion-copy] *)')
    return all.map((of) => {
      const top = document.querySelector(of)?.getBoundingClientRect().top
      return top === undefined ? null : top + (scroller?.scrollTop ?? 0)
    })
  }, selectors)

/** Nothing of a motion is left on the page: no copy, no style of its own. */
async function expectNoTrace(page: Page) {
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  const styled = await page.evaluate(() =>
    // A button's own size is in its style; the motion never touches one.
    Array.from(document.querySelectorAll<HTMLElement>('[data-stage-show], [data-stage-show] *, [data-motion-unfold], [data-motion-unfold] > *, [data-motion-label], [data-motion-words]'))
      .filter((element) => !element.matches('button, a') && !element.closest('svg, .katex'))
      .map((element) => element.getAttribute('style') ?? '')
      .filter((style) => /transform|opacity|clip-path|height|margin|contain|z-index|isolation/.test(style)),
  )
  expect(styled).toEqual([])
}

/** What of the question a card opening or closing in it lies on now, by as much of the card as is to be seen. */
const lying = (page: Page) =>
  page.evaluate((live) => {
    const exercise = document.querySelector(live)!
    const parts = Array.from(exercise.querySelectorAll<HTMLElement>('[data-stage-prompt], [data-answer-option], label, [data-stage-hint] > *, [data-stage-feedback] > *')).filter((part) => !part.closest('[data-motion-copy]'))
    return Array.from(exercise.querySelectorAll<HTMLElement>('[data-motion-unfold] > *')).flatMap((face) => {
      const cut = /inset\(([^)]*)\)/.exec(face.style.clipPath)?.[1].split(' ').map(Number.parseFloat)
      if (!cut) return []
      const box = face.getBoundingClientRect()
      const top = box.top + Math.max(0, cut[0])
      const bottom = box.bottom - Math.max(0, cut[2])
      return parts
        .filter((part) => !face.contains(part))
        .map((part) => ({ part: (part.textContent ?? '').slice(0, 30), box: part.getBoundingClientRect() }))
        .filter((one) => one.box.height > 0 && Math.min(bottom, one.box.bottom) - Math.max(top, one.box.top) > 1)
        .map((one) => one.part)
    })
  }, LIVE)

/** Steps through a motion, and says how far each of `selectors` went in the longest step, and in all. */
async function walk(page: Page, selectors: string[], ms = 600, each = 10, look?: () => Promise<void>, where = tops) {
  const first = await where(page, selectors)
  const longest = first.map(() => 0)
  let last = first
  for (let at = 0; at < ms; at += each) {
    await step(page, each)
    const now = await where(page, selectors)
    now.forEach((value, index) => {
      const before = last[index]
      if (value !== null && before !== null) longest[index] = Math.max(longest[index], Math.abs(value - before))
    })
    last = now
    await look?.()
  }
  return { first, last, longest }
}
/** No step longer than a spring this quick makes in 10 ms of a way this long. */
const smooth = (way: number) => Math.max(6, Math.abs(way) * 0.16)

for (const size of Object.keys(SIZES) as Size[]) {
  test.describe(size, () => {
    test('next question: the new one is live at once and comes in from the right, clear of the old one, the old one is a still copy', async ({ page, backend }) => {
      installFlow(backend)
      await openFlow(page, SIZES[size])
      await pick(page, '1/2')
      await press(page)
      await expect(page.locator(PRIMARY)).toHaveText('Next question')
      await page.waitForTimeout(700)
      await hold(page)
      await press(page)
      await expect(page.locator(`${LIVE} input`)).toHaveCount(1)
      // One question for everyone, focused; the other cannot be reached.
      // Counted by its heading: a question with a formula is also written out in words for a screen reader (#973).
      await expect(page.locator('[data-stage-exercise] h2', { hasText: 'Which fraction equals' })).toHaveCount(1)
      const copy = page.locator('[data-stage-show] [data-motion-copy]:has([data-stage-exercise])')
      await expect(copy).toHaveCount(1)
      expect(await copy.evaluate((element) => [(element as HTMLElement).inert, element.getAttribute('aria-hidden')])).toEqual([true, 'true'])
      expect(await page.evaluate((live) => document.querySelector(live)!.contains(document.activeElement), LIVE)).toBe(true)
      const across = () => page.evaluate((live) => [document.querySelector(live)!.getBoundingClientRect().left, document.querySelector('[data-stage-show] [data-motion-copy] [data-stage-exercise]')?.getBoundingClientRect().left ?? null], LIVE)
      const clear = () =>
        page.evaluate((live) => {
          const now = document.querySelector<HTMLElement>(live)!
          const old = document.querySelector<HTMLElement>('[data-stage-show] [data-motion-copy] [data-stage-exercise]')
          const seen = (element: HTMLElement | null) => Number(element?.closest<HTMLElement>('[style*="opacity"]')?.style.opacity || (element ? 1 : 0))
          return { apart: old ? now.getBoundingClientRect().left - old.getBoundingClientRect().right : 0, most: Math.max(seen(now), seen(old)) }
        }, LIVE)
      const from = await across()
      let last = from
      let farthest = 0
      for (let at = 0; at < 500; at += 10) {
        await step(page, 10)
        const now = await across()
        const { apart, most } = await clear()
        expect(apart, 'neither lies on the other').toBeGreaterThanOrEqual(0)
        expect(most, 'there is always one to read').toBeGreaterThan(0.95)
        expect(now[0]!, 'the new one only comes nearer').toBeLessThanOrEqual(last[0]! + 0.5)
        if (now[1] !== null && last[1] !== null) expect(now[1], 'the old one only goes on').toBeLessThanOrEqual(last[1] + 0.5)
        farthest = Math.max(farthest, last[0]! - now[0]!)
        last = now
      }
      const way = from[0]! - last[0]!
      expect(way, 'a column over').toBeGreaterThan(size === 'wide' ? 680 : 340)
      expect(farthest).toBeLessThan(smooth(way))
      // What is typed while it comes is in it.
      await page.locator(`${LIVE} input`).fill('1')
      await step(page, SETTLED)
      await letGo(page)
      await expect(page.locator(`${LIVE} input`)).toHaveValue('1')
      await page.waitForTimeout(400)
      await expectNoTrace(page)
    })

    test('verdict: it opens under what stands above it, over and behind nothing; Try again folds it back', async ({ page, backend }) => {
      installFlow(backend)
      await openFlow(page, SIZES[size])
      await pick(page, '1/3')
      await page.waitForTimeout(400)
      const prompt = `${LIVE} [data-stage-prompt]`
      const promptAtFirst = await top(page, prompt)
      await hold(page)
      await press(page)
      await expect(page.locator(CARD)).toHaveCount(1)
      expect(await lying(page)).toEqual([])
      // On screen, and where they stand in what the stage scrolls: a phone scrolls the verdict into view
      // with the question (#979), and the card's own steps are measured with that scrolling taken out.
      const both = async (on: Page, selectors: string[]) => [...(await tops(on, selectors)), ...(await inStage(on, selectors))]
      const come = await walk(page, [CARD, prompt], 600, 10, async () => expect(await lying(page), 'over or behind nothing').toEqual([]), both)
      const [card, question, cardInStage, questionInStage] = [0, 1, 2, 3]
      const opened = come.last[cardInStage]! - come.first[cardInStage]! + (come.first[questionInStage]! - come.last[questionInStage]!)
      expect(come.longest[cardInStage], 'the longest step of the card').toBeLessThan(smooth(opened))
      expect(come.longest[question], 'the longest step of the question').toBeLessThan(smooth(come.last[question]! - promptAtFirst!))
      expect(come.longest[card], 'the longest step of the card on screen, scrolling and all').toBeLessThan(smooth(come.last[card]! - come.first[card]!))
      await step(page, SETTLED)
      // All of it can be seen: above the row, below the strip.
      const [bottom, row] = await page.evaluate(([of, bar]) => [document.querySelector(of)!.getBoundingClientRect().bottom, document.querySelector(bar)!.getBoundingClientRect().top], [CARD, '[data-stage-action-bar]:not([data-motion-copy] *)'])
      expect(bottom).toBeLessThanOrEqual(row + 1)

      const before = await top(page, prompt)
      await press(page)
      await expect(page.getByRole('button', { name: 'Check answer', exact: true })).toHaveCount(1)
      await expect(page.locator(CARD)).toHaveCount(0)
      // What folds away is not in the region that is read out.
      await expect(page.locator('[role="status"] [data-motion-copy]')).toHaveCount(0)
      const go = await walk(page, [prompt], 600, 10, async () => expect(await lying(page), 'over or behind nothing').toEqual([]))
      expect(go.longest[0]).toBeLessThan(smooth(go.last[0]! - before!))
      await step(page, SETTLED)
      await letGo(page)
      await page.waitForTimeout(400)
      await expectNoTrace(page)
    })

    test('hint: it opens in its place, over and behind nothing, the question making room', async ({ page, backend }) => {
      installFlow(backend)
      await openFlow(page, SIZES[size])
      await page.waitForTimeout(400)
      await hold(page)
      await page.getByRole('button', { name: 'Hint', exact: true }).click({ noWaitAfter: true })
      await expect(page.locator(HINT)).toHaveCount(1)
      const come = await walk(page, [HINT, `${LIVE} [data-stage-prompt]`], 600, 10, async () => expect(await lying(page), 'over or behind nothing').toEqual([]))
      expect(come.longest[0]).toBeLessThan(6)
      expect(come.longest[1]).toBeLessThan(6)
      await step(page, SETTLED)
      await letGo(page)
      await page.waitForTimeout(400)
      await expectNoTrace(page)
    })

    test('a passage folds and opens in height, and turns round on the way', async ({ page, backend }) => {
      installFlow(backend, [4, 5])
      await openFlow(page, SIZES[size])
      await page.waitForTimeout(400)
      await hold(page)
      const toggle = page.locator('[data-exercise-passage] button')
      const prompt = `${LIVE} [data-stage-prompt]`
      const open = await top(page, prompt)
      await toggle.click({ noWaitAfter: true })
      const half = await walk(page, [prompt], 80)
      expect(half.last[0]!).toBeLessThan(open! - 40)
      await toggle.click({ noWaitAfter: true })
      const back = await top(page, prompt)
      expect(Math.abs(back! - half.last[0]!), 'goes on from where it is').toBeLessThan(2)
      await step(page, SETTLED)
      expect(await top(page, prompt)).toBeCloseTo(open!, 0)
      await toggle.click({ noWaitAfter: true })
      const shut = await walk(page, [prompt])
      expect(shut.longest[0]).toBeLessThan(smooth(shut.last[0]! - open!))
      await step(page, SETTLED)
      await letGo(page)
      await page.waitForTimeout(400)
      await expectNoTrace(page)
    })
  })
}

test('pressed as fast as it goes, turned and resized on the way, left in the middle: nothing stays behind', async ({ page, backend }) => {
  installFlow(backend)
  await openFlow(page, SIZES.wide)
  await pick(page, '1/3')
  await press(page)
  await expect(page.locator(PRIMARY)).toHaveText('Try again')
  await press(page)
  await skip(page)
  await skip(page)
  await skip(page)
  await expect(page.getByText('What stood by the river?')).toBeVisible()
  expect(await page.locator('[data-stage-show] [data-motion-copy]:has([data-stage-exercise])').count()).toBeLessThanOrEqual(1)
  await page.setViewportSize(SIZES.phone)
  await page.waitForTimeout(900)
  await expectNoTrace(page)
  await skip(page)
  await page.locator('[data-stage-page] a').first().click()
  await expect(page.locator('[data-stage-exercise]')).toHaveCount(0)
  await page.waitForTimeout(900)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
})

test('lesson done: the last question goes as the result comes, and its star fills from what it was', async ({ page, backend }) => {
  installFlow(backend, [5])
  await openFlow(page, SIZES.wide)
  await pick(page, 'One half')
  await press(page)
  await expect(page.locator(PRIMARY)).toHaveText(/Finish|Complete/)
  await hold(page)
  await press(page)
  await expect(page.getByRole('heading', { name: 'Lesson complete' })).toBeFocused()
  await expect(page.locator('[data-stage-show] > [data-motion-copy], [data-motion-copy] [data-stage-exercise]').first()).toBeAttached()
  await step(page, SETTLED)
  await step(page, SETTLED)
  await letGo(page)
  await page.waitForTimeout(400)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
})

for (const size of Object.keys(SIZES) as Size[]) {
  test(`star quiz, ${size}: an arc for each right answer, the next question, and its two ends`, async ({ page, backend }) => {
    installFlow(backend, [1, 2, 5])
    await openFlow(page, SIZES[size], 'no-preference', STAR_QUIZ_PATH)
    const gold = page.locator('[data-arc-gold="full"]')
    await pick(page, '1/2')
    await expect(gold).toHaveCount(0)
    await press(page)
    await expect(gold).toHaveCount(1)
    await page.waitForTimeout(400)
    await hold(page)
    await press(page)
    await expect(page.locator(`${LIVE} input`)).toHaveCount(1)
    await expect(page.locator('[data-stage-show] [data-motion-copy]:has([data-stage-exercise])')).toHaveCount(1)
    await step(page, SETTLED)
    await letGo(page)
    await page.locator(`${LIVE} input`).fill('9')
    await press(page)
    await expect(page.locator(PRIMARY)).toHaveText('Continue')
    await press(page)
    await pick(page, 'One half')
    await press(page)
    await expect(gold).toHaveCount(2)
    await press(page)
    await expect(page.locator('[data-star-quiz-end="passed"] h2')).toBeFocused()
    await page.waitForTimeout(700)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)

    await page.reload()
    await pick(page, '1/3')
    await press(page)
    await expect(page.locator(PRIMARY)).toHaveText('Continue')
    await press(page)
    await page.locator(`${LIVE} input`).fill('9')
    await press(page)
    await expect(page.locator(PRIMARY)).toHaveText('Continue')
    await press(page)
    await expect(page.locator('[data-star-quiz-end="failed"] h2')).toBeFocused()
    await page.waitForTimeout(700)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  })

  test(`quiz failed, ${size}: it comes as the last question goes, and the strip's words never lie on each other`, async ({ page, backend }) => {
    installFlow(backend, [1, 5])
    await openFlow(page, SIZES[size], 'no-preference', LESSON_QUIZ_PATH)
    await pick(page, '1/3')
    await press(page)
    await expect(page.locator(PRIMARY)).toHaveText('Continue')
    await page.waitForTimeout(500)
    await hold(page)
    await press(page)
    await expect(page.getByRole('heading', { name: 'Not yet' })).toBeFocused()
    await expect(page.locator('[data-motion-copy]:has([data-stage-exercise])')).toHaveCount(1)
    for (let ms = 0; ms < 400; ms += 10) {
      await step(page, 10)
      // Each part of the line is cut at its own end, and the next begins there.
      const open = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-motion-label]')).filter((label) => label.querySelector('[data-motion-copy]') && !label.style.clipPath).length)
      expect(open).toBe(0)
    }
    await step(page, SETTLED)
    await letGo(page)
    await page.waitForTimeout(400)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  })
}

test('reduced motion: nothing travels, and everything is in its place in the first frame', async ({ page, backend }) => {
  installFlow(backend)
  await openFlow(page, SIZES.wide, 'reduce')
  await page.waitForTimeout(400)
  await hold(page)
  await page.getByRole('button', { name: 'Hint', exact: true }).click({ noWaitAfter: true })
  await expect(page.locator(HINT)).toHaveCount(1)
  const hint = await walk(page, [HINT, `${LIVE} [data-stage-prompt]`], 300, 20)
  expect(Math.max(...hint.longest)).toBeLessThan(0.5)
  await pick(page, '1/2')
  await press(page)
  await expect(page.locator(CARD)).toHaveCount(1)
  await step(page, 20)
  const card = await walk(page, [CARD, `${LIVE} [data-stage-prompt]`], 300, 20)
  expect(Math.max(...card.longest)).toBeLessThan(0.5)
  const left = () => page.evaluate((live) => document.querySelector(live)!.getBoundingClientRect().left, LIVE)
  const at = await left()
  await press(page)
  await expect(page.locator(`${LIVE} input`)).toHaveCount(1)
  for (let ms = 0; ms < 300; ms += 20) {
    expect(await left()).toBeCloseTo(at, 0)
    await step(page, 20)
  }
  await letGo(page)
  await page.waitForTimeout(400)
  await expectNoTrace(page)
})

test('review: the same moments in the same way', async ({ page, backend }) => {
  installFlow(backend, [1, 2])
  await openFlow(page, SIZES.wide)
  await page.goto('/review/reducing')
  const card = page.locator('[data-review-card]:not([hidden]):not([data-motion-copy] *)').first()
  await card.getByText('1/2', { exact: true }).click()
  await page.waitForTimeout(400)
  await hold(page)
  await card.getByRole('button', { name: 'Check answer' }).click({ noWaitAfter: true })
  await expect(page.locator('[data-review-next]')).toHaveCount(1)
  await expect(page.locator('[data-motion-unfold="open"]').first()).toBeAttached()
  await step(page, SETTLED)
  await page.locator('[data-review-next]').hover()
  const headingAt = await top(page, 'main h1')
  await page.locator('[data-review-next]').click({ noWaitAfter: true })
  // The one that was seen is copied, not the whole queue.
  await expect(page.locator('[data-motion-copy]:has(label)')).toHaveCount(1)
  await expect(page.locator('[data-motion-copy] [hidden]')).toHaveCount(0)
  // The next card is shorter, and the page with it: what stands above does not jump.
  expect(Math.abs((await top(page, 'main h1'))! - headingAt!)).toBeLessThan(3)
  const heading = await walk(page, ['main h1'], 600)
  expect(heading.last[0]! - headingAt!, 'the page did have to give way').toBeGreaterThan(20)
  expect(heading.longest[0]).toBeLessThan(smooth(heading.last[0]! - heading.first[0]!))
  await step(page, SETTLED)
  await letGo(page)
  await page.waitForTimeout(500)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  await expect(page.locator('[data-review-card]:not([hidden]) input')).toBeEditable()
})
