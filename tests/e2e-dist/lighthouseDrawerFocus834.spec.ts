import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * On a phone, the first time a student opens a subject's map, Murmi's
 * lighthouse drawer comes up by itself over the lower part of the tree. A
 * planet that Tab goes to is then never one under it (#834): Tab onto a planet
 * puts the drawer aside, and the planet with the focus is seen.
 */

/** Whether the element with the focus is a stop of the tree (a planet or the foundations), and what is on top at its middle. */
const focused = (page: import('@playwright/test').Page) =>
  page.evaluate<{ planet: boolean; seen: boolean; on: string }>(`(() => {
    const el = document.activeElement
    const planet = Boolean(el && el.matches('[data-tree-node], [data-tree-foundations]'))
    if (!el || !planet) return { planet, seen: true, on: '' }
    const box = el.getBoundingClientRect()
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    const seen = Boolean(top && (top === el || el.contains(top)))
    return { planet, seen, on: top ? top.tagName.toLowerCase() + ' ' + (top.closest('[data-lighthouse-guide]') ? 'in the lighthouse drawer' : String(top.className).slice(0, 60)) : 'nothing' }
  })()`)

for (const size of [
  { width: 375, height: 667 },
  { width: 320, height: 640 },
]) {
  test(`Tab onto a planet at ${size.width} × ${size.height} puts Murmi's drawer aside, and the planet is seen`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.farOnes = true
    world.install()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/map/math')
    const drawer = page.locator('[data-lighthouse-drawer]')
    await expect(drawer).toBeVisible()

    await page.evaluate(`document.querySelector('a[href], button').focus()`)
    let planets = 0
    for (let i = 0; i < 80 && planets < 4; i += 1) {
      await page.keyboard.press('Tab')
      const here = await focused(page)
      if (!here.planet) continue
      planets += 1
      expect(here.seen, `the planet with the focus is under ${here.on}`).toBe(true)
    }
    expect(planets).toBeGreaterThan(0)
    await expect(drawer).toHaveCount(0)
    // Put aside: the button opens it again.
    await expect(page.locator('[data-lighthouse-toggle]')).toHaveAttribute('aria-expanded', 'false')
  })
}
