import type { Page } from '@playwright/test'
import { SIZES } from './support/bubbles'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A subject's planet pressed on the home: down onto it, and up to its map. The
 * browser plays it over the page that is already there, so what is checked is
 * that it began, where it may be left, and that nothing of it stays behind.
 * Where a moment has to last, the page's animation frames are held: the map is
 * then not drawn, and the landing stands on the ground and waits for it.
 */

const OVER = '[data-landing]'
const LAYER = '[data-motion-passage="above"]'
const HOME = '[data-solar-home]'
const planet = (subjectId: string) => `${HOME}:not([data-motion-copy] *) [data-solar-planet="${subjectId}"]`
const GALAXY = '[data-starmap-galaxy-link]:not([data-motion-copy] *)'

/** The longest of what the browser plays of it now (ms); 0: nothing. */
const playing = (page: Page) =>
  page.evaluate<number>(`Math.max(0, ...document.getAnimations().filter((one) => one.id === 'landing').map((one) => one.effect.getComputedTiming().duration))`)

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], { size = 'wide', reducedMotion = 'no-preference' }: { size?: keyof typeof SIZES; reducedMotion?: 'reduce' | 'no-preference' } = {}) {
  const world = new StudentWorld(backend)
  world.neighbours = true
  world.otherSubjects = true
  world.german = true
  world.install()
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  // Counts each landing there ever was, however soon it is over.
  await page.addInitScript({
    content: `window.__landings = 0; new MutationObserver((changes) => { for (const { addedNodes } of changes) for (const node of addedNodes) if (node instanceof HTMLElement && node.matches('${OVER}')) window.__landings += 1 }).observe(document, { childList: true, subtree: true })`,
  })
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(SIZES[size])
  await signInAsStudent(page)
  await expect(page.locator(HOME)).toHaveAttribute('data-landing-ready', 'true')
}
const landings = (page: Page) => page.evaluate<number>('window.__landings')

/** Nothing of it is left: no picture over the page, no animation, and the page can be used. */
async function expectAtRest(page: Page, path: string, use: string) {
  await expect(page).toHaveURL(path)
  await expect(page.locator(OVER)).toHaveCount(0)
  await expect(page.locator(LAYER)).toBeHidden()
  expect(await playing(page)).toBe(0)
  // As without a landing: on the heading; on a phone the map takes it itself.
  const phone = page.viewportSize()!.width === SIZES.phone.width
  await expect(phone && path !== '/' ? page.locator('main [tabindex]:focus') : page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.locator(use)).toBeVisible()
  await page.locator(use).click({ trial: true })
}
const atMap = (page: Page, subjectId: string) => expectAtRest(page, `/map/${subjectId}`, GALAXY)
const atHome = (page: Page, subjectId = 'math') => expectAtRest(page, '/', planet(subjectId))

/** Pressed, with no frame drawn by the page from then on: it stands on the ground. */
async function pressAndHold(page: Page, subjectId: string) {
  await page.evaluate('__hold()')
  await page.locator(planet(subjectId)).click()
  await expect(page).toHaveURL(`/map/${subjectId}`)
  await expect(page.locator(OVER)).toHaveAttribute('data-landing', subjectId)
}

for (const size of ['wide', 'phone'] as const) {
  test(`each subject's planet is landed on, and its map is there at rest (${size})`, async ({ page, backend }) => {
    test.slow()
    await open(page, backend, { size })
    let count = 0
    for (const subjectId of ['math', 'english', 'german', 'physics']) {
      await page.locator(planet(subjectId)).click()
      await atMap(page, subjectId)
      expect(await landings(page)).toBe((count += 1))
      await expect(page.locator('[data-constellation-tree]')).toBeVisible()
      await page.locator(GALAXY).click()
      await atHome(page, subjectId)
      expect(await landings(page), 'the way back is played as well').toBe((count += 1))
    }
  })
}

test('the second time is short, and the browser\'s own buttons play it too', async ({ page, backend }) => {
  await open(page, backend)
  await pressAndHold(page, 'math')
  const full = await playing(page)
  await page.evaluate('__go()')
  await atMap(page, 'math')
  await page.goBack()
  await atHome(page)
  expect(await landings(page)).toBe(2)
  await pressAndHold(page, 'math')
  const short = await playing(page)
  expect(short).toBeGreaterThan(0)
  expect(short).toBeLessThan(full)
  await page.evaluate('__go()')
  await atMap(page, 'math')
})

