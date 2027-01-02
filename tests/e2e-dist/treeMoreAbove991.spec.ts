import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The wide subject map opens on its first planets, the later ones above out of sight (#991). Its top edge fades out, the
 * hint that there is more: while there is, the fade reaches deep enough for the planets going under it to be seen
 * fading; scrolled to the top there is nothing above, and the edge is as it was.
 */

/** How far down from the tree's top edge its fade reaches, in pixels: where the mask is first fully opaque. */
const fadeDepth = (page: Page) =>
  page.locator('[data-tree-scroll]').evaluate((element) => {
    const stops = [...getComputedStyle(element).maskImage.matchAll(/(rgb[a]?\([^)]*\)|black|transparent)\s*([\d.]+px)?/g)]
    const opaque = stops.find(([, color]) => color === 'black' || /^rgb\(/.test(color) || /rgba\([^)]*,\s*1\)/.test(color))
    return opaque?.[2] ? parseFloat(opaque[2]) : 0
  })

test('the wide subject map shows that there are more planets above', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.wholeSubject = true
  world.install()
  await page.addInitScript(`localStorage.setItem('stoa:starmap:lighthouse-guide-seen', '1')`)
  await page.setViewportSize({ width: 1280, height: 800 })
  await signInAsStudent(page)
  await page.goto('/map/math')
  const tree = page.locator('[data-tree-scroll]')
  await expect(tree).toBeVisible()
  // It opens on the first planets, with more above.
  await expect.poll(() => tree.evaluate((element) => element.scrollTop)).toBeGreaterThan(100)
  await expect.poll(() => fadeDepth(page)).toBeGreaterThanOrEqual(96)

  // At the top there is nothing more to show.
  await tree.evaluate((element) => element.scrollTo({ top: 0 }))
  await expect.poll(() => fadeDepth(page)).toBeLessThanOrEqual(24)
})
