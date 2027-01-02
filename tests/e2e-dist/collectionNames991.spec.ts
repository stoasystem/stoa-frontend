import type { Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The planets' German short names in the collection (#991): none is cut off with an ellipsis. In the album a name takes
 * the lines it needs; on the home page's collection card, where five planets share a narrow row, too. Each name is put in
 * a real badge in turn and measured there, so every planet of every subject is checked, not only the five in this world.
 */
const NAMES = [...readFileSync(new URL('../../src/features/starmap/constellation/shortNames.data.ts', import.meta.url), 'utf8').matchAll(/"de": "([^"]*)"/g)].map((match) => match[1])

/** The names that do not show whole in `name`'s box. */
const cutIn = (name: Locator) =>
  name.evaluate(
    (element, names) =>
      names.filter((one) => {
        element.textContent = one
        return element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1
      }),
    NAMES,
  )

for (const width of [1280, 1024]) {
  test(`the German planet names show whole in the collection, at ${width}`, async ({ page, backend }) => {
    expect(NAMES.length).toBeGreaterThan(60)
    const world = new StudentWorld(backend)
    world.locale = 'de'
    world.wholeSubject = true
    world.otherSubjects = true
    world.install()
    await page.setViewportSize({ width, height: 900 })
    await signInAsStudent(page)

    await page.goto('/')
    const badge = page.locator('[data-home-collection-badge] .collection-name > span').first()
    await expect(badge).toBeVisible()
    expect(await cutIn(badge), 'cut on the home card').toEqual([])

    await page.goto('/me/album')
    const cell = page.locator('[data-collection-cell] .collection-name > span').first()
    await expect(cell).toBeVisible()
    expect(await cutIn(cell), 'cut in the album').toEqual([])
  })
}