test('it stands on the ground until the map is drawn, and then goes on', async ({ page, backend }) => {
  await open(page, backend)
  await pressAndHold(page, 'math')
  // Long enough for the whole flight; the map is not drawn yet.
  await page.waitForTimeout(2500)
  await expect(page.locator(OVER)).toHaveCount(1)
  await expect(page.locator(`${OVER} [data-tree-node]`)).toHaveCount(0)
  await expect(page.locator(`${OVER} [data-landing-ground="saturn"]`)).toHaveCount(1)
  await page.evaluate('__go()')
  await atMap(page, 'math')
})

test('a map that does not come ends it by itself', async ({ page, backend }) => {
  await open(page, backend)
  await pressAndHold(page, 'math')
  // Pressed again, it waits less long; then it fades, with the page's own frames.
  await page.keyboard.press('Shift')
  await page.keyboard.press('a')
  await page.waitForTimeout(2500)
  await page.evaluate('__go()')
  await atMap(page, 'math')
})

for (const [name, interrupt] of [
  ['a press', (page: Page) => page.mouse.click(640, 300)],
  ['a key', (page: Page) => page.keyboard.press('ArrowDown')],
  ['the wheel', (page: Page) => page.mouse.wheel(0, 100)],
] as const) {
  test(`${name} on the way finishes it at once, and does nothing else`, async ({ page, backend }) => {
    await open(page, backend)
    await pressAndHold(page, 'math')
    const before = await playing(page)
    await interrupt(page)
    await expect.poll(() => playing(page)).toBeLessThan(before / 2)
    await page.evaluate('__go()')
    await atMap(page, 'math')
  })
}

for (const [name, back] of [
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
  ['the browser\'s back', (page: Page) => page.evaluate('history.back()')],
] as const) {
  test(`${name} on the way turns it round`, async ({ page, backend }) => {
    await open(page, backend)
    await pressAndHold(page, 'math')
    await back(page)
    await expect(page).toHaveURL('/')
    await page.evaluate('__go()')
    await atHome(page)
    // The same one, turned round; and the planet can be pressed again.
    expect(await landings(page)).toBe(1)
    await page.locator(planet('math')).click()
    await atMap(page, 'math')
  })
}

test('pressed twice, and back and forward in a hurry: nothing stays over the page', async ({ page, backend }) => {
  await open(page, backend)
  await page.locator(planet('math')).dblclick()
  await atMap(page, 'math')
  for (const step of ['back', 'forward', 'back', 'forward', 'back']) {
    await page.evaluate(`history.${step}()`)
    await page.waitForTimeout(120)
  }
  await atHome(page)
  await page.locator(planet('english')).click()
  await expect(page).toHaveURL('/map/english')
  await page.evaluate('history.back()')
  await atHome(page, 'english')
  await page.locator(planet('english')).click()
  await atMap(page, 'english')
})

test('another window size ends it', async ({ page, backend }) => {
  await open(page, backend)
  await pressAndHold(page, 'math')
  await page.setViewportSize({ width: 1100, height: 760 })
  await expect(page.locator(OVER)).toHaveCount(0)
  await page.evaluate('__go()')
  await atMap(page, 'math')
})

test('with reduced motion nothing travels: the page fades in', async ({ page, backend }) => {
  await open(page, backend, { reducedMotion: 'reduce' })
  await pressAndHold(page, 'math')
  expect(await playing(page)).toBe(0)
  await expect(page.locator('[data-landing-ground]')).toHaveCount(0)
  await page.evaluate('__go()')
  await atMap(page, 'math')
  await page.locator(GALAXY).click()
  await atHome(page)
})

test('a new tab, an address opened directly and the keyboard are as they were', async ({ page, backend }) => {
  await open(page, backend)
  // Left to the browser; but no tab is opened here, where a page of its own would need the backend too.
  await page.evaluate(`addEventListener('click', (event) => { if (event.ctrlKey || event.metaKey) { window.__left = !event.defaultPrevented; event.preventDefault() } })`)
  await page.locator(planet('math')).click({ modifiers: ['ControlOrMeta'] })
  expect(await page.evaluate('window.__left')).toBe(true)
  await expect(page).toHaveURL('/')
  expect(await landings(page)).toBe(0)
  await page.goto('/map/math')
  await expect(page.locator('[data-constellation-tree]')).toBeVisible()
  await page.locator(GALAXY).click()
  await atHome(page)
  expect(await landings(page), 'nothing to go back over').toBe(0)
  await expect(page.locator(HOME)).toHaveAttribute('data-landing-ready', 'true')
  await page.locator(planet('math')).focus()
  await page.keyboard.press('Enter')
  await atMap(page, 'math')
  expect(await landings(page)).toBe(1)
})
