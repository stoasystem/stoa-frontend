import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A planet picked on a subject's map: the others go along their orbits to where
 * its routes read best, worked out by the worker the site really ships, under
 * the site's own content security policy.
 */

const WIDE = { width: 1280, height: 900 }
const PHONE = { width: 390, height: 844 }
/** Long enough for the way there, and home. */
const SLID = 1500

type Places = Record<string, { x: number; y: number }>
/** Where every planet is drawn in the tree, whatever that is scrolled to. */
const places = (page: Page) =>
  page.evaluate<Places>(`(() => {
    const from = document.querySelector('[data-tree-scroll] svg').getBoundingClientRect()
    return Object.fromEntries([...document.querySelectorAll('[data-tree-node]')].map((node) => {
      const { left, top, width, height } = node.getBoundingClientRect()
      return [node.dataset.treeNode, { x: Math.round((left + width / 2 - from.left) * 10) / 10, y: Math.round((top + height / 2 - from.top) * 10) / 10 }]
    }))
  })()`)
const moved = (from: Places, to: Places) => Object.keys(to).filter((id) => Math.hypot(to[id].x - from[id].x, to[id].y - from[id].y) > 1)
/** How far the arrow of each way out is from the planet it goes to, and the other end from the picked one, less their size. */
const looseEnds = (page: Page) =>
  page.evaluate<number[]>(`(() => {
    const from = document.querySelector('[data-tree-scroll] svg').getBoundingClientRect()
    const box = (id, what) => { const b = document.querySelector('[data-tree-' + what + '="' + id + '"]').getBoundingClientRect(); return { left: b.left - from.left, right: b.right - from.left, top: b.top - from.top, bottom: b.bottom - from.top } }
    const off = ([x, y], b) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom))
    return [...document.querySelectorAll('[data-tree-out]')].flatMap((line) => {
      const points = line.querySelector('path').getAttribute('d').slice(1).split('L').map((pair) => pair.split(' ').map(Number))
      const [start, end] = [line.dataset.treeFrom, line.dataset.treeOut]
      return [off(points[0], box(start, 'node')), Math.min(off(points.at(-1), box(end, 'node')), off(points.at(-1), box(end, 'name')))]
    })
  })()`)

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], size: typeof WIDE, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  const world = new StudentWorld(backend)
  world.wholeSubject = true
  world.install()
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(size)
  await signInAsStudent(page)
  const workers: string[] = []
  page.on('worker', (worker) => workers.push(new URL(worker.url()).pathname))
  await page.goto('/map/math')
  await expect(page.locator('[data-constellation-tree]')).toBeVisible()
  // Murmi's lighthouse panel opens by itself, over some of them.
  await page.getByRole('button', { name: 'Maybe later' }).click()
  // The worker looks at one planet after another, once the tree stands still.
  await page.waitForTimeout(6000)
  return workers
}
/** Presses a planet that is in sight, as a finger or the mouse does. */
async function press(page: Page, id: string) {
  await page.locator(`[data-tree-node="${id}"]`).click()
  await page.mouse.move(2, 300)
}
const inSight = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll('[data-tree-node]')].filter((node) => {
    const { left, top, width, height } = node.getBoundingClientRect()
    return node.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  }).map((node) => node.dataset.treeNode)`)

/** Picks one after another until the planets go for it: that depends on where they stand. */
async function pickOneThatMoves(page: Page, home: Places): Promise<{ id: string; there: Places }> {
  for (const id of await inSight(page)) {
    await press(page, id)
    await page.waitForTimeout(SLID)
    const there = await places(page)
    if (moved(home, there).length > 1 && (await looseEnds(page)).length > 0) return { id, there }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(SLID)
  }
  throw new Error('no pick moves anything')
}

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`a pick, ${name}: the planets go, the picked one stays, their lines with them; let go, all are home`, async ({ page, backend }) => {
    test.setTimeout(90_000)
    const workers = await open(page, backend, size)
    expect(workers).toEqual([expect.stringMatching(/^\/assets\/pickLayout\.worker-[\w-]+\.js$/)])
    const home = await places(page)
    const { id, there } = await pickOneThatMoves(page, home)
    expect(there[id]).toEqual(home[id])
    for (const off of await looseEnds(page)) expect(off).toBeLessThan(12)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(SLID)
    expect(await places(page)).toEqual(home)
  })
}

test('one that has gone elsewhere is picked where it is now, and stays there', async ({ page, backend }) => {
  test.setTimeout(90_000)
  await open(page, backend, WIDE)
  const home = await places(page)
  const { there } = await pickOneThatMoves(page, home)
  const seen = await inSight(page)
  const next = moved(home, there).find((id) => seen.includes(id))!
  expect(next).toBeDefined()
  const box = (await page.locator(`[data-tree-node="${next}"]`).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(SLID)
  await expect(page.locator(`[data-tree-card="${next}"]`)).toBeVisible()
  expect((await places(page))[next]).toEqual(there[next])
})

test('with reduced motion they are there at once', async ({ page, backend }) => {
  test.setTimeout(90_000)
  await open(page, backend, WIDE, 'reduce')
  const home = await places(page)
  const { id, there } = await pickOneThatMoves(page, home)
  await page.keyboard.press('Escape')
  await page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))')
  expect(await places(page)).toEqual(home)
  // Known by now: no way there to be seen either.
  await press(page, id)
  await page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))')
  expect(await places(page)).toEqual(there)
})
