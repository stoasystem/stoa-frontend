import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { installFlowIn, openFlow } from './support/lessonFlow'

/**
 * #975 review: on a short phone the Ask button stands over the action row's end. The row is laid out for it --
 * Skip beside the lit button or under it -- and nothing the student reads or presses lies under it.
 */

const ASK = '[data-ask-compact] button'
const PRIMARY = '[data-stage-primary]:not([data-motion-copy] *)'
const LIVE = '[data-stage-exercise]:not([data-motion-copy] *)'
const ACTIONS = '[data-stage-action-bar] [data-stage-actions]:not([data-motion-copy] *)'

type Box = { x: number; y: number; width: number; height: number }
const apart = (a: Box, b: Box) => a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('not on screen')
  return box
}

/** Let the motion end (reduced motion: one step) and the row's measuring with it. */
const settle = (page: Page) => page.waitForTimeout(400)

test('German: Ask opened, the phone turned, Ask closed -- the row is laid out again for its button', async ({ page, backend }) => {
  installFlowIn('de', backend, [1])
  await openFlow(page, { width: 375, height: 667 }, 'reduce')
  await settle(page)
  const fresh = await page.locator(ACTIONS).getAttribute('data-stage-actions')

  await page.setViewportSize({ width: 667, height: 375 })
  await page.locator(ASK).click()
  await settle(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await settle(page)
  await page.keyboard.press('Escape')
  await page.locator(ASK).waitFor()
  await settle(page)

  expect(await page.locator(ACTIONS).getAttribute('data-stage-actions')).toBe(fresh)
  const ask = await boxOf(page.locator(ASK))
  for (const button of await page.locator(`${ACTIONS} button`).all()) expect(apart(await boxOf(button), ask)).toBe(true)
})

for (const width of [375, 390]) {
  test(`French, ${width} px: Check becoming "Checking…" does not lay the row out anew under the finger`, async ({ page, backend }) => {
    installFlowIn('fr', backend, [1])
    let land = () => {}
    const landed = new Promise<void>((resolve) => (land = resolve))
    backend.holdUntil('POST', '/practice/challenges/{challenge_id}/answer', () => landed)
    await openFlow(page, { width, height: 667 }, 'reduce')
    await page.locator(LIVE).getByText('1/2', { exact: true }).click()
    await settle(page)
    const before = await page.locator(ACTIONS).getAttribute('data-stage-actions')
    const at = await boxOf(page.locator(PRIMARY))

    await page.locator(PRIMARY).click()
    await expect(page.locator(PRIMARY)).toHaveText('Vérification…')
    await settle(page)
    const during = await page.locator(ACTIONS).getAttribute('data-stage-actions')
    const now = await boxOf(page.locator(PRIMARY))
    land()

    expect(during).toBe(before)
    expect(Math.abs(now.y - at.y)).toBeLessThan(1)
    expect(Math.abs(now.width - at.width)).toBeLessThan(1)
  })
}

for (const height of [560, 667, 740]) {
  test(`375×${height}: the lesson done, nothing on the page lies under the Ask button, scrolled to the end`, async ({ page, backend }) => {
    installFlowIn('fr', backend, [1])
    await openFlow(page, { width: 375, height }, 'reduce')
    await page.locator(LIVE).getByText('1/2', { exact: true }).click()
    await page.locator(PRIMARY).click()
    await expect(page.locator(PRIMARY)).toHaveText('Terminer la leçon')
    await page.locator(PRIMARY).click()
    const done = page.locator('[data-stage-done]')
    await done.waitFor()
    await settle(page)
    await done.evaluate((section) => {
      for (let element = section.parentElement; element; element = element.parentElement) element.scrollTop = element.scrollHeight
    })
    await settle(page)
    const ask = await boxOf(page.locator(ASK))
    const parts = await done.locator(':is(a, button, p, h2, svg, img)').all()
    expect(parts.length).toBeGreaterThan(0)
    for (const part of parts) {
      const box = await part.boundingBox()
      if (box && box.width > 0) expect(apart(box, ask), await part.evaluate((element) => element.outerHTML.slice(0, 80))).toBe(true)
    }
  })
}
