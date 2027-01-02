import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The simple subject map (#900, ADR 0009) on a short phone: Murmi's main
 * button and "See the whole sky" are never under Ask's docked box. Measured
 * against where the box really is, not a number: Ask's own bottom edge may
 * change (#881).
 */

type Region = {
  regionId: string
  subjectId: string
  topics: string[]
  units: string[]
}
const data = readFileSync(new URL('../../src/features/starmap/constellation/constellationSky.data.ts', import.meta.url), 'utf8')
const REGIONS = (JSON.parse(/export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(data)![1]) as Region[]).filter((region) => region.subjectId === 'math')

/** Mathematics on its way: the first `learned` planets learned, the next under way (a star lit, the next one recommended), more to come. */
function underWay(learned = 1) {
  const regions = REGIONS.slice(0, 4 + learned)
  const stars = regions.flatMap((region, r) =>
    region.units.slice(0, 3).map((unitId, order) => {
      const lit = r < learned || (r === learned && order === 0)
      const next = r === learned && order === 1
      return {
        unitId,
        name: `${region.regionId} ${order + 1}`,
        nebulaId: region.topics[0],
        order,
        state: lit ? 'lit' : 'ready',
        progress: lit ? 1 : 0,
        unmetExercises: 0,
        reviewDue: 0,
        recommendation: next
          ? {
              source: 'system',
              reason: 'after_lit',
              relatedUnitId: region.units[0],
            }
          : null,
        x: 0.5,
        y: 0.5,
        skills: [],
        chapter: { lessonCount: 2, lessonsDone: lit ? 2 : 0, nextLesson: null },
        ...(lit ? { litAt: '2026-12-10T10:00:00Z', litAtSource: 'observed' } : {}),
      }
    }),
  )
  const nebulae = [...new Set(regions.map((region) => region.topics[0]))].map((topicId, order) => ({ topicId, name: topicId, order, subjectId: 'math' }))
  const lit = stars.filter((star) => star.state === 'lit').length
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: [
      {
        subjectId: 'math',
        name: 'Mathematics',
        lit,
        total: stars.length,
        enrolled: true,
      },
    ],
    nebulae,
    stars,
    prerequisites: [],
    summary: { lit, total: stars.length, streakDays: 2, score: 0 },
  }
}

type Box = { left: number; top: number; right: number; bottom: number }
type Seen = { name: string; box: Box; hit: boolean }

/** Each of the map's buttons seen on screen, and whether a tap on its middle reaches it. */
const buttons = (page: Page) =>
  page.evaluate<Seen[]>(`(() => {
    const found = []
    const of = (name, element) => {
      if (!element) return
      const r = element.getBoundingClientRect()
      if (r.bottom <= 0 || r.top >= innerHeight) return
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      found.push({ name, box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, hit: Boolean(top && (element === top || element.contains(top))) })
    }
    of('Murmi', document.querySelector('[data-junior-says] [data-murmi-says] a'))
    of('whole sky', document.querySelector('[data-junior-whole]'))
    return found
  })()`)
const askBox = (page: Page) =>
  page.locator('[data-ask-docked] [data-composer]').evaluate((element) => {
    const r = element.getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
  })
const meets = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** What covers the path: the title at the top, and Murmi's words and buttons at the foot (not the empty room round them). */
const covers = (page: Page) =>
  page.evaluate<Box[]>(`[...document.querySelectorAll('[data-starmap-galaxy-link], .junior-subject, [data-junior-dot], [data-junior-says] > *')].map((e) => {
    const r = e.getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
  }).filter((r) => r.bottom > r.top)`)
/** The learned planets and their names, each as drawn. */
const learnedOnes = (page: Page) =>
  page.evaluate<
    { name: string; box: Box }[]
  >(`[...document.querySelectorAll('[data-junior-stop="learned"]')].flatMap((stop) => [['planet', stop.firstElementChild], ['name', stop.querySelector('[data-junior-name]')]].map(([what, e]) => {
    const r = e.getBoundingClientRect()
    return { name: what + ' ' + stop.querySelector('[data-junior-name]').textContent, box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
  }))`)

async function openMap(page: Page, backend: MockBackend, size: { width: number; height: number }, learned: number) {
  const world = new StudentWorld(backend)
  // Stars to review: the reminder shares the row with "See the whole sky".
  world.reviewSummary = {
    dueCount: 3,
    scheduledCount: 5,
    nextDueAt: '2026-09-29T08:00:00Z',
  }
  world.install()
  backend.on('GET', '/practice/knowledge-map', () => ({
    status: 200,
    body: underWay(learned),
  }))
  backend.on('GET', '/students/me/profile', () => ({
    status: 200,
    body: { ...world.profile(), interfaceMode: 'simple' },
  }))
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto('/map/math')
  await expect(page.locator('[data-junior-map]')).toBeVisible()
  await expect(page.locator('[data-junior-says] [data-murmi-says] a')).toBeVisible()
  // The path is laid out again once the names are measured: until it stands still.
  let last = ''
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await buttons(page))
        const still = now === last
        last = now
        return still
      },
      { intervals: [300] },
    )
    .toBe(true)
  if (process.env.SHOT)
    await page.screenshot({
      path: `${process.env.SHOT}/900-junior-map-${process.env.TAG}-${size.width}x${size.height}-${learned}learned.png`,
    })
}

