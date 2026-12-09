import { expect, type Page } from '@playwright/test'
import { STUDENT } from './student'

export async function signInAsStudent(page: Page) {
  await page.goto('/login')
  await page.getByLabel(/e-?mail/i).first().fill(STUDENT.email)
  await page.locator('input[type=password]').first().fill(STUDENT.password)
  await page.locator('button[type=submit]').first().click()
  await expect(page).toHaveURL('/')
}

/**
 * Signed in, on mathematics' star map. Since card 136 `/` is the solar system
 * for a student who has started (the default world), so a spec about the map
 * itself opens the planet's own sky.
 */
export async function signInOnTheMap(page: Page) {
  await signInAsStudent(page)
  await page.goto('/map/math')
  await expect(page.locator('[data-starmap-route]')).toBeVisible()
}
