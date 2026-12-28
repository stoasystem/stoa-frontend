import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { ASK, openTalk, talkOnTheMap, TALK } from './support/askRoom'
import { boxOf, letGo, step } from './support/bubbles'
import { HOLDABLE_CLOCK } from './support/clock'

/**
 * Ask over the map, over the whole window and beside the map is one surface that goes from place to place, on the page's
 * own clock held still, so every step is a known number of ms. Places and sizes only, never pixels: the map breathes.
 */

type Box = { left: number; top: number; width: number; height: number }
const RISEN = { left: 320, top: 80, width: 640, height: 698 }
const WHOLE = { left: 0, top: 0, width: 1280, height: 800 }
const BESIDE = { left: 860, top: 56, width: 420, height: 744 }

const FULL = `${ASK} [data-ask-full-screen-toggle]`
const FOLLOW = `${ASK} [data-ask-target] a`
const RAISE = `${ASK} button[aria-label="Show bigger"]`
const CLOSE = `${ASK} button[aria-label="Close"]`
const PAGE = '[data-ask-page]:not([data-motion-copy])'

/** What is followed frame by frame, each by its own box. */
const PARTS = [ASK, `${ASK} [data-motion-live="header"]`, `${ASK} [data-motion-live="composer"]`]
const boxes = (page: Page) => Promise.all(PARTS.map((part) => boxOf(page, part)))
/** The largest difference of any edge. */
const off = (a: Box, b: Box) => Math.max(...[a.left - b.left, a.top - b.top, a.left + a.width - b.left - b.width, a.top + a.height - b.top - b.height].map(Math.abs))
const press = (page: Page, selector: string) => page.evaluate((at) => document.querySelector<HTMLElement>(at)!.click(), selector)

/** Nothing of the way is left: no copy, and none of what it paints. */
const leftovers = (page: Page) =>
  page.evaluate((ask) => {
    const names = ['transform', 'translate', 'clip-path', 'mask-image', 'will-change', 'opacity', 'overflow', 'outline']
    const all = Array.from(document.querySelectorAll<HTMLElement>(`${ask}, ${ask} [data-motion-inner], ${ask} [data-motion-live], ${ask} [data-motion-fade], [data-ask-page], [data-ask-page] canvas, [data-top-bar-dim], [data-ask-backdrop]`))
    return [
      ...all.flatMap((element) => names.filter((name) => element.style.getPropertyValue(name)).map((name) => `${element.tagName} ${name}`)),
      ...Array.from(document.querySelectorAll('[data-motion-copy], [data-motion-placing], [data-motion-moving]'), (element) => element.outerHTML.slice(0, 80)),
    ]
  }, ASK)

/** Lets it go to its end in steps of 10 ms; none is longer than a spring this quick makes. */
async function follow(page: Page, to: Box) {
  let last = await boxes(page)
  const whole = Math.max(off(last[0], to), 60)
  const longest = [0, 0, 0]
  for (let at = 0; at < 900; at += 10) {
    await step(page, 10)
    const now = await boxes(page)
    now.forEach((box, index) => (longest[index] = Math.max(longest[index], off(box, last[index]))))
    last = now
  }
  longest.forEach((one, index) => expect(one, `the longest step of ${PARTS[index]}`).toBeLessThan(whole * 0.12))
  expect(off(last[0], to), 'where it ends').toBeLessThan(1)
  expect(await leftovers(page)).toEqual([])
}

test.beforeEach(async ({ page, backend }, { title }) => {
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion: title.includes('reduced') ? 'reduce' : 'no-preference' })
  await talkOnTheMap(page, backend)
  await openTalk(page)
  await expect.poll(() => leftovers(page)).toEqual([])
  await page.evaluate('__hold()')
})

test('full screen, and back: from where it was, header and composer with it, and no jump at either end', async ({ page }) => {
  for (const [from, to] of [[RISEN, WHOLE], [WHOLE, RISEN]]) {
    const before = await boxes(page)
    expect(off(before[0], from)).toBeLessThan(1)
    await press(page, FULL)
    ;(await boxes(page)).forEach((box, index) => expect(off(box, before[index]), PARTS[index]).toBeLessThan(1.5))
    await follow(page, to)
  }
  await letGo(page)
})

test('full screen turned round midway, and closed midway: on from where it is', async ({ page }) => {
  await press(page, FULL)
  await step(page, 90)
  const midway = await boxes(page)
  expect(midway[0].width).toBeGreaterThan(700)
  expect(midway[0].width).toBeLessThan(1200)
  await press(page, FULL)
  ;(await boxes(page)).forEach((box, index) => expect(off(box, midway[index]), PARTS[index]).toBeLessThan(1.5))
  // It has its speed still: a little further before it comes back.
  await step(page, 8)
  expect((await boxOf(page, ASK)).width).toBeGreaterThanOrEqual(midway[0].width - 1)
  await follow(page, RISEN)

  await press(page, FULL)
  await step(page, 90)
  const { top, width } = await boxOf(page, ASK)
  await page.keyboard.press('Escape')
  await step(page, 8)
  const after = await boxOf(page, ASK)
  expect(Math.abs(after.width - width)).toBeLessThan(80)
  expect(Math.abs(after.top - top)).toBeLessThan(10)
  await step(page, 900)
  await expect(page.locator(ASK)).toHaveCount(0)
  await letGo(page)
  await expect(page.locator('[data-ask-docked] [data-composer-field]')).toBeFocused()
  await expect(page.locator('[data-ask-docked] [data-composer-field]')).toHaveValue('And then')
  expect(await leftovers(page)).toEqual([])
})

