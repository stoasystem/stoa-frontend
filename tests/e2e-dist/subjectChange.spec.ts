import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Another subject on the star map: the subjects stand side by side, so its
 * tree, its route buttons and what names it all come from the one side as the
 * last one's go to the other, and nothing round them moves. The page's
 * animation clock is held and moved by hand.
 */

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const MATH = '/map/math'
const PHYSICS = '/map/physics'
const ENGLISH = '/map/english'
const SINE = 'math-circles-similarity-trig'
const WAVES = 'physics-waves-sound-light'

const NOW = ':not([data-motion-copy] *):not([data-motion-swap="out"] *)'
const TREE = '[data-constellation-tree] > [data-tree-turn]'
const LEFT_BEHIND = '[data-constellation-tree] > [data-motion-copy]'
const HEADING = `[data-subject-heading]${NOW}`
const PILL = `[data-planet-toggle] [data-motion-swap="in"]`
const TALLY = '[data-phone-tally]'
/** What is there whatever the subject. */
const STAY = ['[data-starmap-help-corner]', '[data-starmap-zoom]', '[data-starmap-view-toggle]', '[data-constellation-tree]']

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
const goTo = (page: Page, path: string, state: object | null = null) => page.evaluate(`history.pushState(${JSON.stringify(state)}, '', '${path}'); dispatchEvent(new PopStateEvent('popstate', { state: null }))`)

