import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The home page at rest (#983): the sun turning, the ring going out from the
 * last planet and the beacon are moved by the graphics card, so the page is not
 * laid out again on every frame. Counted in layouts, not milliseconds. And when
 * Ask covers the page, its little motions stop.
 */

const layoutsPerSecond = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const layouts = async () => (await cdp.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'LayoutCount')!.value
  const before = await layouts()
  await page.waitForTimeout(2000)
  const after = await layouts()
  await cdp.detach()
  return (after - before) / 2
}

for (const [name, size] of [['wide', { width: 1280, height: 800 }], ['phone', { width: 375, height: 667 }]] as const) {
  test(`the ${name} home at rest is not laid out on every frame`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.otherSubjects = true
    world.install()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/')
    await expect(page.locator('[data-solar-home]')).toBeVisible()
    await page.waitForTimeout(3000)
    // The motions are there and running…
    expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBeGreaterThan(0)
    // …and cost no layout. Before the change this was about 60 a second.
    expect(await layoutsPerSecond(page)).toBeLessThan(5)
  })
}

test('Ask over the home page stops its motions, and closing it starts them again', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await signInAsStudent(page)
  await page.goto('/')
  const home = page.locator('[data-solar-home]')
  await expect(home).toBeVisible()
  await expect(home).not.toHaveAttribute('data-attn-paused')

  await page.locator('[data-ask-docked] [data-composer-field]').fill('Why')
  await expect(page.locator('[data-ask-surface]')).toBeVisible()
  await expect(home).toHaveAttribute('data-attn-paused', 'true')

  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ask-surface]')).toHaveCount(0)
  await expect(home).not.toHaveAttribute('data-attn-paused')
})
