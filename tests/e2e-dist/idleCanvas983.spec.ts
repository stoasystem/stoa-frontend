import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A student who stands still on the subject's constellation tree or on a
 * constellation's ground (#983): the star map's canvas under it, which nobody
 * sees, paints no frames. Uncovered it moves again, and a window that changes
 * size under the cover is painted for its new size, once.
 */

/** Starts counting the animation frames in which the star map's canvas was painted. */
const watch = (page: Page) =>
  page.evaluate(`(() => {
    const canvas = document.querySelector('[data-starmap-stage] canvas')
    const fill = CanvasRenderingContext2D.prototype.fillRect
    window.__painted = 0
    let dirty = false
    CanvasRenderingContext2D.prototype.fillRect = function (...args) { if (this.canvas === canvas) dirty = true; return fill.apply(this, args) }
    const tick = () => { if (dirty) window.__painted += 1; dirty = false; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })()`)
const painted = (page: Page) => page.evaluate<number>('window.__painted')
const reset = (page: Page) => page.evaluate('window.__painted = 0')

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], path: string) {
  const world = new StudentWorld(backend)
  world.neighbours = true
  world.farOnes = true
  world.install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await signInAsStudent(page)
  await page.goto(path)
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await page.waitForTimeout(1500)
  const later = page.getByRole('button', { name: 'Maybe later' })
  if (await later.isVisible()) await later.click()
  // Whatever was on its way (the tree coming in, a flight) has played out.
  await page.waitForTimeout(2000)
  await watch(page)
}

test('under the constellation tree the canvas paints nothing; uncovered it moves again, and a new window size is painted once', async ({ page, backend }) => {
  await open(page, backend, '/map/math')
  await expect(page.locator('[data-tree-node]').first()).toBeVisible()
  await page.waitForTimeout(3000)
  expect(await painted(page), 'frames painted under the tree in 3 s').toBe(0)

  await page.setViewportSize({ width: 1100, height: 760 })
  await page.waitForTimeout(1500)
  expect(await painted(page), 'painted for the new size').toBeGreaterThan(0)
  await reset(page)
  await page.waitForTimeout(3000)
  expect(await painted(page), 'and then still').toBe(0)

  // One constellation at a time: the carousel is the canvas itself.
  await page.locator('[data-tree-to-carousel]').click()
  await page.waitForTimeout(2000)
  expect(await painted(page), 'frames painted once uncovered').toBeGreaterThan(10)
})

test("under a constellation's ground the canvas paints nothing", async ({ page, backend }) => {
  await open(page, backend, '/map/math/cluster/math-linear-equations')
  await expect(page.locator('[data-starmap-ground] *').first()).toBeVisible()
  await page.waitForTimeout(3000)
  expect(await painted(page), "frames painted under the ground in 3 s").toBe(0)
})
