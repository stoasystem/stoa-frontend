import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The words beside the sky -- the constellation's heading, the pager's names,
 * the star card and what it takes the place of -- changed for others: something
 * in between is on screen, the end is exact, and a change on the way leaves one
 * of each. The page's animation clock is held and moved by hand.
 */

const HERE = '/map/physics/physics-forces'
const THERE = '/map/physics/physics-motion-energy'
const STAR = `${HERE}/circles`
const NEXT_STAR = `${HERE}/similarity`

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
const goTo = (page: Page, path: string) => page.evaluate(`history.pushState(null, '', '${path}'); dispatchEvent(new PopStateEvent('popstate', { state: null }))`)

type Drawn = { x: number; y: number; opacity: number } | null
/** Where something is drawn, and how much of it is seen, or null when it is not on the page. */
const drawn = (page: Page, selector: string) =>
  page.evaluate<Drawn>(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return null
    const { x, y, width } = element.getBoundingClientRect()
    let opacity = width > 0 ? 1 : 0
    for (let one = element; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity)
    return { x, y, opacity }
  })()`)

const IN = '[data-motion-swap="in"] [data-region-heading]'
const OUT = '[data-motion-swap="out"] [data-region-heading]'
const PLANET = '[data-starmap-top-tools]:not([data-motion-copy]) [data-planet-toggle]'
const TOOLS = '[data-starmap-top-tools]'
const CARD = '[data-star-card]:not([data-motion-copy])'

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

for (const [name, size] of [
  ['wide', { width: 1440, height: 900 }],
  ['on a phone', { width: 390, height: 844 }],
] as const) {
  test(`another constellation, ${name}: the heading and the pager go the way the picture goes`, async ({ page, backend }) => {
    await open(page, backend, size, HERE)
    const home = (await drawn(page, IN))!
    const planet = await drawn(page, PLANET)
    await hold(page)
    await page.locator('[data-constellation-step="next"]').click()
    await step(page, 20)
    const [old, fresh] = [(await drawn(page, OUT))!, (await drawn(page, IN))!]
    expect(old.x).toBeLessThan(home.x)
    expect(old.opacity).toBeGreaterThan(0)
    expect(old.opacity).toBeLessThan(1)
    expect(Math.min(old.opacity, fresh.opacity)).toBeLessThan(0.3)
    await step(page, 80)
    const midway = (await drawn(page, IN))!
    const beside = await drawn(page, PLANET)
    await step(page, 1200)
    const there = (await drawn(page, IN))!
    expect(midway.x).toBeGreaterThan(there.x)
    expect(there.opacity).toBe(1)
    await expect(page.locator('[data-region-heading]')).toHaveCount(1)
    if (planet && beside) {
      // The planet beside it was on its way, not there at once.
      const end = (await drawn(page, PLANET))!
      expect(Math.abs(end.x - planet.x)).toBeGreaterThan(4)
      expect((beside.x - planet.x) / (end.x - planet.x)).toBeGreaterThan(0)
      expect((beside.x - planet.x) / (end.x - planet.x)).toBeLessThan(1)
    }

    // Back and forth in a hurry: one heading, the last one's, where a page opened there has it.
    for (const to of [HERE, THERE, HERE, THERE, HERE]) {
      await goTo(page, to)
      await step(page, 40)
      expect(await page.locator('[data-region-heading]').count()).toBeLessThanOrEqual(3)
    }
    await step(page, 1200)
    await expect(page.locator('[data-region-heading]')).toHaveCount(1)
    expect(await drawn(page, IN)).toEqual(home)
    if (planet) expect(await drawn(page, PLANET)).toEqual(planet)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Circles/)
  })
}

test('the star card, wide: it takes the place of the stack, and gives it back', async ({ page, backend }) => {
  await open(page, backend, { width: 1440, height: 900 }, STAR)
  // Opened by its address, it stood there; where it stands is where it has to end.
  const rest = (await page.locator(CARD).boundingBox())!
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1200)
  const stack = (await drawn(page, IN))!

  await hold(page)
  await goTo(page, STAR)
  await expect(page.locator(CARD)).toHaveCount(1)
  // Everyone has the card at once, the stack is out of reach.
  await expect(page.locator(`${CARD} [data-star-primary]`)).toBeEnabled()
  await expect(page.locator(`${TOOLS}:not([data-motion-copy])`)).toBeHidden()
  await step(page, 40)
  // The constellation's name is at the left, over its ground, and stays: only the tools make way (#859).
  await expect(page.locator('[data-motion-copy] [data-starmap-tools-row]')).toHaveCount(1)
  await expect(page.locator('[data-motion-copy] [data-region-heading]')).toHaveCount(0)
  await step(page, 60)
  await expect(page.locator(CARD)).toHaveCSS('clip-path', /inset/)
  // It is measured where it will be, from the first.
  expect(await page.locator(CARD).boundingBox()).toEqual(rest)

  // Another star before it is there: the same card goes on opening, and says the other.
  await goTo(page, NEXT_STAR)
  await step(page, 40)
  await expect(page.locator(`${CARD} [data-motion-swap="in"] h1`)).toHaveText('Similarity')
  await step(page, 1200)
  await expect(page.locator(CARD)).toHaveCSS('clip-path', 'none')
  await expect(page.locator(`${CARD} [data-motion-swap]`)).toHaveCount(1)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)

  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(new RegExp(`${HERE}$`))
  await expect(page.locator(CARD)).toHaveCount(0)
  await step(page, 60)
  await expect(page.locator('[data-motion-copy][data-star-card]')).toHaveCount(1)
  // Closed, opened, closed on the way: never more than one of each.
  for (const to of [STAR, HERE, STAR, HERE]) {
    await goTo(page, to)
    await step(page, 50)
    expect(await page.locator('[data-motion-copy]').count()).toBeLessThanOrEqual(1)
  }
  await step(page, 1200)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  await expect(page.locator('[data-starmap-crumb-nebula]')).toHaveCount(0)
  expect(await drawn(page, IN)).toEqual(stack)
})

test('reduced motion: a short fade, and nothing travels', async ({ page, backend }) => {
  await open(page, backend, { width: 1440, height: 900 }, HERE, 'reduce')
  const home = (await drawn(page, IN))!
  await hold(page)
  await page.locator('[data-constellation-step="next"]').click()
  await step(page, 60)
  const planet = await drawn(page, PLANET)
  const fresh = (await drawn(page, IN))!
  expect((await drawn(page, OUT))!.x).toBe(home.x)
  await step(page, 400)
  expect(await drawn(page, PLANET)).toEqual(planet)
  expect(await drawn(page, IN)).toEqual({ ...fresh, opacity: 1 })
  await expect(page.locator('[data-region-heading]')).toHaveCount(1)
  await goTo(page, STAR)
  await step(page, 60)
  await expect(page.locator(CARD)).toHaveCSS('clip-path', 'none')
  await step(page, 400)
  expect(Number(await page.locator(CARD).evaluate((card) => getComputedStyle(card).opacity))).toBe(1)
})
