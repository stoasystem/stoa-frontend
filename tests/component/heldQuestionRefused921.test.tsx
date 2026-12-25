/**
 * A question with a quote or a file, asked from the list and refused (#921).
 * `POST /conversations` cannot carry it, so the conversation is made empty and
 * the question sent into it by the question module, while the conversation,
 * opened meanwhile, waits for that send (#263). The refusal has to reach the
 * conversation: the first time, it says why -- the day's messages, the week's
 * allowance, the usage period, a file no longer there -- as an open
 * conversation does, with "Send again" only where that can help.
 *
 * A connection that was lost says nothing of the question: the server may
 * have it, and its command decides. And a refusal is told only to the session
 * the question was asked in (ADR 0002, 0003).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeQuote, useAskQuoteStore } from '@/features/ask/practiceContext'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import i18n from '@/i18n'
import { clearPendingMessages, FAILED_MESSAGE_KEY_PREFIX, PENDING_MESSAGE_KEY_PREFIX } from '@/lib/pendingChatMessages'
import { ApiError } from '@/services/api/httpClient'
import { commandMessageIds } from '@/services/chat/commandMessageIds'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

vi.mock('@/services/files/fileApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/files/fileApi')>()),
  uploadFile: vi.fn(),
}))
// jsdom draws nothing: what a photo becomes is prepareImage508's.
vi.mock('@/services/files/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/files/prepareImage')>()),
  prepareImage: vi.fn(async (file: File) => file),
}))

import { uploadFile } from '@/services/files/fileApi'

const ACCESS = 'stoa_tab_access_token'
const QUESTION = 'Why subtract 3 first?'

let server: FakeAskServer
let streamMock: FakeAskServer['stream']['streamConversationMessage']

const refused = (status: number, code: string) => new ApiError('refused', { status, code })
const DAILY = () => refused(429, 'message_daily_limit')
const WEEKLY = () => refused(429, 'allowance_exhausted')
const PERIOD = () => refused(403, 'usage_period_ended')
const GONE = () => refused(404, 'upload_not_found')

const words = {
  daily: () => i18n.t('chat:ask.thread.dailyLimit'),
  weekly: () => i18n.t('chat:ask.thread.weeklyAllowance'),
  period: () => i18n.t('common:usagePeriod.paused'),
  gone: () => i18n.t('chat:ask.attachments.errors.sendExpired'),
  general: () => i18n.t('chat:ask.thread.answerFailed'),
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskServerProvider value={server}>
            <StageWithAsk practice={{ context: { unitId: 'u', lessonId: 'l', challengeId: 'ch-1' } }}>
              <p>exercise</p>
            </StageWithAsk>
          </AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

/** Refuse each send of the question, `ms` after it was sent, before the server stores anything. */
function refuseAfter(ms: number, error: () => unknown) {
  streamMock.mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
    throw error()
  })
}

const panel = () => within(screen.getByRole('complementary', { name: 'Ask' }))
const thread = () => within(panel().getByRole('log'))
const sendAgain = () => screen.queryByRole('button', { name: i18n.t('chat:ask.thread.sendAgain') })
const sentKeys = () => streamMock.mock.calls.map(([call]) => call.payload.idempotencyKey)

const openPanel = async () => userEvent.click(await screen.findByRole('button', { name: /^Ask: / }))

type Carried = 'a quote' | 'a file'

/** Write the question beside the exercise, with what `POST /conversations` cannot carry, and send it. */
async function askWith(carried: Carried) {
  if (carried === 'a quote') useAskQuoteStore.setState({ quote: makeQuote('2x + 3 = 7', { kind: 'challenge', id: 'ch-1' }) })
  act(() => useAskStore.getState().setDraft('u-1', QUESTION))
  mount()
  await openPanel()
  if (carried === 'a file') {
    const picker = document.querySelector<HTMLInputElement>('input[type="file"]:not([data-ask-camera])')!
    await userEvent.upload(picker, new File([new Uint8Array(2048)], 'exercise.png', { type: 'image/png' }))
    await panel().findByText('exercise.png')
  }
  await userEvent.click(panel().getByRole('textbox'))
  await userEvent.keyboard('{Enter}')
  await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(1))
  expect(server.conversations.createConversation.mock.calls[0][0]).not.toHaveProperty('initialMessage')
  expect(streamMock.mock.calls[0][0].payload).toMatchObject(
    carried === 'a file' ? { attachmentIds: [{ uploadId: 'up-1' }] } : { quote: { text: '2x + 3 = 7' } },
  )
}

