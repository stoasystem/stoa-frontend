import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * On a phone Murmi's bubble on the galaxy stands at the foot of the home, its
 * head out over the top edge. While it is there no planet, name or count is
 * under either, in any language; once it is gone the planets are back where
 * they are without it.
 */
const NAMES = {
  de: { math: 'Mathematik', physics: 'Physik', german: 'Deutsch', english: 'Englisch' },
  en: { math: 'Mathematics', physics: 'Physics', german: 'German', english: 'English' },
  fr: { math: 'Mathématiques', physics: 'Physique', german: 'Allemand', english: 'Anglais' },
  it: { math: 'Matematica', physics: 'Fisica', german: 'Tedesco', english: 'Inglese' },
} as const
type Language = keyof typeof NAMES

const SCREENS = [
  { width: 375, height: 812 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]

/** A new student's sky: nothing lit in any of the first `count` subjects. */
function skyOf(language: Language, count: number) {
  const subjects = Object.entries(NAMES[language]).slice(0, count)
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: subjects.map(([subjectId, name]) => ({ subjectId, name, lit: 0, total: 313, enrolled: true })),
    nebulae: subjects.map(([subjectId], order) => ({ topicId: `${subjectId}-topic`, name: `${subjectId} topic`, order, subjectId })),
    stars: subjects.map(([subjectId], order) => ({
      unitId: `${subjectId}-star`,
      name: `${subjectId} star`,
      nebulaId: `${subjectId}-topic`,
      order,
      state: 'ready',
      progress: 0,
      unmetExercises: 2,
      reviewDue: 0,
      recommendation: { source: 'system' },
      x: 0.5,
      y: 0.5,
      skills: [],
      chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
    })),
    prerequisites: [],
    summary: { lit: 0, total: 313 * count, streakDays: 0, score: 0 },
  }
}

type Box = { what: string; left: number; top: number; right: number; bottom: number }

/** What may not be covered, what covers, and how far the page scrolls. */
const look = (page: Page) =>
  page.evaluate(() => {
    const box = (what: string, element: Element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect()
      return { what, left, top, right, bottom }
    }
    const planets = Array.from(document.querySelectorAll<HTMLElement>('[data-solar-planet]'))
    const scroller = document.querySelector('[data-solar-scroll]')!
    const figure = document.querySelector('.solar-reveal-bubble .murmi-stands')
    const ground = document.querySelector('.solar-reveal-bubble [data-motion-plate="top"]')
    const ask = document.querySelector('[data-ask-docked] [data-composer]')!
    return {
      bodies: planets.map((planet) => box(`${planet.dataset.solarPlanet} planet`, planet.querySelector('.solar-planet-glyph')!)),
      words: planets.flatMap((planet) => [
        box(`${planet.dataset.solarPlanet} name`, planet.querySelector('.solar-name')!),
        box(`${planet.dataset.solarPlanet} count`, planet.querySelector('.solar-caption')!),
      ]),
      sun: box('sun', document.querySelector('[data-solar-sun]')!),
      figure: figure && box('Murmi', figure),
      ground: ground && box('bubble', ground.parentElement!),
      ask: box('Ask', ask),
      header: document.querySelector('header')?.getBoundingClientRect().bottom ?? 0,
      scrolls: scroller.scrollHeight - scroller.clientHeight,
    }
  })

const meets = (a: Box, b: Box) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5

const placesOf = async (page: Page) => {
  const { bodies, words } = await look(page)
  return [...bodies, ...words].map(({ what, left, top, right }) => `${what} ${Math.round(left)} ${Math.round(top)} ${Math.round(right)}`)
}

