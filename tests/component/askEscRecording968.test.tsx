/**
 * Esc while a voice question is recording (#968): the first Esc puts the
 * recording away and nothing else -- Ask stays open, the keyboard goes back to
 * the microphone, the field keeps its words -- and the next Esc closes Ask.
 * In every place Ask is: risen over the planet on a desktop, the panel beside
 * the map, full screen, beside an exercise, and the modal sheet a phone opens
 * from the planet (whose Esc is heard on the document, another path).
 *
 * The recording itself is a stand-in (`fakeWebAudio.ts`), as in
 * `voiceQuestion697.test.tsx`, where Esc putting it away is pinned on its own.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import { getMyVoiceQuestions } from '@/services/student/voiceQuestionsApi'
import i18n from '@/i18n'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'
import { FakeAudioWorkletNode, installWebAudio, removeWebAudio } from './fakeWebAudio'

// The student may ask by voice; what was said never comes back: the recording is put away first.
vi.mock('@/services/student/voiceQuestionsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/voiceQuestionsApi')>()),
  getMyVoiceQuestions: vi.fn(async () => ({ allowed: true })),
  transcribeVoiceQuestion: vi.fn(() => new Promise<string>(() => {})),
}))
vi.mock('@/hooks/notifications/useNotificationsQuery', () => ({
  useNotificationsQuery: () => ({ data: { items: [] }, isLoading: false, isError: false }),
  useUnreadNotificationCountQuery: () => ({ data: 0 }),
  useMarkNotificationReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveNotificationMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled' }),
}))

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const trackStopped = vi.fn()
const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: trackStopped }] }) as unknown as MediaStream)

let server: FakeAskServer

function emulateWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return {
      matches: query.includes('prefers-reduced-motion') ? false : !min || width >= Number(min[1]),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }
  }) as typeof window.matchMedia
}

function mount(width: number, node: ReactNode) {
  emulateWidth(width)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/planet/math']}>
          <AskServerProvider value={server}>{node}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

const planet = (
  <AskHost>
    <button type="button">Rotate the planet</button>
  </AskHost>
)

const dockedField = () => within(document.querySelector<HTMLElement>('[data-ask-docked]')!).getByRole('textbox')
const voiceBubble = () => document.querySelector<HTMLElement>('[data-composer-voice]')
const surface = () => document.querySelector<HTMLElement>('[data-ask-surface]')

/**
 * Starts a recording in Ask's own composer, inside `ask`, with words already
 * in the field; presses Esc once and checks only the recording went; presses
 * it again and returns, for the caller to check Ask is closed.
 */
async function escTwice(ask: () => HTMLElement) {
  const field = await within(ask()).findByRole('textbox', { name: 'Your question' })
  await userEvent.clear(field)
  await userEvent.type(field, 'My words')
  const mic = await within(ask()).findByRole('button', { name: 'Ask by voice' })
  await userEvent.click(mic)
  await within(ask()).findByRole('button', { name: 'Stop recording' })
  act(() => FakeAudioWorkletNode.instances[FakeAudioWorkletNode.instances.length - 1].hear(1))
  expect(voiceBubble()).not.toBeNull()

  await userEvent.keyboard('{Escape}')

  await waitFor(() => expect(voiceBubble()).toBeNull())
  expect(trackStopped).toHaveBeenCalled()
  // Ask is still open, the microphone has the keyboard, the field its words.
  expect(ask()).toBeInTheDocument()
  expect(within(ask()).getByRole('button', { name: 'Ask by voice' })).toHaveFocus()
  expect(within(ask()).getByRole('textbox', { name: 'Your question' })).toHaveValue('My words')

  await userEvent.keyboard('{Escape}')
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  Object.defineProperty(window.navigator, 'userAgent', { value: WINDOWS, configurable: true })
  Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  installWebAudio()
  trackStopped.mockReset()
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
  const c1 = { id: 'c1', title: 'Linear equations', subject: 'math', grade: '8', updatedAt: '2026-12-20T10:00:00.000Z' }
  server.seed({ conversations: [{ ...c1, messages: [] }], list: [c1] })
})

const originalMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = originalMatchMedia
  Reflect.deleteProperty(window.navigator, 'userAgent')
  Reflect.deleteProperty(window.navigator, 'mediaDevices')
  removeWebAudio()
  sessionStorage.clear()
  vi.clearAllMocks()
})

describe('Esc while recording puts only the recording away; the next Esc closes Ask (#968)', () => {
  it('risen over the planet on a desktop', async () => {
    mount(1280, planet)
    await userEvent.type(dockedField(), 'W')
    const risen = screen.getByRole('dialog', { name: 'Ask' })

    await escTwice(() => risen)

    expect(surface()).toBeNull()
  })

  it('in the panel beside the map', async () => {
    mount(1280, planet)
    await userEvent.type(dockedField(), 'W')
    act(() => useAskStore.getState().moveBeside('u-1', null))
    const beside = screen.getByRole('complementary', { name: 'Ask' })

    await escTwice(() => beside)

    expect(surface()).toBeNull()
  })

  it('full screen', async () => {
    mount(1280, planet)
    await userEvent.type(dockedField(), 'W')
    const risen = screen.getByRole('dialog', { name: 'Ask' })
    await userEvent.click(within(risen).getByRole('button', { name: 'Full screen' }))
    expect(risen).toHaveAttribute('data-ask-full-screen')

    await escTwice(() => risen)

    expect(surface()).toBeNull()
  })

  it('beside an exercise', async () => {
    mount(
      1280,
      <StageWithAsk practice={{ context: { unitId: 'u', lessonId: 'l', challengeId: 'ch-1' } }}>
        <p>exercise</p>
      </StageWithAsk>,
    )
    await userEvent.click(await screen.findByRole('button', { name: /^Ask: / }))
    const panel = await screen.findByRole('complementary', { name: 'Ask' })

    await escTwice(() => panel)

    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Ask' })).not.toBeInTheDocument())
  })

  it('in the modal sheet a phone opens from the planet', async () => {
    mount(375, planet)
    await userEvent.type(dockedField(), 'W')
    const sheet = screen.getByRole('dialog', { name: 'Ask' })
    expect(sheet).toHaveAttribute('aria-modal', 'true')

    await escTwice(() => sheet)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

/** A dialog of the app's opened over Ask while it records (an enlarged picture, a menu), from outside it. */
let openOver: (open: boolean) => void = () => {}
function Over() {
  const [open, setOpen] = useState(false)
  openOver = setOpen
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogTitle>Over Ask</DialogTitle>
        <button type="button">inside</button>
      </DialogContent>
    </Dialog>
  )
}

describe('an Esc that is not the recording\'s (#968 review)', () => {
  it('goes to a dialog opened over Ask: it closes, the recording goes on', async () => {
    mount(
      1280,
      <>
        {planet}
        <Over />
      </>,
    )
    await userEvent.type(dockedField(), 'W')
    const risen = screen.getByRole('dialog', { name: 'Ask' })
    await userEvent.click(await within(risen).findByRole('button', { name: 'Ask by voice' }))
    await within(risen).findByRole('button', { name: 'Stop recording' })

    act(() => openOver(true))
    const over = await screen.findByRole('dialog', { name: 'Over Ask' })
    expect(over.contains(document.activeElement)).toBe(true)
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Over Ask' })).not.toBeInTheDocument())
    expect(voiceBubble()).not.toBeNull()
    expect(trackStopped).not.toHaveBeenCalled()
    expect(surface()).not.toBeNull()
  })
})

describe('the dictation help, where the microphone only says how to dictate (#968 review)', () => {
  it('goes on the first Esc, and Ask on the second', async () => {
    vi.mocked(getMyVoiceQuestions).mockImplementation(async () => ({ allowed: false }))
    mount(1280, planet)
    await userEvent.type(dockedField(), 'W')
    const risen = screen.getByRole('dialog', { name: 'Ask' })
    await userEvent.click(await within(risen).findByRole('button', { name: 'Ask by voice' }))
    expect(document.querySelector('[data-composer-dictation]')).not.toBeNull()

    await userEvent.keyboard('{Escape}')

    expect(document.querySelector('[data-composer-dictation]')).toBeNull()
    expect(surface()).not.toBeNull()
    expect(within(risen).getByRole('button', { name: 'Ask by voice' })).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    expect(surface()).toBeNull()
  })
})
