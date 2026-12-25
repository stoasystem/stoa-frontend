import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Murmi's guide (#787), its first part on the star map, for a student who has
 * started nothing: it starts by itself on the subject's tree and walks through
 * a constellation and back. In a real browser with real layout: at every step
 * the bubble is on the screen and off what it points at, the open card or
 * sheet, Ask's bar, the help star and the map's corner buttons. On a phone,
 * in the constellation, it is over no star, no star's name and no part of the
 * route, and on the tree it cuts no planet's name in half. Then the parts on
 * asking, and the starts of the last two.
 */

type Box = { x: number; y: number; width: number; height: number }
const meets = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

/** The constellation is only on the canvas: the texts and lines drawn on it in its last frame, in the canvas's px. */
const WATCH_CANVAS = `(() => {
  const seen = (window.lastDrawn = { frame: 0, names: [], lines: [] })
  const pen = CanvasRenderingContext2D.prototype
  const place = (context, x, y) => {
    const m = context.getTransform()
    const ratio = window.devicePixelRatio || 1
    return { x: (m.a * x + m.e) / ratio, y: (m.d * y + m.f) / ratio }
  }
  const watch = (method, note) => {
    const draw = pen[method]
    pen[method] = function (...args) {
      if (this.canvas.isConnected && this.globalAlpha > 0.05) {
        const frame = document.timeline.currentTime
        if (frame !== seen.frame) Object.assign(seen, { frame, names: [], lines: [] })
        note(this, ...args)
      }
      return draw.apply(this, args)
    }
  }
  let from = null
  watch('fillText', (context, text, x, y) => {
    const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = context.measureText(text)
    const left = context.textAlign === 'center' ? x - width / 2 : context.textAlign === 'right' || context.textAlign === 'end' ? x - width : x
    seen.names.push({ ...place(context, left, y - up), width, height: up + down })
  })
  watch('moveTo', (context, x, y) => (from = place(context, x, y)))
  watch('lineTo', (context, x, y) => {
    const to = place(context, x, y)
    if (from) seen.lines.push({ from, to })
    from = to
  })
})()`

/** A line ends this far from its star's middle: this much round every point of the route covers the stars too. */
const STAR = 16

/** The constellation as drawn now, in the window's px: its stars' names, and its route with the stars on it. */
async function drawnZone(page: Page) {
  const stage = (await page.locator('[data-starmap-stage]').boundingBox())!
  const { names, lines } = (await page.evaluate('window.lastDrawn')) as { names: Box[]; lines: { from: { x: number; y: number }; to: { x: number; y: number } }[] }
  const route = lines.flatMap(({ from, to }) =>
    [0, 0.25, 0.5, 0.75, 1].map((t) => ({ x: stage.x + from.x + (to.x - from.x) * t - STAR, y: stage.y + from.y + (to.y - from.y) * t - STAR, width: 2 * STAR, height: 2 * STAR })),
  )
  return { names: names.map((name) => ({ ...name, x: stage.x + name.x, y: stage.y + name.y })), route }
}

/** The planets' names the bubble cuts in half, of what the tree shows of them. */
async function cutNames(page: Page, bubble: Box) {
  const tree = page.locator('[data-tree-scroll]')
  if ((await tree.count()) === 0) return []
  const view = (await tree.boundingBox())!
  const names = await page.locator('[data-tree-name]').evaluateAll((els) => els.map((el) => ({ name: el.textContent, box: el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number } })))
  return names
    .map(({ name, box }) => {
      const top = Math.max(box.y, view.y)
      return { name, box: { ...box, y: top, height: Math.min(box.y + box.height, view.y + view.height) - top } }
    })
    .filter(({ box }) => box.width > 0 && box.height > 0 && meets(bubble, box))
    .filter(({ box }) => box.y < bubble.y - 1 || box.y + box.height > bubble.y + bubble.height + 1 || box.x < bubble.x || box.x + box.width > bubble.x + bubble.width)
    .map(({ name }) => name)
}

