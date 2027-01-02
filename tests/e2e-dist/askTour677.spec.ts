import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * Ask's first-time tour (#677), slimmed to its one step, is not a modal: once
 * the first answer is there Murmi points at its "Ask a teacher", and the
 * student keeps using Ask. On a phone a bubble once stood over the end of the
 * thread and a tap on "Ask a teacher" reached the bubble, not the button. The
 * thread keeps room at its end as tall as the bubble, so its newest answer
 * and the button stand clear of it.
 */
test('the tour leaves the answer’s "Ask a teacher" free to press (phone, #677)', async ({ page, backend }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const world = new StudentWorld(backend)
  const question = 'Why is the sum of the angles in a triangle 180 degrees?'
  world.sections.set(question, {
    kind: 'answer',
    steps: Array.from({ length: 6 }, (_, index) => `Step ${index + 1}: draw a line through one corner, parallel to the opposite side.`),
    answer: 'The three angles fill a straight line.',
    hints: [],
    similarExercises: [],
    knowledgePoints: [],
    suggestTeacher: true,
  })
  world.install()
  let asked: { conversationId: string } | null = null
  const request = () => ({
    requestId: 'e2e-help-677',
    conversationId: asked!.conversationId,
    status: 'assigned',
    teacherName: 'Test Teacher',
    createdAt: '2026-11-12T08:10:00Z',
  })
  backend.on('POST', '/teacher-help/request', ({ body }) => {
    asked = body as { conversationId: string }
    return { status: 200, body: request() }
  })
  backend.on('GET', '/teacher-help/conversations/{conv_id}/request', () =>
    asked
      ? { status: 200, body: request() }
      : { status: 404, body: { detail: 'This conversation was never escalated to a teacher' } },
  )
  await signInAsStudent(page)

  await page.getByRole('textbox', { name: 'Your question' }).fill(question)
  const ask = page.locator('[data-ask-surface]')
  await ask.getByRole('textbox', { name: 'Your question' }).press('Enter')
  const thread = ask.getByRole('log', { name: 'Messages' })
  await expect(thread.getByText('The three angles fill a straight line.', { exact: true })).toBeVisible()

  // The tour's one step, pointing at "Ask a teacher" under the answer.
  const bubble = ask.locator('[data-ask-tour-bubble="teacher"]')
  await expect(bubble).toBeVisible()
  await expect(bubble).toContainText("Didn't help? A real teacher can take a look.")
  const teacher = thread.getByRole('button', { name: 'Ask a teacher' })
  await expect(teacher).toBeVisible()

  // Nothing is under the bubble: the button itself takes a press where it stands.
  expect(
    await teacher.evaluate((button) => {
      const box = button.getBoundingClientRect()
      const hit = button.ownerDocument.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return hit !== null && button.contains(hit)
    }),
  ).toBe(true)

  // A press asks the teacher; it first asks how (#705), and says who will see the conversation.
  await teacher.click({ timeout: 5_000 })
  await expect(thread.getByText('The teacher will see this conversation.')).toBeVisible()
  await thread.getByRole('button', { name: 'Text answer' }).click({ timeout: 5_000 })
  const card = ask.getByRole('region', { name: 'Teacher support' })
  await expect(card).toContainText('Test Teacher will join this conversation')
  // Waiting: no time promised.
  await expect(card).toContainText("We'll let you know when a teacher picks it up")
})

/**
 * A student with no year group has a line over the composer: "Add your year
 * group to your profile ...", a link to the profile. A tour bubble once stood
 * over it on a phone (#687). The teacher's bubble keeps above the composer area.
 */
test('the tour leaves the year-group line readable and its link free to press (phone, #687)', async ({ page, backend }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const world = new StudentWorld(backend)
  world.grade = ''
  world.install()
  // Read by the profile, where the last press goes.
  backend.on('GET', '/notifications/preferences', () => ({
    status: 200,
    body: { userId: 'student', preferences: {}, dispatchEmail: true, weeklyReportEmail: true, supportedCategories: [], supportedChannels: [], updatedAt: null },
  }))
  await signInAsStudent(page)

  await page.getByRole('textbox', { name: 'Your question' }).fill('Why is the sum of the angles in a triangle 180 degrees?')
  const ask = page.locator('[data-ask-surface]')
  await ask.getByRole('textbox', { name: 'Your question' }).press('Enter')
  await expect(ask.getByRole('log', { name: 'Messages' }).getByText(/Here is how to think about it/)).toBeVisible()

  const bubble = ask.locator('[data-ask-tour-bubble="teacher"]')
  await expect(bubble).toBeVisible()
  const link = ask.getByRole('link', { name: 'Add your year group to your profile and explanations will fit you better.' })
  await expect(link).toBeVisible()
  // Where it stands, not a place on its way there from "Ask a teacher": that is over the line for its first frames.
  await expect(ask.locator('[data-ask-tour-bubble="teacher"][data-motion-travelling]')).toHaveCount(0)
  expect(
    await link.evaluate((anchor) => {
      const box = anchor.getBoundingClientRect()
      const hit = anchor.ownerDocument.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return hit !== null && anchor.contains(hit)
    }),
  ).toBe(true)
  const [linkBox, bubbleBox] = [await link.boundingBox(), await bubble.boundingBox()]
  expect(bubbleBox!.y + bubbleBox!.height).toBeLessThanOrEqual(linkBox!.y)

  // A press goes to the profile's year group; the tour is not a modal.
  await link.click({ timeout: 5_000 })
  await expect(page).toHaveURL(/\/me#/)
})
