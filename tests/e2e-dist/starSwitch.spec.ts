import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * From one star to another in the same constellation, with the card open: the
 * ring round the chosen star goes along the line to the new one, and the card
 * stays and says something else. The page's animation clock is held and moved
 * by hand.
 */

const [A, B] = ['/map/math/fractions/reducing', '/map/math/fractions/adding']
const [NAME_A, NAME_B] = ['Reducing fractions', 'Adding fractions']

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
/** As a tap on the other star does, by its address. */
const goTo = (page: Page, path: string) => page.evaluate(`history.pushState(null, '', '${path}'); dispatchEvent(new PopStateEvent('popstate', { state: null }))`)

/** What is on the sky now, kept under a name in the page. */
const keep = (page: Page, name: string) => page.evaluate(`(() => {
  const canvas = document.querySelector('[data-starmap-stage] canvas') ?? document.querySelector('main canvas')
  const { width, height } = canvas
  ;(window.__kept ??= {})['${name}'] = { width, data: canvas.getContext('2d').getImageData(0, 0, width, height).data }
})()`)
/** What is in the picture \`name\` and in neither of the other two: how many pixels, and where their middle is across. */
const only = (page: Page, name: string, others: [string, string]) => page.evaluate<{ count: number; x: number }>(`(() => {
  const [now, ...rest] = ${JSON.stringify([name, ...others])}.map((each) => window.__kept[each])
  const off = (other, i) => Math.abs(now.data[i] - other.data[i]) + Math.abs(now.data[i + 1] - other.data[i + 1]) > 120
  let count = 0, sum = 0
  for (let i = 0; i < now.data.length; i += 4) if (rest.every((other) => off(other, i))) { count += 1; sum += (i / 4) % now.width }
  return { count, x: count ? sum / count : 0 }
})()`)

for (const [name, size, card] of [
  ['wide', { width: 1440, height: 900 }, '[data-star-card]'],
  ['on a phone', { width: 390, height: 844 }, '[data-star-sheet]'],
] as const) {
  test(`another star, ${name}: the ring goes there, the card stays`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.secondStar = true
    world.install()
    await page.addInitScript({ content: HOLDABLE_CLOCK })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto(A)
    // The page has its one h1, and the card's title is an h2 under it (#994): this star's
    // constellation is off the region table, where the map's own heading is folded away or not drawn.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.locator(card).getByRole('heading', { level: 2, name: NAME_A })).toBeVisible()
    await page.waitForTimeout(800)
    await page.locator(card).evaluate((element) => element.setAttribute('data-the-same', ''))
    const outer = (await page.locator(card).boundingBox())!

    await hold(page)
    await step(page, 900)
    await keep(page, 'before')
    await goTo(page, B)
    // Before a single frame: the new star's card, whole, and nothing of the old one within reach.
    await expect(page.locator(`${card} #starmap-star-title`).filter({ visible: true })).toHaveText(NAME_B)
    await expect(page.locator(`${card}[data-the-same]`)).toHaveCount(1)
    await expect(page.locator(`${card} [data-star-primary]`).first()).toBeEnabled()
    await expect(page.locator(`${card} [data-motion-swap="out"]`)).toHaveAttribute('inert', '')

    await step(page, 80)
    await keep(page, 'early')
    await step(page, 60)
    await keep(page, 'later')
    await step(page, 1200)
    await keep(page, 'after')
    const early = await only(page, 'early', ['before', 'after'])
    const later = await only(page, 'later', ['before', 'after'])
    expect(early.count).toBeGreaterThan(40)
    expect(later.count).toBeGreaterThan(20)
    expect(Math.abs(later.x - early.x)).toBeGreaterThan(5)

    // Settled: one content, no ground of its own, nothing painted on it, and still where it was.
    await expect(page.locator(`${card} [data-motion-swap]`)).toHaveCount(1)
    await expect(page.locator('[data-motion-ground]')).toHaveCount(0)
    const now = (await page.locator(card).boundingBox())!
    expect([now.x, now.width]).toEqual([outer.x, outer.width])

    // Back and forth in a hurry: the last one is the one there is.
    for (const to of [A, B, A, B, A]) {
      await goTo(page, to)
      await step(page, 30)
      expect(await page.locator(`${card} [data-motion-swap]`).count()).toBeLessThanOrEqual(3)
    }
    await expect(page.locator(`${card} #starmap-star-title`).filter({ visible: true })).toHaveText(NAME_A)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await step(page, 1200)
    await expect(page.locator(`${card} [data-motion-swap]`)).toHaveCount(1)
    await keep(page, 'again')
    expect((await only(page, 'again', ['before', 'before'])).count).toBeLessThan(40)
  })
}
