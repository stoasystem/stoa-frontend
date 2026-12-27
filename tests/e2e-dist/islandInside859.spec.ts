import type { Page } from '@playwright/test'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/** A knowledge point from inside (#859), laid out by a real browser. */

const CHAPTER = '/chapter/reducing'

async function open(page: Page, backend: MockBackend, size: { width: number; height: number }) {
  const world = new StudentWorld(backend)
  world.install()
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto(CHAPTER)
  await expect(page.locator('[data-chapter-state="ready"] [data-isle-stop]')).toHaveCount(2)
  return world
}

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 640 }]) {
  test(`every lesson can be pressed, on its stone and on its button (${size.width} x ${size.height})`, async ({ page, backend }) => {
    await open(page, backend, size)
    for (const [i, id] of ['reducing-1', 'reducing-2'].entries()) {
      for (const part of ['.isle-button__stone', '.isle-button__words']) {
        await page.locator(`[data-isle-stop="${i}"] ${part}`).click()
        await expect(page).toHaveURL(`${CHAPTER}/${id}`)
        await page.goBack()
        await expect(page.locator('[data-isle-stop]')).toHaveCount(2)
      }
    }
    expect(await page.evaluate<number>('document.documentElement.scrollWidth')).toBeLessThanOrEqual(size.width)
  })
}

test('the last lesson done: every stone is gold, Murmi is at the rocket, and the main button leads to the map', async ({ page, backend }) => {
  await open(page, backend, { width: 1440, height: 900 })
  await page.locator('[data-isle-stop="1"]').click()
  await page.getByRole('radio', { name: 'B' }).locator('xpath=ancestor::label').click()
  await page.getByRole('button', { name: 'Check answer' }).click()
  await page.getByRole('button', { name: 'Finish lesson' }).click()
  await page.locator(`a[href="${CHAPTER}"]`).last().click()
  await expect(page.locator('[data-isle-stop][data-state="done"]')).toHaveCount(2)
  await expect(page.locator('[data-isle-murmi="2"] .isle-murmi__figure')).toBeVisible()
  await page.locator('[data-isle-goal]').click()
  await expect(page).toHaveURL('/map/math/fractions')
  // There its star lights, once.
  await expect.poll(() => backend.callsTo('POST', '/practice/knowledge-map/acknowledged-lit').length).toBe(1)
})

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`the map of a planet is that planet's alone: no constellation's name, no list, no pager; the way back is the subject's page (${size.width} x ${size.height})`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.install()
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/map/math/math-circles-similarity-trig')
    await expect(page.locator('.planet-map__isle')).toHaveCount(3)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Circles & trig')
    for (const part of ['[data-region-constellation]', '[data-starmap-index-button]', '[data-constellation-nav] [data-constellation-step]']) await expect(page.locator(part)).toHaveCount(0)
    await page.locator('[data-starmap-map-link]').click()
    await expect(page).toHaveURL('/map/math')
  })
}

test('"More about this" is a sheet on a phone, and gives the focus back', async ({ page, backend }) => {
  await open(page, backend, { width: 390, height: 844 })
  const more = page.locator('[data-island-more]')
  await more.click()
  const panel = page.getByRole('dialog', { name: 'Reducing fractions' })
  await expect(panel.locator('[data-star-quiz-take]')).toBeVisible()
  await expect(panel.locator('[data-test-out]')).toHaveCount(1)
  await expect.poll(async () => Math.round((await panel.boundingBox())!.y + (await panel.boundingBox())!.height)).toBe(844)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(more).toBeFocused()
})

test('an open card reads its chapter ahead, once', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.secondStar = true
  world.subject = 'physics'
  world.install()
  await signInAsStudent(page)
  await page.goto('/map/physics/fractions/reducing')
  await expect.poll(() => backend.callsTo('GET', '/practice/{subject_id}/{topic_id}/roadmap').length).toBe(1)
  await page.locator('[data-star-primary]').first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Reducing fractions' })).toBeVisible()
  await expect(page.locator('[data-isle-stop]')).toHaveCount(2)
  // The sky says the topic: the whole catalog is not read for it (stoa-backend#844).
  expect(backend.callsTo('GET', '/practice/curriculum/catalog')).toHaveLength(0)
  expect(backend.callsTo('GET', '/practice/{subject_id}/{topic_id}/roadmap')).toHaveLength(1)
  // Back is the map it came from; read again, the chapter still knows it.
  await page.reload()
  await expect(page.locator('[data-chapter-back]')).toHaveAttribute('href', '/map/physics/fractions')
})

test('a long German name wraps in the phone’s heading', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  const long = 'Oberflächeninhalt und Volumen zusammengesetzter Rotationskörper'
  world.locale = 'de'
  world.chapterName = long
  world.install()
  await page.setViewportSize({ width: 320, height: 700 })
  await signInAsStudent(page)
  await page.goto(CHAPTER)
  const heading = page.getByRole('heading', { level: 1, name: long })
  await expect(heading).toBeVisible()
  const words = (await heading.boundingBox())!
  expect(words.x).toBeGreaterThanOrEqual(0)
  expect(words.x + words.width).toBeLessThanOrEqual(320)
  expect(await page.evaluate<number>('document.documentElement.scrollWidth')).toBeLessThanOrEqual(320)
})