type Region = { regionId: string; subjectId: string; topics: string[]; units: string[] }
const data = readFileSync(new URL('../../src/features/starmap/constellation/constellationSky.data.ts', import.meta.url), 'utf8')
const REGIONS = (JSON.parse(/export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(data)![1]) as Region[]).filter((region) => region.subjectId === 'math')

/** All of mathematics, nothing started, the first star recommended. */
function serveNewSky(backend: MockBackend) {
  const topics = [...new Set(REGIONS.flatMap((region) => region.topics))]
  const stars = REGIONS.flatMap((region) => region.units.map((unitId) => ({ unitId, nebulaId: region.topics[0] }))).map(({ unitId, nebulaId }, order) => ({
    unitId,
    name: `Star ${order + 1}`,
    nebulaId,
    order,
    state: 'ready',
    progress: 0,
    unmetExercises: 0,
    reviewDue: 0,
    recommendation: order === 0 ? { source: 'system', reason: 'start', relatedUnitId: null } : null,
    x: 0.5,
    y: 0.5,
    skills: [],
    chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
  }))
  backend.on('GET', '/practice/knowledge-map', () => ({
    status: 200,
    body: {
      view: 'skeleton',
      subjectId: 'math',
      galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: stars.length, enrolled: true }],
      nebulae: topics.map((topicId, order) => ({ topicId, name: `Topic ${order + 1}`, order, subjectId: 'math' })),
      stars,
      prerequisites: [],
      summary: { lit: 0, total: stars.length, streakDays: 0, score: 0 },
    },
  }))
  backend.on('GET', '/practice/knowledge-map/stars', () => ({
    status: 200,
    body: { subjectId: 'math', focus: stars[0].unitId, stars: [{ ...stars[0], relation: 'focus', prerequisiteUnitIds: [], practiceSets: [] }] },
  }))
}

const OFF = {
  target: '[data-guide-target]',
  'constellation card': '[data-tree-card]',
  'star card': '[data-star-card]',
  'star sheet': '[data-star-sheet]',
  'Ask’s bar': '[data-ask-docked] [data-composer]',
  'help star': '[data-starmap-help-button]',
  'lighthouse button': '[data-lighthouse-toggle]',
  'zoom buttons': '[data-zoom-button]',
  header: 'header',
}

