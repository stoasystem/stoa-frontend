/**
 * #789 (item 1): the virtual classroom on a phone, and its failures.
 *
 * - Below 768 px the board and the sidebar no longer fit side by side (the
 *   board's 40 % and the sidebar's 300 px overflow under about 500 px): the
 *   phone shows one at a time, switched by tabs, both kept mounted.
 * - A voice that failed or a microphone the browser refused is said on a
 *   phone too (the bar hid it under `md`), with the way to reconnect, which
 *   the wide bar offers as well.
 * - A help request that could not be read, or is not there, is said as such,
 *   not as the gold "finding a teacher".
 * - A classroom down or a failed seat offers to try again; a refusal does not.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { ClassroomVoiceProvider, type VoiceConnector, type VoiceEvents } from '@/features/classroom/classroomVoice'
import i18n from '@/i18n'
import { ClassroomPage } from '@/pages/classroom/ClassroomPage'
import { ApiError } from '@/services/api/httpClient'
import * as classroomApi from '@/services/classroom/classroomApi'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { ChatMessage, Conversation } from '@/types/chat'
import type { ClassroomPass } from '@/types/classroom'
import type { TeacherHelpRequest, TeacherHelpStatus } from '@/types/teacherHelp'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

vi.mock('@/services/classroom/classroomApi', () => ({
  enterStudentClassroom: vi.fn(),
  enterTeacherClassroom: vi.fn(),
}))
vi.mock('@/hooks/practice/useCurriculumCatalogQuery', () => ({
  useCurriculumCatalogQuery: () => ({ data: undefined, isLoading: false, isError: false }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const enterStudent = vi.mocked(classroomApi.enterStudentClassroom)
const tr = (key: string, options?: Record<string, unknown>) => i18n.t(`chat:${key}`, options)
const initialLanguage = i18n.language

const PASS: ClassroomPass = {
  whiteboardUrl: 'https://board.example.test/boards/help-c1?token=jwt',
  voice: { roomUrl: 'https://stoa.daily.example.test/stoa-help-c1', token: 'meeting-token' },
  expiresAt: new Date(Date.now() + 3 * 3_600_000).toISOString(),
}

let server: FakeAskServer

function message(id: string, role: ChatMessage['role'], content: string): ChatMessage {
  return { id, conversationId: 'c1', role, content, createdAt: '2026-11-16T10:00:00.000Z', status: 'completed' }
}

function conversation(): Conversation {
  return {
    id: 'c1',
    title: 'Fractions',
    subject: 'math',
    grade: '8',
    updatedAt: '2026-11-16T10:00:00.000Z',
    messages: [message('s1', 'student', 'How do I reduce 18/24?'), message('a1', 'assistant', 'Divide both by 6: 3/4.')],
  }
}

function help(status: TeacherHelpStatus): TeacherHelpRequest {
  return { requestId: 'r1', conversationId: 'c1', status, mode: 'classroom', teacherName: 'Frau Muster', createdAt: '2026-11-16T10:00:00.000Z' }
}

/** A voice that joins at once, hands the test its events, and counts its joins. */
function standInVoice(fail = false) {
  const joined: { events?: VoiceEvents; count: number } = { count: 0 }
  const connect: VoiceConnector = vi.fn(async (_room, events) => {
    joined.count += 1
    joined.events = events
    if (fail && joined.count === 1) throw new Error('room unreachable')
    return { setMic: vi.fn(), leave: vi.fn(async () => {}) }
  })
  return { connect, joined }
}

