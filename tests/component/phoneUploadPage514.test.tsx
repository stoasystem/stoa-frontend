/**
 * The phone's side of a photo sent by QR (#514; the backend's stoa-backend#146).
 *
 * The QR opens `/upload#<code>` on the phone. The page takes one photo, spends
 * the code on it once (`POST /upload-codes/redeem`), and sends the photo with
 * the upload token that redemption handed back: each part's URL
 * (`POST /upload-codes/parts/{n}`), the part straight to S3, then
 * `POST /upload-codes/complete`. The backend's review asked for four things,
 * each held here: the code stays after the `#`, it is redeemed once and the
 * token carries every later call, retries included, the gateway's 429 without
 * a code is still said, and an expired or used code is said in four languages.
 *
 * Only the edges are answered: `httpClient` with the shapes of the backend's
 * OpenAPI, and the `fetch` S3 would answer. `prepareImage` is answered too:
 * jsdom draws nothing, and what a photo becomes is prepareImage508's.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import i18n from '@/i18n'
import { PhoneUploadPage } from '@/pages/upload/PhoneUploadPage'
import { ApiError, apiErrorFromBody, httpClient } from '@/services/api/httpClient'

vi.mock('@/services/api/httpClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/api/httpClient')>()),
  httpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('@/services/files/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/files/prepareImage')>()),
  prepareImage: vi.fn(),
}))

import { prepareImage } from '@/services/files/prepareImage'

const post = vi.mocked(httpClient.post)
const prepareMock = vi.mocked(prepareImage)

/** A code as the backend makes one: `<codeId>.<secret>`. */
const CODE = `${'a1'.repeat(16)}.${'s'.repeat(43)}`
const TOKEN = `${'a1'.repeat(16)}.${'t'.repeat(43)}`

/** Each call to the API, in the order it left. */
let sent: Array<{ url: string; body: Record<string, unknown> }>
/** Answers that replace the usual one for a path, first in first out. */
let instead: Map<string, Array<() => never>>
/** Paths whose next call waits until its signal aborts, and the signals they waited on. */
let holdNext: Set<string>
let held: AbortSignal[]
/** Paths whose next call waits until the test opens its gate, whatever its signal does. */
let gates: Map<string, Promise<void>>
/** Codes the mock backend has spent: a second redemption is refused, as the backend refuses it. */
let spent: Set<string>

/** Holds the next call to `url` until the returned function is called. */
function gate(url: string) {
  let open = () => {}
  gates.set(url, new Promise<void>((resolve) => { open = resolve }))
  return () => open()
}
const s3 = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

function refuse(url: string, error: ApiError) {
  const queue = instead.get(url) ?? []
  queue.push(() => {
    throw error
  })
  instead.set(url, queue)
}

const urls = () => sent.map((call) => call.url)
const redemptions = () => sent.filter((call) => call.url === '/upload-codes/redeem')

beforeEach(async () => {
  await i18n.changeLanguage('en')
  sent = []
  instead = new Map()
  holdNext = new Set()
  held = []
  gates = new Map()
  spent = new Set()
  post.mockImplementation(async (url: string, body?: unknown, config?: { signal?: unknown }) => {
    sent.push({ url, body: body as Record<string, unknown> })
    if (holdNext.delete(url)) {
      const signal = config!.signal as AbortSignal
      held.push(signal)
      await new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true }),
      )
    }
    const waiting = gates.get(url)
    if (waiting) {
      gates.delete(url)
      await waiting
    }
    const override = instead.get(url)?.shift()
    if (override) override()
    if (url === '/upload-codes/redeem') {
      const code = (body as { code: string }).code
      if (spent.has(code)) {
        throw apiErrorFromBody({ detail: { code: 'upload_code_invalid', message: 'The code is not valid.' } }, { status: 404, fallback: 'x' })
      }
      spent.add(code)
      return {
        data: {
          uploadToken: TOKEN,
          expiresAt: '2026-10-30T10:20:00Z',
          maxBytes: 10 * 1024 * 1024,
          chunkBytes: 5 * 1024 * 1024,
          acceptedTypes: ['image/jpeg', 'image/png'],
        },
      }
    }
    const part = url.match(/^\/upload-codes\/parts\/(\d+)$/)
    if (part) {
      return {
        data: {
          partNumber: Number(part[1]),
          url: `https://stoa-images.s3.eu-central-2.amazonaws.com/staging/up.jpg?partNumber=${part[1]}&X-Amz-Signature=sig`,
          method: 'PUT',
          headers: { 'x-amz-checksum-sha256': 'abc' },
          expiresAt: '2026-10-30T10:15:00Z',
        },
      }
    }
    if (url === '/upload-codes/complete') return { data: { status: 'validated' } }
    throw new Error(`unexpected POST ${url}`)
  })
  s3.mockResolvedValue(new Response(null, { status: 200 }))
  vi.stubGlobal('fetch', s3)
  prepareMock.mockImplementation(
    async () => new File([new Uint8Array(4096)], 'IMG_0001.jpg', { type: 'image/jpeg' }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/')
})

