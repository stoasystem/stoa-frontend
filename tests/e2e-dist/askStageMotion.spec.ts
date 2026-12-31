import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { ASK } from './support/askRoom'
import { begin, letGo, SCENES, step } from './support/bubbles'

/**
 * Ask beside an exercise, on the page's own clock held still: the exercise makes room for the panel as it comes and has
 * it back as it goes. There is one exercise throughout, laid out in each frame, and none of it is ever cut to its place.
 */

const OPEN = '[data-ask-handle]:not([data-motion-copy] *)'
const CLOSE = `${ASK} button[aria-label="Close"]`
const DOCKED = '[data-stage-page] [data-ask-docked] [data-composer-field]'
const press = (page: Page, selector: string) => page.evaluate((at) => document.querySelector<HTMLElement>(at)!.click(), selector)

/** Where the question, its button and the page's own edge are seen, and the panel's (or its copy's) left edge, cut as it is. */
const seen = (page: Page) =>
  page.evaluate(() => {
    const at = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
    const question = at('[data-stage-center] > *')!
    const action = at('[data-stage-action-bar] button')!
    const panel = document.querySelector<HTMLElement>('[data-ask-surface="panel"]')
    const cut = panel ? Number(/inset\([^ ]+ [^ ]+ [^ ]+ (-?[\d.]+)px/.exec(panel.style.clipPath)?.[1] ?? 0) : 0
    return {
      question: question.left + question.width / 2,
      top: question.top,
      action: action.top,
      edge: at('[data-stage-page]')!.right,
      panel: panel ? panel.getBoundingClientRect().left + Math.max(0, cut) : 1280,
      questions: document.querySelectorAll('[data-stage-center]').length,
    }
  })
type Seen = Awaited<ReturnType<typeof seen>>

const leftovers = (page: Page) =>
  page.evaluate(() => {
    const parts = ['[data-stage-page]', '[data-stage-action-bar]', '[data-stage-center] > *', '[data-ask-docked]', '[data-ask-surface]']
    const names = ['margin-right', 'margin-bottom', 'translate', 'transform', 'overflow', 'will-change', 'clip-path', 'opacity']
    return [
      ...parts.flatMap((part) => Array.from(document.querySelectorAll<HTMLElement>(part)).flatMap((element) => names.filter((name) => element.style.getPropertyValue(name)).map((name) => `${part} ${name}`))),
      ...Array.from(document.querySelectorAll('[data-motion-copy]'), (element) => element.outerHTML.slice(0, 80)),
    ]
  })

/** To its end in steps of 10 ms: each thing by less than a spring this quick makes, the page's edge never far from the panel's. */
async function follow(page: Page, from: Seen) {
  let last = from
  for (let at = 10; at <= 900; at += 10) {
    await step(page, 10)
    const now = await seen(page)
    for (const part of ['question', 'top', 'action', 'edge'] as const) expect(Math.abs(now[part] - last[part]), `${part}, ${at} ms`).toBeLessThan(part === 'edge' ? 65 : 33)
    expect(now.questions).toBe(1)
    // Nothing but the sky for a moment between the two, and never the one over the other's words.
    if (at > 60) expect(Math.abs(now.edge - now.panel), `between them, ${at} ms`).toBeLessThan(60)
    last = now
  }
  expect(await leftovers(page)).toEqual([])
  return last
}

async function atTheExercise(page: Page, backend: Parameters<typeof SCENES.stage.open>[1], reduced = false) {
  await begin(page, 'wide', reduced ? 'reduce' : 'no-preference')
  await SCENES.stage.open(page, backend)
  await letGo(page)
  await page.locator('[data-stage-ask-tip] button').click()
  await expect(page.locator('[data-stage-ask-tip]')).toHaveCount(0)
  await expect.poll(() => leftovers(page)).toEqual([])
  await page.evaluate('__hold()')
}

test('the exercise makes room as Ask comes, and has it back as it goes', async ({ page, backend }) => {
  await atTheExercise(page, backend)
  const whole = await seen(page)
  await press(page, OPEN)
  const first = await seen(page)
  for (const part of ['question', 'top', 'action', 'edge'] as const) expect(Math.abs(first[part] - whole[part]), part).toBeLessThan(1.5)
  const beside = await follow(page, first)
  expect(beside.edge).toBe(860)
  expect(beside.question).toBe(430)

  await page.locator(CLOSE).focus()
  await press(page, CLOSE)
  await expect(page.locator(DOCKED)).toBeFocused()
  const back = await seen(page)
  for (const part of ['question', 'top', 'action', 'edge'] as const) expect(Math.abs(back[part] - beside[part]), part).toBeLessThan(1.5)
  const end = await follow(page, back)
  for (const part of ['question', 'top', 'action', 'edge'] as const) expect(Math.abs(end[part] - whole[part]), part).toBeLessThan(1)
  await letGo(page)
})

test('turned round on the way, and again and again: on from where it is, and nothing left', async ({ page, backend }) => {
  await atTheExercise(page, backend)
  const whole = await seen(page)
  await press(page, OPEN)
  await step(page, 100)
  const midway = await seen(page)
  expect(midway.edge).toBeGreaterThan(900)
  expect(midway.edge).toBeLessThan(1200)
  await press(page, CLOSE)
  const turned = await seen(page)
  for (const part of ['question', 'top', 'action', 'edge'] as const) expect(Math.abs(turned[part] - midway[part]), part).toBeLessThan(1.5)
  await follow(page, turned)

  for (const ms of [40, 90, 30, 60]) {
    await press(page, OPEN)
    await step(page, ms)
    await press(page, CLOSE)
    await step(page, ms)
  }
  await step(page, 900)
  const end = await seen(page)
  for (const part of ['question', 'top', 'action', 'edge'] as const) expect(Math.abs(end[part] - whole[part]), part).toBeLessThan(1)
  expect(await leftovers(page)).toEqual([])
  // Another size on the way: it is there.
  await press(page, OPEN)
  await step(page, 60)
  await page.setViewportSize({ width: 1200, height: 760 })
  await letGo(page)
  await expect.poll(() => leftovers(page)).toEqual([])
  expect((await seen(page)).edge).toBe(780)
})

test('reduced motion: the room is there in one step', async ({ page, backend }) => {
  await atTheExercise(page, backend, true)
  await press(page, OPEN)
  expect((await seen(page)).edge).toBe(860)
  await step(page, 400)
  expect(await leftovers(page)).toEqual([])
  await press(page, CLOSE)
  expect((await seen(page)).edge).toBe(1280)
  await step(page, 400)
  expect(await leftovers(page)).toEqual([])
  await letGo(page)
})

test('read further down, the exercise stays at the line that was being read', async ({ page, backend }) => {
  await atTheExercise(page, backend)
  await page.setViewportSize({ width: 1280, height: 480 })
  // This low, the whole page scrolls rather than the exercise alone (#975).
  const scroll = page.locator('[data-stage-page]')
  await scroll.evaluate((element) => void (element.scrollTop = 60))
  expect(await scroll.evaluate((element) => element.scrollTop)).toBe(60)
  for (const button of [OPEN, CLOSE]) {
    await press(page, button)
    await step(page, 900)
    expect(await scroll.evaluate((element) => element.scrollTop)).toBe(60)
  }
  await letGo(page)
})

/** The question as it is seen, and what is painted on it that should be gone once it is there. */
const question = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('[data-stage-center] > *')!
    const { left, width } = element.getBoundingClientRect()
    const action = document.querySelector('[data-stage-action-bar] > *')!.getBoundingClientRect()
    return { left, width, actionLeft: action.left, actionWidth: action.width, painted: ['width', 'max-width', 'flex'].filter((name) => element.style.getPropertyValue(name)), questions: document.querySelectorAll('[data-stage-center]').length }
  })