/** The window is this wide, for the media queries the page asks. */
function screenWidth(width: number) {
  window.matchMedia = ((query: string) => ({
    matches: !/min-width:\s*(\d+)px/.test(query) || width >= Number(query.match(/min-width:\s*(\d+)px/)?.[1]),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

function open(voice: VoiceConnector = standInVoice().connect) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/classroom/c1']}>
          <AskServerProvider value={server}>
            <ClassroomVoiceProvider value={voice}>
              <Routes>
                <Route path="/classroom/:conversationId" element={<ClassroomPage />} />
              </Routes>
            </ClassroomVoiceProvider>
          </AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  return client
}

async function bar() {
  await waitFor(() => expect(document.querySelector('[data-classroom-bar]')).not.toBeNull())
  return document.querySelector<HTMLElement>('[data-classroom-bar]')!
}

const originalMatchMedia = window.matchMedia

beforeEach(async () => {
  await i18n.changeLanguage('en')
  screenWidth(1280)
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'x@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
  server.seed({ conversations: [conversation()], helpRequests: [help('in_progress')] })
  enterStudent.mockResolvedValue(PASS)
})

afterEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  window.matchMedia = originalMatchMedia
})

afterAll(async () => {
  await i18n.changeLanguage(initialLanguage)
})

describe('on a phone', () => {
  beforeEach(() => screenWidth(375))

  it('shows the board or the conversation, switched by tabs, not both side by side', async () => {
    open()
    const tabs = await screen.findByRole('group', { name: tr('classroom.tabs.label') })
    expect(document.querySelector('[data-classroom-layout="tabs"]')).not.toBeNull()
    // No resizable split on a phone.
    expect(document.querySelector('[data-separator]')).toBeNull()

    const boardPanel = document.querySelector<HTMLElement>('[data-classroom-tab-panel="board"]')!
    const sidebar = document.querySelector<HTMLElement>('[data-classroom-tab-panel="sidebar"]')!
    expect(await within(boardPanel).findByTitle(tr('classroom.board.title'))).toHaveAttribute('src', PASS.whiteboardUrl)
    expect(boardPanel).not.toHaveAttribute('hidden')
    expect(sidebar).toHaveAttribute('hidden')

    await userEvent.click(within(tabs).getByRole('button', { name: tr('ask.title') }))
    expect(sidebar).not.toHaveAttribute('hidden')
    expect(boardPanel).toHaveAttribute('hidden')
    expect(await within(sidebar).findByText('Divide both by 6: 3/4.')).toBeInTheDocument()
    // The board stays mounted while hidden: it does not load again.
    expect(within(boardPanel).getByTitle(tr('classroom.board.title'))).toBeInTheDocument()

    await userEvent.click(within(tabs).getByRole('button', { name: tr('classroom.board.title') }))
    expect(boardPanel).not.toHaveAttribute('hidden')
  })

  // Inside the classroom, Ask told the student to open the classroom on a
  // computer, and offered to enter it (review of #793).
  it('does not offer to enter the classroom from inside it, nor say the teacher waits there', async () => {
    open()
    const tabs = await screen.findByRole('group', { name: tr('classroom.tabs.label') })
    await userEvent.click(within(tabs).getByRole('button', { name: tr('ask.title') }))
    const sidebar = document.querySelector<HTMLElement>('[data-classroom-sidebar]')!
    expect(await within(sidebar).findByText('Divide both by 6: 3/4.')).toBeInTheDocument()
    expect(await within(sidebar).findByRole('region', { name: tr('ask.help.cardLabel') })).toBeInTheDocument()

    expect(within(sidebar).queryByText(/computer or tablet/)).toBeNull()
    expect(within(sidebar).queryByRole('button', { name: tr('ask.help.classroom.enter') })).toBeNull()
    // Nor that the teacher is waiting in the classroom: the student is in it.
    expect(within(sidebar).queryByText(tr('ask.help.classroom.ready'))).toBeNull()
  })

  it('keeps the bar to what fits: no sidebar switch, leaving still named', async () => {
    open()
    const header = await bar()
    expect(header.querySelector('[data-classroom-sidebar-toggle]')).toBeNull()
    expect(within(header).getByRole('link', { name: tr('classroom.leave') })).toHaveAttribute('href', '/ask/c1')
  })

  it('says a refused microphone, not just a greyed switch, and offers to reconnect', async () => {
    const voice = standInVoice()
    open(voice.connect)
    await waitFor(() => expect(voice.joined.events).toBeDefined())
    act(() => voice.joined.events?.onMicDenied())

    const strip = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-classroom-voice-strip]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(strip).toHaveTextContent(tr('classroom.voice.micDenied'))
    // Not hidden below `md`, as the bar's voice line was.
    expect(strip.className).not.toMatch(/(^|\s)hidden(\s|$)/)

    await userEvent.click(within(strip).getByRole('button', { name: tr('classroom.voice.retry') }))
    await waitFor(() => expect(voice.joined.count).toBe(2))
  })

  it('says a voice that did not connect, and joins again when asked', async () => {
    const voice = standInVoice(true)
    open(voice.connect)
    const strip = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-classroom-voice-strip]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(strip).toHaveTextContent(tr('classroom.voice.failed'))
    await userEvent.click(within(strip).getByRole('button', { name: tr('classroom.voice.retry') }))
    await waitFor(() => expect(document.querySelector('[data-classroom-voice-strip]')).toBeNull())
    expect(voice.joined.count).toBe(2)
  })
})

