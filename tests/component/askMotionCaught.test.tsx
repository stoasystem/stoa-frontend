/**
 * The phone sheet caught on its way home (`src/motion`) while the student was
 * in the middle of something in it: a voice question being recorded (#697),
 * or a photo waiting in the tray for its question (#125). Caught, it is Ask as
 * it was, the recording still going and the photo still there; only once it
 * is home is the recording let go. `askMotion.test.tsx` has the rest of it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/student/voiceQuestionsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/voiceQuestionsApi')>()),
  getMyVoiceQuestions: vi.fn(async () => ({ allowed: true })),
  transcribeVoiceQuestion: vi.fn(() => new Promise(() => {})),
}))
vi.mock('@/services/files/fileApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/files/fileApi')>()),
  uploadFile: vi.fn(),
}))
vi.mock('@/services/files/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/files/prepareImage')>()),
  prepareImage: vi.fn(async (file: File) => file),
}))

import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import i18n from '@/i18n'
import { uploadFile } from '@/services/files/fileApi'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { createFakeAskServer } from '../fakes/askServer'
import { fakeLayout } from '../fakes/layout'
import { FakeAudioWorkletNode, installWebAudio, removeWebAudio } from './fakeWebAudio'

let layout: ReturnType<typeof fakeLayout>
const originalMatchMedia = window.matchMedia
const trackStopped = vi.fn()
const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: trackStopped }] }) as unknown as MediaStream)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  // A phone, with motion.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
  Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  installWebAudio()
  trackStopped.mockReset()
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  vi.mocked(uploadFile).mockResolvedValue({
    uploadId: 'up-1',
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    filename: 'exercise.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
  } as never)
  layout = fakeLayout({
    '[data-ask-surface]': [0, 236, 390, 608],
    '[data-composer-place]': [12, 764, 366, 46],
    '[data-composer]': [12, 764, 366, 46],
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
  window.matchMedia = originalMatchMedia
  Reflect.deleteProperty(window.navigator, 'mediaDevices')
  removeWebAudio()
  sessionStorage.clear()
  vi.clearAllMocks()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const surface = () => document.querySelector<HTMLElement>('[data-ask-surface]')
const docked = () => document.querySelector<HTMLElement>('[data-ask-docked]')
const field = (inside: HTMLElement) => within(inside).getByLabelText<HTMLTextAreaElement>('Your question')
const voice = () => surface()?.querySelector<HTMLElement>('[data-composer-voice]') ?? null
const common = (key: string) => i18n.t(key, { ns: 'common' })

async function open(host: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskServerProvider value={createFakeAskServer()}>{host}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await pass(10)
  fireEvent.change(field(docked()!), { target: { value: 'Why' } })
  await pass(800)
}

/** Closed on the dim, and caught by its handle a moment later: dragged back up and let go. */
async function closeAndCatch() {
  fireEvent.click(document.querySelector('[data-ask-backdrop]')!)
  await pass(60)
  expect(docked(), 'on its way home').not.toBeNull()
  const handle = surface()!.firstElementChild!
  fireEvent.pointerDown(handle, { pointerId: 1, clientY: 500 })
  fireEvent.pointerMove(handle, { pointerId: 1, clientY: 250 })
  await pass(200)
  fireEvent.pointerUp(handle, { pointerId: 1, clientY: 250 })
  await pass(800)
  expect(docked(), 'caught: open again').toBeNull()
}

const hosts = {
  'the star map': <AskHost><p>Planet</p></AskHost>,
  'an exercise': <StageWithAsk><p>Exercise</p></StageWithAsk>,
}

for (const [where, host] of Object.entries(hosts)) {
  describe(`the phone sheet over ${where}, caught on its way home`, () => {
    it('keeps a recording going, and lets go of it only once it is home', async () => {
      await open(host)
      fireEvent.click(within(surface()!).getByRole('button', { name: common('composer.voice.start') }))
      await pass(10)
      expect(voice()).toHaveAttribute('data-composer-voice', 'listening')
      const recording = voice()
      act(() => FakeAudioWorkletNode.instances[FakeAudioWorkletNode.instances.length - 1].hear(1))

      await closeAndCatch()
      expect(voice()).toBe(recording)
      expect(voice()).toHaveAttribute('data-composer-voice', 'listening')
      expect(trackStopped).not.toHaveBeenCalled()
      expect(field(surface()!)).toHaveValue('Why')

      fireEvent.click(document.querySelector('[data-ask-backdrop]')!)
      await pass(800)
      expect(surface()).toBeNull()
      expect(trackStopped).toHaveBeenCalled()
      expect(field(docked()!)).toHaveValue('Why')
    })

    it('keeps the photo waiting in the tray', async () => {
      await open(host)
      const picker = surface()!.querySelector<HTMLInputElement>('input[type="file"]:not([data-ask-camera])')!
      fireEvent.change(picker, { target: { files: [new File([new Uint8Array(2048)], 'exercise.png', { type: 'image/png' })] } })
      await pass(50)
      expect(uploadFile).toHaveBeenCalledTimes(1)
      const tray = within(surface()!).getByRole('list', { name: 'Attached files' })
      expect(within(tray).getByText('exercise.png')).toBeInTheDocument()

      await closeAndCatch()
      expect(within(surface()!).getByRole('list', { name: 'Attached files' })).toBe(tray)
      expect(within(tray).getByText('exercise.png')).toBeInTheDocument()
      expect(uploadFile).toHaveBeenCalledTimes(1)
      expect(field(surface()!)).toHaveValue('Why')
    })
  })
}
