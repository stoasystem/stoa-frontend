/**
 * Ask's first-time tour (#677), slimmed to its one step: the first time Ask
 * opens for a student new to Ask, once the first answer is there, Murmi
 * points at "Ask a teacher" under it -- "Didn't help? A real teacher can take
 * a look." -- with "Got it". The microphone and the + are no longer steps
 * (Ask's empty state says what they do).
 *
 * - Only for a student new to Ask, read from the server: no conversation
 *   before this open. The one a "Find my own star" example starts as Ask
 *   opens still counts as first.
 * - It waits for the first answer; "Ask a teacher" not open to this student
 *   ends it unseen.
 * - Not a modal: no focus taken; typing while it stands there, "Got it" and
 *   Escape end it, leaving Ask open; it does not come back in this tab.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { roomFor } from '@/features/ask/AskTour'
import { askTourProgress } from '@/features/ask/askGuide'
import { AskServerProvider } from '@/features/ask/server/askServer'
import i18n from '@/i18n'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { ChatMessage, ConversationSummary } from '@/types/chat'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'
import { withProfileRead } from '../fakes/studentProfile'

const OWNER = 'u-1'
const EXAMPLE = "We're doing sine and cosine at school"
const LINE = "Didn't help? A real teacher can take a look."
let server: FakeAskServer

function emulate({ wide = true, reducedMotion = false } = {}) {
  window.matchMedia = ((query: string) => ({
    matches: /reduce/.test(query) ? reducedMotion : wide,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as never
}

function mount(node: ReactNode) {
  const client = withProfileRead(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskServerProvider value={server}>{node}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

function summary(id: string): ConversationSummary {
  return { id, title: id, subject: 'math', grade: '8', updatedAt: '2026-11-06T10:00:00Z' }
}

/** The conversation a question starts comes back answered, under its question. */
function answeredOnCreate() {
  const create = server.conversations.createConversation.getMockImplementation()!
  server.conversations.createConversation.mockImplementation(async (payload) => {
    const made = await create(payload)
    const messages: ChatMessage[] = [
      { id: 'q-1', conversationId: made.id, role: 'student', content: payload.initialMessage ?? '', createdAt: '2026-11-12T10:00:00Z', status: 'sent' },
      { id: 'a-1', conversationId: made.id, role: 'assistant', content: 'Sine and cosine come from the unit circle.', createdAt: '2026-11-12T10:00:05Z', status: 'completed' },
    ]
    server.seed({ conversations: [{ ...made, messages }] })
    return made
  })
}

const bubble = () => document.querySelector<HTMLElement>('[data-ask-tour-bubble]')
const status = () => document.querySelector('[data-ask-tour-status]')!.textContent

/** On the map: "Find my own star", then an example, which opens Ask and goes out at once. */
async function askExample() {
  const view = mount(<AskHost browsingSubjectId="math"><p>sky</p></AskHost>)
  act(() => useAskStore.getState().offerExamples(OWNER, [EXAMPLE]))
  await userEvent.click(screen.getByRole('button', { name: EXAMPLE }))
  const ask = await screen.findByRole('dialog', { name: 'Ask' })
  return { view, ask }
}

/** On the map, opened on the list with nothing typed. */
async function openAsk() {
  const view = mount(<AskHost browsingSubjectId="math"><p>sky</p></AskHost>)
  act(() => useAskStore.getState().openWithDraft(OWNER, ''))
  const ask = await screen.findByRole('dialog', { name: 'Ask' })
  return { view, ask }
}

/** Opened on the list, then a first question typed and sent; it comes back answered. */
async function askFirstQuestion() {
  server.seed({ newConversationIds: ['typed-1'] })
  answeredOnCreate()
  const opened = await openAsk()
  const field = within(opened.ask).getByRole('textbox', { name: 'Your question' })
  await userEvent.type(field, 'What is sine?{Enter}')
  await waitFor(() => expect(bubble()?.dataset.askTourBubble).toBe('teacher'))
  return { ...opened, field }
}

