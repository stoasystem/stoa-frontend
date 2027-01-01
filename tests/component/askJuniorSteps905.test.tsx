/**
 * Ask in the simple tier (#905, ADR 0009), driven through the real panel with
 * only the API answered here: an answer that has just come is gone through one
 * step at a time, then stands whole; one read before, on another device, or
 * without steps is whole at once; asking about a step names the step and comes
 * back to it. And what must not change: the full tier, and the classroom.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { setAskTourProgress } from '@/features/ask/askGuide'
import { leftAtStep } from '@/features/ask/juniorSteps'
import { noteWaiting, setStepPlace, stepPlaces, stepsKey } from '@/features/ask/stepsSeen'
import { StudentClassroomSidebar } from '@/features/classroom/ClassroomSidebars'
import i18n from '@/i18n'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { ChatMessage, ChatStreamEvent, Conversation, StructuredAnswer } from '@/types/chat'
import type { StudentProfile } from '@/types/student'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

// Until the year group has a say (#900) nobody waits for the profile; from then on Ask is `reading` until it is here.
const yearGroup = vi.hoisted(() => ({ hasASay: false }))
vi.mock('@/features/interfaceTier/interfaceTier', async (orig) => {
  const real = await orig<typeof import('@/features/interfaceTier/interfaceTier')>()
  const { useStudentProfileQuery } = await import('@/hooks/student/useStudentProfileQuery')
  return {
    ...real,
    useInterfaceTier: () => {
      const tier = real.useInterfaceTier()
      const { isFetched } = useStudentProfileQuery({ enabled: true })
      return yearGroup.hasASay && !isFetched ? 'reading' : tier
    },
  }
})

let server: FakeAskServer

const SECTIONS: StructuredAnswer = {
  kind: 'answer',
  steps: ['Find a number for 3 and 4: 12.', 'Write both over 12: $\\frac{4}{12}$ and $\\frac{3}{12}$.', 'Add the tops.'],
  answer: 'It is 7 twelfths.',
  hints: ['Count in threes.'],
  similarExercises: ['Add a half and a fifth.'],
  commonMistakes: [{ text: 'Adding the bottoms.', errorCause: null }],
  knowledgePoints: [],
  quickReplies: ['Why 12?'],
}
const JOINED = '1. Find a number for 3 and 4: 12.\n2. Write both over 12.\n3. Add the tops.\n\nIt is 7 twelfths.'

function message(id: string, role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id, conversationId: 'c1', role, content, createdAt: '2026-10-29T10:00:00.000Z', status: 'completed', ...extra }
}
const question = message('s1', 'student', 'How do I add them?')
const answer = (id = 'a1', structured: StructuredAnswer | null = SECTIONS) => message(id, 'assistant', JOINED, { structured })
const aboutStep = (id: string, about: string, index: number) =>
  message(id, 'student', 'I do not get it', { quote: { text: 'x', source: { kind: 'message', id: about, part: { section: 'steps', index } } } })
const plain = (id: string) => message(id, 'assistant', 'Another way to see it.', { structured: { kind: 'followUp' } })

function readBack(messages: ChatMessage[]) {
  const conversation: Conversation = { id: 'c1', title: 'Fractions', subject: 'math', grade: '3', updatedAt: '2026-10-29T10:00:00.000Z', messages }
  server.seed({ conversations: [conversation] })
}

function tier(interfaceMode: 'simple' | 'full') {
  server.profile = { ...(server.profile as StudentProfile), interfaceMode }
}

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/ask/c1']}>
          <AskServerProvider value={server}>{node}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}
const openAsk = () => wrap(<AskHost route={{ conversationId: 'c1' }} />)

const log = () => within(screen.getByRole('log', { name: 'Messages' }))
const gotIt = () => log().findByRole('button', { name: 'Got it!' })
const announcer = () => document.querySelector('[data-ask-announcer]') as HTMLElement
const field = () => document.querySelector<HTMLTextAreaElement>('[data-ask-composer-area] textarea')!

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await i18n.changeLanguage('en')
  window.matchMedia = ((query: string) => ({
    matches: !/min-width:\s*(\d+)px/.test(query) || 1280 >= Number(query.match(/min-width:\s*(\d+)px/)?.[1]),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  yearGroup.hasASay = false
  localStorage.clear()
  server = createFakeAskServer()
  tier('simple')
})
const originalMatchMedia = window.matchMedia
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  window.matchMedia = originalMatchMedia
})

describe('an answer that has just come', () => {
  /** Asked here; the answer's end is held until `finish`. */
  async function asked(structured: StructuredAnswer) {
    readBack([])
    let finish!: () => void
    const until = new Promise<void>((resolve) => {
      finish = resolve
    })
    const written: ChatStreamEvent[] = [
      { type: 'message_start', messageId: 'a-new', role: 'assistant', createdAt: new Date().toISOString() },
      { type: 'message_delta', messageId: 'a-new', delta: JOINED },
    ]
    server.answerWith({ events: written, until, after: [{ type: 'message_done', messageId: 'a-new', status: 'completed', structured }] })
    openAsk()
    await userEvent.click(await screen.findByRole('button', { name: 'Write' }))
    readBack([question, answer('a-new', structured)])
    await userEvent.type(field(), 'How do I add them?{Enter}')
    await screen.findByText('Thinking…')
    return async () => {
      await act(async () => finish())
    }
  }

  it('shows nothing of it while it is written, then its first step only', async () => {
    const finish = await asked(SECTIONS)
    expect(log().queryByText(/12/)).toBeNull()
    expect(log().queryByRole('button', { name: 'Got it!' })).toBeNull()

    await finish()
    await gotIt()
    expect(log().getByText('Step 1 of 3')).toBeInTheDocument()
    expect(log().getByText('Find a number for 3 and 4: 12.')).toBeInTheDocument()
    expect(log().queryByText('Add the tops.')).toBeNull()
    expect(log().queryByText('It is 7 twelfths.')).toBeNull()
    // Read out as it is shown: nothing of what is still to come.
    await waitFor(() => expect(announcer()).toHaveTextContent('Step 1 of 3: Find a number for 3 and 4: 12.'))
    expect(announcer()).not.toHaveTextContent('twelfths')
    // What to say next waits for the end; the teacher does not.
    expect(log().queryByRole('button', { name: 'Why 12?' })).toBeNull()
    expect(await screen.findByRole('button', { name: 'Ask a teacher' })).toBeInTheDocument()
  })

  it('opens on its first step after Ask was closed while it was written', async () => {
    await asked(SECTIONS)
    cleanup()
    openAsk()
    await gotIt()
    expect(log().getByText('Step 1 of 3')).toBeInTheDocument()
  })

  it('with one step still keeps the answer until the step is understood', async () => {
    const finish = await asked({ ...SECTIONS, steps: ['Only this.'] })
    await finish()
    const next = await gotIt()
    expect(log().getByText('Step 1 of 1')).toBeInTheDocument()
    expect(document.querySelector('[data-junior-progress]')).toBeNull()
    expect(log().queryByText('It is 7 twelfths.')).toBeNull()
    await userEvent.click(next)
    expect(log().getByText('It is 7 twelfths.')).toBeInTheDocument()
  })

  it('without steps, or in plain words, is shown as it is', async () => {
    const finish = await asked({ kind: 'followUp' })
    await finish()
    await waitFor(() => expect(log().getByText(/It is 7 twelfths\./)).toBeInTheDocument())
    expect(log().queryByRole('button', { name: 'Got it!' })).toBeNull()
  })
})

