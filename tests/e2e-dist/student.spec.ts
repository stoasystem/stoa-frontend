import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { ACCESS_TOKEN, StudentWorld } from './support/student'

// #48 wired `GET /practice/knowledge-map` into the star map source, so a
// production build draws the student's own sky. The heading is the subject the
// read model returns - which is what makes this a test that a student lands on
// their map, rather than on the empty state they saw between #131 and #48.
const STAR_MAP_HEADING = 'Mathematics'

test('a student signs in, lands on the star map, and stays signed in across a reload', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await signInAsStudent(page)

  await expect(page.getByRole('heading', { name: STAR_MAP_HEADING })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Your question' })).toBeVisible()
  // A student who has started lands on the solar system (card 136): one planet, and it opens its sky.
  await expect(page.getByRole('link', { name: 'Mathematics, 0 of 1 lit' })).toHaveAttribute('href', '/map/math')
  expect(await page.evaluate(() => sessionStorage.getItem('stoa_tab_access_token'))).toBe(ACCESS_TOKEN)

  const sessionReads = backend.callsTo('GET', '/auth/me').length
  await page.reload()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: STAR_MAP_HEADING })).toBeVisible()
  expect(backend.callsTo('GET', '/auth/me').length, 'the reloaded page restores the session from the backend').toBeGreaterThan(
    sessionReads,
  )
})

test('an answer comes back after a reload in the middle of it, and the question is sent once', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  await signInAsStudent(page)

  // The first question starts a conversation; its answer is read to the end.
  const first = 'Why is a negative times a negative positive?'
  await page.getByRole('textbox', { name: 'Your question' }).fill(first)
  const panel = page.getByRole('dialog', { name: 'Ask' })
  await panel.getByRole('textbox', { name: 'Your question' }).press('Enter')
  const thread = panel.getByRole('log', { name: 'Messages' })
  await expect(thread.getByText(world.answerFor(first))).toBeVisible()
  const created = backend.callsTo('POST', '/conversations')
  expect(created).toHaveLength(1)
  expect(created[0].body).toMatchObject({ initialMessage: first })
  const conversationId = [...world.conversations.keys()][0]

  // The next one is held while it is written; the page is reloaded meanwhile.
  await page.goto(`/ask/${conversationId}`)
  world.autoFinishAfterReads = null
  const second = 'And a negative times a positive?'
  await panel.getByRole('textbox', { name: 'Your question' }).fill(second)
  await panel.getByRole('textbox', { name: 'Your question' }).press('Enter')
  await expect.poll(() => backend.callsTo('POST', '/conversations/{conv_id}/messages/stream').length).toBe(1)
  const key = (backend.callsTo('POST', '/conversations/{conv_id}/messages/stream')[0].body as { idempotencyKey: string })
    .idempotencyKey
  const reads = () =>
    backend.callsTo('GET', '/conversations/{conv_id}/generation').filter((call) => call.query.get('idempotencyKey') === key)
      .length
  await expect.poll(reads).toBeGreaterThan(0)

  await page.reload()
  const readsBeforeReload = reads()
  await expect.poll(reads, { message: 'the reloaded page reads the answer on' }).toBeGreaterThan(readsBeforeReload)
  world.finish(key)

  await expect(thread.getByText(world.answerFor(second))).toBeVisible()
  await expect(thread.getByText(second, { exact: true })).toHaveCount(1)
  expect(backend.callsTo('POST', '/conversations/{conv_id}/messages/stream'), 'sent again after the reload').toHaveLength(1)
})

test('a message that failed retryably is sent again as the same message, and answered once', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  await signInAsStudent(page)

  const first = 'What is a prime number?'
  await page.getByRole('textbox', { name: 'Your question' }).fill(first)
  const panel = page.getByRole('dialog', { name: 'Ask' })
  await panel.getByRole('textbox', { name: 'Your question' }).press('Enter')
  const thread = panel.getByRole('log', { name: 'Messages' })
  await expect(thread.getByText(world.answerFor(first))).toBeVisible()
  const conversationId = [...world.conversations.keys()][0]

  // The next message fails, and the backend says it may be sent again (#29).
  await page.goto(`/ask/${conversationId}`)
  world.failNextRetryably = true
  const second = 'Is 1 a prime number?'
  await panel.getByRole('textbox', { name: 'Your question' }).fill(second)
  await panel.getByRole('textbox', { name: 'Your question' }).press('Enter')
  await expect(thread.getByText('Not sent')).toBeVisible()

  await thread.getByRole('button', { name: 'Send again' }).click()
  await expect(thread.getByText(world.answerFor(second))).toBeVisible()

  const sends = backend.callsTo('POST', '/conversations/{conv_id}/messages/stream')
  expect(sends, 'the first attempt and the retry').toHaveLength(2)
  const keys = sends.map((call) => (call.body as { idempotencyKey: string }).idempotencyKey)
  expect(keys[1], 'the retry names the same message').toBe(keys[0])
  expect([...world.commands.values()].filter((command) => command.question === second)).toHaveLength(1)
  await expect(thread.getByText(second, { exact: true })).toHaveCount(1)
  await expect(thread.getByText(world.answerFor(second))).toHaveCount(1)
})