const settled = async (page: Page, count: number) => {
  await expect(page.locator('[data-solar-home="phone"] [data-solar-planet]')).toHaveCount(count)
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

const CASES: [Language, number][] = [['de', 4], ['en', 4], ['fr', 4], ['it', 4], ['de', 3], ['en', 3], ['fr', 3], ['it', 3], ['de', 2], ['de', 1]]

for (const [language, count] of CASES) {
  test(`${language}, ${count} subjects: Murmi and its bubble cover no planet, name or count on a phone, and the planets go back`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.newcomer = true
    world.locale = language
    world.install()
    backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: skyOf(language, count) }))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(SCREENS[0])
    await signInAsStudent(page)
    await expect(page.locator('[data-galaxy-reveal] [data-shown]')).toBeVisible()
    await expect(page.locator('.solar-reveal-bubble[data-motion-travelling]')).toHaveCount(0)
    for (const screen of SCREENS) {
      const at = `${screen.width}x${screen.height}`
      await page.setViewportSize(screen)
      await settled(page, count)
      const seen = await look(page)
      await page.screenshot({ path: test.info().outputPath(`${at}.png`) })
      const things = [...seen.bodies, ...seen.words]
      for (const one of things) {
        expect(meets(one, seen.figure!), `${at}: Murmi over ${one.what}`).toBe(false)
        expect(meets(one, seen.ground!), `${at}: the bubble over ${one.what}`).toBe(false)
        expect(meets(one, seen.sun), `${at}: the sun over ${one.what}`).toBe(false)
        expect(one.left, `${at}: ${one.what} left`).toBeGreaterThanOrEqual(0)
        expect(one.right, `${at}: ${one.what} right`).toBeLessThanOrEqual(screen.width)
      }
      for (const [index, one] of things.entries()) {
        for (const other of things.slice(index + 1)) expect(meets(one, other), `${at}: ${one.what} against ${other.what}`).toBe(false)
      }
      expect(seen.ground!.bottom, `${at}: the bubble over Ask`).toBeLessThanOrEqual(seen.ask.top)
      expect(seen.figure!.top, `${at}: Murmi under the header`).toBeGreaterThanOrEqual(seen.header)
      expect(seen.scrolls, `${at}: nothing is only reached by scrolling`).toBeLessThanOrEqual(1)
    }

    await page.locator('.solar-reveal-bubble button').last().click()
    await expect(page.locator('[data-galaxy-reveal]')).toHaveCount(0)
    await settled(page, count)
    const back = await placesOf(page)
    await page.goto('/')
    await settled(page, count)
    await expect(page.locator('[data-galaxy-reveal]')).toHaveCount(0)
    expect(back, 'back where they are without it').toEqual(await placesOf(page))
  })
}

test('the planets slide back once the bubble is gone, and are then laid out at once again', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.install()
  backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: skyOf('en', 3) }))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 375, height: 667 })
  await signInAsStudent(page)
  await expect(page.locator('[data-galaxy-reveal] [data-shown]')).toBeVisible()
  const last = page.locator('.solar-body').nth(2)
  const from = (await last.evaluate((body) => body.getBoundingClientRect().top)) as number
  // Every place the last planet is drawn at, and its size.
  await last.evaluate((body) => {
    const drawn: number[][] = []
    Object.assign(window, { __drawn: drawn })
    const glyph = body.querySelector('.solar-planet-glyph')!
    const frame = () => {
      drawn.push([new DOMMatrix(getComputedStyle(body).transform).f, glyph.getBoundingClientRect().height])
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await page.locator('.solar-reveal-bubble button').last().click()
  await expect(page.locator('[data-solar-settling]')).toHaveCount(1)
  await expect(page.locator('[data-solar-settling]')).toHaveCount(0)
  const drawn = await page.evaluate(() => (window as unknown as { __drawn: number[][] }).__drawn)
  const [start, end] = [drawn[0], drawn[drawn.length - 1]]
  expect(end[0] - start[0], `from ${from}`).toBeGreaterThan(20)
  for (const part of [0, 1]) {
    const low = Math.min(start[part], end[part])
    const high = Math.max(start[part], end[part])
    expect(new Set(drawn.map((one) => Math.round(one[part]))).size, 'in steps, not one jump').toBeGreaterThan(3)
    for (const one of drawn) {
      expect(one[part]).toBeGreaterThanOrEqual(low - 0.5)
      expect(one[part]).toBeLessThanOrEqual(high + 0.5)
    }
  }
})
