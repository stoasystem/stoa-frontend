import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Tab on a subject's star map (#976): every stop is one the student can see,
 * wide and on a phone. The sky's own links (a nebula's, a star's) used to stay
 * under the constellation tree, about thirty stops nobody saw before the first
 * planet; each constellation was then also there twice for a screen reader.
 */

type Stop = { what: string; tree: string | null; skyLink: boolean; seen: boolean; why: string }

/** Where focus is now: what it is, and whether it is on the screen and not under something else. */
const stop = (page: Page) =>
  page.evaluate<Stop>(`(() => {
    const el = document.activeElement
    if (!el || el === document.body) return { what: 'body', tree: null, skyLink: false, seen: true, why: '' }
    const what = el.tagName.toLowerCase() + (el.getAttribute('aria-label') ? ' "' + el.getAttribute('aria-label') + '"' : ' "' + (el.textContent || '').trim().slice(0, 40) + '"')
    const tree = el.getAttribute('data-tree-node')
    const skyLink = el.matches('a[data-nebula-link], a[data-unit]')
    const box = el.getBoundingClientRect()
    const x = Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1)
    const y = Math.min(Math.max(box.top + box.height / 2, 0), innerHeight - 1)
    if (box.width < 2 || box.height < 2) return { what, tree, skyLink, seen: false, why: 'no size' }
    if (box.right <= 0 || box.bottom <= 0 || box.left >= innerWidth || box.top >= innerHeight) return { what, tree, skyLink, seen: false, why: 'off the screen' }
    const top = document.elementFromPoint(x, y)
    if (!top || !(el === top || el.contains(top) || top.contains(el))) return { what, tree, skyLink, seen: false, why: 'under ' + (top ? top.tagName.toLowerCase() + '.' + String(top.className).slice(0, 60) : 'nothing') }
    return { what, tree, skyLink, seen: true, why: '' }
  })()`)

for (const [name, size] of [
  ['wide', { width: 1280, height: 800 }],
  ['on a phone', { width: 375, height: 667 }],
  ['on a small phone', { width: 320, height: 640 }],
] as const) {
  test(`every Tab stop on the subject's map is seen, ${name}, and each constellation is there once`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.farOnes = true
    world.install()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/map/math')
    await expect(page.locator('[data-tree-node]').first()).toBeVisible()
    await page.waitForTimeout(800)
    // Murmi's offer of a lighthouse comes up by itself on a first visit; on a phone it covers the tree (#834's to sort out).
    const later = page.getByRole('button', { name: 'Maybe later' })
    if (await later.isVisible()) await later.click()
    await page.waitForTimeout(400)

    expect(await page.locator('a[data-nebula-link], a[data-unit]').count(), "the sky's links under the tree").toBe(0)

    // From the top of the page: its first control, then Tab on from there.
    await page.evaluate(`document.querySelector('a[href], button, [tabindex="0"]').focus()`)
    const stops: Stop[] = []
    const trees = new Set<string>()
    for (let i = 0; i < 80; i += 1) {
      if (i > 0) await page.keyboard.press('Tab')
      const here = await stop(page)
      if (here.what === 'body') break
      if (here.tree) {
        // Back round to the first planet: the page's stops are all seen.
        if (trees.has(here.tree)) break
        trees.add(here.tree)
      }
      stops.push(here)
    }
    expect(trees.size, `planets reached by Tab, after ${stops.map((s) => s.what).join(' / ')}`).toBeGreaterThan(1)
    expect(stops.filter((s) => s.skyLink).map((s) => s.what)).toEqual([])
    expect(stops.filter((s) => !s.seen).map((s) => `${s.what}: ${s.why}`)).toEqual([])
    // Once each in what a screen reader is given, under the tree's own names.
    const ids = await page.locator('[data-tree-node]:not([data-motion-copy] *)').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-tree-node')))
    expect(new Set(ids).size).toBe(ids.length)
  })
}