test('squeezed by the panel (1024 px): the question is laid out once, at its end width, and carried there by its left edge (#970)', async ({ page, backend }) => {
  await atTheExercise(page, backend)
  await page.evaluate('__go()')
  await page.setViewportSize({ width: 1024, height: 800 })
  await expect.poll(() => leftovers(page)).toEqual([])
  await page.evaluate('__hold()')

  for (const button of [OPEN, CLOSE]) {
    const before = await question(page)
    await press(page, button)
    const first = await question(page)
    // Where it was seen, already as wide as it ends.
    expect(Math.abs(first.left - before.left), 'left edge, first frame').toBeLessThan(1.5)
    const widths = new Set<number>()
    const lefts: number[] = []
    let last = first
    for (let at = 10; at <= 900; at += 10) {
      await step(page, 10)
      const now = await question(page)
      widths.add(Math.round(now.width))
      expect(now.questions).toBe(1)
      expect(Math.abs(now.left - last.left), `left edge, ${at} ms`).toBeLessThan(33)
      // Its action row goes with it: same width, same left edge.
      expect(Math.abs(now.actionLeft - now.left), `action row, ${at} ms`).toBeLessThan(1.5)
      lefts.push(now.left)
      last = now
    }
    // One width all the way: laid out once.
    expect(widths.size, 'widths on the way').toBe(1)
    expect(await leftovers(page)).toEqual([])
    const end = await question(page)
    expect(end.painted).toEqual([])
    expect(Math.abs(end.width - first.width), 'it ends as wide as it went').toBeLessThan(1)
    expect(Math.abs(end.left - last.left)).toBeLessThan(1)
    // From where it was to where it ends, never cut on the left by the page's edge.
    expect(Math.min(...lefts)).toBeGreaterThanOrEqual(Math.min(first.left, end.left) - 8)
    expect(Math.max(...lefts)).toBeLessThanOrEqual(Math.max(first.left, end.left) + 8)
    expect(Math.min(...lefts)).toBeGreaterThan(24)
  }

  // Turned round on the way: on from where it is seen.
  await press(page, OPEN)
  await step(page, 100)
  const midway = await question(page)
  await press(page, CLOSE)
  const turned = await question(page)
  expect(Math.abs(turned.left - midway.left), 'turned round').toBeLessThan(1.5)
  await step(page, 900)
  expect(await leftovers(page)).toEqual([])
  expect((await question(page)).painted).toEqual([])
  await letGo(page)
})
