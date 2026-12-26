import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * From one constellation to the next, on the ground: the planet stays, and
 * what stands on it goes by along the horizon. The page's animation clock is
 * held and moved by hand.
 */

const HERE = '/map/physics/physics-forces'
const THERE = '/map/physics/physics-motion-energy'
const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 664 }

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
const goTo = (page: Page, path: string) => page.evaluate(`history.pushState(null, '', '${path}'); dispatchEvent(new PopStateEvent('popstate', { state: null }))`)
/** Each set of places on the page: whether it is the one that leaves, how much of it is seen, and where its first is drawn. */
const sets = (page: Page) =>
  page.evaluate<{ out: boolean; opacity: number; x: number; y: number }[]>(`[...document.querySelectorAll('.planet-surface__places')].map((list) => {
    let opacity = 1
    for (let one = list; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity)
    const { x, y } = list.querySelector('.planet-surface__place').getBoundingClientRect()
    return { out: list.closest('[data-motion-swap="out"]') !== null, opacity, x, y }
  })`)
const now = async (page: Page) => (await sets(page)).find((one) => !one.out)!
const gone = async (page: Page) => (await sets(page)).find((one) => one.out)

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
  await expect(page.locator('.planet-surface__place').first()).toBeVisible()
  // Opened by its address, it is there: nothing of it on its way.
  await expect(page.locator('[data-motion-swap="out"] .planet-surface__places')).toHaveCount(0)
  await page.waitForTimeout(1200)
}

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`on and back, ${name}: the planet stays, the places go by the way the reader goes, never two sets to be read`, async ({ page, backend }) => {
    await open(page, backend, size, HERE)
    const home = await now(page)
    await hold(page)
    for (const [path, way] of [[THERE, 1], [HERE, -1]] as const) {
      const before = await now(page)
      await goTo(page, path)
      await expect(page.locator('.planet-surface__places')).toHaveCount(2)
      await step(page, 40)
      // Against the way one goes, from where it was.
      expect(Math.sign((await gone(page))!.x - before.x)).toBe(-way)
      const coming = await now(page)
      for (let t = 0; t < 280; t += 20) {
        await step(page, 20)
        const seen = (await sets(page)).map((one) => one.opacity).sort((a, b) => b - a)
        if (seen.length > 1) expect(seen[1]).toBeLessThan(0.15)
        // The sea and the sky under it all hold still.
        for (const still of await page.locator('[data-motion-swap] .planet-surface__ground').first().evaluateAll((all) => all.map((one) => (one.parentElement as HTMLElement).style.transform))) expect(still).toBe('')
      }
      expect((await now(page)).opacity).toBeGreaterThan(0.85)
      await step(page, 1000)
      await expect(page.locator('[data-motion-swap="out"]')).toHaveCount(0)
      const there = await now(page)
      expect(there.opacity).toBe(1)
      expect(Math.sign(coming.x - there.x)).toBe(way)
    }
    expect(await now(page)).toEqual(home)
  })
}

test('a place of the new ground can be pressed from the first, and its card goes by where it will be', async ({ page, backend }) => {
  await open(page, backend, WIDE, HERE)
  await hold(page)
  await goTo(page, THERE)
  await expect(page.locator('.planet-surface__places')).toHaveCount(2)
  await step(page, 32)
  const place = page.locator('[data-motion-swap="in"] .planet-surface__place').first()
  const unit = await place.getAttribute('data-unit')
  const { x, y, width, height } = (await place.boundingBox())!
  await page.mouse.click(x + width / 2, y + height / 2)
  await expect(page).toHaveURL(new RegExp(`${unit}$`))
  await expect(page.locator('[data-star-card]')).toHaveCount(1)
  await step(page, 1200)
  await expect(page.locator(`[data-unit="${unit}"][aria-pressed="true"]`)).toHaveCount(1)
})

test('left scrolled down on a phone: it goes from where it was seen, and the new one starts where it would', async ({ page, backend }) => {
  await open(page, backend, PHONE, THERE)
  const fresh = await now(page)
  await goTo(page, HERE)
  await page.waitForTimeout(1200)
  const down = await page.locator('.planet-surface__scroll').evaluate((one) => {
    one.scrollTop = 120
    return one.scrollTop
  })
  expect(down).toBeGreaterThan(40)
  const before = await now(page)
  await hold(page)
  await goTo(page, THERE)
  await expect(page.locator('.planet-surface__places')).toHaveCount(2)
  await step(page, 16)
  expect(Math.abs((await gone(page))!.y - before.y)).toBeLessThan(6)
  await step(page, 1200)
  expect(await now(page)).toEqual(fresh)
})

for (const gap of [80, 120, 200]) {
  test(`turned every ${gap} ms: always a ground with its places, and no more than one that leaves`, async ({ page, backend }) => {
    await open(page, backend, WIDE, HERE)
    await hold(page)
    for (let n = 1; n <= 8; n += 1) {
      await goTo(page, n % 2 === 1 ? THERE : HERE)
      for (let t = 0; t < gap; t += 20) {
        await step(page, 20)
        const all = await sets(page)
        expect(all.length).toBeLessThanOrEqual(2)
        if (all.length > 1) expect(Math.min(...all.map((one) => one.opacity))).toBeLessThan(0.15)
        if (n > 4) expect(Math.max(...all.map((one) => one.opacity))).toBeGreaterThan(0.6)
      }
    }
    await step(page, 1200)
    await expect(page.locator('.planet-surface__places')).toHaveCount(1)
    await expect(page.locator('[data-region-surface]')).toHaveAttribute('data-region-surface', 'physics-forces')
  })
}

test('reduced motion: a short fade, in place', async ({ page, backend }) => {
  await open(page, backend, WIDE, HERE, 'reduce')
  await hold(page)
  await goTo(page, THERE)
  await expect(page.locator('[data-motion-swap="in"] .planet-surface__places')).toHaveCount(1)
  for (let t = 0; t < 400; t += 20) {
    await step(page, 20)
    expect(await page.locator('[data-region-surface] [data-motion-swap]').evaluateAll((all) => all.map((one) => (one as HTMLElement).style.transform).filter(Boolean))).toEqual([])
  }
  await expect(page.locator('.planet-surface__places')).toHaveCount(1)
  expect((await now(page)).opacity).toBe(1)
})

test('the list under the name of a constellation opens inside the page', async ({ page, backend }) => {
  await open(page, backend, WIDE, HERE)
  await page.locator('[data-starmap-index-button]').first().click()
  const list = await page.locator('[data-starmap-index-panel]').first().boundingBox()
  expect(list!.x).toBeGreaterThanOrEqual(0)
  expect(list!.x + list!.width).toBeLessThanOrEqual(WIDE.width)
})