/** The page as the QR opens it, with `hash` after its address. */
function openPage(hash = `#${CODE}`) {
  window.history.replaceState(null, '', `/upload${hash}`)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/upload']}>
          <PhoneUploadPage />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

const picker = () => document.querySelector<HTMLInputElement>('input[data-phone-picker]')!
const camera = () => document.querySelector<HTMLInputElement>('input[data-phone-camera]')!
const photo = (name = 'IMG_0001.HEIC', type = 'image/heic') => new File([new Uint8Array(2048)], name, { type })
// The chooser's `accept` is the browser's to apply; a phone may still hand over anything.
const user = () => userEvent.setup({ applyAccept: false })

describe('the page a QR opens on the phone', () => {
  it('takes the code from after the # and leaves it out of the address', async () => {
    openPage()

    await waitFor(() => expect(window.location.hash).toBe(''))
    expect(window.location.pathname).toBe('/upload')

    await user().upload(picker(), photo())
    await screen.findByText(/Done! Go back to your computer/)
    expect(redemptions()[0].body.code).toBe(CODE)
  })

  it('redeems the code once and sends every part and the completion with its token, never the code', async () => {
    openPage()

    expect(camera().getAttribute('capture')).toBe('environment')
    await user().upload(camera(), photo())

    expect(await screen.findByText('Done! Go back to your computer: your photo is waiting there for you to add it.')).toBeInTheDocument()
    expect(urls()).toEqual(['/upload-codes/redeem', '/upload-codes/parts/1', '/upload-codes/complete'])
    // Redeemed for the JPEG the phone made of the photo, which is what goes up.
    expect(redemptions()[0].body).toEqual({ code: CODE, filename: 'IMG_0001.jpg', contentType: 'image/jpeg', sizeBytes: 4096 })
    for (const later of sent.slice(1)) {
      expect(later.body.uploadToken).toBe(TOKEN)
      expect(later.body).not.toHaveProperty('code')
    }
    expect(sent[2].body.partCount).toBe(1)
    // The part went to S3 itself, with no session of any kind.
    expect(s3).toHaveBeenCalledTimes(1)
    expect(s3.mock.calls[0][1]).toMatchObject({ method: 'PUT', credentials: 'omit' })
  })

  it('tries a failed part again with the same token and redeems nothing more', async () => {
    // The API could not answer, twice: once and its one quiet retry.
    refuse('/upload-codes/parts/1', new ApiError('down', { status: 503 }))
    refuse('/upload-codes/parts/1', new ApiError('down', { status: 503 }))
    openPage()

    await user().upload(picker(), photo())
    expect(await screen.findByText("That didn't work. Check your connection and try again.")).toBeInTheDocument()
    expect(redemptions()).toHaveLength(1)

    await user().click(screen.getByRole('button', { name: 'Try again' }))

    await screen.findByText(/Done! Go back to your computer/)
    expect(redemptions()).toHaveLength(1)
    expect(sent.filter((call) => call.url === '/upload-codes/complete')[0].body.uploadToken).toBe(TOKEN)
  })

  it('says to wait at the gateway’s 429, which has no code, and goes on with the same token', async () => {
    // API Gateway's throttle (stoa-infra#10): `{"message":"Too Many Requests"}`, no code.
    refuse('/upload-codes/complete', apiErrorFromBody({ message: 'Too Many Requests' }, { status: 429, fallback: 'x' }))
    openPage()

    await user().upload(picker(), photo())
    expect(await screen.findByText('Too many tries right now. Wait a moment, then try again.')).toBeInTheDocument()

    await user().click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText(/Done! Go back to your computer/)
    expect(redemptions()).toHaveLength(1)
  })

  it('says to wait at the backend’s own upload_code_rate_limited too', async () => {
    refuse(
      '/upload-codes/redeem',
      apiErrorFromBody({ detail: { code: 'upload_code_rate_limited', message: 'Too many.' } }, { status: 429, fallback: 'x' }),
    )
    openPage()

    await user().upload(picker(), photo())

    expect(await screen.findByText('Too many tries right now. Wait a moment, then try again.')).toBeInTheDocument()
  })

  it.each([
    ['en', 'This code has expired or has already been used. Make a new one on your computer.'],
    ['de', 'Dieser Code ist abgelaufen oder wurde schon benutzt. Erstell auf deinem Computer einen neuen.'],
    ['fr', 'Ce code a expiré ou a déjà été utilisé. Crées-en un nouveau sur ton ordinateur.'],
    ['it', 'Questo codice è scaduto o è già stato usato. Creane uno nuovo sul computer.'],
  ])('says in %s that a code is expired or used, and offers nothing more here', async (language, sentence) => {
    await i18n.changeLanguage(language)
    // Expired, used, wrong: the backend answers all of them alike (stoa-backend#146).
    refuse(
      '/upload-codes/redeem',
      apiErrorFromBody({ detail: { code: 'upload_code_invalid', message: 'The code is not valid.' } }, { status: 404, fallback: 'x' }),
    )
    openPage()

    await user().upload(picker(), photo())

    expect(await screen.findByText(sentence)).toBeInTheDocument()
    expect(within(screen.getByRole('region')).queryByRole('button')).toBeNull()
  })

  it('says the code ran out when the token is refused part-way', async () => {
    refuse(
      '/upload-codes/complete',
      apiErrorFromBody({ detail: { code: 'upload_code_invalid', message: 'The code is not valid.' } }, { status: 404, fallback: 'x' }),
    )
    openPage()

    await user().upload(picker(), photo())

    expect(await screen.findByText(/This code has expired or has already been used/)).toBeInTheDocument()
  })

  it('says a picture moderation refused cannot be sent, and offers no retry', async () => {
    refuse(
      '/upload-codes/complete',
      apiErrorFromBody({ detail: { code: 'upload_content_blocked', message: 'Blocked.' } }, { status: 422, fallback: 'x' }),
    )
    openPage()

    await user().upload(picker(), photo())

    expect(await screen.findByText(/This picture can't be sent\. Make a new code on your computer/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('refuses a file that is not a photo before the code is spent, and lets another be chosen', async () => {
    openPage()

    await user().upload(picker(), new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' }))

    expect(await screen.findByText('Only photos can be sent from here. Choose a photo.')).toBeInTheDocument()
    expect(sent).toEqual([])
    await user().upload(picker(), photo())
    await screen.findByText(/Done! Go back to your computer/)
  })

  it('says to scan again when the address has no code', async () => {
    openPage('')

    expect(await screen.findByText('This link has no code. Scan the QR code on your computer again.')).toBeInTheDocument()
    expect(picker()).toBeNull()
  })
})

/** jsdom has no object URLs; the page draws the chosen photo from one. */
function objectUrls(url: string) {
  Object.assign(URL, { createObjectURL: vi.fn(() => url), revokeObjectURL: vi.fn() })
  onTestFinished(() => {
    delete (URL as { createObjectURL?: unknown }).createObjectURL
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL
  })
}

describe('the page around the upload (#791)', () => {
  it('has no link to leave by: the code is gone from the address, and Back would not bring it', async () => {
    openPage()

    await waitFor(() => expect(window.location.hash).toBe(''))
    expect(document.querySelector('[data-phone-upload-shell]')).not.toBeNull()
    expect(document.querySelectorAll('a')).toHaveLength(0)
  })

  it('shows the photo and a spinner while it is sent, and the photo once it is there', async () => {
    objectUrls('blob:the-photo')
    let prepared!: () => void
    prepareMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          prepared = () => resolve(new File([new Uint8Array(4096)], 'IMG_0001.jpg', { type: 'image/jpeg' }))
        }),
    )
    openPage()

    await user().upload(picker(), photo())

    expect(await screen.findByText('Sending your photo…')).toBeInTheDocument()
    expect(document.querySelector('[data-phone-sending]')).not.toBeNull()
    expect(document.querySelector('img[data-phone-preview]')).toHaveAttribute('src', 'blob:the-photo')

    prepared()
    await screen.findByText(/Done! Go back to your computer/)
    expect(document.querySelector('[data-phone-sending]')).toBeNull()
    expect(document.querySelector('img[data-phone-preview]')).toHaveAttribute('src', 'blob:the-photo')
  })

  it('shows no photo that was refused before it went', async () => {
    objectUrls('blob:the-file')
    openPage()

    await user().upload(picker(), new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' }))

    await screen.findByText('Only photos can be sent from here. Choose a photo.')
    expect(document.querySelector('img[data-phone-preview]')).toBeNull()
  })
})

/** The next PUT to S3 waits until it is aborted; the signal it waited on. */
function holdS3() {
  const signals: AbortSignal[] = []
  s3.mockImplementationOnce(
    (_url, init) =>
      new Promise((_, reject) => {
        signals.push(init.signal!)
        init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })
      }),
  )
  return signals
}

