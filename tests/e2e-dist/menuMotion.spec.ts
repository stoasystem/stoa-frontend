import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Menus and the bell's panel in motion (`src/motion`), in a real browser with
 * real layout: out of what opened them and back, in their place at rest, and
 * gone for the page the moment they close, whatever is still to be seen.
 */

/** Records, frame by frame, every surface that is moving. */
async function watch(page: Page) {
  await page.evaluate(`
    window.__moving = []
    const look = () => {
      for (const one of document.querySelectorAll('[data-motion-moving]')) {
        const box = one.getBoundingClientRect()
        window.__moving.push({ copy: one.inert, left: box.left, top: box.top, width: box.width, height: box.height, clip: one.style.clipPath, opacity: Number(one.style.opacity) })
      }
      requestAnimationFrame(look)
    }
    look()
  `)
}
type Seen = { copy: boolean; left: number; top: number; width: number; height: number; clip: string; opacity: number }
const seen = (page: Page) => page.evaluate<Seen[]>('window.__moving.splice(0)')

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`the account menu opens out of the avatar and goes back, at ${viewport.width}`, async ({ page, backend }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(viewport)
    new StudentWorld(backend).install()
    await signInAsStudent(page)
    await watch(page)
    const avatar = page.getByRole('button', { name: 'Account' }).first()
    const menu = page.getByRole('menu')

    // Before it opens: under an open menu the page is hidden from roles.
    const at = (await avatar.boundingBox())!
    await avatar.click()
    await expect(page.locator('[role="menu"]:not([data-motion-moving])')).toBeVisible()
    const box = (await menu.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(at.y + at.height)
    const opening = await seen(page)
    expect(opening.length).toBeGreaterThan(2)
    // Measured where the popper put it, not where it first lay: off the top of the screen.
    for (const frame of opening) {
      expect(frame.clip).toMatch(/^inset/)
      // What is to be seen of it lies between the avatar and its own place.
      const [top, right, , left] = /^inset\(([^)]*?)(?: round|\))/.exec(frame.clip)![1].split(' ').map((side) => Math.max(0, Number.parseFloat(side)))
      expect(frame.top + top).toBeGreaterThanOrEqual(at.y - 2)
      expect(frame.left + (left ?? right)).toBeGreaterThanOrEqual(box.x - 2)
      // Over the last 8 px of the way the clip lets the shadow out, and with it what is still carried that far.
      expect(frame.left + frame.width - right).toBeLessThanOrEqual(Math.max(box.x + box.width, at.x + at.width) + 8)
    }

    // A press outside: the menu is gone at once, a copy of it goes home, and focus is on the avatar.
    await page.mouse.click(viewport.width / 2, viewport.height - 200)
    await expect(menu).toHaveCount(0)
    await expect(avatar).toBeFocused()
    await expect(page.locator('[data-motion-moving]')).toHaveCount(0)
    const closing = await seen(page)
    expect(closing.length).toBeGreaterThan(2)
    expect(closing.every((frame) => frame.copy && Math.abs(frame.width - box.width) <= 1 && Math.abs(frame.height - box.height) <= 1)).toBe(true)
  })
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`the notifications open out of the bell and go back, at ${viewport.width}`, async ({ page, backend }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(viewport)
    new StudentWorld(backend).install()
    await signInAsStudent(page)
    await watch(page)
    const bell = page.getByRole('button', { name: /^Notifications/ }).first()
    const panel = page.getByRole('dialog', { name: 'Notifications' })
    await bell.click()
    await expect(page.locator('[data-notification-panel]:not([data-motion-moving])')).toBeVisible()
    const box = (await panel.boundingBox())!
    expect((await seen(page)).filter((frame) => frame.clip).length).toBeGreaterThan(3)

    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(bell).toBeFocused()
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
    const closing = await seen(page)
    expect(closing.length).toBeGreaterThan(2)
    // The copy starts where the panel was, though the bar around it is blurred.
    expect(Math.abs(closing[0].width - box.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(closing[0].top - box.y)).toBeLessThanOrEqual(24)

    // The bell again and again: it ends open, once.
    for (let press = 0; press < 5; press += 1) {
      await bell.click()
      await page.waitForTimeout(50)
    }
    await expect(page.locator('[data-notification-panel]:not([data-motion-moving])')).toHaveCount(1)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  })
}

test('with the keyboard a menu is simply there and gone, and pressed again and again it ends open', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 800 })
  new StudentWorld(backend).install()
  // The account page, where it ends, asks for them.
  backend.on('GET', '/notifications/preferences', () => ({
    status: 200,
    body: { userId: 'student', preferences: {}, dispatchEmail: true, weeklyReportEmail: true, supportedCategories: [], supportedChannels: [], updatedAt: null },
  }))
  await signInAsStudent(page)
  const avatar = page.getByRole('button', { name: 'Account' }).first()
  await avatar.focus()
  await watch(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page.getByRole('menuitem').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(avatar).toBeFocused()
  expect(await seen(page)).toEqual([])

  const box = (await avatar.boundingBox())!
  for (let press = 0; press < 5; press += 1) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    // Shorter than the way in or out, so each press catches the one before.
    await page.waitForTimeout(50)
  }
  await expect(page.locator('[role="menu"]:not([data-motion-moving])')).toHaveCount(1)
  await expect(page.locator('[data-motion-moving]')).toHaveCount(0)
  expect((await seen(page)).length).toBeGreaterThan(4)

  // What is chosen is done at once, while the menu is still to be seen going.
  await page.getByRole('menuitem').first().click()
  await expect(page).toHaveURL(/\/me/)
})

test('with less motion asked for, it fades where it stands', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  new StudentWorld(backend).install()
  await signInAsStudent(page)
  await watch(page)
  await page.getByRole('button', { name: 'Account' }).first().click()
  await expect(page.locator('[role="menu"]:not([data-motion-moving])')).toBeVisible()
  const opening = await seen(page)
  // The build writes the 200 ms as `.2s`: it is still a fade there, not a cut.
  expect(opening.filter((frame) => frame.opacity > 0.05 && frame.opacity < 0.95).length).toBeGreaterThan(2)
  expect(opening.every((frame) => frame.clip === '' && Math.abs(frame.left - opening[0].left) < 1)).toBe(true)
})

// It comes out of the button's corner, over the button: neither letting go there nor a second press is for the menu.
test('letting go of the button chooses nothing in the menu coming out over it, and a quick second press closes it', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  new StudentWorld(backend).install()
  await page.goto('/login')
  const button = page.locator('button[aria-haspopup="menu"]').first()
  const at = (await button.boundingBox())!
  const press = async (held: number) => {
    await page.mouse.move(at.x + at.width / 2, at.y + at.height * 0.8)
    await page.mouse.down()
    await page.waitForTimeout(held)
    await page.mouse.up()
  }
  for (const held of [20, 40, 60]) {
    await press(held)
    await expect(page.locator('[role="menu"]:not([data-motion-moving])')).toBeVisible()
    await press(20)
    await expect(page.getByRole('menu')).toHaveCount(0)
  }
})