const originalMatchMedia = window.matchMedia

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
  sessionStorage.clear()
  sessionStorage.setItem(ACCESS, 'token-a')
  await i18n.changeLanguage('en')
  window.matchMedia = ((query: string) => ({
    matches: !/reduce/.test(query),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as never
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token-a',
    isAuthenticated: true,
  })
  resetAsk()
  useAskQuoteStore.setState({ quote: null })
  vi.mocked(uploadFile).mockResolvedValue({
    uploadId: 'up-1',
    expiresAt: '2026-12-23T10:30:00Z',
    filename: 'exercise.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
  } as never)
  server = createFakeAskServer()
  server.availability = { online: false, availableTeachers: 0 }
  server.seed({ newConversationIds: ['new-1'] })
  streamMock = server.stream.streamConversationMessage
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  sessionStorage.clear()
  window.matchMedia = originalMatchMedia
})

describe.each<Carried>(['a quote', 'a file'])('a question with %s, refused in its new conversation', (carried) => {
  it.each([
    ['the day’s messages used up', DAILY, words.daily],
    ['the week’s allowance used up', WEEKLY, words.weekly],
  ])('says so the first time, with no "Send again": %s', async (_, error, said) => {
    refuseAfter(400, error)
    await askWith(carried)
    await advance(2500)

    expect(await thread().findByText(said())).toBeInTheDocument()
    expect(thread().getByText(QUESTION)).toBeInTheDocument()
    expect(thread().queryByText(words.general())).not.toBeInTheDocument()
    expect(sendAgain()).not.toBeInTheDocument()
    expect(streamMock).toHaveBeenCalledTimes(1)
  })

  it('pauses Ask when the usage period has ended', async () => {
    refuseAfter(400, PERIOD)
    await askWith(carried)
    server.entitlement = {
      ...server.entitlement,
      usagePeriod: { endsAt: '2026-12-22', state: 'expired', daysLeft: 0, paidBy: 'self' },
    }
    await advance(2500)

    expect(await thread().findByText(words.period())).toBeInTheDocument()
    await waitFor(() => expect(panel().getByRole('textbox')).toBeDisabled())
    expect(sendAgain()).not.toBeInTheDocument()
    expect(streamMock).toHaveBeenCalledTimes(1)
  })
})

it('says a file it carried is no longer there', async () => {
  refuseAfter(400, GONE)
  await askWith('a file')
  await advance(2500)

  expect(await thread().findByText(words.gone())).toBeInTheDocument()
  expect(thread().queryByText(words.general())).not.toBeInTheDocument()
  expect(streamMock).toHaveBeenCalledTimes(1)
})

it.each([10, 1500])('says why whenever the refusal comes: after %i ms', async (ms) => {
  refuseAfter(ms, DAILY)
  await askWith('a quote')
  await advance(ms + 2500)

  expect(await thread().findByText(words.daily())).toBeInTheDocument()
  expect(sendAgain()).not.toBeInTheDocument()
})

