import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A planet picked on the tree: the planets slide along their orbits to where
 * the pick puts them, and the lines go with them. The light walking a route is
 * not part of a line (#982): it keeps out of sight while they slide, and is
 * back once the lines are where they belong.
 */

type Frame = { sliding: boolean; lit: boolean }

/** Every frame from now: is a planet on its way (drawn off where it ends), and is a light seen? Until it has slid and stood still, or three seconds without a slide. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const seen: Frame[] = []
    const state = window as unknown as { __seen: Frame[]; __done: boolean }
    state.__seen = seen
    state.__done = false
    const look = () => {
      const sliding = Array.from(document.querySelectorAll<HTMLElement | SVGElement>('[data-orbit-id]')).some((one) => (one instanceof HTMLElement ? one.style.transform !== '' : one.hasAttribute('transform')))
      const lit = Array.from(document.querySelectorAll('[data-tree-route-light]')).some((light) => Number(getComputedStyle(light).opacity) > 0)
      seen.push({ sliding, lit })
      const slid = seen.some((frame) => frame.sliding)
      const stopped = slid ? seen.slice(-30).every((frame) => !frame.sliding) : seen.length >= 180
      if (stopped || seen.length >= 900) state.__done = true
      else requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
const watched = async (page: Page) => {
  await expect.poll(() => page.evaluate(() => (window as unknown as { __done: boolean }).__done), { timeout: 20_000 }).toBe(true)
  return page.evaluate(() => (window as unknown as { __seen: Frame[] }).__seen)
}
const inSight = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll('[data-tree-node]')].filter((node) => {
    const { left, top, width, height } = node.getBoundingClientRect()
    return node.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  }).map((node) => node.dataset.treeNode)`)

for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`the route's light waits while the planets slide, at ${size.width}`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.wholeSubject = true
    world.install()
    backend.on('GET', '/students/me/profile', () => ({ status: 200, body: { ...world.profile(), lighthouses: ['math-probability', 'math-trig-functions'] } }))
    await page.addInitScript(`localStorage.setItem('stoa:starmap:lighthouse-guide-seen', '1')`)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/map/math')
    await expect(page.locator('[data-tree-route-light]').first()).toBeAttached()
    // The worker works out where a pick puts them, one planet after another, once the tree stands still.
    await page.waitForTimeout(6000)

    // Whether they go depends on where they stand: one planet after another, until a pick moves them.
    let slid: Frame[] | null = null
    for (const id of await inSight(page)) {
      await watch(page)
      await page.locator(`[data-tree-node="${id}"]`).click()
      await page.mouse.move(2, 300)
      const seen = await watched(page)
      if (seen.some((frame) => frame.sliding)) {
        slid = seen
        break
      }
      await page.keyboard.press('Escape')
      await page.waitForTimeout(1500)
    }
    expect(slid, 'a pick that moves the planets').not.toBeNull()
    expect(slid!.filter((frame) => frame.sliding && frame.lit), 'a light seen while they slide').toEqual([])
    // Settled: no slide left marked, and a light seen again.
    await expect(page.locator('[data-orbit-sliding]')).toHaveCount(0)
    await expect.poll(() => page.locator('[data-tree-route-light]').first().evaluate((light) => Number(getComputedStyle(light).opacity))).toBe(1)
  })
}
