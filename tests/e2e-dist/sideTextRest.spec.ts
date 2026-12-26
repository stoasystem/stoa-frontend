import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * What stands round the sky, where `sideText.spec.ts` leaves off: the pager and
 * the help star with a star's card, the way from the whole map into a
 * constellation and out, and turning faster than a name can come. The page's
 * animation clock is held and moved by hand.
 */

const WHOLE = '/map/physics'
const HERE = '/map/physics/physics-forces'
const THERE = '/map/physics/physics-motion-energy'
const STAR = `${HERE}/circles`
const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
const goTo = (page: Page, path: string) => page.evaluate(`history.pushState(null, '', '${path}'); dispatchEvent(new PopStateEvent('popstate', { state: null }))`)

/** How much of each is seen, where it is drawn, for everything on the page that answers to `selector`. */
const drawn = (page: Page, selector: string) =>
  page.evaluate<{ x: number; y: number; opacity: number; copy: boolean }[]>(`[...document.querySelectorAll(${JSON.stringify(selector)})].flatMap((element) => {
    const { x, y, width } = element.getBoundingClientRect()
    if (width === 0) return []
    let opacity = 1
    for (let one = element; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity)
    return [{ x, y, opacity, copy: element.closest('[inert]') !== null }]
  })`)

const NAV = '[data-constellation-dots]'
const HELP = '[data-starmap-help-button]'
const HEADING = '[data-region-heading]'
const TOOLS = '[data-subject-fold]'
const GROUND = '[data-region-surface]'

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], size: { width: number; height: number }, path: string, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  const world = new StudentWorld(backend)
  // Not mathematics: there the ground is the planet's map (#859).
  world.subject = 'physics'
  world.neighbours = true
  world.install()
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await page.waitForTimeout(1500)
}

test('a star opened and closed, wide: the help star goes and comes back with the stack; name and pager stay on the ground', async ({ page, backend }) => {
  await open(page, backend, WIDE, HERE)
  const home = Object.fromEntries(await Promise.all([NAV, HELP, HEADING].map(async (each) => [each, await drawn(page, each)])))
  expect(home[HEADING]).toHaveLength(1)
  await hold(page)
  await goTo(page, STAR)
  await expect(page.locator('[data-star-card]')).toHaveCount(1)
  await step(page, 30)
  // Both on their way, as far as one another, and out of reach.
  const going = await Promise.all([HELP, TOOLS].map((each) => drawn(page, each)))
  for (const [one] of going) {
    expect(one.copy).toBe(true)
    expect(one.opacity).toBeGreaterThan(0)
    expect(one.opacity).toBeLessThan(1)
    expect(one.opacity).toBeCloseTo(going[0][0].opacity, 1)
  }
  await expect(page.locator('[data-starmap-help-corner]')).toHaveCount(0)
  await step(page, 400)
  expect(await drawn(page, HELP)).toEqual([])
  // On the ground the card takes the place of neither (#859).
  for (const each of [NAV, HEADING]) expect(await drawn(page, each)).toEqual(home[each])

  await page.keyboard.press('Escape')
  await expect(page.locator('[data-starmap-help-corner]')).toHaveCount(1)
  await step(page, 160)
  const back = await Promise.all([HELP, TOOLS].map((each) => drawn(page, each)))
  for (const [one] of back) {
    expect(one.copy).toBe(false)
    expect(one.opacity).toBeLessThan(1)
    expect(one.opacity).toBeCloseTo(back[0][0].opacity, 1)
  }
  // Opened and closed on the way: one of each at the most, and the end exact.
  for (const to of [STAR, HERE, STAR, HERE]) {
    await goTo(page, to)
    await step(page, 50)
    for (const each of [NAV, HELP]) expect((await drawn(page, each)).length).toBeLessThanOrEqual(1)
  }
  await step(page, 1200)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  for (const each of [NAV, HELP, HEADING]) expect(await drawn(page, each)).toEqual(home[each])
})

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`from the whole map into a constellation and out, ${name}: nothing at the sides cuts, nothing goes sideways`, async ({ page, backend }) => {
    await open(page, backend, size, WHOLE)
    const tree = await drawn(page, '[data-constellation-tree]')
    const zoom = await drawn(page, '[data-starmap-zoom]')
    expect(tree).toHaveLength(1)
    // Known from the first, it has no entrance.
    expect(tree[0].opacity).toBe(1)
    await hold(page)
    await goTo(page, HERE)
    await expect(page.locator(HEADING)).toHaveCount(1)
    await expect(page.locator('[data-starmap-map-link]')).toHaveCount(1)
    await step(page, 20)
    const old = (await drawn(page, '[data-constellation-tree]'))[0]
    expect(old.copy).toBe(true)
    expect(old.opacity).toBeGreaterThan(0)
    expect(old.opacity).toBeLessThan(1)
    const start = (await drawn(page, HEADING))[0]
    await step(page, 80)
    const [midway] = await drawn(page, HEADING)
    const [link] = await drawn(page, '[data-starmap-map-link]')
    for (const one of [midway, link]) {
      expect(one.opacity).toBeGreaterThan(0)
      expect(one.opacity).toBeLessThan(1)
    }
    expect(midway.x).toBe(start.x)
    await step(page, 1500)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
    expect((await drawn(page, HEADING))[0]).toEqual({ ...start, opacity: 1 })
    expect((await drawn(page, NAV))[0].opacity).toBe(1)

    // Out, by the way back: the camera goes, and with the whole map in sight its own things come.
    await page.locator('[data-starmap-map-link]').click()
    for (let i = 0; i < 100 && (await page.locator('[data-constellation-tree]').count()) === 0; i += 1) await step(page, 20)
    await step(page, 100)
    const [coming] = await drawn(page, '[data-constellation-tree]')
    expect(coming.copy).toBe(false)
    expect(coming.opacity).toBeGreaterThan(0)
    expect(coming.opacity).toBeLessThan(1)
    await step(page, 2000)
    await expect(page.locator('[data-motion-copy], [data-region-heading], [data-starmap-map-link]')).toHaveCount(0)
    expect(await drawn(page, '[data-constellation-tree]')).toEqual(tree)
    expect(await drawn(page, '[data-starmap-zoom]')).toEqual(zoom)

    // In, out and in before any of it is done: one of each is left.
    for (const to of [HERE, WHOLE, HERE]) {
      await goTo(page, to)
      await step(page, 60)
    }
    await step(page, 2000)
    await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
    for (const each of [HEADING, NAV, HELP, '[data-starmap-map-link]']) await expect(page.locator(each)).toHaveCount(1)
  })
}

