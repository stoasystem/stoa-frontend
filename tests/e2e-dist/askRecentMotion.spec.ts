import type { Page } from '@playwright/test'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The latest conversations come up out of the docked composer and go back into
 * it (`src/motion`), in a real browser with real layout: in their place at
 * rest, caught on the way, and gone at once for what takes their place.
 */

const field = (page: Page) => page.locator('[data-ask-docked] [data-composer-field]')
const list = (page: Page) => page.locator('[data-ask-recent]:not([data-motion-copy])')
const resting = (page: Page) => page.locator('[data-ask-recent]:not([data-motion-moving])')
const rows = (page: Page) => page.locator('[data-ask-recent-conversation]')
const close = (page: Page) => page.locator('[data-ask-recent-close]')

async function start(page: Page, backend: MockBackend, viewport: { width: number; height: number }, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(viewport)
  const world = new StudentWorld(backend)
  for (const [index, content] of ['What is a common denominator?', 'Why is 0.75 equal to 3/4?', 'How do I reduce 12/18?'].entries()) {
    const id = `talk-${index}`
    const createdAt = `2026-09-2${index}T08:00:00Z`
    world.conversations.set(id, {
      id, subject: 'math', grade: '8', createdAt,
      messages: [{ id: `${id}-1`, conversationId: id, role: 'user', content, createdAt }],
    })
  }
  world.install()
  await signInOnTheMap(page)
  // Their first press reads the conversations.
  await field(page).click()
  await expect(rows(page)).toHaveCount(3)
  await expect(resting(page)).toBeVisible()
}

