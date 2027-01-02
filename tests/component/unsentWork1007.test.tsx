/**
 * #1007: a failed page never reloads the tab over something the reader has
 * not sent yet.
 *
 * Since the map's engine loads on demand, its download can fail in the
 * background, and opening a planet later reloaded the tab: a question typed
 * into Ask, and its photos, were gone. Now a failure while anything is unsent
 * shows the page's error with its reload button instead, and with nothing
 * unsent the tab reloads exactly as before.
 *
 * The register says only whether something is unsent, never what it is, and
 * it is empty again as soon as the draft is sent, emptied or signed out of,
 * so a tab never stays unable to recover.
 */
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Suspense, type ReactNode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHUNK_RELOAD_KEY, installChunkReload } from '@/app/chunkReload'
import { lazyPage, type PageComponent } from '@/app/router/lazyPage'
import { holdsUnsentWork } from '@/app/unsentWork'
import { PageErrorBoundary, PartErrorBoundary } from '@/components/common/AppErrorBoundary'
import { useAttachments, type AttachmentUploader } from '@/features/uploads/useAttachments'
import '@/i18n'
import { resetAsk, useAskStore } from '@/store/askStore'
import { useAuthStore, type CurrentUser } from '@/store/authStore'
import { chunkError, failLikeVite, listeningWindow } from './vitePreloadError'

vi.mock('@/services/monitoring', () => ({ reportFrontendError: vi.fn() }))

const NOW = 1_000_000
const OWNER = 'u-1'

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