beforeEach(async () => {
  vi.clearAllMocks()
  sessionStorage.clear()
  await i18n.changeLanguage('en')
  emulate()
  useAuthStore.setState({
    user: { id: OWNER, name: 'L', email: 'l@x', role: 'student' } as CurrentUser,
    accessToken: 't',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
  server.availability = { online: false, availableTeachers: 0 }
})

afterEach(() => {
  cleanup()
})

describe('who it is for', () => {
  it('is not shown to a student who has asked something before', async () => {
    server.seed({ list: [summary('mine')] })
    await openAsk()
    await waitFor(() => expect(server.conversations.getConversations).toHaveBeenCalled())
    await act(async () => {})
    expect(bubble()).toBeNull()
    expect(askTourProgress(OWNER)).toBeNull()
  })

  it('points at nothing on the empty list: no microphone or + step any more', async () => {
    await openAsk()
    await waitFor(() => expect(askTourProgress(OWNER)).toBe('teacher'))
    await act(async () => {})
    expect(bubble()).toBeNull()
    expect(status()).toBe('')
  })

  it('counts the conversation a "Find my own star" example starts on this open as the first', async () => {
    server.seed({ newConversationIds: ['found-1'] })
    answeredOnCreate()
    await askExample()
    await waitFor(() => expect(server.conversations.createConversation).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(bubble()?.dataset.askTourBubble).toBe('teacher'))
  })
})

describe('its one step', () => {
  it('waits for the first answer, then points at "Ask a teacher" under it, read out, taking no focus, with "Got it" alone', async () => {
    server.seed({ newConversationIds: ['found-1'] })
    answeredOnCreate()
    const releaseRead = server.holdNext('getConversation')
    const { ask } = await askExample()
    await waitFor(() => expect(server.conversations.createConversation).toHaveBeenCalledTimes(1))
    // No answer yet, so no "Ask a teacher": Murmi waits.
    expect(bubble()).toBeNull()
    expect(askTourProgress(OWNER)).toBe('teacher')

    releaseRead()
    await waitFor(() => expect(bubble()?.dataset.askTourBubble).toBe('teacher'))
    expect(ask.contains(bubble())).toBe(true)
    expect(within(bubble()!).getByText(LINE)).toBeTruthy()
    expect(status()).toBe(LINE)
    // "Ask a teacher" is ringed; the bubble takes no focus.
    expect(document.querySelector('[data-ask-tour="teacher"] [data-help-action] button')).not.toBeNull()
    expect(bubble()!.contains(document.activeElement)).toBe(false)
    expect(within(bubble()!).queryByRole('button', { name: 'Skip' })).toBeNull()
    expect(within(bubble()!).queryByRole('button', { name: 'Next' })).toBeNull()
    await userEvent.click(within(bubble()!).getByRole('button', { name: 'Got it' }))
    expect(bubble()).toBeNull()
    expect(askTourProgress(OWNER)).toBe('done')
  })

  it('passes over "Ask a teacher" when it is not open to this student, and ends', async () => {
    server.availability = {
      online: false,
      availableTeachers: 0,
      teacherSupport: { canRequest: false, remainingCases: 0, weeklyCases: 0, blockedReason: 'teacher_support_not_included' },
    }
    server.seed({ newConversationIds: ['found-1'] })
    answeredOnCreate()
    await askExample()
    await waitFor(() => expect(document.querySelector('[data-help-action][data-help-blocked]')).not.toBeNull())
    await waitFor(() => expect(askTourProgress(OWNER)).toBe('done'))
    expect(bubble()).toBeNull()
  })
})

describe('getting out of its way', () => {
  it('ends when the student types while it stands there', async () => {
    const { field } = await askFirstQuestion()
    await userEvent.type(field, 'And cosine?')
    expect(bubble()).toBeNull()
    expect(askTourProgress(OWNER)).toBe('done')
  })

  it('does not come back in this tab once over', async () => {
    const first = await askFirstQuestion()
    await userEvent.click(within(bubble()!).getByRole('button', { name: 'Got it' }))
    expect(status()).toBe('')
    expect(screen.getByRole('dialog', { name: 'Ask' })).toBeTruthy()
    first.view.unmount()
    resetAsk()

    server.seed({ list: [] })
    await openAsk()
    await act(async () => {})
    expect(bubble()).toBeNull()
    expect(askTourProgress(OWNER)).toBe('done')
  })

  it('ends on Escape wherever focus is, and only the tour: Ask stays open', async () => {
    await askFirstQuestion()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(bubble()).toBeNull()
    expect(askTourProgress(OWNER)).toBe('done')
    expect(screen.getByRole('dialog', { name: 'Ask' })).toBeTruthy()
  })

  it('works on the phone sheet too', async () => {
    emulate({ wide: false })
    await askFirstQuestion()
    const sheet = screen.getByRole('dialog', { name: 'Ask' })
    expect(sheet).toHaveAttribute('data-ask-surface', 'sheet')
    expect(sheet.contains(bubble())).toBe(true)
  })

  it('leaves nothing in the thread under its bubble on a phone: the thread keeps room at its end as tall as the bubble', async () => {
    emulate({ wide: false })
    // jsdom lays nothing out: the bubble is given a phone's height.
    const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.hasAttribute('data-ask-tour-bubble') ? 120 : 0
      },
    })
    try {
      server.seed({ newConversationIds: ['found-1'] })
      answeredOnCreate()
      await askExample()
      const thread = await screen.findByRole('log', { name: 'Messages' })
      await waitFor(() => expect(bubble()?.dataset.askTourBubble).toBe('teacher'))
      // The answer's end, "Ask a teacher" with it, scrolls clear of the bubble, and what is brought into view stops above it.
      const room = roomFor(120)
      await waitFor(() => expect(thread.style.paddingBottom).toBe(`${12 + room}px`))
      expect(thread.style.scrollPaddingBottom).toBe(`${room}px`)

      // The bubble gone, the room goes with it.
      await userEvent.click(within(bubble()!).getByRole('button', { name: 'Got it' }))
      expect(thread.style.paddingBottom).toBe('12px')
      expect(thread.style.scrollPaddingBottom).toBe('')
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height)
    }
  })

  it('stays with Ask in full screen (#676)', async () => {
    await askFirstQuestion()
    await userEvent.click(screen.getByRole('button', { name: i18n.t('chat:ask.fullScreen.enter') }))
    expect(screen.getByRole('dialog', { name: 'Ask' })).toHaveAttribute('data-ask-full-screen')
    expect(bubble()).not.toBeNull()
    expect(screen.getByRole('dialog', { name: 'Ask' }).contains(bubble())).toBe(true)
  })
})
