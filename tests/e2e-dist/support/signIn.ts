import { expect, type Page } from '@playwright/test'
import { STUDENT } from './student'

/**
 * `guide: 'fresh'`: Murmi's guide (#787) as this account finds it the first time. Otherwise it has
 * come and gone: for a student who has started nothing it starts by itself on the star map and, by
 * design, holds back every other bubble, which is what the other specs about newcomers are about.
 */
export async function signInAsStudent(page: Page, { guide = 'over' }: { guide?: 'over' | 'fresh' } = {}) {
  if (guide === 'over') {
    await page.addInitScript((key) => {
      try {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ done: [], started: true, resume: null }))
      } catch {
        // A page with no storage shows the guide; the spec then says so.
      }
    }, `stoa.guide.${STUDENT.id}`)
  }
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