/** A window whose width can change while the page is open, telling the media queries that listen. */
function resizableScreen(width: number) {
  const listeners = new Set<{ query: string; onChange: () => void }>()
  let current = width
  const matches = (query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return !min || current >= Number(min[1])
  }
  window.matchMedia = ((query: string) => ({
    get matches() {
      return matches(query)
    },
    media: query,
    onchange: null,
    addEventListener: (_type: string, onChange: () => void) => listeners.add({ query, onChange }),
    removeEventListener: (_type: string, onChange: () => void) => {
      for (const entry of listeners) if (entry.onChange === onChange) listeners.delete(entry)
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  return (next: number) => {
    current = next
    act(() => {
      for (const entry of [...listeners]) entry.onChange()
    })
  }
}

// Turning a phone (or a tablet) across 768 px swapped one layout's tree for the
// other's: the board loaded again, and the sidebar lost what was attached and
// typed, and aborted its uploads (review of #793).
describe('across 768 px', () => {
  it.each([
    [1280, 375],
    [375, 1280],
  ])('keeps the board and the sidebar mounted from %i to %i px', async (from, to) => {
    const resize = resizableScreen(from)
    open()
    const board = await screen.findByTitle(tr('classroom.board.title'))
    const sidebar = document.querySelector<HTMLElement>('[data-classroom-sidebar]')!
    if (from < 768) await userEvent.click(screen.getByRole('button', { name: tr('ask.title') }))
    const field = await within(sidebar).findByRole('textbox')
    // jsdom lays everything out at 0 x 0, so a click lands on the resize handle: focus the field instead.
    act(() => field.focus())
    await userEvent.keyboard('Is 3/4 right?')
    expect(field).toHaveValue('Is 3/4 right?')
    const picker = sidebar.querySelector<HTMLInputElement>('input[type="file"]:not([data-ask-camera])')!
    await userEvent.upload(picker, new File([new Uint8Array(2048)], 'exercise.png', { type: 'image/png' }))
    const attached = await within(sidebar).findByText('exercise.png')

    resize(to)

    expect(screen.getByTitle(tr('classroom.board.title'))).toBe(board)
    expect(document.querySelector('[data-classroom-sidebar]')).toBe(sidebar)
    expect(within(sidebar).getByRole('textbox', { hidden: true })).toBe(field)
    expect(field).toHaveValue('Is 3/4 right?')
    expect(attached).toBeInTheDocument()
  })
})

describe('on a wide screen', () => {
  it('keeps the board and the sidebar side by side', async () => {
    open()
    await screen.findByRole('complementary', { name: tr('ask.title') })
    expect(document.querySelector('[data-classroom-layout="tabs"]')).toBeNull()
    expect(screen.queryByRole('group', { name: tr('classroom.tabs.label') })).toBeNull()
  })

  it('offers to reconnect a voice that failed, in the bar', async () => {
    const voice = standInVoice(true)
    open(voice.connect)
    const header = await bar()
    const retry = await within(header).findByRole('button', { name: tr('classroom.voice.retry') })
    expect(within(header).getByText(tr('classroom.voice.failed'))).toBeInTheDocument()
    await userEvent.click(retry)
    await waitFor(() => expect(voice.joined.count).toBe(2))
    await waitFor(() => expect(within(header).queryByRole('button', { name: tr('classroom.voice.retry') })).toBeNull())
  })
})

describe('where the request stands', () => {
  it('says there is no help request on a 404, not that a teacher is being found', async () => {
    server = createFakeAskServer()
    server.seed({ conversations: [conversation()] })
    open()
    const header = await bar()
    await waitFor(() => expect(within(header).getByText(tr('classroom.status.missing'))).toBeInTheDocument())
    expect(within(header).queryByText(tr('classroom.status.waiting'))).toBeNull()
    expect(header.querySelector('[data-classroom-status]')).toHaveAttribute('data-classroom-status', 'missing')
  })

  it('says the request could not be read when reading it fails', async () => {
    server.teacherHelp.getTeacherHelpRequest.mockRejectedValue(new ApiError('down', { status: 500 }))
    open()
    const header = await bar()
    await waitFor(() => expect(within(header).getByText(tr('classroom.status.unknown'))).toBeInTheDocument())
    expect(within(header).queryByText(tr('classroom.status.waiting'))).toBeNull()
  })

  // TanStack Query puts a query with no data back to "pending" while it reads
  // again: every 4 s poll turned the bar back to the gold "finding a teacher".
  it('keeps saying it could not be read while it reads again', async () => {
    server.teacherHelp.getTeacherHelpRequest.mockRejectedValueOnce(new ApiError('down', { status: 500 }))
    const client = open()
    const header = await bar()
    await waitFor(() => expect(within(header).getByText(tr('classroom.status.unknown'))).toBeInTheDocument())

    server.teacherHelp.getTeacherHelpRequest.mockReturnValueOnce(new Promise(() => {}))
    void client.refetchQueries()
    await waitFor(() => expect(client.isFetching()).toBeGreaterThan(0))

    expect(within(header).getByText(tr('classroom.status.unknown'))).toBeInTheDocument()
    expect(within(header).queryByText(tr('classroom.status.waiting'))).toBeNull()
  })

  it('still waits, in gold, for a request that is pending', async () => {
    server.seed({ helpRequests: [help('pending')] })
    open()
    const header = await bar()
    await waitFor(() => expect(within(header).getByText(tr('classroom.status.waiting'))).toBeInTheDocument())
  })
})

describe('a classroom that did not open', () => {
  it('offers to try again when it is down, and enters once it opens', async () => {
    enterStudent.mockRejectedValueOnce(new ApiError('down', { status: 503, code: 'classroom_unavailable' }))
    open()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(tr('classroom.unavailable.title'))
    await userEvent.click(within(alert).getByRole('button', { name: tr('classroom.retry') }))
    expect(await screen.findByTitle(tr('classroom.board.title'))).toHaveAttribute('src', PASS.whiteboardUrl)
    expect(enterStudent).toHaveBeenCalledTimes(2)
  })

  // Asking again put the query back to loading: the card went, with the
  // focus on its button, until the answer came (review of #793).
  it('keeps the card, saying it tries again, with the focus on it, until the classroom opens', async () => {
    let open_: (pass: typeof PASS) => void = () => {}
    enterStudent
      .mockRejectedValueOnce(new ApiError('down', { status: 503, code: 'classroom_unavailable' }))
      .mockReturnValueOnce(new Promise((resolve) => (open_ = resolve)))
    open()
    const alert = await screen.findByRole('alert')
    await userEvent.click(within(alert).getByRole('button', { name: tr('classroom.retry') }))

    const busy = await within(alert).findByRole('button', { name: tr('classroom.retrying') })
    expect(alert).toBeInTheDocument()
    expect(busy).toHaveAttribute('aria-busy', 'true')
    expect(busy).toHaveFocus()
    expect(screen.queryByTitle(tr('classroom.board.title'))).toBeNull()

    act(() => open_(PASS))
    expect(await screen.findByTitle(tr('classroom.board.title'))).toHaveAttribute('src', PASS.whiteboardUrl)
  })

  it('keeps the card and the focus when asking again fails too', async () => {
    enterStudent.mockRejectedValue(new ApiError('down', { status: 503, code: 'classroom_unavailable' }))
    open()
    const alert = await screen.findByRole('alert')
    await userEvent.click(within(alert).getByRole('button', { name: tr('classroom.retry') }))
    await waitFor(() => expect(enterStudent).toHaveBeenCalledTimes(2))

    const again = await within(alert).findByRole('button', { name: tr('classroom.retry') })
    expect(screen.getByRole('alert')).toBe(alert)
    expect(again).toHaveFocus()
  })

  it('offers to try again after a failure of another kind', async () => {
    enterStudent.mockRejectedValueOnce(new ApiError('broken', { status: 500 }))
    open()
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('button', { name: tr('classroom.retry') })).toBeInTheDocument()
  })

  it('does not offer it for a refusal, which asking again does not change', async () => {
    enterStudent.mockRejectedValue(new ApiError('closed', { status: 409, code: 'teacher_help_request_closed' }))
    open()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(tr('classroom.refused.title'))
    expect(within(alert).queryByRole('button', { name: tr('classroom.retry') })).toBeNull()
    expect(within(alert).getByRole('link', { name: tr('classroom.unavailable.back') })).toHaveAttribute('href', '/ask/c1')
  })
})
