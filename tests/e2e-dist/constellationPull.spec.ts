import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A constellation seen whole, dragged or swiped sideways: it is back in its
 * place, or the one beside it is, and what the page says is what is on it.
 */

const HERE = '/map/math/math-circles-similarity-trig'
const THERE = '/map/math/math-analytic-geometry'

/** Where a star's own link is: the middle, across and down. */
const place = async (page: Page, star: string) => {
  const box = (await page.locator('[data-starmap-stage]').getByRole('link', { name: new RegExp(star) }).first().boundingBox())!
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
  test(`a constellation dragged aside, ${name}: back in its place, or the one beside it is there`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.install()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto(HERE)
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toHaveText(/Circles/)
    await page.waitForTimeout(1500)
    const home = await place(page, 'Similarity')

    await dragBy(page, from, -50)
    await page.waitForTimeout(1200)
    expect(new URL(page.url()).pathname).toBe(HERE)
    expect(await place(page, 'Similarity')).toEqual(home)

    // Nothing before the first one: it gives, and comes back.
    await dragBy(page, { ...from, x: from.x - 200 }, size.width * 0.4)
    await page.waitForTimeout(1200)
    expect(new URL(page.url()).pathname).toBe(HERE)
    expect(await place(page, 'Similarity')).toEqual(home)

    await dragBy(page, from, -size.width * 0.45)
    await expect(page).toHaveURL(new RegExp(`${THERE}$`))
    await expect(title).toHaveText(/equations/)
    await page.waitForTimeout(1200)
    const { x } = await place(page, 'Circle equations')
    // The pager's own button goes to the same place.
    await page.locator('[data-constellation-step="prev"]').click()
    await expect(page).toHaveURL(new RegExp(`${HERE}$`))
    await page.waitForTimeout(1500)
    expect(await place(page, 'Similarity')).toEqual(home)
    await page.locator('[data-constellation-step="next"]').click()
    await expect(page).toHaveURL(new RegExp(`${THERE}$`))
    await page.waitForTimeout(1500)
    expect((await place(page, 'Circle equations')).x).toBe(x)

    // One swipe on a trackpad is one constellation, however long.
    await page.mouse.move(from.x, from.y)
    for (let i = 0; i < 6; i += 1) await page.mouse.wheel(-120, 0)
    await expect(page).toHaveURL(new RegExp(`${HERE}$`))
    await page.waitForTimeout(1500)
    expect(await place(page, 'Similarity')).toEqual(home)
  })
}