/** Records, frame by frame, the list while it moves, and whether it lies with anything that stands in its place. */
async function watch(page: Page) {
  await page.evaluate(`
    window.__list = []
    const look = () => {
      for (const one of document.querySelectorAll('[data-ask-recent]')) {
        const box = one.getBoundingClientRect()
        window.__list.push({
          copy: one.inert, moving: one.hasAttribute('data-motion-moving'), top: box.top, clip: one.style.clipPath, opacity: Number(one.style.opacity || 1),
          other: Boolean(document.querySelector('[data-ask-surface], [data-composer-dictation], [data-composer-menu]')),
        })
      }
      requestAnimationFrame(look)
    }
    look()
  `)
}
type Seen = { copy: boolean; moving: boolean; top: number; clip: string; opacity: number; other: boolean }
const seen = (page: Page) => page.evaluate<Seen[]>('window.__list.splice(0)')

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`the latest conversations come out of the composer and go back, at ${viewport.width}`, async ({ page, backend }) => {
    await start(page, backend, viewport)
    const composer = (await page.locator('[data-ask-docked] [data-composer]').boundingBox())!
    const place = (await list(page).boundingBox())!
    expect(Math.abs(place.x - composer.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(place.width - composer.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(place.y + place.height + 8 - composer.y)).toBeLessThanOrEqual(1)

    await watch(page)
    await close(page).click()
    await expect(list(page)).toHaveCount(0)
    await expect(field(page)).toBeFocused()
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
    const closing = (await seen(page)).filter((frame) => frame.moving)
    expect(closing.length).toBeGreaterThan(2)
    expect(closing.every((frame) => frame.copy && frame.top >= place.y - 1 && frame.top <= composer.y + 1)).toBe(true)

    await field(page).click()
    await expect(resting(page)).toBeVisible()
    const opening = (await seen(page)).filter((frame) => frame.moving)
    expect(opening.length).toBeGreaterThan(2)
    expect(opening.every((frame) => !frame.copy && /^inset/.test(frame.clip) && frame.top >= place.y - 1 && frame.top <= composer.y + 1)).toBe(true)
    expect(await list(page).boundingBox()).toEqual(place)
    expect(await list(page).getAttribute('style')).toBeFalsy()
    expect(await page.locator('html').evaluate((root) => root.scrollWidth)).toBeLessThanOrEqual(viewport.width)

    // A press elsewhere, on the open sky.
    await seen(page)
    await page.mouse.click(viewport.width / 2, 260)
    await expect(page.locator('[data-ask-recent]')).toHaveCount(0)
    expect((await seen(page)).filter((frame) => frame.moving && frame.copy).length).toBeGreaterThan(2)
  })

  test(`caught on the way they go on from there, and make way at once, at ${viewport.width}`, async ({ page, backend }) => {
    await start(page, backend, viewport)
    await watch(page)
    // The × and the field again and again, each before the last is done.
    for (let k = 0; k < 4; k += 1) {
      await close(page).click({ force: true })
      await field(page).click()
    }
    await expect(resting(page)).toHaveCount(1)
    await expect(page.locator('[data-ask-recent]')).toHaveCount(1)
    // A double press as they come up is the field's, not the pill's passing under it.
    await close(page).click()
    await field(page).dblclick()
    await expect(resting(page)).toBeVisible()
    await expect(page.locator('[data-ask-surface]')).toHaveCount(0)

    // The add menu and the microphone's bubble stand in the same place.
    await seen(page)
    await page.locator('[data-ask-docked] [data-composer-add]').click()
    await expect(page.locator('[data-composer-menu]')).toBeVisible()
    await page.keyboard.press('Escape')
    await field(page).click()
    await expect(resting(page)).toBeVisible()
    const mic = page.locator('[data-ask-docked] [data-composer-mic]')
    if (await mic.count()) {
      await mic.click()
      await expect(page.locator('[data-composer-dictation]')).toBeVisible()
      await mic.click()
      await field(page).click()
      await expect(resting(page)).toBeVisible()
    }

    // Chosen halfway up: Ask on it, and nothing left of the list.
    await close(page).click()
    await field(page).click()
    await rows(page).first().dispatchEvent('click')
    await expect(page.locator('[data-ask-surface]')).toHaveAttribute('data-ask-conversation', 'talk-2')
    await expect(page.locator('[data-ask-surface]:not([data-motion-moving])')).toBeVisible()
    expect((await seen(page)).filter((frame) => frame.other)).toEqual([])
  })

  test(`typing over them loses no letter, at ${viewport.width}`, async ({ page, backend }) => {
    await start(page, backend, viewport)
    await watch(page)
    await close(page).click()
    await field(page).click()
    await page.keyboard.type('Why is that so', { delay: 5 })
    await expect(page.locator('[data-ask-surface] [data-composer-field]')).toHaveValue('Why is that so')
    await expect(page.locator('[data-ask-recent]')).toHaveCount(0)
    expect((await seen(page)).filter((frame) => frame.other)).toEqual([])
  })
}

test('with the keyboard they are simply gone, and the cursor is back in the field', async ({ page, backend }) => {
  await start(page, backend, { width: 1280, height: 800 })
  await watch(page)
  await page.keyboard.press('ArrowDown')
  await expect(rows(page).first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ask-recent]')).toHaveCount(0)
  await expect(field(page)).toBeFocused()
  expect((await seen(page)).filter((frame) => frame.moving)).toEqual([])
})

test('with less motion asked for, they fade where they stand', async ({ page, backend }) => {
  await start(page, backend, { width: 390, height: 844 }, 'reduce')
  const place = (await list(page).boundingBox())!
  await watch(page)
  await close(page).click()
  await expect(page.locator('[data-ask-recent]')).toHaveCount(0)
  await field(page).click()
  await expect(resting(page)).toBeVisible()
  const frames = (await seen(page)).filter((frame) => frame.moving)
  expect(frames.filter((frame) => frame.opacity > 0.05 && frame.opacity < 0.95).length).toBeGreaterThan(4)
  expect(frames.every((frame) => frame.clip === '' && Math.abs(frame.top - place.y) <= 1)).toBe(true)
})
