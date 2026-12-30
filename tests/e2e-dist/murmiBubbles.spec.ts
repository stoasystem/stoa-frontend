import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { begin, boxOf, letGo, SCENES, seen, SIZES, step, type Scene, type Size } from './support/bubbles'

/**
 * Murmi's small bubbles come out of what they are about and go back into it, on the page's own clock held still:
 * every step here is a known number of ms, so what is measured does not depend on the machine. Places and sizes only,
 * never pixels: some stars breathe.
 */

type Box = { left: number; top: number; width: number; height: number }
const middle = (box: Box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
const apart = (a: Box, b: Box) => Math.hypot(middle(a).x - middle(b).x, middle(a).y - middle(b).y)
const ofCorner = (box: Box) => ({ x: box.left, y: box.top })
const there = async (page: Page, scene: Scene) => {
  const box = await seen(page, scene.bubble)
  if (!box) throw new Error(`${scene.bubble} is not there`)
  return box
}
const wave = (page: Page, scene: Scene) =>
  page.locator(scene.later.startsWith('[data-stage') ? scene.later : `${scene.bubble} ${scene.later}`).last().click({ noWaitAfter: true })

/** Longer than any of its ways, in ms of the held clock. */
const SETTLED = 900

for (const [name, scene] of Object.entries(SCENES) as [string, Scene][]) {
  for (const size of Object.keys(SIZES) as Size[]) {
    test(`${name}, ${size}: out of what it is about, and back into it`, async ({ page, backend }) => {
      await begin(page, size)
      await scene.open(page, backend, size)

      const at = scene.homeOn?.[size] ?? scene.home
      const home = await boxOf(page, at)
      const first = await there(page, scene)
      // A star's link is larger than the star, and on a phone not quite centred on it.
      expect(apart(first, home), 'starts on what it comes out of').toBeLessThan(18)
      expect(first.opacity).toBeLessThan(0.1)

      // No step of the way is a jump: none longer than a spring this quick can make in 10 ms.
      let last = first
      const way: number[] = []
      for (let at = 0; at < 400; at += 10) {
        await step(page, 10)
        const now = await there(page, scene)
        way.push(Math.hypot(ofCorner(now).x - ofCorner(last).x, ofCorner(now).y - ofCorner(last).y))
        last = now
      }
      await step(page, SETTLED)
      const settled = await there(page, scene)
      const whole = Math.hypot(settled.left - first.left, settled.top - first.top)
      expect(Math.max(...way), 'the longest step of the way in').toBeLessThan(Math.max(8, whole * 0.15))
      expect(settled.opacity).toBe(1)
      await expect(page.locator(scene.bubble)).not.toHaveAttribute('data-motion-travelling')

      await wave(page, scene)
      const homeAgain = await boxOf(page, at)
      let before = apart(await there(page, scene), homeAgain)
      for (const ms of [60, 60, 60]) {
        await step(page, ms)
        const now = apart(await there(page, scene), await boxOf(page, at))
        expect(now, 'nearer to it all the way').toBeLessThanOrEqual(before + 1)
        before = now
      }
      await step(page, SETTLED)
      expect(await seen(page, scene.bubble)).toBeNull()
    })
  }

  test(`${name}: reduced motion, it fades where it stands`, async ({ page, backend }) => {
    await begin(page, 'wide', 'reduce')
    await scene.open(page, backend, 'wide')
    const first = await there(page, scene)
    expect(first.opacity).toBeLessThan(0.5)
    await step(page, 40)
    const during = await there(page, scene)
    await step(page, SETTLED)
    const settled = await there(page, scene)
    for (const box of [first, during]) {
      for (const side of ['left', 'top', 'width', 'height'] as const) expect(Math.abs(box[side] - settled[side])).toBeLessThan(1)
    }
    await wave(page, scene)
    await step(page, 20)
    const leaving = await seen(page, scene.bubble)
    if (leaving) expect(Math.hypot(leaving.left - settled.left, leaving.top - settled.top)).toBeLessThan(1)
    await step(page, SETTLED)
    expect(await seen(page, scene.bubble)).toBeNull()
  })
}

for (const size of Object.keys(SIZES) as Size[]) {
  test(`waved away on its way in, ${size}: it turns round where it is`, async ({ page, backend }) => {
    const star: Scene = SCENES.star
    await begin(page, size)
    await star.open(page, backend, size)
    await step(page, 80)
    const caught = await there(page, star)
    await page.keyboard.press('Escape')
    const turned = await there(page, star)
    expect(Math.hypot(turned.left - caught.left, turned.top - caught.top), 'nothing moves with the key').toBeLessThan(0.5)
    // It still has the speed it came with, and loses it: no step is longer than the last ones in.
    await step(page, 10)
    const next = await there(page, star)
    expect(Math.hypot(next.left - turned.left, next.top - turned.top)).toBeLessThan(20)
    await step(page, SETTLED)
    expect(await seen(page, star.bubble)).toBeNull()
  })
}

// Wide only: on a phone the bubble stands at the map's edge. The star itself is drawn on the canvas and its link follows
// at rest, so px for px against the star is murmiBubbleMotion.test's.
test('the map pulled: it is there with the frame, and nothing of it comes after', async ({ page, backend }) => {
  const star: Scene = SCENES.star
  await begin(page, 'wide')
  await star.open(page, backend, 'wide')
  await step(page, SETTLED)
  const start = await there(page, star)
  const from = { x: 960, y: 230 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  let last = start
  for (let i = 1; i <= 6; i += 1) {
    await page.mouse.move(from.x - i * 20, from.y - i * 14)
    await step(page, 10)
    const now = await there(page, star)
    expect(now.left, `pull ${i}`).toBeLessThan(last.left)
    expect(now.top, `pull ${i}`).toBeLessThan(last.top)
    // The finger rests: a bubble on a spring behind it would still be catching up.
    await step(page, 200)
    const rested = await there(page, star)
    expect([rested.left, rested.top], `resting after pull ${i}`).toEqual([now.left, now.top])
    last = now
  }
  expect(start.left - last.left, 'it did go').toBeGreaterThan(15)
  await page.mouse.up()
  await letGo(page)
  // The map swings back, and the bubble with it.
  await expect.poll(async () => { const now = await there(page, star); return [now.left, now.top] }).toEqual([start.left, start.top])
})

test('in the card on a phone, the words round it make room and take it back without a jump', async ({ page, backend }) => {
  const tip: Scene = SCENES.prerequisitesTip
  await begin(page, 'phone')
  await tip.open(page, backend, 'phone')
  const room = () => page.evaluate(() => document.querySelector('[data-motion-room]')?.getBoundingClientRect().height ?? 0)
  const rows = () => boxOf(page, '[data-star-relations] li, [data-star-relations] a:not([data-tip] *)')
  const heights = [await room()]
  expect(heights[0]).toBeLessThan(1)
  for (let i = 0; i < 40; i += 1) {
    await step(page, 10)
    heights.push(await room())
  }
  const steps = heights.slice(1).map((height, i) => height - heights[i])
  expect(Math.min(...steps), 'it only opens').toBeGreaterThan(-0.5)
  expect(Math.max(...steps)).toBeLessThan(16)
  await step(page, SETTLED)

  await wave(page, tip)
  let row = (await rows()).top
  for (let i = 0; i < 45; i += 1) {
    await step(page, 10)
    const now = (await rows()).top
    expect(Math.abs(now - row), `the row under it, step ${i}`).toBeLessThan(16)
    row = now
  }
  await step(page, SETTLED)
  expect(Math.abs((await rows()).top - row), 'nothing left to take back at the end').toBeLessThan(1)
  await expect(page.locator('[data-motion-room]')).toHaveCount(0)
})

/** The ring round the constellation to start in, as last drawn on the canvas: the middle of its one circle, and how large. */
const WATCH_RING = `(() => {
  const own = CanvasRenderingContext2D.prototype
  const [arc, stroke, begin] = [own.arc, own.stroke, own.beginPath]
  own.beginPath = function () { this.__arc = null; return begin.call(this) }
  own.arc = function (x, y, r, ...rest) { this.__arc = { x, y, r }; return arc.call(this, x, y, r, ...rest) }
  own.stroke = function (...rest) {
    if (this.__arc && this.lineWidth === 2 && this.__arc.r > 40 && this.canvas.isConnected) window.__ring = this.__arc
    return stroke.apply(this, rest)
  }
})()`

/** No step of `values`, 10 ms each, is a jump: none longer than a spring this quick makes. */
function expectEven(values: number[], what: string, least = 4) {
  const whole = Math.max(...values) - Math.min(...values)
  const steps = values.slice(1).map((value, i) => Math.abs(value - values[i]))
  expect(Math.max(...steps), `${what}: the longest step of ${whole.toFixed(1)} px`).toBeLessThan(Math.max(least, whole * 0.12))
}

// The only one of its subject: no arrows beside it (murmiBubbleMotion.test has them, and a title that has to move).
test('landing, phone: the constellation makes room with the bubble, and takes it back', async ({ page, backend }) => {
  const landing: Scene = SCENES.landing
  await begin(page, 'phone')
  await page.addInitScript({ content: WATCH_RING })
  await landing.open(page, backend, 'phone')
  const look = async () => {
    const ring = await page.evaluate(() => (window as unknown as { __ring: { y: number; r: number } }).__ring)
    const title = await boxOf(page, '[data-carousel-title]:not([data-motion-copy] *)')
    return { r: ring.r, y: ring.y, title: title.top }
  }
  const film = async (steps: number) => {
    const seen = [await look()]
    for (let i = 0; i < steps; i += 1) {
      await step(page, 10)
      seen.push(await look())
    }
    return seen
  }
  const check = (seen: Awaited<ReturnType<typeof film>>, way: string) => {
    expectEven(seen.map((one) => one.r), `${way}, its size`)
    for (const of of ['y', 'title'] as const) expectEven(seen.map((one) => one[of]), `${way}, ${of}`)
  }
  const come = await film(50)
  check(come, 'in')
  expect(come[0].r, 'seen to make room').toBeGreaterThan(come[50].r * 1.05)
  await step(page, SETTLED)
  const small = await look()

  await wave(page, landing)
  // With the bubble gone the tree comes up in its place: until then.
  const back = [small, ...(await film(28))]
  check(back, 'out')
  expect(back[back.length - 1].r, 'it has its size back').toBeGreaterThan(small.r * 1.05)
})

for (const size of Object.keys(SIZES) as Size[]) {
  test(`askTour, ${size}: the thread makes room and takes it back without a jump, and the bubble lands where the button ends up`, async ({ page, backend }) => {
    const tour: Scene = SCENES.askTour
    await begin(page, size)
    await tour.open(page, backend, size)
    const button = async () => (await boxOf(page, tour.home)).top
    const film = async (then?: () => Promise<void>) => {
      const tops = [await button()]
      for (let i = 0; i < 40; i += 1) {
        await step(page, 10)
        tops.push(await button())
        await then?.()
      }
      return tops
    }
    const opening = await film()
    expectEven(opening, 'the room opens')
    expect(opening[0] - opening[40], 'seen to open').toBeGreaterThan(20)
    await step(page, SETTLED)
    // The newest answer and its button stand clear of the bubble.
    const [up, spot] = [await there(page, tour), await boxOf(page, tour.home)]
    expect(up.top >= spot.top + spot.height || up.top + up.height <= spot.top, 'the button is clear of it').toBe(true)

    const before = await button()
    await wave(page, tour)
    let last: Box | null = null
    const tops = [before, ...(await film(async () => { last = (await seen(page, tour.bubble)) ?? last }))]
    expectEven(tops, 'the room shuts')
    await step(page, SETTLED)
    expect(await seen(page, tour.bubble)).toBeNull()
    expect(apart(last!, await boxOf(page, tour.home)), 'gone into the button where it stands now').toBeLessThan(18)
  })
}

test('askTour, phone: scrolled up to read, the student stays there as the room shuts', async ({ page, backend }) => {
  const tour: Scene = SCENES.askTour
  await begin(page, 'phone')
  await page.addInitScript(`(() => { const css = document.createElement('style'); css.textContent = '[role="log"] { max-height: 110px }'; document.addEventListener('DOMContentLoaded', () => document.head.append(css)) })()`)
  await tour.open(page, backend, 'phone')
  await step(page, SETTLED)
  const scrollTop = () => page.evaluate(() => document.querySelector('[role="log"]')!.scrollTop)
  await page.evaluate(() => { document.querySelector('[role="log"]')!.scrollTop = 0 })
  await step(page, 50)
  const first = await boxOf(page, '[role="log"] [data-message-role]')
  await wave(page, tour)
  for (let i = 0; i < 30; i += 1) {
    await step(page, 10)
    expect((await boxOf(page, '[role="log"] [data-message-role]')).top).toBeCloseTo(first.top, 0)
  }
  expect(await scrollTop()).toBe(0)
  expect(await page.evaluate(() => { const log = document.querySelector('[role="log"]')!; return log.scrollHeight - log.clientHeight }), 'there was more below').toBeGreaterThan(20)
})

for (const size of Object.keys(SIZES) as Size[]) {
  test(`reviewTip, ${size}: the chip it goes back into is there all the time`, async ({ page, backend }) => {
    const tip: Scene = SCENES.reviewTip
    await begin(page, size)
    await tip.open(page, backend, size)
    await step(page, SETTLED)
    // Its blinks run on the browser's own time, which nothing here holds.
    await wave(page, tip)
    const opacity = () => page.evaluate((at) => Number(getComputedStyle(document.querySelector(at)!).opacity), tip.home)
    const seenOf: number[] = []
    for (let i = 0; i < 30; i += 1) {
      await step(page, 20)
      seenOf.push(await opacity())
    }
    await expect(page.locator(tip.bubble)).toHaveCount(0)
    await expect(page.locator(tip.home)).not.toHaveAttribute('data-tip-ring')
    for (const until = Date.now() + 2500; Date.now() < until; ) {
      seenOf.push(await opacity())
      await page.waitForTimeout(50)
    }
    expect(Math.min(...seenOf)).toBe(1)
  })
}
