import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { ADMIN, signInAt, StaffWorld } from './support/staff'
import { ACCESS_TOKEN, StudentWorld } from './support/student'
import { photo } from './support/uploads'

/**
 * The shared dialog in motion, in a real browser with real layout: centred at
 * rest with nothing of the motion on it, no scroll bar on the way, the right
 * record until it is gone, and an Escape that closes it alone.
 */

test('a row action opens out of its button and goes back into it, still about that row', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 800 })
  new StaffWorld(backend, ADMIN).install()
  const row = (n: number, name: string) => ({
    userId: `u${n}`,
    accountNumber: `STU-00${n}`,
    name,
    email: `${name.toLowerCase()}@example.test`,
    role: 'student',
    accountStatus: 'active',
    isMinor: true,
    minorKnown: true,
    createdAt: '2026-10-01T08:00:00Z',
    lastLoginAt: '2026-11-01T08:00:00Z',
    linkedAccounts: [],
    usagePeriodEndsAt: null,
  })
  backend.on('GET', '/admin/users', () => ({
    status: 200,
    body: { items: [row(1, 'Lea'), row(2, 'Tim')], count: 2, groups: { student: 2 }, nextCursor: null },
  }))
  await signInAt(page, ADMIN, '/admin/users')

  // What the dialog looks like in every frame it is there.
  await page.evaluate(`
    window.__frames = []
    const look = () => {
      const d = document.querySelector('[role="dialog"]')
      if (d) window.__frames.push({
        moving: d.hasAttribute('data-motion-moving'), clip: d.style.clipPath, text: d.textContent,
        over: [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight],
      })
      requestAnimationFrame(look)
    }
    look()
  `)
  const archive = page.getByRole('button', { name: /^Archive: Tim/ })
  await archive.click()
  const dialog = page.getByRole('dialog', { name: /Tim/ })
  await expect(page.locator('[role="dialog"]:not([data-motion-moving])')).toBeVisible()
  expect(await dialog.evaluate((element) => [element.style.clipPath, element.style.transform, element.style.opacity])).toEqual(['', '', ''])
  const box = (await dialog.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y + box.height / 2 - 400)).toBeLessThanOrEqual(1)

  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(archive).toBeFocused()

  const frames = await page.evaluate<{ moving: boolean; clip: string; text: string; over: number[] }[]>('window.__frames')
  expect(frames.filter((frame) => frame.moving && frame.clip).length).toBeGreaterThan(4)
  expect(frames.filter((frame) => !frame.text.includes('Tim'))).toEqual([])
  expect(frames.filter((frame) => frame.over[0] > 0 || frame.over[1] > 0)).toEqual([])
})

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`Escape closes a picture opened in Ask, and not Ask, at ${viewport.width}`, async ({ page, backend }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(viewport)
    const world = new StudentWorld(backend)
    world.install()
    const createdAt = '2026-10-30T08:00:00Z'
    const conversationId = 'e2e-conversation-teacher'
    const picture = { attachmentId: 'e2e-attachment-1', filename: 'sketch.jpg', mediaType: 'image/png', sizeBytes: 2048, status: 'active', createdAt }
    world.conversations.set(conversationId, {
      id: conversationId,
      subject: 'mathematics',
      grade: '8',
      createdAt,
      messages: [
        { id: 'm1', conversationId, role: 'student', content: 'I do not get step 2.', createdAt },
        { id: 'm2', conversationId, role: 'teacher', content: 'Look at the sketch.', createdAt, attachments: [picture] },
      ],
    })
    backend.on('GET', '/files/attachments/{attachment_id}/content', ({ headers }) =>
      headers.authorization === `Bearer ${ACCESS_TOKEN}`
        ? { status: 200, raw: { contentType: 'image/png', bytes: photo(1000, 700) } }
        : { status: 404, body: { detail: 'Not Found' } },
    )
    await signInAsStudent(page)
    await page.goto(`/ask/${conversationId}`)
    const thumbnail = page.getByRole('button', { name: 'Enlarge picture: sketch.jpg' })
    await thumbnail.click()
    const viewer = page.getByRole('dialog', { name: 'sketch.jpg' })
    await expect(viewer).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)
    await expect(thumbnail).toBeFocused()
    await expect(page).toHaveURL(`/ask/${conversationId}`)
  })
}
