import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Another route of a subject on the star map: the routes stand side by side as
 * their buttons do, the tree comes from that side, and the ground under the
 * chosen button goes to it. And the carousel turned to a constellation far
 * off: one picture goes before the other comes. The clock is moved by hand.
 */

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const ROUTES = ['math-numbers', 'math-algebra', 'math-geometry', 'math-data']
const NOW = ':not([data-motion-copy] *)'
const TREE = '[data-constellation-tree] > [data-tree-turn]'
const LEFT_BEHIND = '[data-constellation-tree] > [data-motion-copy]'
const MARK = `[data-motion-mark]${NOW}`
/** What is there whatever the route. */
const STAY = ['[data-starmap-help-corner]', '[data-starmap-zoom]', '[data-starmap-view-toggle]', '[data-constellation-tree]', '[data-planet-toggle]', '[data-route-bar]', ...ROUTES.map((id) => `[data-route="${id}"]`)]

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
type Drawn = { x: number; y: number; width: number; height: number; opacity: number }
const drawn = (page: Page, selector: string) =>
  page.evaluate<Drawn[]>(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((element) => {
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((side) => Math.round(element.getBoundingClientRect()[side] * 100) / 100)
    let opacity = 1
    for (let one = element; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity)
    return { x, y, width, height, opacity }
  })`)
const box = ({ x, y, width, height }: Drawn) => [x, y, width, height]
const button = (page: Page, id: string) => page.locator(`[data-route="${id}"]${NOW}`)

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], size: typeof WIDE, path = '/map/math', reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  const world = new StudentWorld(backend)
  world.neighbours = true
  world.otherSubjects = true
  world.otherRoutes = true
  world.install()
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto(path)
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await page.waitForTimeout(1500)
  // Murmi's offer of a lighthouse, over the tree on a phone.
  const later = page.getByRole('button', { name: 'Maybe later' })
  if (await later.isVisible()) await later.click()
  await page.waitForTimeout(600)
}

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`another route, ${name}: from the side of its button, with the chosen ground on its way there, and all round it stays`, async ({ page, backend }) => {
    await open(page, backend, size)
    await button(page, ROUTES[1]).click()
    await page.waitForTimeout(1200)
    const stay = await Promise.all(STAY.map((each) => drawn(page, each)))
    for (const [to, way] of [[ROUTES[2], 1], [ROUTES[0], -1], [ROUTES[3], 1]] as const) {
      await hold(page)
      const [before] = await drawn(page, MARK)
      await button(page, to).click()
      const goal = box((await drawn(page, `[data-route="${to}"]`))[0])
      await step(page, 10)
      expect(Math.sign((await drawn(page, TREE))[0].x)).toBe(way)
      expect(Math.sign((await drawn(page, LEFT_BEHIND))[0].x)).toBe(-way)
      let far = Math.hypot(before.x - goal[0], before.y - goal[1])
      const all = far
      for (let t = 0; t < 400; t += 20) {
        const [tree] = await drawn(page, TREE)
        const [copy] = await drawn(page, LEFT_BEHIND)
        if (copy) expect(Math.min(tree.opacity, copy.opacity)).toBeLessThan(0.1)
        const [mark] = await drawn(page, MARK)
        const left = Math.hypot(mark.x - goal[0], mark.y - goal[1])
        expect(left).toBeLessThanOrEqual(far + 0.5)
        expect(far - left).toBeLessThan(all * 0.35)
        far = left
        await step(page, 20)
      }
      await step(page, 1000)
      expect((await drawn(page, TREE))[0]).toMatchObject({ x: 0, opacity: 1 })
      box((await drawn(page, MARK))[0]).forEach((side, i) => expect(side).toBeCloseTo(goal[i], 0))
      await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
      expect(await Promise.all(STAY.map((each) => drawn(page, each)))).toEqual(stay)
      await expect(button(page, to)).toHaveAttribute('aria-pressed', 'true')
      await expect(button(page, to)).toBeFocused()
      await page.evaluate('__go()')
    }
    // By key as by hand.
    await page.keyboard.press('Shift+Tab')
    await expect(button(page, ROUTES[2])).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(button(page, ROUTES[2])).toHaveAttribute('aria-pressed', 'true')
  })

  test(`a constellation picked on another route, ${name}: its card is open and in focus while the tree comes in, at its place from the first`, async ({ page, backend }) => {
    await open(page, backend, size)
    await button(page, 'math-geometry').click()
    await page.waitForTimeout(1200)
    // The trigonometry of functions needs it, on the route of algebra.
    await page.locator(`[data-tree-node="math-circles-similarity-trig"]${NOW}`).click()
    const found = 'math-trig-functions'
    const link = page.locator(`[data-tree-card]${NOW} [data-tree-leads-elsewhere="${found}"]`)
    await link.scrollIntoViewIfNeeded()
    await hold(page)
    await link.click()
    await step(page, 60)
    await expect(page.locator(`[data-tree-card="${found}"]${NOW}`)).toHaveCount(1)
    expect(await page.evaluate(`document.activeElement.dataset.treeNode + ' ' + (document.activeElement.closest('[data-motion-copy]') === null)`)).toBe(`${found} true`)
    const [under] = await drawn(page, `[data-tree-node="${found}"]${NOW}`)
    await step(page, 1500)
    const [there] = await drawn(page, `[data-tree-node="${found}"]${NOW}`)
    expect(there.y).toBe(under.y)
    expect(there.x).not.toBe(under.x)
    expect(there.y).toBeLessThan(size.height)
    await expect(page.locator('[data-tree-card]')).toHaveCount(1)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  })
}

for (const gap of [80, 120, 200]) {
  test(`pressed every ${gap} ms: one tree of the last route, to be read all the while`, async ({ page, backend }) => {
    await open(page, backend, WIDE)
    await button(page, ROUTES[0]).click()
    await page.waitForTimeout(1200)
    const rest = await drawn(page, TREE)
    await hold(page)
    for (const [n, i] of [1, 2, 3, 2, 1, 0, 3, 0].entries()) {
      await page.evaluate(`document.querySelector('[data-route="${ROUTES[i]}"]').click()`)
      for (let t = 0; t < gap; t += 40) {
        await step(page, 40)
        const trees = [...(await drawn(page, TREE)), ...(await drawn(page, LEFT_BEHIND))]
        expect(trees.length).toBeLessThanOrEqual(2)
        if (n > 1) expect(Math.max(...trees.map((each) => each.opacity))).toBeGreaterThan(0.5)
      }
    }
    await step(page, 1500)
    await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
    expect(await drawn(page, TREE)).toEqual(rest)
    expect(box((await drawn(page, MARK))[0])).toEqual(box((await drawn(page, `[data-route="${ROUTES[0]}"]`))[0]))
  })
}

test('reduced motion: a short fade in place, the ground simply there; opened by its address: no entrance', async ({ page, backend }) => {
  await open(page, backend, WIDE, '/map/math', 'reduce')
  const to = (await button(page, ROUTES[3]).getAttribute('aria-pressed')) === 'true' ? ROUTES[0] : ROUTES[3]
  await hold(page)
  await button(page, to).click()
  for (let t = 0; t < 400; t += 20) {
    for (const each of [...(await drawn(page, TREE)), ...(await drawn(page, LEFT_BEHIND))]) expect(each.x).toBe(0)
    expect(box((await drawn(page, MARK))[0])).toEqual(box((await drawn(page, `[data-route="${to}"]`))[0]))
    await step(page, 20)
  }
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  await page.evaluate('__go()')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/map/math')
  await page.locator(TREE).waitFor({ state: 'attached' })
  for (let i = 0; i < 20; i += 1) {
    expect(await page.evaluate(`document.querySelector('${TREE}').style.transform + document.querySelectorAll('[data-motion-copy]').length`)).toBe('0')
    await page.waitForTimeout(40)
  }
})

/** The brightness of every other pixel of the star map's canvas, and the colours down its middle. */
const picture = async (page: Page) => {
  // One character a pixel: as a list of numbers it is most of the test's time.
  const { light, ...rest } = await page.evaluate<{ width: number; height: number; light: string; foot: number[] }>(`(() => {
    const from = document.querySelector('[data-starmap-stage] canvas')
    const [width, height] = [from.width >> 1, from.height >> 1]
    const to = Object.assign(document.createElement('canvas'), { width: from.width, height: from.height })
    const ctx = to.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(from, 0, 0)
    const { data } = ctx.getImageData(0, 0, from.width, from.height)
    let light = ''
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) { const i = 4 * (2 * y * from.width + 2 * x); light += String.fromCharCode(Math.round((data[i] + data[i + 1] + data[i + 2]) / 3)) }
    const foot = 4 * ((from.height - 6) * from.width + (from.width >> 1))
    return { width, height, light, foot: [...data.slice(foot, foot + 3)] }
  })()`)
  return { ...rest, light: Uint8Array.from(light, (one) => one.charCodeAt(0)) }
}

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`the carousel to a far constellation, ${name}: never two sets of stars and names, and the sky and the planet below do not dim`, async ({ page, backend }) => {
    await open(page, backend, size, '/map/math?view=carousel')
    const region = () => page.evaluate<string>(`document.querySelector('[data-carousel-title]:not([data-motion-copy] *)')?.dataset.carouselRegion ?? ''`)
    const from = await region()
    await page.locator('[data-planet-toggle]').click()
    await page.waitForTimeout(500)
    await hold(page)
    const a = await picture(page)
    await page.locator('[data-planet-tab="english"]:not([data-motion-copy] *)').click()
    const frames: Awaited<ReturnType<typeof picture>>[] = []
    const at: number[] = []
    for (let t = 10; t <= 400; t += t < 160 ? 10 : 30) {
      await step(page, t - (at[at.length - 1] ?? 0))
      at.push(t)
      frames.push(await picture(page))
    }
    await step(page, 1500)
    const b = await picture(page)
    expect(await region()).not.toBe(from)
    // Over the planet, clear of its edge.
    const sky = Array.from({ length: Math.floor(a.height * 0.75) * a.width }, (_, i) => i)
    const dark = Math.min(...sky.slice(0, 5000).map((i) => a.light[i]))
    const onlyA = sky.filter((i) => a.light[i] > dark + 70 && b.light[i] < dark + 12)
    const onlyB = sky.filter((i) => b.light[i] > dark + 70 && a.light[i] < dark + 12)
    const both = sky.filter((i) => a.light[i] > dark + 25 && Math.abs(a.light[i] - b.light[i]) < 3)
    expect(onlyA.length).toBeGreaterThan(30)
    expect(onlyB.length).toBeGreaterThan(30)
    expect(both.length).toBeGreaterThan(20)
    const share = (one: typeof a, at: number[], whole: typeof a) => at.reduce((sum, i) => sum + one.light[i] - dark, 0) / at.reduce((sum, i) => sum + whole.light[i] - dark, 0)
    const middle = (all: number[]) => all.sort((one, other) => one - other)[all.length >> 1]
    const seen = frames.map((one) => ({ old: share(one, onlyA, a), next: share(one, onlyB, b), sky: middle(both.map((i) => (one.light[i] - dark) / (a.light[i] - dark))) }))
    for (const [n, { old, next, sky }] of seen.entries()) {
      expect(Math.min(old, next), `at ${at[n]} ms`).toBeLessThan(0.12)
      expect(sky, `the sky at ${at[n]} ms`).toBeGreaterThan(0.98)
      expect(sky, `the sky at ${at[n]} ms`).toBeLessThan(1.02)
      frames[n].foot.forEach((one, i) => {
        expect(one).toBeGreaterThanOrEqual(Math.min(a.foot[i], b.foot[i]) - 3)
        expect(one).toBeLessThanOrEqual(Math.max(a.foot[i], b.foot[i]) + 3)
      })
    }
    // Gone and come, not cut from one to the other.
    expect(seen[0].old).toBeGreaterThan(0.85)
    expect(seen.some(({ old }) => old > 0.2 && old < 0.8)).toBe(true)
    expect(seen.some(({ next }) => next > 0.2 && next < 0.8)).toBe(true)
    expect(seen[seen.length - 1].next).toBeGreaterThan(0.95)
  })
}