for (const learned of [1, 2])
  for (const size of [
    { width: 375, height: 667 },
    { width: 375, height: 740 },
    { width: 390, height: 844 },
  ]) {
    test(`the simple map at ${size.width} × ${size.height}, ${learned} learned: its buttons are clear of Ask's box, the path clear of them`, async ({ page, backend }) => {
      await openMap(page, backend, size, learned)
      await expect(page.locator('[data-junior-says]'), 'Murmi at the foot of what is seen').toHaveAttribute('data-junior-stuck')
      const ask = await askBox(page)
      const seen = await buttons(page)
      // Murmi's button is the map's main one: it is on screen.
      expect(seen.map((one) => one.name)).toContain('Murmi')
      // And the planet you are on is seen with its name above Murmi, not behind it.
      const name = await page.locator('[data-junior-stop="current"] [data-junior-name]').boundingBox()
      const murmi = await page.locator('[data-junior-says]').boundingBox()
      expect(name!.y, 'the name of the planet you are on is in sight').toBeGreaterThan(0)
      expect(name!.y + name!.height, 'the name of the planet you are on is above Murmi').toBeLessThanOrEqual(murmi!.y)
      // The way back stays whole at the top.
      const back = await page.locator('[data-starmap-galaxy-link]').boundingBox()
      const scroller = await page.locator('[data-junior-page]').boundingBox()
      expect(back!.y, 'the way back is in sight').toBeGreaterThanOrEqual(scroller!.y)
      for (const one of seen) {
        expect(meets(one.box, ask), `${one.name} (${Math.round(one.box.top)}–${Math.round(one.box.bottom)}) under Ask's box from ${Math.round(ask.top)}`).toBe(false)
        expect(one.hit, `${one.name} is what is there`).toBe(true)
      }
      // Nothing learned on the first screen is under the title or Murmi, in part or whole.
      const over = await covers(page)
      for (const one of await learnedOnes(page))
        expect(
          over.some((cover) => meets(one.box, cover)),
          `${one.name} covered`,
        ).toBe(false)
    })
  }

// A phone held sideways: Murmi is taller than what is left, so it stays in the flow under the path, a scroll away.
for (const size of [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
]) {
  test(`the simple map held sideways, ${size.width} × ${size.height}: Murmi does not cover the path`, async ({ page, backend }) => {
    await openMap(page, backend, size, 1)
    const says = page.locator('[data-junior-says]')
    await expect(says).not.toHaveAttribute('data-junior-stuck')
    // The planet you are on is seen, with its name, before anything is scrolled.
    const name = await page.locator('[data-junior-stop="current"] [data-junior-name]').boundingBox()
    const scroller = await page.locator('[data-junior-page]').boundingBox()
    const dock = await askBox(page)
    expect(name!.y + name!.height, 'the name of the planet you are on is above Ask').toBeLessThanOrEqual(dock.top)
    expect(name!.y, 'below the title').toBeGreaterThanOrEqual(scroller!.y)
    // Murmi's button is a scroll away, at the end of the page, and there clear of Ask's box.
    const go = page.locator('[data-junior-says] [data-murmi-says] a')
    await page.locator('[data-junior-page]').evaluate((scroller) => scroller.scrollTo(0, scroller.scrollHeight))
    const ask = await askBox(page)
    const at = (await go.boundingBox())!
    expect(meets({ left: at.x, top: at.y, right: at.x + at.width, bottom: at.y + at.height }, ask), "Murmi's button under Ask's box").toBe(false)
  })
}
