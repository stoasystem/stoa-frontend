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
 * sheet, Ask's bar, the help star and the map's corner buttons.
 */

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
      els.filter((el) => !el.closest('[hidden], [inert]')).map((el) => el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }),
    )
    if (others.some((o) => o.width > 0 && o.height > 0 && o.x < box.x + box.width && o.x + o.width > box.x && o.y < box.y + box.height && o.y + o.height > box.y)) over.push(name)
  }
  expect(over, `${id}: what the bubble covers`).toEqual([])
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${id}: on the screen`).toBe(true)
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(1)
  await expect(page.locator('[data-cluster-landing], [data-cluster-hint], [data-context-tip], [data-start-here]')).toHaveCount(0)
}

const next = (page: Page) => page.locator('[data-guide-next]').click()

async function toTheMap(page: Page, backend: MockBackend, locale: 'en' | 'de' = 'en') {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.locale = locale
  world.install()
  serveNewSky(backend)
  await signInAsStudent(page, { guide: 'fresh' })
  await page.locator('[data-solar-planet="math"]').click()
  await expect(page).toHaveURL('/map/math')
}

for (const { name, size, locale } of [
  { name: 'wide', size: { width: 1440, height: 900 }, locale: 'en' },
  { name: 'phone', size: { width: 390, height: 844 }, locale: 'en' },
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