function asPage(page: ReactNode) {
  useAuthStore.setState({
    user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PageErrorBoundary>
          <Suspense fallback={<p>loading</p>}>{page}</Suspense>
        </PageErrorBoundary>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

/** A page whose module fails to load, as Vite reports it. */
function failingPage() {
  const Page = lazyPage('Page', () => failLikeVite(chunkError()) as unknown as Promise<Record<string, PageComponent>>)
  return <Page />
}

/** An uploader whose uploads never come back: the file stays "going up". */
const stalled: AttachmentUploader = { upload: () => new Promise(() => {}) } as unknown as AttachmentUploader
const photo = () => new File([new Uint8Array(2048)], 'exercise.png', { type: 'image/png' })

let stop: () => void = () => {}
let reload = vi.fn()

beforeEach(() => {
  sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const listening = listeningWindow()
  reload = listening.reload
  stop = installChunkReload(listening.target, () => NOW)
  window.history.pushState({}, '', '/map/math')
})

afterEach(() => {
  stop()
  resetAsk()
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})

describe('a page that fails to load', () => {
  it('reloads the tab as before when nothing is unsent', async () => {
    expect(holdsUnsentWork()).toBe(false)
    render(asPage(failingPage()))
    await settle()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('shows its error with the reload button, and reloads nothing, while Ask holds a question', async () => {
    useAskStore.getState().setDraft(OWNER, 'What is a fraction?')
    render(asPage(failingPage()))
    await settle()
    expect(reload).not.toHaveBeenCalled()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/could not be shown/i)
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
    // It says what the reload costs.
    expect(alert).toHaveTextContent('A reload loses what you typed or added and have not sent yet.')
    // The question is where the student left it.
    expect(useAskStore.getState().draft).toBe('What is a fraction?')
  })

  it('says nothing of unsent work when there is none, on the error a page shows after its one reload', async () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(NOW - 1_000))
    render(asPage(failingPage()))
    await settle()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/could not be shown/i)
    expect(alert).not.toHaveTextContent(/not sent yet/)
  })

  it('reloads again once the question is sent or emptied', async () => {
    useAskStore.getState().setDraft(OWNER, 'What is a fraction?')
    act(() => useAskStore.getState().setDraft(OWNER, '   '))
    render(asPage(failingPage()))
    await settle()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads nothing while a photo waits in a tray, and reloads again once the tray is empty', async () => {
    const tray = renderHook(() => useAttachments({ uploader: stalled }))
    act(() => tray.result.current.view.add([photo()]))
    expect(holdsUnsentWork()).toBe(true)

    const first = render(asPage(failingPage()))
    await settle()
    expect(reload).not.toHaveBeenCalled()
    first.unmount()

    act(() => tray.result.current.reset())
    expect(holdsUnsentWork()).toBe(false)
    render(asPage(failingPage()))
    await settle()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe('what counts as unsent', () => {
  it("is Ask's typed question, or files picked on the dock, until they are sent, emptied, or the student signs out", () => {
    const ask = useAskStore.getState()
    expect(holdsUnsentWork()).toBe(false)
    ask.setDraft(OWNER, 'Why?')
    expect(holdsUnsentWork()).toBe(true)
    ask.setDraft(OWNER, '')
    expect(holdsUnsentWork()).toBe(false)

    useAskStore.setState({ ownerId: OWNER, added: { kind: 'files', files: [photo()] } })
    expect(holdsUnsentWork()).toBe(true)
    useAskStore.setState({ added: null })
    expect(holdsUnsentWork()).toBe(false)

    ask.setDraft(OWNER, 'Why?')
    resetAsk()
    expect(holdsUnsentWork()).toBe(false)
  })

  it('is a photo in a tray (Ask, a teacher reply) until it is sent, taken out, or the tray is gone', async () => {
    const tray = renderHook(() => useAttachments({ uploader: stalled, purpose: 'help_reply_image', imagesOnly: true }))
    act(() => tray.result.current.view.add([photo()]))
    expect(holdsUnsentWork()).toBe(true)
    const [draft] = tray.result.current.view.drafts
    act(() => tray.result.current.view.remove(draft.localId))
    expect(holdsUnsentWork()).toBe(false)

    act(() => tray.result.current.view.add([photo()]))
    expect(holdsUnsentWork()).toBe(true)
    tray.unmount()
    expect(holdsUnsentWork()).toBe(false)
  })

  it('is not a file the tray refused: there is nothing in it to lose', async () => {
    const tray = renderHook(() => useAttachments({ uploader: stalled, imagesOnly: true }))
    act(() => tray.result.current.view.add([new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' })]))
    await waitFor(() => expect(tray.result.current.view.drafts[0]?.state).toBe('failed'))
    expect(holdsUnsentWork()).toBe(false)
    tray.unmount()
  })

  it('is empty again after a sent batch', async () => {
    const ready: AttachmentUploader = {
      upload: (file: File) =>
        Promise.resolve({ uploadId: 'up-1', filename: file.name, mimeType: file.type, sizeBytes: file.size, expiresAt: new Date(Date.now() + 3_600_000).toISOString() }),
    } as unknown as AttachmentUploader
    // A PDF: jsdom cannot draw a photo to prepare it, and a file goes up unchanged.
    const tray = renderHook(() => useAttachments({ uploader: ready }))
    act(() => tray.result.current.view.add([new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' })]))
    await waitFor(() => expect(tray.result.current.view.drafts[0]?.state).toBe('ready'))
    expect(holdsUnsentWork()).toBe(true)
    const batch = tray.result.current.take()!
    act(() => batch.sent())
    expect(holdsUnsentWork()).toBe(false)
    tray.unmount()
  })
})

describe("the map's error in its planet screen", () => {
  /** A map that fails on one planet and draws on the others. */
  function Map() {
    const { pathname } = useLocation()
    if (pathname === '/map/math') throw new Error('the map broke')
    return <h1>{pathname}</h1>
  }
  function Elsewhere() {
    const navigate = useNavigate()
    return <button onClick={() => navigate('/map/physics')}>Physics</button>
  }

  it('is announced and takes the focus that was lost with the map, and starts over on another planet', async () => {
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <main>
          <Elsewhere />
          <PartErrorBoundary>
            <Map />
          </PartErrorBoundary>
        </main>
      </MemoryRouter>,
    )
    const alert = await screen.findByRole('alert')
    const heading = screen.getByRole('heading', { name: 'This page could not be shown' })
    expect(alert).toContainElement(heading)
    expect(heading).toHaveFocus()
    // Not a load failure: "Try again" is offered, as on the page's own error.
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()

    act(() => screen.getByRole('button', { name: 'Physics' }).click())
    expect(await screen.findByRole('heading', { name: '/map/physics' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('leaves focus the reader put elsewhere, in Ask for instance', async () => {
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <input aria-label="Your question" autoFocus />
        <main>
          <PartErrorBoundary>
            <Map />
          </PartErrorBoundary>
        </main>
      </MemoryRouter>,
    )
    await screen.findByRole('alert')
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveFocus()
  })
})