it('refused with Ask closed, says why once it is opened, and stays one message', async () => {
  refuseAfter(0, DAILY)
  const makeIt = server.holdNext('createConversation')
  useAskQuoteStore.setState({ quote: makeQuote('2x + 3 = 7', { kind: 'challenge', id: 'ch-1' }) })
  act(() => useAskStore.getState().setDraft('u-1', QUESTION))
  mount()
  await openPanel()
  await userEvent.click(panel().getByRole('textbox'))
  await userEvent.keyboard('{Enter}')
  await userEvent.click(panel().getByRole('button', { name: i18n.t('chat:ask.close') }))
  await act(async () => makeIt())
  await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(1))
  await advance(50)

  act(() => useAskStore.getState().select('u-1', 'new-1'))
  await openPanel()
  await advance(2500)

  expect(await thread().findByText(words.daily())).toBeInTheDocument()
  expect(thread().getAllByText(QUESTION)).toHaveLength(1)
  expect(sendAgain()).not.toBeInTheDocument()
  // Asked again on opening, as the same message: one command on the server.
  expect(sentKeys()).toEqual(['held-new-1', 'held-new-1'])
})

describe('a connection lost under the question', () => {
  const lost: Array<[string, () => unknown]> = [
    ['the network', () => new TypeError('Failed to fetch')],
    ['the gateway, at 29 seconds', () => new ApiError('Request failed with status code 504', { status: 504 })],
  ]

  it.each(lost)('shows the answer the server wrote all the same: %s', async (_, error) => {
    let cut!: () => void
    server.answerWith({ until: new Promise<void>((resolve) => (cut = resolve)), refuse: error() })
    await askWith('a quote')
    await act(async () => cut())
    await advance(3000)
    // Its command still runs: nothing is said to have failed.
    expect(thread().queryByText(i18n.t('chat:ask.thread.notSent'))).not.toBeInTheDocument()

    const { studentMessageId, assistantMessageId } = await commandMessageIds('new-1', 'held-new-1')
    const message = { conversationId: 'new-1', createdAt: '2026-12-23T10:00:00Z', status: 'completed' as const }
    server.seed({
      conversations: [
        {
          id: 'new-1',
          title: 'Equations',
          subject: 'math',
          grade: '8',
          updatedAt: '2026-12-23T10:00:05Z',
          messages: [
            { ...message, id: studentMessageId, role: 'student', content: QUESTION },
            { ...message, id: assistantMessageId, role: 'assistant', content: 'To leave 2x on its own.' },
          ],
        },
      ],
      generations: [{ conversationId: 'new-1', idempotencyKey: 'held-new-1', status: 'completed' }],
    })
    await advance(6000)

    expect(await thread().findByText('To leave 2x on its own.')).toBeInTheDocument()
    expect(thread().queryByText(words.general())).not.toBeInTheDocument()
    expect(sendAgain()).not.toBeInTheDocument()
    expect(streamMock).toHaveBeenCalledTimes(1)
  })

  it('offers "Send again", as the same message, when the server never had it', async () => {
    refuseAfter(400, () => new TypeError('Failed to fetch'))
    await askWith('a quote')
    await advance(2500)

    await userEvent.click(await screen.findByRole('button', { name: i18n.t('chat:ask.thread.sendAgain') }))
    await waitFor(() => expect(sentKeys()).toEqual(['held-new-1', 'held-new-1']))
  })
})

it('tells nothing of a refusal to the next account in the tab (ADR 0002, 0003)', async () => {
  let refuse!: () => void
  streamMock.mockImplementation(
    () => new Promise((_, reject) => (refuse = () => reject(PERIOD()))),
  )
  await askWith('a quote')
  await thread().findByText(QUESTION)
  await waitFor(() => expect(server.student.getStudentEntitlement).toHaveBeenCalled())
  const entitlementReads = server.student.getStudentEntitlement.mock.calls.length

  // Another tab signs out, and someone else signs in to this one.
  clearPendingMessages()
  sessionStorage.setItem(ACCESS, 'token-b')
  await act(async () => refuse())
  await advance(2500)

  expect(screen.queryByText(words.period())).not.toBeInTheDocument()
  expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
  expect(server.student.getStudentEntitlement).toHaveBeenCalledTimes(entitlementReads)
  expect(
    Object.keys(sessionStorage).filter(
      (key) => key.startsWith(PENDING_MESSAGE_KEY_PREFIX) || key.startsWith(FAILED_MESSAGE_KEY_PREFIX),
    ),
  ).toEqual([])
})