test('beside the map and raised again: one surface, the map laid out anew once each way, the thread still at its end', async ({ page }) => {
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-ask-page] canvas')!
    const widths: number[] = []
    Object.assign(window, { widths })
    new ResizeObserver(() => widths.push(canvas.clientWidth)).observe(canvas)
  })
  const atEnd = () => page.locator(`${ASK} [role="log"]`).evaluate((log) => log.scrollHeight - log.clientHeight - log.scrollTop)
  for (const [button, to, right] of [[FOLLOW, BESIDE, '420px'], [RAISE, RISEN, '0px']] as const) {
    const before = await boxes(page)
    await press(page, button)
    ;(await boxes(page)).forEach((box, index) => expect(off(box, before[index]), PARTS[index]).toBeLessThan(1.5))
    expect(await page.locator(PAGE).evaluate((element) => element.style.right)).toBe(right)
    await follow(page, to)
    expect(await atEnd()).toBeLessThan(2)
  }
  await letGo(page)
  await expect(page.locator(`${ASK} [data-composer-field]`)).toHaveValue('And then')
  const widths = await page.evaluate(() => (window as unknown as { widths: number[] }).widths)
  expect(widths).toEqual([1280, 860, 1280])
})

test('read further up, the thread stays at the message that was being read', async ({ page }) => {
  const log = page.locator(`${ASK} [role="log"]`)
  await log.evaluate((element) => void (element.scrollTop = 150))
  await step(page, 50)
  const reading = () =>
    log.evaluate((element) => {
      const { top } = element.getBoundingClientRect()
      const entry = Array.from(element.querySelectorAll('[data-message-role]')).find((one) => one.getBoundingClientRect().bottom > top)!
      return { text: entry.textContent!.slice(0, 20), from: Math.round(entry.getBoundingClientRect().top - top) }
    })
  const before = await reading()
  for (const button of [FULL, FULL, FOLLOW, RAISE]) {
    await press(page, button)
    await step(page, 1000)
    const now = await reading()
    expect(now.text).toBe(before.text)
    expect(Math.abs(now.from - before.from)).toBeLessThan(3)
  }
  await letGo(page)
})

test('closed from beside the map: gone at once, a copy goes to the docked composer, the map has its room back', async ({ page }) => {
  await press(page, FOLLOW)
  await step(page, 1000)
  await press(page, CLOSE)
  await expect(page.locator(ASK)).toHaveCount(0)
  const copy = '[data-ask-surface][data-motion-copy]'
  expect(off(await boxOf(page, copy), BESIDE)).toBeLessThan(2)
  // The star's card is where it was, and seen once.
  const card = () => page.locator(`${PAGE} [data-star-card]`).evaluate((element) => element.getBoundingClientRect().left)
  let last = await card()
  expect(Math.abs(last - 476)).toBeLessThan(3)
  for (let at = 0; at < 600; at += 10) {
    await step(page, 10)
    const now = await card()
    expect(now - last).toBeGreaterThan(-1)
    expect(now - last).toBeLessThan(65)
    last = now
  }
  expect(Math.abs(last - 896)).toBeLessThan(1)
  await step(page, 600)
  expect(await leftovers(page)).toEqual([])
  await letGo(page)
})

test('pressed again and again, another window size and another page leave nothing behind', async ({ page }) => {
  for (const ms of [30, 70, 20, 110, 50]) {
    await press(page, FULL)
    await step(page, ms)
  }
  await press(page, FOLLOW)
  await step(page, 60)
  await press(page, RAISE)
  await step(page, 40)
  await page.setViewportSize({ width: 1200, height: 760 })
  await letGo(page)
  await expect.poll(() => leftovers(page)).toEqual([])
  await expect.poll(() => boxOf(page, ASK).then(({ width }) => width)).toBe(640)
  await press(page, FULL)
  await page.goBack().catch(() => {})
  await expect.poll(() => page.locator('[data-motion-copy], [data-motion-placing]').count()).toBe(0)
})

test('reduced motion: there at once, with nothing on its way', async ({ page }) => {
  await press(page, FULL)
  expect(off(await boxOf(page, ASK), WHOLE)).toBeLessThan(1)
  await step(page, 200)
  expect(await leftovers(page)).toEqual([])
  await press(page, FULL)
  await step(page, 200)
  await press(page, FOLLOW)
  // Somewhere else: it comes up there, it does not go there.
  expect(off(await boxOf(page, ASK), BESIDE)).toBeLessThan(1)
  await expect(page.locator('[data-ask-surface][data-motion-copy], [data-ask-page][data-motion-copy]')).toHaveCount(0)
  await step(page, 300)
  expect(await leftovers(page)).toEqual([])
  await letGo(page)
})

test('a star followed at /ask leads to the map with Ask beside it, on from where it was', async ({ page }) => {
  await letGo(page)
  await page.goto(`/ask/${TALK}`)
  await expect(page.locator(`${ASK}:not([data-motion-moving])`)).toBeVisible()
  await expect(page.locator(FOLLOW)).toBeVisible()
  const before = await boxOf(page, ASK)
  await page.evaluate((ask) => {
    const seen: number[] = []
    Object.assign(window, { seen })
    const look = () => {
      const element = document.querySelector(ask)
      if (location.pathname.startsWith('/map') && element) seen.push(element.getBoundingClientRect().left)
      if (seen.length < 40) requestAnimationFrame(look)
    }
    look()
  }, ASK)
  await press(page, FOLLOW)
  await expect.poll(() => boxOf(page, ASK).then(({ left }) => left)).toBe(BESIDE.left)
  const [first] = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
  expect(first).toBeLessThan(before.left + 300)
  await expect.poll(() => leftovers(page)).toEqual([])
})