test('left on the way down: what fades is the landing as far as it had come, and none of it stays', async ({ page, backend }) => {
  await open(page, backend, WIDE, WHOLE)
  const tree = await drawn(page, '[data-constellation-tree]')
  await hold(page)
  await goTo(page, HERE)
  await expect(page.locator('[data-landing]')).toHaveCount(1)
  await step(page, 500)
  // The landing is the browser's own, not on the held clock.
  await page.evaluate("document.getAnimations().filter((one) => one.id === 'landing').forEach((one) => { one.pause(); one.currentTime = 1000 })")
  const globe = () => page.evaluate<{ width: number; copy: boolean }[]>(`[...document.querySelectorAll('[data-landing-part="globe"]')].map((one) => ({ width: Math.round(one.getBoundingClientRect().width), copy: one.closest('[data-motion-copy]') !== null }))`)
  const [flying] = await globe()
  expect(flying.copy).toBe(false)
  await goTo(page, WHOLE)
  await expect(page.locator(`[data-motion-copy] ${GROUND}`)).toHaveCount(1)
  expect(await globe()).toEqual([{ width: flying.width, copy: true }])
  await step(page, 30)
  const [going] = await drawn(page, GROUND)
  expect(going.opacity).toBeGreaterThan(0)
  expect(going.opacity).toBeLessThan(1)
  await step(page, 1500)
  await expect(page.locator(`[data-motion-copy], [data-landing], ${GROUND}`)).toHaveCount(0)
  expect(await drawn(page, '[data-constellation-tree]')).toEqual(tree)
})

for (const gap of [80, 120, 200]) {
  test(`turned every ${gap} ms: a name can be read all the while, and never two`, async ({ page, backend }) => {
    await open(page, backend, WIDE, HERE)
    await hold(page)
    for (let n = 1; n <= 8; n += 1) {
      await goTo(page, n % 2 === 1 ? THERE : HERE)
      for (let t = 0; t < gap; t += 20) {
        await step(page, 20)
        const seen = (await drawn(page, HEADING)).map((one) => one.opacity).sort((a, b) => b - a)
        expect(seen.length).toBeLessThanOrEqual(2)
        if (seen.length > 1) expect(seen[1]).toBeLessThan(0.4)
        // The first change is one like any other; from the fourth on it stays.
        if (n > 3) expect(seen[0]).toBeGreaterThan(0.6)
      }
    }
    await step(page, 1200)
    await expect(page.locator(HEADING)).toHaveCount(1)
    expect((await drawn(page, HEADING))[0].opacity).toBe(1)
    await expect(page.locator(HEADING)).toHaveAttribute('data-region-heading', 'physics-forces')
  })
}

test('reduced motion: a short fade for all of it, in place', async ({ page, backend }) => {
  await open(page, backend, WIDE, WHOLE, 'reduce')
  await hold(page)
  await goTo(page, HERE)
  await step(page, 60)
  const [fresh] = await drawn(page, HEADING)
  await step(page, 500)
  expect(await drawn(page, HEADING)).toEqual([{ ...fresh, opacity: 1 }])
  await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
  await goTo(page, STAR)
  await step(page, 500)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  expect(await drawn(page, HELP)).toEqual([])
})