/** On a step, its bubble there and still: on the screen, and over none of `OFF`. */
async function expectClear(page: Page, id: string, target = true) {
  const bubble = page.locator(`[data-guide-bubble="${id}"]`)
  await expect(bubble.locator('[data-shown]:not([data-leaving])')).toBeVisible()
  if (target) await expect(page.locator('[data-guide-target]').first()).toBeVisible()
  let last = ''
  await expect
    .poll(async () => {
      const now = JSON.stringify(await bubble.boundingBox())
      const still = now === last
      last = now
      return still
    }, { intervals: [250] })
    .toBe(true)
  const box = (await bubble.boundingBox())!
  const { width, height } = page.viewportSize()!
  const over: string[] = []
  for (const [name, selector] of Object.entries(OFF)) {
    const others = await page.locator(selector).evaluateAll((els) =>
      els.filter((el) => !el.closest('[hidden], [inert], [data-tip-cleared]')).map((el) => el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }),
    )
    if (others.some((o) => o.width > 0 && o.height > 0 && o.x < box.x + box.width && o.x + o.width > box.x && o.y < box.y + box.height && o.y + o.height > box.y)) over.push(name)
  }
  expect(over, `${id}: what the bubble covers`).toEqual([])
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${id}: on the screen`).toBe(true)
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(1)
  if (width < 768) {
    expect(await cutNames(page, box), `${id}: planets’ names cut in half`).toEqual([])
    if (['map.light', 'map.star', 'map.back'].includes(id)) {
      const zone = await drawnZone(page)
      expect(zone.route.length, `${id}: the route is drawn`).toBeGreaterThan(20)
      expect(zone.names.length, `${id}: all six names are drawn`).toBeGreaterThanOrEqual(6)
      for (const [what, boxes] of Object.entries(zone)) expect(boxes.filter((other) => meets(box, other)), `${id}: ${what} under the bubble`).toEqual([])
    }
  }
  await expect(page.locator('[data-cluster-landing], [data-context-tip], [data-start-here]')).toHaveCount(0)
}

const next = (page: Page) => page.locator('[data-guide-next]').click()

async function toTheMap(page: Page, backend: MockBackend, locale: 'en' | 'de' = 'en') {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.locale = locale
  world.install()
  serveNewSky(backend)
  await page.addInitScript(WATCH_CANVAS)
  await signInAsStudent(page, { guide: 'fresh' })
  await page.locator('[data-solar-planet="math"]').click()
  await expect(page).toHaveURL('/map/math')
}

for (const { name, size, locale } of [
  { name: 'wide', size: { width: 1440, height: 900 }, locale: 'en' },
  { name: 'phone', size: { width: 390, height: 844 }, locale: 'en' },
  { name: 'short phone', size: { width: 375, height: 667 }, locale: 'en' },
  { name: 'phone, in German', size: { width: 390, height: 844 }, locale: 'de' },
] as const) {
  test(`the map’s part of the guide, by Next, clear of everything it is about (${name})`, async ({ page, backend }) => {
    await page.setViewportSize(size)
    await toTheMap(page, backend, locale)
    for (const id of ['map.tree', 'map.next', 'map.card', 'map.light', 'map.star', 'map.back', 'map.lighthouse']) {
      await expectClear(page, id)
      await next(page)
    }
    await expect(page).toHaveURL('/map/math')
    await expectClear(page, 'talk.ask')
    await page.locator('[data-guide-no]').click()
    await expectClear(page, 'talk.later')
    await page.locator('[data-guide-ok]').click()
    await expect(page.locator('[data-guide-bubble]')).toHaveCount(0)

    // Once: the next visit has none, and the star's menu has it.
    await page.reload()
    await expect(page.locator('[data-starmap-help-button]')).toBeVisible()
    await expect(page.locator('[data-guide-bubble]')).toHaveCount(0)
    await page.locator('[data-starmap-help-button]').click()
    await page.locator('[data-guide-start="map"]').click()
    await expectClear(page, 'map.tree')
  })
}

for (const { name, size } of [
  { name: 'wide', size: { width: 1440, height: 900 } },
  { name: 'phone', size: { width: 390, height: 844 } },
  { name: 'short phone', size: { width: 375, height: 667 } },
]) {
  test(`asking, and the starts of the last two parts, right over Ask’s bar (${name})`, async ({ page, backend }) => {
    await page.setViewportSize(size)
    await toTheMap(page, backend)
    await expectClear(page, 'map.tree')
    await page.keyboard.press('Escape')
    await expectClear(page, 'talk.later')
    await page.locator('[data-guide-ok]').click()

    /** Eight to twelve px over the bar, in its middle; on a phone nothing else of the map's corners is there. */
    const overTheBar = async (id: string) => {
      await expectClear(page, id, id.startsWith('ask'))
      const bubble = (await page.locator('[data-guide-bubble]').boundingBox())!
      const bar = (await page.locator('[data-ask-docked] [data-composer]').boundingBox())!
      const gap = bar.y - bubble.y - bubble.height
      expect(gap, `${id}: over the bar`).toBeGreaterThanOrEqual(8)
      expect(gap, `${id}: over the bar`).toBeLessThanOrEqual(12)
      expect(Math.abs(bubble.x + bubble.width / 2 - bar.x - bar.width / 2), `${id}: in the bar’s middle`).toBeLessThanOrEqual(id.startsWith('ask') && size.width > 768 ? bar.width / 2 : 1)
      if (size.width < 768) for (const corner of ['[data-starmap-help-button]', '[data-zoom-button]']) await expect(page.locator(corner).first()).toBeHidden()
    }
    const startPart = async (stage: string) => {
      await page.locator('[data-starmap-help-button]').click()
      await page.locator(`[data-guide-start="${stage}"]`).click()
    }

    await startPart('ask')
    await overTheBar('ask.field')
    await next(page)
    // No microphone in some browsers: that step is passed.
    await expect(page.locator('[data-guide-bubble="ask.mic"], [data-guide-bubble="ask.add"]')).toBeVisible()
    if ((await page.locator('[data-guide-bubble="ask.mic"]').count()) > 0) {
      await overTheBar('ask.mic')
      await next(page)
    }
    await overTheBar('ask.add')
    await next(page)
    await overTheBar('ask.sources')
    await next(page)
    await expectClear(page, 'talk.ask')
    await expect(page.locator('[data-starmap-help-button]')).toBeVisible()
    await page.locator('[data-guide-yes]').click()
    await overTheBar('classroom.teacher')
    await next(page)
    await overTheBar('classroom.ways')
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-guide-ok]')).toBeVisible()
    await page.locator('[data-guide-ok]').click()
    await expect(page.locator('[data-guide-bubble]')).toHaveCount(0)

    await startPart('advanced')
    await overTheBar('advanced.review')
    await next(page)
    await overTheBar('advanced.mistakes')
  })
}

test('the student’s own taps move the guide on, and Back leads back the same way', async ({ page, backend }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await toTheMap(page, backend)
  await expectClear(page, 'map.tree')
  await next(page)
  await expectClear(page, 'map.next')
  await page.locator('[data-tree-node][data-guide-target]').click()
  await expectClear(page, 'map.card')
  await page.locator('[data-tree-open]').click()
  await expectClear(page, 'map.light')
  const star = (await page.locator('[data-guide-target]').boundingBox())!
  await page.mouse.click(star.x + star.width / 2, star.y + star.height / 2)
  await expectClear(page, 'map.star')
  for (const id of ['map.light', 'map.card', 'map.next', 'map.tree']) {
    await page.locator('[data-guide-back]').click()
    await expectClear(page, id)
  }
  await page.keyboard.press('Escape')
  await expectClear(page, 'talk.later')
})

/**
 * Every frame of the bubble: which step, where its corners are, how much of it is there.
 * It asks for its frames before the app does, so it looks first in each: `at` is this
 * frame's time, and the place is the one the motion painted in the frame before.
 */
const WATCH_BUBBLE = `(() => {
  const frames = (window.bubbleFrames = [])
  const starRings = (window.starRings = [])
  const helpStar = (window.helpStar = [])
  let known = null
  let elements = 0
  const look = (at) => {
    const bubble = document.querySelector('[data-guide-layer] aside')
    if (bubble && getComputedStyle(bubble).visibility !== 'hidden') {
      if (bubble !== known) { known = bubble; elements++ }
      const style = getComputedStyle(bubble)
      const { e: x, f: y } = new DOMMatrix(style.transform)
      const foot = bubble.querySelector('[data-motion-plate="end"]').getBoundingClientRect().bottom
      frames.push({ at, step: bubble.dataset.guideBubble, x, y, foot, opacity: Number(style.opacity), elements })
    }
    const ringed = document.querySelector('a[data-unit][data-guide-target]')
    if (ringed) {
      const box = ringed.getBoundingClientRect()
      starRings.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
    } else if (starRings.length > 0) starRings.push(null)
    const help = document.querySelector('[data-starmap-help-button]')?.getBoundingClientRect()
    if (help && help.height > 0 && helpStar.at(-1) !== help.y) helpStar.push(help.y)
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
})()`
type Frame = { at: number; step: string; x: number; y: number; foot: number; opacity: number; elements: number }

for (const { name, size } of [
  { name: 'wide', size: { width: 1440, height: 900 } },
  { name: 'phone', size: { width: 390, height: 844 } },
]) {
  test(`from step to step the one bubble stays in sight and makes one move, on Back too (${name})`, async ({ page, backend }) => {
    await page.setViewportSize(size)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.addInitScript(WATCH_BUBBLE)
    await toTheMap(page, backend)
    await expectClear(page, 'map.tree')
    for (const [way, id] of [['next', 'map.next'], ['next', 'map.card'], ['next', 'map.light'], ['back', 'map.card'], ['next', 'map.light'], ['next', 'map.star'], ['next', 'map.back'], ['next', 'map.lighthouse']] as const) {
      await page.evaluate('window.bubbleFrames.length = 0')
      await page.locator(`[data-guide-${way}]`).click()
      await expectClear(page, id)
      const frames = (await page.evaluate('window.bubbleFrames')) as Frame[]
      const where = `${id} (${way})`
      expect(new Set(frames.map((f) => f.elements)).size, `${where}: one element`).toBe(1)
      expect(Math.min(...frames.map((f) => f.opacity)), `${where}: never fades`).toBe(1)
      // The edge that moves less: words of another length move one of the two, where it stands.
      const moved = frames.slice(1).map((f, i) => Math.hypot(f.x - frames[i].x, Math.min(Math.abs(f.y - frames[i].y), Math.abs(f.foot - frames[i].foot))))
      moved.forEach((px, i) => {
        // At most what the motion's fastest point over the whole window makes in the time it was given for it. That is
        // the frame before this one (see WATCH_BUBBLE): after a slow frame, the long way comes with the next, short one.
        const time = Math.min(50, Math.max(17, i > 0 ? frames[i].at - frames[i - 1].at : 0))
        expect(px, `${where}: no jump, ${Math.round(time)} ms`).toBeLessThan(9 * time)
      })
      const moves: string[] = []
      let still = 10
      moved.forEach((px, i) => {
        if (px > 0.5 && still >= 6) moves.push(`${Math.round(frames[i].at - frames[0].at)} ms, from ${Math.round(frames[i].x)} ${Math.round(frames[i].y)}`)
        still = px > 0.5 ? 0 : still + 1
      })
      expect(moves.length, `${where}: moves: ${moves.join('; ')}`).toBeLessThanOrEqual(1)
      const [first, last] = [frames[0], frames[frames.length - 1]]
      const straight = Math.hypot(last.x - first.x, Math.min(Math.abs(last.y - first.y), Math.abs(last.foot - first.foot)))
      expect(moved.reduce((sum, px) => sum + px, 0) - straight, `${where}: straight there`).toBeLessThan(24)
    }
    // A star is ringed where it is drawn, or not yet: the ring never stands in the sky while the route makes room.
    const rings = (await page.evaluate('window.starRings')) as ({ x: number; y: number } | null)[]
    expect(rings.filter((ring) => ring !== null).length, 'the star is ringed').toBeGreaterThan(0)
    rings.slice(1).forEach((ring, i) => {
      const before = rings[i]
      if (ring && before) expect(Math.hypot(ring.x - before.x, ring.y - before.y), 'a ringed star stays put').toBeLessThan(3)
    })
    // And home, into the star.
    await page.keyboard.press('Escape')
    await expectClear(page, 'talk.later')
    await page.evaluate('window.bubbleFrames.length = window.helpStar.length = 0')
    await page.locator('[data-guide-ok]').click()
    await expect(page.locator('[data-guide-layer]')).toHaveCount(0)
    const star = (await page.locator('[data-starmap-help-button]').boundingBox())!
    const last = ((await page.evaluate('window.bubbleFrames')) as Frame[]).at(-1)!
    // All the way in, and faded there: not taken off the page on its way. With room for a slow machine's last frame or two (48 ms each).
    expect(last.opacity, 'faded into the star').toBeLessThan(0.25)
    expect(Math.hypot(last.x - star.x, last.y - star.y), 'at the star').toBeLessThan(24)
    // The carousel comes back and turns to where to begin: the star makes room for its card once, and does not hop with each it passes.
    await page.waitForTimeout(1200)
    const heights = (await page.evaluate('window.helpStar')) as number[]
    expect(heights.length, `the star stays put: ${heights.join(', ')}`).toBeLessThanOrEqual(3)
  })
}
