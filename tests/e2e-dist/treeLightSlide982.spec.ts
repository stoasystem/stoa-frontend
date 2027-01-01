import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A planet picked on the tree: the planets slide along their orbits to where
 * the pick puts them, and the lines go with them. The light walking a route is
 * not part of a line (#982): it keeps out of sight while they slide, and is
 * back once the lines are where they belong.
 */
for (const width of [1280, 390]) {
  test(`the route's light waits while the planets slide, at ${width}`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.farOnes = true
    world.install()
    backend.on('GET', '/students/me/profile', () => ({ status: 200, body: { ...world.profile(), lighthouses: ['math-probability', 'math-trig-functions'] } }))
    await page.addInitScript(`localStorage.setItem('stoa:starmap:lighthouse-guide-seen', '1')`)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 844 })
    await signInAsStudent(page)
    await page.goto('/map/math')
    await expect(page.locator('[data-tree-route-light]').first()).toBeAttached()
    await page.waitForTimeout(1500)
    // Every frame while it slides: is a light seen?
    await page.evaluate(() => {
      const seen: { sliding: boolean; lit: boolean }[] = []
      ;(window as unknown as { __seen: typeof seen }).__seen = seen
      const look = () => {
        // A planet drawn off where it ends: it is on its way (useOrbitSlide).
        const sliding = Array.from(document.querySelectorAll<HTMLElement | SVGElement>('[data-orbit-id]')).some((one) => (one instanceof HTMLElement ? one.style.transform !== '' : one.hasAttribute('transform')))
        const lit = Array.from(document.querySelectorAll('[data-tree-route-light]')).some((light) => Number(getComputedStyle(light).opacity) > 0)
        seen.push({ sliding, lit })
        // Until half a second after it has slid, or ten seconds on a slow machine.
        const slid = seen.findIndex((frame) => frame.sliding)
        const stopped = slid >= 0 && seen.slice(-30).every((frame) => !frame.sliding)
        if (stopped || seen.length >= 600) (window as unknown as { __done: boolean }).__done = true
        else requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await page.locator('[data-tree-node="math-functions-basics"]').click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { __done?: boolean }).__done === true), { timeout: 15_000 }).toBe(true)
    const seen = await page.evaluate(() => (window as unknown as { __seen: { sliding: boolean; lit: boolean }[] }).__seen)
    expect(seen.some((frame) => frame.sliding), 'the planets slid').toBe(true)
    expect(seen.filter((frame) => frame.sliding && frame.lit), 'a light seen while they slide').toEqual([])
    // Settled: no slide left marked, and the picked one's route has its light again.
    await expect(page.locator('[data-orbit-sliding]')).toHaveCount(0)
    await expect.poll(() => page.locator('[data-tree-route-light]').first().evaluate((light) => Number(getComputedStyle(light).opacity))).toBe(1)
  })
}