describe('going through the steps', () => {
  beforeEach(() => noteWaiting('u-1', 'a1'))

  it('one takes the other’s place, with the focus and the words read; the answer comes last', async () => {
    readBack([question, answer()])
    openAsk()
    const next = await gotIt()
    next.focus()
    await userEvent.keyboard('{Enter}')

    expect(log().getByText('Step 2 of 3')).toBeInTheDocument()
    expect(log().queryByText('Find a number for 3 and 4: 12.')).toBeNull()
    // Its formulas typeset.
    await waitFor(() => expect(document.querySelectorAll('[data-junior-focus] .katex')).toHaveLength(2))
    expect(document.activeElement).toHaveAccessibleName('Step 2 of 3')
    expect(announcer()).toHaveTextContent('Write both over 12')
    expect(document.querySelectorAll('[data-junior-progress] [data-reached]')).toHaveLength(2)

    await userEvent.click(await gotIt())
    expect(log().queryByText('It is 7 twelfths.')).toBeNull()
    await userEvent.click(await gotIt())

    expect(log().getByRole('list', { name: 'Steps' }).children).toHaveLength(3)
    expect(log().getByText('It is 7 twelfths.')).toBeInTheDocument()
    expect(document.activeElement).toHaveAccessibleName('Answer')
    expect(announcer()).toHaveTextContent('It is 7 twelfths.')
    expect(log().queryByRole('button', { name: 'Got it!' })).toBeNull()
    expect(log().getByRole('button', { name: 'Why 12?' })).toBeInTheDocument()
  })

  it('keeps the mistakes, the hint and the exercise behind a button each', async () => {
    readBack([question, answer('a-read')])
    openAsk()
    await log().findByText('It is 7 twelfths.')
    for (const [button, words] of [
      ['Show a hint', 'Count in threes.'],
      ['What often goes wrong', 'Adding the bottoms.'],
      ['Try a similar question', 'Add a half and a fifth.'],
    ]) {
      expect(log().queryByText(words)).toBeNull()
      await userEvent.click(log().getByRole('button', { name: button }))
      expect(log().getByText(words)).toBeInTheDocument()
    }
  })

  it('is on the same step when Ask is opened again, and whole once it was finished', async () => {
    readBack([question, answer()])
    openAsk()
    await userEvent.click(await gotIt())
    cleanup()
    openAsk()
    await gotIt()
    expect(log().getByText('Step 2 of 3')).toBeInTheDocument()
    await userEvent.click(await gotIt())
    await userEvent.click(await gotIt())
    cleanup()
    openAsk()
    expect(await log().findByText('It is 7 twelfths.')).toBeInTheDocument()
    expect(log().queryByRole('button', { name: 'Got it!' })).toBeNull()
  })

  it('stays on its step when the conversation is read again after the connection was lost', async () => {
    readBack([question, answer()])
    openAsk()
    await userEvent.click(await gotIt())
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    // Offline, on it goes: the steps are all here already.
    await userEvent.click(await gotIt())
    expect(log().getByText('Step 3 of 3')).toBeInTheDocument()
    const reads = server.conversations.getConversation.mock.calls.length
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(server.conversations.getConversation.mock.calls.length).toBeGreaterThan(reads))
    expect(log().getByText('Step 3 of 3')).toBeInTheDocument()
  })

  it('is whole for another student, and on a browser that never saw it', async () => {
    useAuthStore.setState({ user: { id: 'u-2', name: 'Ben', email: 'b@example.com', role: 'student' } as CurrentUser })
    readBack([question, answer()])
    openAsk()
    expect(await log().findByText('It is 7 twelfths.')).toBeInTheDocument()
    expect(log().queryByRole('button', { name: 'Got it!' })).toBeNull()
  })

  it('an answer from before the sections keeps its text', async () => {
    readBack([question, answer('a1', null)])
    openAsk()
    expect(await log().findByText(/It is 7 twelfths\./)).toBeInTheDocument()
    expect(document.querySelector('[data-junior-answer]')).toBeNull()
  })
})

