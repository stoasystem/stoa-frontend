import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * On a constellation's ground (#859) a drag or a swipe sideways moves nothing
 * and goes nowhere; the pager at the foot is what changes constellation, and
 * what the page says is what is on it. (Pulling one aside on the canvas, where
 * a sky has no ground, is starmapPull.test's.)
 */

const HERE = '/map/physics/physics-forces'
const THERE = '/map/physics/physics-motion-energy'

/** Where a star's own place is: the middle, across and down. */
const place = async (page: Page, star: string) => {
  const box = (await page.locator('[data-starmap-stage]').getByRole('button', { name: new RegExp(star) }).first().boundingBox())!
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
}
const dragBy = async (page: Page, from: { x: number; y: number }, dx: number) => {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx, from.y, { steps: 8 })
  // Resting, so that it is the distance that counts.
  await page.waitForTimeout(250)
  await page.mouse.up()
}

for (const [name, size, from] of [
  ['wide', { width: 1440, height: 900 }, { x: 900, y: 650 }],
  ['on a phone', { width: 390, height: 844 }, { x: 250, y: 560 }],
] as const) {
  test(`a constellation dragged aside, ${name}: it stays, and the pager goes to the one beside it`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    // Not mathematics: its maps have no pager (#859).
    world.subject = 'physics'
    world.neighbours = true
    world.install()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto(HERE)
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toHaveText(/Forces/)
    await page.waitForTimeout(1500)
    const home = await place(page, 'Similarity')

    const still = async () => {
      await page.waitForTimeout(700)
      expect(new URL(page.url()).pathname).toBe(HERE)
      expect(await place(page, 'Similarity')).toEqual(home)
    }
    await dragBy(page, from, -size.width * 0.45)
    await still()
    await page.mouse.move(from.x, from.y)
    for (let i = 0; i < 6; i += 1) await page.mouse.wheel(-120, 0)
    await still()

    await page.locator('[data-constellation-step="next"]').click()
    await expect(page).toHaveURL(new RegExp(`${THERE}$`))
    await expect(title).toHaveText(/Motion/)
    await expect(page.locator('[data-starmap-stage]').getByRole('button', { name: /Circle equations/ }).first()).toBeVisible()
    await page.locator('[data-constellation-step="prev"]').click()
    await expect(page).toHaveURL(new RegExp(`${HERE}$`))
    await still()
  })
}
