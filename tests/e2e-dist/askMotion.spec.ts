import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Ask opens out of the docked composer and goes back into it (`src/motion`),
 * in a real browser with real layout: on a phone it is dragged
 * and dropped; at rest nothing of the motion is left on it.
 */

const field = (page: Page, where: string) => page.locator(`${where} [data-composer-field]`)
const top = async (page: Page) =>
  page.locator('[data-ask-surface]').evaluate((element) => {
    const clip = /inset\((-?[\d.]+)px/.exec(element.style.clipPath)
    return element.getBoundingClientRect().top + Number(clip?.[1] ?? 0)
  })
const settled = (page: Page) => expect(page.locator('[data-ask-surface]:not([data-motion-moving])')).toBeVisible()

test('the phone sheet grows from the composer, follows the finger, and goes home', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  new StudentWorld(backend).install()
  await signInOnTheMap(page)
  const dock = (await page.locator('[data-ask-docked] [data-composer]').boundingBox())!

  await field(page, '[data-ask-docked]').fill('Why')
  await settled(page)
  await expect(field(page, '[data-ask-surface]')).toBeFocused()
  await expect(field(page, '[data-ask-surface]')).toHaveValue('Why')
  // One composer: Ask's own stands where the docked one stood.
  const own = (await page.locator('[data-ask-surface] [data-composer]').boundingBox())!
  expect(Math.abs(own.x - dock.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(own.y - dock.y)).toBeLessThanOrEqual(1)
  expect(await page.locator('[data-ask-surface]').evaluate((element) => [element.style.clipPath, element.style.willChange, element.style.transform])).toEqual(['', '', ''])

  const open = await top(page)
  const grabber = { x: 195, y: open + 8 }
  // A short drag, held still: one to one, and back.
  await page.mouse.move(grabber.x, grabber.y)
  await page.mouse.down()
  await page.mouse.move(grabber.x, grabber.y + 100, { steps: 5 })
  expect(Math.abs((await top(page)) - open - 100)).toBeLessThanOrEqual(1)
  await page.waitForTimeout(150)
  await page.mouse.up()
  await settled(page)
  expect(Math.abs((await top(page)) - open)).toBeLessThanOrEqual(1)

  // Past a quarter: closed, the draft and the cursor in the docked composer.
  await page.mouse.move(grabber.x, grabber.y)
  await page.mouse.down()
  await page.mouse.move(grabber.x, grabber.y + 260, { steps: 5 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(page.locator('[data-ask-surface]')).toHaveCount(0)
  await expect(field(page, '[data-ask-docked]')).toBeFocused()
  await expect(field(page, '[data-ask-docked]')).toHaveValue('Why')
  await expect(page.locator('[data-ask-docked] [data-composer]')).toBeVisible()
  expect(await page.locator('[data-ask-page]').evaluate((element) => element.style.transform)).toBe('')
})

test('risen Ask goes back into the composer on a desktop', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 800 })
  new StudentWorld(backend).install()
  await signInOnTheMap(page)
  await field(page, '[data-ask-docked]').fill('Why')
  await expect(page.locator('[data-ask-surface="rise"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ask-surface]')).toHaveCount(0)
  await expect(field(page, '[data-ask-docked]')).toBeFocused()
  await expect(field(page, '[data-ask-docked]')).toHaveValue('Why')
})

for (const { name, ...viewport } of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
]) {
  test(`typing goes on where it was after Ask is closed (${name})`, async ({ page, backend }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(viewport)
    new StudentWorld(backend).install()
    await signInOnTheMap(page)
    const closed = () => expect(page.locator('[data-ask-surface]')).toHaveCount(0)

    await field(page, '[data-ask-docked]').click()
    await page.keyboard.type('Hello there')
    await settled(page)
    await page.keyboard.press('Escape')
    await closed()
    await page.keyboard.type(' again')
    await settled(page)
    await expect(field(page, '[data-ask-surface]')).toHaveValue('Hello there again')

    // In the middle of the text as well, on both ways.
    for (let i = 0; i < ' there again'.length; i++) await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Escape')
    await closed()
    await page.keyboard.type(' you')
    await settled(page)
    await expect(field(page, '[data-ask-surface]')).toHaveValue('Hello you there again')
  })
}

test('nothing typed while the phone sheet goes home is lost', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  new StudentWorld(backend).install()
  await signInOnTheMap(page)
  await field(page, '[data-ask-docked]').click()
  await page.keyboard.type('Hello')
  await settled(page)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Space')
  expect(await page.locator('[data-ask-surface][data-motion-moving]').count(), 'still on its way').toBe(1)
  // Over the rest of the way and the landing; the first letter after it opens Ask again.
  await page.keyboard.type('there, how are you', { delay: 25 })
  await settled(page)
  await expect(field(page, '[data-ask-surface]')).toHaveValue('Hello there, how are you')
})