describe('Show me again', () => {
  beforeEach(() => {
    noteWaiting('u-1', 'a1')
    setStepPlace('u-1', 'a1', 1)
  })

  it('asks about the step that is up, in the open field, and leads back to it from the answer', async () => {
    readBack([question, answer()])
    openAsk()
    await userEvent.click(await log().findByRole('button', { name: 'Show me again' }))

    expect(document.querySelector('[data-ask-pending-quote]')).toHaveTextContent('Quoted · Step 2')
    expect(field()).toHaveFocus()
    expect(field()).toHaveValue("I don't get this step. Can you explain it another way?")

    readBack([question, answer(), aboutStep('s2', 'a1', 1), plain('a2')])
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(server.stream.streamConversationMessage).toHaveBeenCalled())
    expect(server.stream.streamConversationMessage.mock.calls[0][0].payload.quote?.source).toEqual({
      kind: 'message',
      id: 'a1',
      part: { section: 'steps', index: 1 },
    })
    await userEvent.click(await log().findByRole('button', { name: 'Back to step 2' }))
    expect(document.activeElement).toHaveAccessibleName('Step 2 of 3')
  })

  it('opens the field on what the student had already written', async () => {
    readBack([question, answer()])
    openAsk()
    await userEvent.click(await screen.findByRole('button', { name: 'Write' }))
    await userEvent.type(field(), 'Why 12')
    await userEvent.click(screen.getByRole('button', { name: 'Back to the choices' }))
    expect(document.querySelector('[data-composer-choices="choosing"]')).not.toBeNull()

    await userEvent.click(await log().findByRole('button', { name: 'Show me again' }))
    expect(field()).toHaveValue('Why 12')
    expect(field()).toHaveFocus()
  })
})

describe('leftAtStep', () => {
  const places = { a1: 1 }
  it('finds the answer the thread’s newest message is about', () => {
    const back = { underMessageId: 'a2', messageId: 'a1', at: 1, text: SECTIONS.steps![1] }
    expect(leftAtStep([question, answer(), aboutStep('s2', 'a1', 1), plain('a2')], places)).toEqual(back)
    // Explained in steps of its own, gone through.
    expect(leftAtStep([question, answer(), aboutStep('s2', 'a1', 1), answer('a2')], places)).toEqual(back)
    // Asked once more in their own words.
    expect(leftAtStep([question, answer(), aboutStep('s2', 'a1', 1), plain('x'), question, plain('a2')], places)).toEqual(back)
  })
  it('is nothing while that is still to go through, after a new question, or with nothing left', () => {
    expect(leftAtStep([question, answer(), aboutStep('s2', 'a1', 1), answer('a2')], { a1: 1, a2: 0 })).toBeNull()
    expect(leftAtStep([question, answer(), message('s2', 'student', 'New'), answer('a2')], places)).toBeNull()
    expect(leftAtStep([question, answer(), aboutStep('s2', 'a1', 1), plain('a2')], {})).toBeNull()
    expect(leftAtStep([question, answer()], places)).toBeNull()
  })
})

