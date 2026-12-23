import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { guideAlreadySeen } from './support/guide'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A star's card on a phone, dragged (`src/motion`, role `sheet`), in a real
 * browser with real layout: up and down between its two heights, a little and
 * back, away, and from one star to another without closing.
 */

/** Two stars in one constellation: another one to choose. */
async function openTheStar(page: Page, world: StudentWorld) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  world.secondStar = true
  world.install()
  await guideAlreadySeen(page)
  await signInAsStudent(page)
  await page.goto('/map/math/fractions')
  await page.locator('a[data-unit="reducing"]').press('Enter')
  await settled(page)
}

const sheet = (page: Page) => page.locator('[data-star-sheet]')
/** The sheet as drawn, which moves in the one as laid out. */
const drawn = (page: Page) => page.locator('[data-star-sheet] > div')
const settled = async (page: Page) => {
  await expect(drawn(page)).toBeVisible()
  await expect.poll(async () => Math.abs((await drawn(page).boundingBox())!.y - (await sheet(page).boundingBox())!.y)).toBeLessThan(0.5)
  await expect(page.locator('[data-motion-moving]')).toHaveCount(0)
}
const top = async (page: Page) => (await drawn(page).boundingBox())!.y

async function drag(page: Page, by: number, { from = 8, rest = true } = {}) {
  const y = (await top(page)) + from
  await page.mouse.move(150, y)
  await page.mouse.down()
  await page.mouse.move(150, y + by, { steps: 6 })
  // Held still before it lifts: where it is decides, not a flick.
  if (rest) await page.waitForTimeout(150)
}

test('a star’s sheet follows the finger, comes back from a short drag and is dragged away', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  await openTheStar(page, world)
  await expect(sheet(page)).toHaveAttribute('data-star-sheet', 'collapsed')
  const low = await top(page)

  // Up, one to one, and let go past half way: open.
  await drag(page, -140)
  expect(Math.abs((await top(page)) - (low - 140))).toBeLessThanOrEqual(1)
  await page.mouse.up()
  await expect(sheet(page)).toHaveAttribute('data-star-sheet', 'expanded')
  await settled(page)
  const high = await top(page)
  expect(high).toBeLessThan(low - 140)

  // The name still opens and closes it with a tap.
  await sheet(page).getByRole('button', { name: 'Reducing fractions' }).click()
  await expect(sheet(page)).toHaveAttribute('data-star-sheet', 'collapsed')
  await settled(page)
  expect(Math.abs((await top(page)) - low)).toBeLessThanOrEqual(0.5)

  // Down a little from the lower height: with the finger, and back.
  await drag(page, 24)
  expect(Math.abs((await top(page)) - (low + 24))).toBeLessThanOrEqual(1)
  await page.mouse.up()
  await settled(page)
  expect(Math.abs((await top(page)) - low)).toBeLessThanOrEqual(0.5)
  await expect(page).toHaveURL(/reducing/)

  // Further: away, and the map is back on the constellation.
  await drag(page, 80)
  await page.mouse.up()
  await expect(sheet(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/map\/math\/fractions$/)
  await expect(page.locator('[data-motion-moving]')).toHaveCount(0)
})

test('caught on its way down it stays, and one pull goes from open to away', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  await openTheStar(page, world)
  const low = await top(page)
  // Flicked down, and caught again before it is gone.
  await drag(page, 40, { rest: false })
  await page.mouse.up()
  await page.mouse.down()
  await page.mouse.move(150, low - 20, { steps: 4 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await settled(page)
  await expect(page).toHaveURL(/reducing/)

  await sheet(page).getByRole('button', { name: 'Reducing fractions' }).click()
  await settled(page)
  const high = await top(page)
  await drag(page, low - high + 90)
  await page.mouse.up()
  await expect(sheet(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/map\/math\/fractions$/)
})

test('another star takes the sheet over; Escape closes it, and it is gone for the page at once', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  await openTheStar(page, world)
  const low = await top(page)
  await sheet(page).getByRole('button', { name: 'Reducing fractions' }).click()
  await settled(page)
  await sheet(page).evaluate((element) => element.setAttribute('data-same', ''))
  await page.evaluate(`
    window.__tops = []
    const look = () => { const s = document.querySelector('[data-star-sheet] > div'); window.__tops.push(s ? s.getBoundingClientRect().top : null); requestAnimationFrame(look) }
    look()
  `)
  await page.locator('[data-starmap-stage]').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(sheet(page).getByRole('button', { name: 'Adding fractions' })).toBeVisible()
  await expect(sheet(page)).toHaveAttribute('data-star-sheet', 'collapsed')
  await settled(page)
  await expect(page.locator('[data-star-sheet][data-same]')).toHaveCount(1)
  // Never away in between, nor lower than the height it ends at.
  const tops = await page.evaluate<(number | null)[]>('window.__tops')
  expect(tops.filter((y) => y === null || y > low + 0.5)).toEqual([])

  await page.keyboard.press('Escape')
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page).toHaveURL(/\/map\/math\/fractions$/)
  await expect(page.locator('[data-motion-moving]')).toHaveCount(0)
})
