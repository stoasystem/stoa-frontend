import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { drawnType } from '@/features/uploads/drawnImage'
import { phoneUploadProblemFor } from '@/services/files/attachmentProblems'
import { createUploadCode, readUploadCode, readUploadCodePhoto } from '@/services/files/uploadCodeApi'
import type { UploadCode, UploadCodeStatus } from '@/types/file'

/**
 * How far the phone has got with a QR's code (#514), by the upload it reserved
 * (#554), and the photo once it has passed. Not under `['chat']` (#572): the
 * code belongs to no conversation, and nothing invalidates these by prefix.
 */
const uploadCodeKeys = {
  status: (uploadId: string) => ['upload-code', uploadId] as const,
  photo: (uploadId: string) => [...uploadCodeKeys.status(uploadId), 'photo'] as const,
}

/** How often the computer asks how far the phone has got. */
export const UPLOAD_CODE_POLL_MS = 2000

/**
 * How long a message may carry an upload: 30 minutes from its intent
 * (`UPLOAD_INTENT_TTL_SECONDS`), which the phone's redemption opened.
 */
const UPLOAD_LIFETIME_MS = 30 * 60 * 1000

/**
 * What the QR card in Ask shows.
 *
 * - `making`: the code is being made.
 * - `unmade`: it could not be; `rateLimited` when too many were made just now.
 * - `waiting`: the QR, and how long it has left.
 * - `uploading`: a phone took the code and is sending its photo.
 * - `ready`: the photo passed; it is shown, and added only if the student says
 *   so. Whoever scans first holds the code (stoa-backend#171, audit item M1).
 * - `failed`: the photo did not arrive, or did not pass.
 * - `expired`: ten minutes went by without a photo.
 * - `lost`: asking how far the phone has got failed (offline, a 5xx), so no
 *   countdown runs on as if all were well (#788); `checking` while it is
 *   asked again.
 */
export type PhoneCodeView =
  | { step: 'making' }
  | { step: 'unmade'; problem: 'rateLimited' | 'failed' }
  | { step: 'waiting'; code: UploadCode; remainingMs: number }
  | { step: 'uploading' }
  | {
      step: 'ready'
      uploadId: string
      /** When a message can no longer carry it. */
      expiresAt: string
      photo?: Blob
      photoFailed: boolean
    }
  | { step: 'failed' }
  | { step: 'expired' }
  | { step: 'lost'; checking: boolean }

type Made = 'making' | UploadCode | { problem: 'rateLimited' | 'failed' }

/** One card's code, and the conversation open in Ask when it was made (none for a new question). */
type Session = { conversationId: string | null; made: Made; id: number }

let sessions = 0

const isCode = (made: Made | undefined): made is UploadCode => typeof made === 'object' && 'codeId' in made

const stillGoing = (status: UploadCodeStatus | undefined) =>
  status === undefined || status === 'waiting' || status === 'uploading'

/** The time, once a second while `ticking`. */
function useNow(ticking: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!ticking) return undefined
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [ticking])
  return now
}

/**
 * The computer's side of a photo sent by QR (#514). The code is made for no
 * conversation (#554), so a new question can have one too, and the photo goes
 * with whichever question it is added to. The card belongs to the question it
 * was opened for: opening another conversation closes it, while sending a new
 * question's first message -- which only gives that question its conversation
 * -- does not. `start` makes a fresh code, also to replace one that ran out.
 */
export function usePhoneUploadCode(conversationId: string | null) {
  const [session, setSession] = useState<Session | null>(null)
  const current =
    session && (session.conversationId === conversationId || session.conversationId === null) ? session : null
  const code = isCode(current?.made) ? current.made : null

  const start = useCallback(() => {
    sessions += 1
    const id = sessions
    // A reply for a card since closed or renewed is dropped.
    const settle = (made: Made) =>
      setSession((now) => (now?.id === id ? { ...now, made } : now))
    setSession({ conversationId, made: 'making', id })
    createUploadCode().then(settle, (error: unknown) =>
      settle({ problem: phoneUploadProblemFor(error) === 'rateLimited' ? 'rateLimited' : 'failed' }),
    )
  }, [conversationId])

  const close = useCallback(() => setSession(null), [])

  const status = useQuery({
    queryKey: uploadCodeKeys.status(code?.uploadId ?? ''),
    queryFn: ({ signal }) => readUploadCode(code?.uploadId ?? '', signal),
    enabled: Boolean(code),
    // A read that failed stops the asking: the card says so, and asks again on the student's word.
    refetchInterval: (query) =>
      query.state.status !== 'error' && stillGoing(query.state.data?.status) ? UPLOAD_CODE_POLL_MS : false,
    refetchIntervalInBackground: true,
    // Each card asks afresh; a code is never shown from a cache.
    gcTime: 0,
  })
  const state = code ? status.data : undefined
  const ready = state?.status === 'ready' && state.uploadId ? state.uploadId : null

  const photo = useQuery({
    queryKey: uploadCodeKeys.photo(code?.uploadId ?? ''),
    queryFn: ({ signal }) => readUploadCodePhoto(code?.uploadId ?? '', signal),
    enabled: Boolean(code && ready),
    // The photo does not change once it has passed.
    staleTime: 'static',
    gcTime: 0,
  })

  const lost = Boolean(code) && status.isError
  const now = useNow(Boolean(code) && stillGoing(state?.status) && !lost)

  let view: PhoneCodeView | null = null
  if (current) {
    const made = current.made
    if (made === 'making') view = { step: 'making' }
    else if (!isCode(made)) view = { step: 'unmade', problem: made.problem }
    else if (ready) {
      const redeemedAt = state?.redeemedAt ? Date.parse(state.redeemedAt) : now
      // Only a PNG or JPEG is given an address to draw (#510): anything else
      // is a photo that cannot be shown, and so cannot be added.
      const drawable = photo.data && drawnType(photo.data) ? photo.data : undefined
      view = {
        step: 'ready',
        uploadId: ready,
        expiresAt: new Date(redeemedAt + UPLOAD_LIFETIME_MS).toISOString(),
        photo: drawable,
        photoFailed: photo.isError || (photo.data !== undefined && !drawable),
      }
    } else if (state?.status === 'failed') view = { step: 'failed' }
    else {
      // Until a phone takes the code this is the code's ten minutes; then the
      // phone's upload token's.
      const remainingMs = Date.parse(state?.expiresAt ?? made.expiresAt) - now
      if (state?.status === 'expired' || remainingMs <= 0) view = { step: 'expired' }
      // Out of touch with the server: said, with a way to ask again, not a countdown that means nothing.
      else if (lost) view = { step: 'lost', checking: status.isFetching }
      else if (state?.status === 'uploading') view = { step: 'uploading' }
      else view = { step: 'waiting', code: made, remainingMs }
    }
  }

  const { refetch } = status
  const retry = useCallback(() => void refetch(), [refetch])

  return { view, start, close, retry }
}