test('an answer in sections shows its steps, and a step is asked about as that part of the answer', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  const question = 'How do I solve 3x + 5 = 20?'
  world.sections.set(question, {
    kind: 'answer',
    steps: ['Subtract 5 on both sides.', 'Divide both sides by 3.'],
    answer: 'x = 5',
    hints: ['What undoes the + 5?'],
    similarExercises: ['Solve 2x + 4 = 10.'],
    knowledgePoints: [{ name: 'Linear equations', unitId: null }],
    suggestTeacher: true,
  })
  world.install()
  await signInAsStudent(page)

  await page.getByRole('textbox', { name: 'Your question' }).fill(question)
  const panel = page.getByRole('dialog', { name: 'Ask' })
  await panel.getByRole('textbox', { name: 'Your question' }).press('Enter')
  const thread = panel.getByRole('log', { name: 'Messages' })
  const steps = thread.getByRole('list', { name: 'Steps' })
  await expect(steps.getByRole('listitem')).toHaveCount(2)
  await expect(thread.getByText('x = 5', { exact: true })).toBeVisible()
  // The hint waits to be opened; the joined text is not shown beside the sections.
  await expect(thread.getByText('What undoes the + 5?')).toHaveCount(0)
  await expect(thread.getByText(world.answerFor(question))).toHaveCount(0)
  await expect(thread.getByRole('button', { name: 'Ask a teacher' })).toBeVisible()

  await steps.getByRole('button', { name: "I don't get this step (Step 2)" }).click()
  await panel.getByRole('textbox', { name: 'Your question' }).press('Enter')

  await expect.poll(() => backend.callsTo('POST', '/conversations/{conv_id}/messages/stream').length).toBe(1)
  const answerId = [...world.conversations.values()][0].messages.find((message) => message.role === 'assistant')?.id
  // The body is checked against the backend's OpenAPI document as it is sent.
  expect(backend.callsTo('POST', '/conversations/{conv_id}/messages/stream')[0].body).toMatchObject({
    content: "I don't get this step. Can you explain it another way?",
    quote: { text: 'Divide both sides by 3.', source: { kind: 'message', id: answerId, part: { section: 'steps', index: 1 } } },
  })
})

test('signing out ends the session here and on the backend', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await signInAsStudent(page)

  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('menuitem', { name: 'Log out' }).click()

  await expect(page).toHaveURL('/login')
  await expect.poll(() => backend.callsTo('POST', '/auth/logout').length).toBe(1)
  expect(backend.callsTo('POST', '/auth/logout')[0].body).toEqual({ access_token: ACCESS_TOKEN })
  expect(await page.evaluate(() => sessionStorage.getItem('stoa_tab_access_token'))).toBeNull()

  // Signed out, `/` is the sign-in form again (the address stays `/`).
  await page.goto('/')
  await expect(page.locator('input[type=password]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Mathematics' })).toHaveCount(0)
})

test('once the usage period has ended, the question box is greyed and says why, and conversations still open (#615)', async ({
  page,
  backend,
}) => {
  const world = new StudentWorld(backend)
  world.usagePeriod = { endsAt: '2026-09-28', state: 'expired', daysLeft: 0, paidBy: 'parent' }
  world.install()
  await signInAsStudent(page)

  const docked = page.getByRole('textbox', { name: 'Your question' })
  await expect(docked).toBeDisabled()
  // 卡 141：看得见的只有页顶横幅一条；提问框处的说明只给读屏，经 aria-describedby 读出。
  const banner = page.getByRole('complementary', { name: 'Usage period' })
  await expect(banner).toContainText('Your usage period has ended: asking questions and asking a teacher are paused.')
  await expect(banner).toContainText('Ask a parent to renew it.')
  await expect(page.locator('[data-usage-period-paused]')).toHaveClass(/\bsr-only\b/)
  await expect(docked).toHaveAccessibleDescription(/asking questions and asking a teacher are paused/)
  await banner.getByRole('button', { name: 'Hide until next time' }).click()
  await expect(banner).toHaveCount(0)
  await expect(docked).toBeDisabled()

  // Ask still opens, on the conversations, with its own composer greyed.
  await page.goto('/ask')
  const panel = page.getByRole('dialog', { name: 'Ask' })
  await expect(panel.getByRole('textbox', { name: 'Your question' })).toBeDisabled()
  expect(backend.callsTo('POST', '/conversations')).toHaveLength(0)
})