type Drawn = { x: number; y: number; opacity: number; copy: boolean }
/** Where each of these is drawn, and how much of it is seen. */
const drawn = (page: Page, selector: string) =>
  page.evaluate<Drawn[]>(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((element) => {
    const { x, y, width } = element.getBoundingClientRect()
    let opacity = width > 0 && getComputedStyle(element).visibility !== 'hidden' ? 1 : 0
    for (let one = element; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity)
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, opacity, copy: element.closest('[data-motion-copy], [data-motion-swap="out"]') !== null }
  })`)
const nodes = (page: Page) => page.evaluate<string[]>(`[...document.querySelectorAll('[data-tree-node]${NOW}')].map((node) => node.dataset.treeNode)`)

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], size: typeof WIDE, path: string, { reducedMotion = 'no-preference', world: change = () => {} }: { reducedMotion?: 'reduce' | 'no-preference'; world?: (world: StudentWorld) => void } = {}) {
  const world = new StudentWorld(backend)
  world.neighbours = true
  world.otherSubjects = true
  change(world)
  world.install()
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto(path)
  await expect(page.locator('[data-constellation-tree]')).toBeVisible()
  await page.waitForTimeout(1500)
}
/** The subject pressed in the switcher, the clock held from the press on. */
async function choose(page: Page, subjectId: string) {
  await page.locator('[data-planet-toggle]').click()
  await page.waitForTimeout(400)
  await hold(page)
  await page.locator(`[data-planet-tab="${subjectId}"]${NOW}`).click()
}

for (const [name, size, words] of [
  ['wide', WIDE, [HEADING]],
  ['on a phone', PHONE, [PILL, `${TALLY}${NOW}`]],
] as const) {
  test(`another subject, ${name}: all of it one way, on and back, and nothing round it moves`, async ({ page, backend }) => {
    await open(page, backend, size, MATH)
    for (const [to, way] of [['physics', 1], ['math', -1]] as const) {
      const stay = await Promise.all(STAY.slice(0, 3).map((each) => drawn(page, each)))
      await choose(page, to)
      await step(page, 16)
      expect((await nodes(page)).every((id) => id.startsWith(to))).toBe(true)
      const [fresh] = await drawn(page, TREE)
      const [old] = await drawn(page, LEFT_BEHIND)
      expect(Math.sign(fresh.x)).toBe(way)
      expect(Math.sign(old.x)).toBe(-way)
      await step(page, 60)
      const midway = await Promise.all([TREE, ...words].map((each) => drawn(page, each)))
      for (let t = 0; t < 400; t += 40) {
        const [one] = await drawn(page, TREE)
        const [other] = await drawn(page, LEFT_BEHIND)
        if (other) expect(Math.min(one.opacity, other.opacity)).toBeLessThan(0.1)
        for (const [i, each] of STAY.slice(0, 3).entries()) expect(await drawn(page, each)).toEqual(stay[i])
        await step(page, 40)
      }
      await step(page, 1000)
      const there = await Promise.all([TREE, ...words].map((each) => drawn(page, each)))
      midway.forEach(([one], i) => {
        expect(Math.sign(one.x - there[i][0].x)).toBe(way)
        expect(there[i][0].opacity).toBe(1)
      })
      expect(there[0][0].x).toBe(0)
      await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
      expect(await page.evaluate(`document.querySelector('${TREE}').style.cssText`)).toBe('')
      // Pressed in the switcher, the focus is not lost.
      expect(await page.evaluate('document.activeElement !== document.body && document.activeElement.isConnected')).toBe(true)
      await page.evaluate('__go()')
    }
  })
}

test('the same way however it is come to: a link, back and forward', async ({ page, backend }) => {
  await open(page, backend, WIDE, MATH)
  await hold(page)
  await goTo(page, ENGLISH)
  await step(page, 16)
  expect((await drawn(page, TREE))[0].x).toBeGreaterThan(0)
  await step(page, 1500)
  await page.evaluate('history.back()')
  await expect.poll(async () => (await nodes(page))[0]).toContain('math')
  await step(page, 16)
  expect((await drawn(page, TREE))[0].x).toBeLessThan(0)
  await step(page, 1500)
  await page.evaluate('history.forward()')
  await expect.poll(async () => (await nodes(page))[0]).toContain('english')
  await step(page, 16)
  expect((await drawn(page, TREE))[0].x).toBeGreaterThan(0)
})

test('the arrow keys: over the end of a subject the next one comes from where the key says, round the end of the row too', async ({ page, backend }) => {
  await open(page, backend, WIDE, MATH)
  await page.evaluate(`document.querySelector('[data-starmap-stage]').focus()`)
  const subject = () => page.evaluate<string>(`location.pathname.split('/')[2]`)
  for (const [key, way] of [['ArrowRight', 1], ['ArrowLeft', -1]] as const) {
    // All the way round: every subject is left once, over its last constellation.
    const left: string[] = []
    for (let n = 0; n < 12 && left.length < 3; n += 1) {
      const from = await subject()
      await hold(page)
      await page.keyboard.press(key)
      await step(page, 16)
      if ((await subject()) !== from) {
        left.push(from)
        // At once with the key, not after the carousel behind it has stopped.
        await step(page, 16)
        const [tree] = await drawn(page, TREE)
        expect(Math.sign(tree.x), `${from} ${key}`).toBe(way)
      }
      await step(page, 1500)
      await page.evaluate('__go()')
    }
    expect(new Set(left).size).toBe(3)
  }
})

for (const gap of [80, 120, 200]) {
  test(`changed every ${gap} ms: one tree of the last subject, to be read all the while`, async ({ page, backend }) => {
    await open(page, backend, WIDE, MATH)
    const rest = await drawn(page, TREE)
    await hold(page)
    for (const [n, to] of [PHYSICS, ENGLISH, PHYSICS, MATH, ENGLISH, MATH].entries()) {
      await goTo(page, to)
      for (let t = 0; t < gap; t += 40) {
        await step(page, 40)
        const trees = [...(await drawn(page, TREE)), ...(await drawn(page, LEFT_BEHIND))]
        expect(trees.length).toBeLessThanOrEqual(2)
        if (n > 1) expect(Math.max(...trees.map((each) => each.opacity))).toBeGreaterThan(0.5)
        expect((await nodes(page)).every((id) => to.endsWith(id.split('-')[0]) || id === 'fractions')).toBe(true)
      }
    }
    await step(page, 1500)
    await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
    expect(await drawn(page, TREE)).toEqual(rest)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mathematics')
  })
}

test('reduced motion: a short fade in place; opened by its address: simply there', async ({ page, backend }) => {
  await open(page, backend, WIDE, MATH, { reducedMotion: 'reduce' })
  await hold(page)
  await goTo(page, PHYSICS)
  for (let t = 0; t < 400; t += 20) {
    for (const each of [...(await drawn(page, TREE)), ...(await drawn(page, LEFT_BEHIND))]) expect(each.x).toBe(0)
    await step(page, 20)
  }
  await expect(page.locator('[data-motion-copy], [data-motion-swap="out"]')).toHaveCount(0)
  await page.evaluate('__go()')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(ENGLISH)
  await page.locator(TREE).waitFor({ state: 'attached' })
  expect(await page.evaluate(`document.querySelector('${TREE}').style.cssText`)).toBe('')
})

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`a link over to the other subject, ${name}: its card is open, in sight and in focus while the tree comes in`, async ({ page, backend }) => {
    await open(page, backend, size, MATH)
    // Murmi's offer of a lighthouse, over the tree on a phone.
    await page.getByRole('button', { name: 'Maybe later' }).click()
    await page.waitForTimeout(600)
    await page.locator(`[data-tree-node="${SINE}"]`).click()
    const link = page.locator(`[data-tree-card] [data-tree-leads="${WAVES}"]`)
    await link.scrollIntoViewIfNeeded()
    await hold(page)
    await link.click()
    await step(page, 100)
    await expect(page.locator(`[data-tree-card="${WAVES}"]${NOW}`)).toHaveCount(1)
    expect(await page.evaluate(`document.activeElement.dataset.treeNode + ' ' + (document.activeElement.closest('[data-motion-copy]') === null)`)).toBe(`${WAVES} true`)
    const under = await drawn(page, `[data-tree-node="${WAVES}"]${NOW}`)
    await step(page, 1500)
    const [there] = await drawn(page, `[data-tree-node="${WAVES}"]${NOW}`)
    // It came in sideways only: the tree was scrolled to it from the first.
    expect(there.y).toBe(under[0].y)
    expect(there.x).toBeLessThan(under[0].x)
    expect(there.y).toBeLessThan(size.height)
    await expect(page.locator('[data-tree-card]')).toHaveCount(1)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  })
}

test('from a constellation’s ground to another subject: one picture for the other, with nothing sideways on top', async ({ page, backend }) => {
  await open(page, backend, WIDE, MATH)
  await goTo(page, `${MATH}/${SINE}`)
  await page.waitForTimeout(3500)
  await hold(page)
  await goTo(page, PHYSICS)
  await step(page, 80)
  expect((await drawn(page, TREE)).map(({ x }) => x)).toEqual([0])
  await expect(page.locator(LEFT_BEHIND)).toHaveCount(0)
  await step(page, 1500)
  expect((await drawn(page, TREE))[0]).toMatchObject({ x: 0, opacity: 1 })
})

test('a star waiting to light up does so on its own subject’s tree, once that is in its place', async ({ page, backend }) => {
  await open(page, backend, WIDE, PHYSICS, { world: (world) => (world.neighbourLit = 'sine') })
  const playing = page.locator('[data-lighting="playing"]')
  await expect(playing).toHaveCount(0)
  await choose(page, 'math')
  await step(page, 120)
  await expect(playing).toHaveCount(0)
  await page.evaluate('__go()')
  await expect(playing).toHaveCount(1, { timeout: 6000 })
  await expect(page.locator(LEFT_BEHIND)).toHaveCount(0)
  await expect(page.locator('[data-lighting="done"]')).toHaveCount(1)
})