const cancelButton = () => screen.queryByRole('button', { name: 'Cancel' })
const offersChoice = () => screen.queryByRole('button', { name: 'Choose a photo' }) !== null

describe('cancelling a photo on its way (#791)', () => {
  beforeEach(() => objectUrls('blob:the-photo'))

  it('offers no Cancel before a photo is chosen, nor once it is sent', async () => {
    openPage()

    expect(await screen.findByRole('button', { name: 'Choose a photo' })).toBeInTheDocument()
    expect(cancelButton()).toBeNull()

    await user().upload(picker(), photo())
    await screen.findByText(/Done! Go back to your computer/)
    expect(cancelButton()).toBeNull()
  })

  // The backend spends the code as it answers `redeem`: aborting the request
  // lost the token it had already handed out, and the next photo was refused
  // as "code invalid" (review of #794).
  it('lets a redemption on its way finish, keeps its token, sends no bytes, and can send that photo again', async () => {
    const open = gate('/upload-codes/redeem')
    openPage()

    await user().upload(picker(), photo())
    await waitFor(() => expect(redemptions()).toHaveLength(1))

    await user().click(cancelButton()!)

    expect(cancelButton()).toBeNull()
    expect(screen.getByText('Cancelling…')).toBeInTheDocument()

    open()

    expect(
      await screen.findByText(
        'Cancelled. This code now belongs to this photo: send it again, or make a new code on your computer to send a different one.',
      ),
    ).toBeInTheDocument()
    expect(urls()).toEqual(['/upload-codes/redeem'])
    expect(s3).not.toHaveBeenCalled()

    await user().click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText(/Done! Go back to your computer/)
    expect(redemptions()).toHaveLength(1)
    expect(sent.filter((call) => call.url === '/upload-codes/complete')[0].body.uploadToken).toBe(TOKEN)
  })

  // Cancelled while `redeem` was on its way, and `redeem` then failed: the
  // page said "You can choose another photo" whatever the failure, though the
  // code could not take one (review of #794).
  it.each([
    [
      'the code expired or was used',
      () => apiErrorFromBody({ detail: { code: 'upload_code_invalid', message: 'The code is not valid.' } }, { status: 404, fallback: 'x' }),
      'This code has expired or has already been used. Make a new one on your computer.',
    ],
    [
      'the account is over its quota',
      () => apiErrorFromBody({ detail: { code: 'storage_quota_exceeded', message: 'Full.' } }, { status: 409, fallback: 'x' }),
      "That didn't work. Make a new code on your computer and try again.",
    ],
  ])('says so when, after Cancel, the redemption fails because %s', async (_why, error, sentence) => {
    const open = gate('/upload-codes/redeem')
    refuse('/upload-codes/redeem', error())
    openPage()
    await user().upload(picker(), photo())
    await waitFor(() => expect(redemptions()).toHaveLength(1))
    await user().click(cancelButton()!)

    open()

    const message = await screen.findByRole('alert')
    expect(message).toHaveTextContent(sentence)
    expect(screen.queryByText('Cancelled. You can choose another photo.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull()
  })

  it('promises nothing of the code when, after Cancel, the connection dropped during the redemption', async () => {
    const open = gate('/upload-codes/redeem')
    refuse('/upload-codes/redeem', new ApiError('Network Error'))
    openPage()
    await user().upload(picker(), photo())
    await waitFor(() => expect(redemptions()).toHaveLength(1))
    await user().click(cancelButton()!)

    open()

    const message = await screen.findByRole('alert')
    expect(message).toHaveTextContent("Cancelled. We can't tell whether your code was used.")
    expect(screen.queryByText('Cancelled. You can choose another photo.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  // Once the bytes are sent and `complete` is asked for, the photo arrives
  // whatever the phone does: Cancel said "Stopped" and Try again then failed.
  it('offers no Cancel once the photo is finishing, and says it is finishing', async () => {
    const open = gate('/upload-codes/complete')
    openPage()

    await user().upload(picker(), photo())
    await waitFor(() => expect(urls()).toContain('/upload-codes/complete'))

    expect(await screen.findByText('Finishing…')).toBeInTheDocument()
    expect(cancelButton()).toBeNull()

    open()
    await screen.findByText(/Done! Go back to your computer/)
  })

  it('puts focus on what to do next and says it stopped', async () => {
    let prepared!: () => void
    prepareMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          prepared = () => resolve(new File([new Uint8Array(4096)], 'IMG_0001.jpg', { type: 'image/jpeg' }))
        }),
    )
    openPage()

    await user().upload(picker(), photo())
    await user().click(await screen.findByRole('button', { name: 'Cancel' }))
    prepared()

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Take a photo' })))
    expect(screen.getByRole('status')).toHaveTextContent('Cancelled. You can choose another photo.')
  })

  it('puts focus on the message once the code is spent', async () => {
    const signals = holdS3()
    openPage()

    await user().upload(picker(), photo())
    await waitFor(() => expect(signals).toHaveLength(1))
    await user().click(cancelButton()!)

    const message = await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(message))
  })

  it('sends nothing of a photo still being prepared when cancelled, and takes another', async () => {
    let prepared!: () => void
    prepareMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          prepared = () => resolve(new File([new Uint8Array(4096)], 'IMG_0001.jpg', { type: 'image/jpeg' }))
        }),
    )
    openPage()

    await user().upload(picker(), photo())
    await user().click(await screen.findByRole('button', { name: 'Cancel' }))
    prepared()
    await waitFor(() => expect(offersChoice()).toBe(true))
    expect(sent).toEqual([])

    await user().upload(picker(), photo())
    await screen.findByText(/Done! Go back to your computer/)
    expect(redemptions()).toHaveLength(1)
  })

  it('aborts the PUT to S3 once the code is spent, and can only send that same photo again with its token', async () => {
    const signals = holdS3()
    openPage()

    await user().upload(picker(), photo())
    await waitFor(() => expect(signals).toHaveLength(1))

    await user().click(cancelButton()!)

    expect(signals[0].aborted).toBe(true)
    expect(
      await screen.findByText(
        'Cancelled. This code now belongs to this photo: send it again, or make a new code on your computer to send a different one.',
      ),
    ).toBeInTheDocument()
    expect(cancelButton()).toBeNull()
    // The upload was opened for this photo's size and type; no other can go.
    expect(offersChoice()).toBe(false)
    expect(document.querySelector('img[data-phone-preview]')).toHaveAttribute('src', 'blob:the-photo')
    expect(urls()).not.toContain('/upload-codes/complete')

    await user().click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText(/Done! Go back to your computer/)
    expect(redemptions()).toHaveLength(1)
    expect(sent.filter((call) => call.url === '/upload-codes/complete')[0].body.uploadToken).toBe(TOKEN)
  })

  it.each([
    ['de', 'Abbrechen'],
    ['fr', 'Annuler'],
    ['it', 'Annulla'],
  ])('says Cancel in %s', async (language, label) => {
    await i18n.changeLanguage(language)
    gate('/upload-codes/redeem')
    openPage()

    await user().upload(picker(), photo())

    expect(await screen.findByRole('button', { name: label })).toBeInTheDocument()
  })
})
