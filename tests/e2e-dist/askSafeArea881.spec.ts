import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { installFlow, openFlow } from './support/lessonFlow'
import { signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * #881: on a phone Ask's composer keeps `max(34px, safe area)` from the bottom, the docked one and Ask's own alike,
 * and what stands on it (the star map's corner controls, the chapter's exercise) still ends above it. A browser here has no safe
 * area of its own, so Chromium is given one (0, 34, 50 px), as a phone with a taller home bar would have.
 */

const PHONE = { width: 390, height: 844 }
const FLOOR = 34

async function safeArea(page: Page, bottom: number) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 0, right: 0, bottom } })
}

const composerOf = (page: Page, where: string) => page.locator(`${where} [data-composer]:not([data-motion-copy] *)`)

for (const inset of [0, 34, 50]) {
  const room = Math.max(FLOOR, inset)

  test(`the map's docked composer and Ask's own stand ${room} px up, the corners above them (safe area ${inset})`, async ({ page, backend }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(PHONE)
    await safeArea(page, inset)
    new StudentWorld(backend).install()
    await signInOnTheMap(page)

    const dock = (await composerOf(page, '[data-ask-docked]').boundingBox())!
    expect(Math.abs(PHONE.height - (dock.y + dock.height) - room)).toBeLessThanOrEqual(1)

    // With the lighthouse guide put off, the map's corner controls stand over the composer, however far up it is.
    await page.getByRole('button', { name: 'Maybe later' }).click()
    for (const corner of ['[data-starmap-help-button]', '[data-starmap-zoom]']) {
      const box = (await page.locator(corner).boundingBox())!
      expect(box.y + box.height, corner).toBeLessThanOrEqual(dock.y + 1)
    }

    // Ask's own composer opens where the docked one stood.
    await composerOf(page, '[data-ask-docked]').locator('[data-composer-field]').fill('Why')
    await expect(page.locator('[data-ask-surface]:not([data-motion-moving])')).toBeVisible()
    const own = (await composerOf(page, '[data-ask-surface]').boundingBox())!
    expect(Math.abs(own.y - dock.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(own.height - dock.height)).toBeLessThanOrEqual(1)
  })

  test(`the chapter's docked composer stands ${room} px up, the exercise above it (safe area ${inset})`, async ({ page, backend }) => {
    await safeArea(page, inset)
    installFlow(backend)
    await openFlow(page, PHONE, 'reduce')
    const dock = (await composerOf(page, '[data-ask-docked]').boundingBox())!
    expect(Math.abs(PHONE.height - (dock.y + dock.height) - room)).toBeLessThanOrEqual(1)
    const fill = await page.evaluate(() =>
      Math.max(...Array.from(document.querySelectorAll('[data-stage-fill]')).filter((element) => !element.closest('[data-motion-copy]')).map((element) => element.getBoundingClientRect().bottom)),
    )
    expect(fill).toBeLessThanOrEqual(dock.y + 1)
  })
}
