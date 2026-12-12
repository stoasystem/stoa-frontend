/**
 * The second thread's onboarding: asking Ask, then a teacher.
 *
 *   1. Ask's empty state (no conversation yet): three examples for where Ask
 *      was opened from -- the exercise on screen, else the subject (its first
 *      example the point recommended now, when there is one); a tap sends one
 *      as a new question. Under them what else Ask takes: a photo or a file
 *      with +, and the microphone only where this student may ask by voice
 *      (#697, a parent's setting).
 *   2. Choosing how a teacher helps says, at that moment, who sees the
 *      conversation: "The teacher will see this conversation."
 *   3. Waiting for a teacher promises no time: the bell says when one takes
 *      it (the backend's `teacher_takeover` notification), and the student
 *      can keep working.
 *
 * The practice stage's "stuck?" tip is in onboardingSequel586.test.tsx, Ask's
 * slimmed tour in askTour677.test.tsx.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskEmptyState } from '@/features/ask/AskConversationList'
import { askExamples } from '@/features/ask/askExamples'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { TeacherHelpAction, TeacherHelpStatusCard } from '@/features/ask/teacherHelp/TeacherHelp'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import i18n from '@/i18n'
import deChat from '@/i18n/locales/de/chat.json'
import enChat from '@/i18n/locales/en/chat.json'
import frChat from '@/i18n/locales/fr/chat.json'
import itChat from '@/i18n/locales/it/chat.json'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { HelpMode, TeacherHelpRequest, TeacherHelpStatus } from '@/types/teacherHelp'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

const OWNER = 'u-1'
let server: FakeAskServer

function emulate({ wide = true } = {}) {
  window.matchMedia = ((query: string) => ({
    matches: /reduce/.test(query) ? false : wide,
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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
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

const examples = (root: ParentNode = document) =>
  Array.from(root.querySelectorAll('[data-ask-empty] li button')).map((button) => button.textContent)

beforeEach(async () => {
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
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

describe('1. Ask’s empty state', () => {
  const t = i18n.getFixedT('en', 'chat')
  const math = enChat.ask.empty.subject.math
  const exercise = enChat.ask.empty.exercise

  it('offers three examples for the exercise on screen, else the subject', () => {
    expect(askExamples(t, { exercise: true, subject: 'math' })).toEqual([exercise.explain, exercise.hint, exercise.start])
    expect(askExamples(t, { exercise: false, subject: 'math' })).toEqual([math.first, math.check, math.practise])
    expect(askExamples(t, { exercise: false, subject: 'german' })).toEqual(Object.values(enChat.ask.empty.subject.german))
  })

  it('makes the subject’s first example the point recommended now, when there is one', () => {
    expect(askExamples(t, { exercise: false, subject: 'physics', recommendedPoint: 'Refraction' })).toEqual([
      'Explain Refraction to me',
      enChat.ask.empty.subject.physics.check,
      enChat.ask.empty.subject.physics.practise,
    ])
    // Beside an exercise, the exercise wins.
    expect(askExamples(t, { exercise: true, subject: 'physics', recommendedPoint: 'Refraction' })[0]).toBe(exercise.explain)
  })

  it('says + and the microphone where voice is on, and only + where it is off', () => {
    const view = render(
      <I18nextProvider i18n={i18n}>
        <AskEmptyState suggestions={['a', 'b', 'c']} voice onAsk={() => {}} />
      </I18nextProvider>,
    )
    expect(document.querySelector('[data-ask-empty-more]')!.textContent).toBe(
      'You can also send a photo or file with +, or tap the mic to talk.',
    )
    view.rerender(
      <I18nextProvider i18n={i18n}>
        <AskEmptyState suggestions={['a', 'b', 'c']} voice={false} onAsk={() => {}} />
      </I18nextProvider>,
    )
    expect(document.querySelector('[data-ask-empty-more]')!.textContent).toBe('You can also send a photo or file with +.')
  })

  it('lets a long example wrap rather than cut it off (German on a phone)', () => {
    const long = deChat.ask.empty.exercise.explain
    render(
      <I18nextProvider i18n={i18n}>
        <AskEmptyState suggestions={[long]} voice={false} onAsk={() => {}} />
      </I18nextProvider>,
    )
    const chip = screen.getByRole('button', { name: long })
    expect(chip.className).toContain('whitespace-normal')
    expect(chip.querySelector('.truncate')).toBeNull()
    expect(chip.style.minHeight).toBe('32px')
  })

  it('on the map, offers the subject’s examples, voice off by default, and sends a tapped one as a new question', async () => {
    server.seed({ newConversationIds: ['new-1'] })
    mount(<AskHost browsingSubjectId="math"><p>sky</p></AskHost>)
    act(() => useAskStore.getState().openWithDraft(OWNER, ''))
    const ask = await screen.findByRole('dialog', { name: 'Ask' })
    await waitFor(() => expect(examples(ask)).toHaveLength(3))
    expect(examples(ask).slice(1)).toEqual([math.check, math.practise])
    expect(ask.querySelector('[data-ask-empty-more]')!.textContent).toBe(enChat.ask.empty.more)

    await userEvent.click(within(ask).getByRole('button', { name: math.check }))
    await waitFor(() => expect(server.conversations.createConversation).toHaveBeenCalledTimes(1))
    expect(server.conversations.createConversation.mock.calls[0][0].initialMessage).toBe(math.check)
  })

  it('beside an exercise, offers questions about the exercise', async () => {
    mount(
      <StageWithAsk practice={{ context: { unitId: 'u', lessonId: 'l', challengeId: 'ch-1' } }}>
        <p>exercise</p>
      </StageWithAsk>,
    )
    await userEvent.click(await screen.findByRole('button', { name: /^Ask: / }))
    const panel = screen.getByRole('complementary', { name: 'Ask' })
    await waitFor(() => expect(examples(panel)).toEqual([exercise.explain, exercise.hint, exercise.start]))
  })

  it('has its words in all four languages, the microphone clause only in the voice line', () => {
    for (const chat of [deChat, enChat, frChat, itChat]) {
      expect(chat.ask.empty.more.length).toBeGreaterThan(0)
      expect(chat.ask.empty.moreVoice.length).toBeGreaterThan(chat.ask.empty.more.length)
      expect(Object.keys(chat.ask.empty.exercise)).toEqual(['explain', 'hint', 'start'])
      for (const subject of Object.values(chat.ask.empty.subject)) expect(Object.keys(subject)).toEqual(['first', 'check', 'practise'])
    }
  })
})

describe('2. choosing how a teacher helps', () => {
  it('says the teacher will see the conversation, as part of the choice', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <TeacherHelpAction requesting={false} teachersOnline support={null} onRequest={() => {}} />
      </I18nextProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ask a teacher' }))
    const choice = screen.getByRole('group', { name: enChat.ask.help.mode.choose })
    expect(within(choice).getByText('The teacher will see this conversation.')).toBeInTheDocument()
    expect(choice).toHaveAccessibleDescription('The teacher will see this conversation.')
  })
})

describe('3. waiting for a teacher', () => {
  const card = (status: TeacherHelpStatus, mode: HelpMode) => {
    const request: TeacherHelpRequest = { requestId: 'r1', conversationId: 'c1', status, mode, teacherName: 'Anna', createdAt: '2026-12-11T10:00:00Z' }
    return render(
      <I18nextProvider i18n={i18n}>
        <TeacherHelpStatusCard request={request} teachersOnline />
      </I18nextProvider>,
    )
  }
  const NOTE = "We'll let you know when a teacher picks it up – you can keep working in the meantime."

  it.each([
    ['pending', 'text'],
    ['pending', 'classroom'],
    ['waiting_no_teacher', 'text'],
    ['assigned', 'text'],
  ] as const)('says the bell will tell, and promises no time (%s, %s)', (status, mode) => {
    card(status, mode)
    const note = document.querySelector('[data-help-waiting-note]')!
    expect(note.textContent).toBe(NOTE)
    expect(note.textContent).not.toMatch(/\d|minute|hour|soon/i)
  })

  it.each([['in_progress'], ['resolved'], ['withdrawn'], ['expired']] as const)('says nothing of the kind once it is taken or over (%s)', (status) => {
    card(status, 'text')
    expect(document.querySelector('[data-help-waiting-note]')).toBeNull()
  })

  it('no longer says "keep going" twice on a text request', () => {
    card('pending', 'text')
    expect(screen.getByText(enChat.ask.help.body.pending)).toBeInTheDocument()
    expect(enChat.ask.help.body.pending).not.toMatch(/meantime/)
  })
})