describe('what is kept', () => {
  it('only ids and numbers of unfinished answers, per account, and not without end', () => {
    for (let index = 0; index < 60; index += 1) noteWaiting('u-1', `m${index}`)
    setStepPlace('u-1', 'm59', 2)
    const kept = JSON.parse(localStorage.getItem(stepsKey('u-1'))!) as Record<string, unknown>
    expect(Object.keys(kept)).toHaveLength(50)
    expect(kept.m59).toBe(2)
    expect(stepPlaces('u-2')).toEqual({})
    localStorage.setItem(stepsKey('u-3'), '{"a":"text","b":-1,"c":1}')
    expect(stepPlaces('u-3')).toEqual({ c: 1 })
    localStorage.setItem(stepsKey('u-3'), 'not json')
    expect(stepPlaces('u-3')).toEqual({})
  })

  it('goes on in this tab when storage refuses it', () => {
    const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused')
    })
    noteWaiting('u-1', 'a1')
    setStepPlace('u-1', 'a1', 1)
    expect(stepPlaces('u-1')).toEqual({ a1: 1 })
    refuse.mockRestore()
  })
})

describe('what does not change', () => {
  const asBefore = () => {
    expect(document.querySelector('[data-junior-answer]')).toBeNull()
    expect(document.querySelector('[data-composer-choices]')).toBeNull()
    expect(document.querySelector('[data-ask-help-row]')).toBeNull()
    expect(log().getByRole('list', { name: 'Steps' }).children).toHaveLength(3)
    expect(log().getByText('It is 7 twelfths.')).toBeInTheDocument()
    expect(log().getByText('Adding the bottoms.')).toBeInTheDocument()
    expect(log().getByRole('button', { name: "I don't get this step (Step 1)" })).toBeInTheDocument()
    // A size after the leading would take the leading out of the class list.
    // At /ask the title is the page's h1 (#994); in the classroom it is an h2.
    expect(document.querySelector('[data-ask-surface] :is(h1, h2), h2')).toHaveClass('text-[15px]', 'leading-[1.3]')
    const bubble = document.querySelector<HTMLElement>('[data-quote-id="a1"]')!
    expect(bubble.style.fontSize).toBe('15px')
  }

  it('the full tier shows the whole answer at once, whatever is kept', async () => {
    tier('full')
    noteWaiting('u-1', 'a1')
    readBack([question, answer()])
    openAsk()
    await log().findByText('It is 7 twelfths.')
    asBefore()
    expect(document.querySelector('[data-message-role="assistant"]')).toContainElement(
      await screen.findByRole('button', { name: 'Ask a teacher' }),
    )
  })

  it('nor does the classroom, for a student with the simple tier', async () => {
    noteWaiting('u-1', 'a1')
    readBack([question, answer()])
    wrap(<StudentClassroomSidebar conversationId="c1" onCollapse={() => {}} />)
    await log().findByText('It is 7 twelfths.')
    asBefore()
  })

  it('opens at the end of the thread when the tier is known only after the messages', async () => {
    // The tour's own room at the end would scroll there too.
    setAskTourProgress('u-1', 'done')
    yearGroup.hasASay = true
    const release = server.holdNext('getStudentProfile')
    tier('full')
    readBack([question, answer()])
    openAsk()
    await waitFor(() => expect(server.conversations.getConversation).toHaveBeenCalled())
    await act(() => vi.advanceTimersByTimeAsync(500))
    const thread = screen.getByRole('log', { name: 'Messages' })
    // As laid out: nothing to scroll until the messages are drawn.
    Object.defineProperty(thread, 'scrollHeight', { configurable: true, get: () => (thread.querySelector('[data-quote-id]') ? 1000 : 0) })
    await act(async () => release())
    await log().findByText('It is 7 twelfths.')
    expect(thread.scrollTop).toBe(1000)
  })

  it('draws neither tier until it is known which', async () => {
    yearGroup.hasASay = true
    const release = server.holdNext('getStudentProfile')
    noteWaiting('u-1', 'a1')
    readBack([question, answer()])
    openAsk()
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(document.querySelector('[data-quote-id]')).toBeNull()
    expect(document.querySelector('[data-ask-composer-area] textarea')).toBeNull()
    await act(async () => release())
    await gotIt()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Write' })).toHaveFocus())
  })
})
