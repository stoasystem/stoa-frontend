import { useCallback, useEffect, useRef, useState } from 'react'
import { phoneUploadProblemFor } from '@/services/files/attachmentProblems'
import { prepareImage } from '@/services/files/prepareImage'
import { redeemUploadCode, sendWithUploadToken } from '@/services/files/uploadCodeApi'
import { isPreparedImage, rejectionFor, uploadRejectionFor } from '@/services/files/uploadLimits'
import type { UploadCodeRedemption } from '@/types/file'

/**
 * Why the phone stopped, as the sentence the page says:
 *
 * - `codeInvalid`: the code is past its ten minutes, already used, or not one.
 * - `rateLimited`: too many tries from here; wait, then try again.
 * - `blocked`: moderation refused the picture (#138).
 * - `tooLarge` / `unsupported` / `empty` / `unreadable`: this photo cannot go;
 *   the code is still unspent, so another one can.
 * - `retry`: the line or the server failed; trying again sends the same photo.
 * - `newCode`: the code is spent and its upload cannot finish.
 * - `cancelled`: the student stopped a photo the code was already spent on;
 *   only that photo can still go, by trying again.
 * - `unsure`: the student stopped while the code was being spent, and the
 *   line dropped before the answer: whether the code was spent is not known,
 *   so nothing is promised of it; trying again asks once more.
 */
export type PhoneUploadStop =
  | 'codeInvalid'
  | 'rateLimited'
  | 'blocked'
  | 'tooLarge'
  | 'unsupported'
  | 'empty'
  | 'unreadable'
  | 'retry'
  | 'newCode'
  | 'cancelled'
  | 'unsure'

/** What the student can do next: choose another photo, try again, or nothing here. */
export type PhoneUploadNext = 'choose' | 'retry' | 'none'

/**
 * `sending.stage`: `'preparing'` and `'uploading'` can be cancelled at once;
 * `'redeeming'` is let finish (the backend spends the code as it answers, and
 * the token it hands back is the only way to send this photo), so a cancel
 * there is `'stopping'` until it has; `'finishing'` (the parts are up, the
 * upload is being completed) cannot be cancelled: the photo arrives.
 */
export type PhoneUploadStage = 'preparing' | 'redeeming' | 'uploading' | 'stopping' | 'finishing'

export type PhoneUploadPhase =
  | { step: 'choose' }
  | { step: 'sending'; stage: PhoneUploadStage }
  | { step: 'sent' }
  | { step: 'stopped'; stop: PhoneUploadStop; next: PhoneUploadNext }

/**
 * Where an error leaves the phone. `redeemed` says the code was spent on this
 * photo: from then on the photo cannot be swapped for another, and only the
 * token it was spent for can finish it.
 */
function stopFor(error: unknown, redeemed: boolean): { stop: PhoneUploadStop; next: PhoneUploadNext } {
  const problem = phoneUploadProblemFor(error)
  switch (problem) {
    case 'codeInvalid':
      return { stop: 'codeInvalid', next: 'none' }
    case 'rateLimited':
      return { stop: 'rateLimited', next: 'retry' }
    case 'blocked':
      return { stop: 'blocked', next: 'none' }
    case 'tooLarge':
    case 'unsupported':
    case 'empty':
    case 'unreadable':
      // Refused before the code was spent (the backend checks a photo first),
      // so another photo can still go.
      return redeemed ? { stop: 'newCode', next: 'none' } : { stop: problem, next: 'choose' }
    case 'unavailable':
    case 'failed':
      return { stop: 'retry', next: 'retry' }
    default:
      // `expired`, `quota`, `tooMany`: the upload the code was spent on is gone
      // or cannot be made.
      return { stop: 'newCode', next: 'none' }
  }
}

/**
 * Cancelled while `redeem` was on its way, and `redeem` then failed (review
 * of #794). Only a photo the backend refused before spending the code leaves
 * the code free for another one; a code refused, expired or over quota is
 * said as such; a dropped line leaves it unknown whether the code was spent.
 */
function stopAfterFailedRedeem(error: unknown): PhoneUploadPhase {
  const after = stopFor(error, false)
  if (after.next === 'choose') return { step: 'choose' }
  if (after.stop === 'retry') return { step: 'stopped', stop: 'unsure', next: 'retry' }
  return { step: 'stopped', ...after }
}

/**
 * The phone's side of a photo sent by QR (#514): choose or take one photo,
 * prepare it like any other (#508), spend the code on it, send it.
 *
 * The code is spent once. What `redeem` hands back is held here and every
 * later step -- each part, the completion, and every retry of them -- goes
 * with its token; the code is never presented again (stoa-backend#171).
 */
export function usePhoneUpload(code: string) {
  const [phase, setPhase] = useState<PhoneUploadPhase>({ step: 'choose' })
  const redemption = useRef<UploadCodeRedemption | null>(null)
  const photo = useRef<File | null>(null)
  const running = useRef(false)
  const controller = useRef<AbortController | null>(null)
  // Bumped by every choice and every cancel: a photo still being prepared when
  // the student cancelled is not sent once it is ready.
  const attempt = useRef(0)
  /** Cancel was pressed while `redeem` was on its way: stop once it answers. */
  const stopAfterRedeem = useRef(false)
  useEffect(() => () => controller.current?.abort(), [])

  const run = useCallback(async () => {
    const prepared = photo.current
    if (!prepared || running.current) return
    running.current = true
    const own = new AbortController()
    controller.current = own
    const { signal } = own
    try {
      if (!redemption.current) {
        setPhase({ step: 'sending', stage: 'redeeming' })
        stopAfterRedeem.current = false
        // Never aborted: the backend spends the code as it answers, and an
        // aborted request would throw away the only token for it (review of #794).
        redemption.current = await redeemUploadCode(code, prepared)
        if (stopAfterRedeem.current) {
          stopAfterRedeem.current = false
          setPhase({ step: 'stopped', stop: 'cancelled', next: 'retry' })
          return
        }
      }
      setPhase({ step: 'sending', stage: 'uploading' })
      await sendWithUploadToken(redemption.current, prepared, signal, () => {
        setPhase({ step: 'sending', stage: 'finishing' })
      })
      if (!signal.aborted) setPhase({ step: 'sent' })
    } catch (error) {
      const stopped = stopAfterRedeem.current
      stopAfterRedeem.current = false
      if (stopped && !redemption.current) setPhase(stopAfterFailedRedeem(error))
      else if (!signal.aborted) setPhase({ step: 'stopped', ...stopFor(error, redemption.current !== null) })
    } finally {
      // A cancel already let go of this run; a new one may have started since.
      if (controller.current === own) {
        controller.current = null
        running.current = false
      }
    }
  }, [code])

  const choose = useCallback(
    async (file: File | undefined) => {
      // Spent on one photo, the code cannot carry another.
      if (!file || redemption.current || running.current) return
      const mine = ++attempt.current
      const rejection = isPreparedImage(file.name) ? rejectionFor(file) : 'unsupported'
      if (rejection) {
        setPhase({ step: 'stopped', stop: rejection, next: 'choose' })
        return
      }
      setPhase({ step: 'sending', stage: 'preparing' })
      let prepared: File
      try {
        prepared = await prepareImage(file)
      } catch (error) {
        if (attempt.current === mine) setPhase({ step: 'stopped', ...stopFor(error, false) })
        return
      }
      if (attempt.current !== mine) return
      // At 1568 px a side a JPEG cannot come near 10 MB; one that does is not sent.
      if (uploadRejectionFor(prepared)) {
        setPhase({ step: 'stopped', stop: 'tooLarge', next: 'choose' })
        return
      }
      photo.current = prepared
      await run()
    },
    [run],
  )

  /**
   * Stops the photo on its way (#791). What happens depends on how far it got,
   * and the answer says what the page offers next:
   *
   * - `'choose'`: still being prepared; nothing was sent, the code is unspent,
   *   another photo can be chosen.
   * - `'pending'`: `redeem` is on its way. It is let finish -- the backend has
   *   spent the code by the time it answers -- and the token is kept; then the
   *   phone stops before any byte is sent, at `cancelled` / `'retry'`.
   * - `'retry'`: the parts were on their way and are aborted. The code is spent
   *   on this photo (its name, type and exact size), so trying again sends it.
   * - `'none'`: the parts are up and the upload is being completed; it cannot
   *   be stopped, and the page offers no Cancel then.
   */
  const cancel = useCallback((): PhoneUploadNext | 'pending' => {
    if (phase.step !== 'sending') return 'none'
    switch (phase.stage) {
      case 'finishing':
      case 'stopping':
        return 'none'
      case 'redeeming':
        stopAfterRedeem.current = true
        setPhase({ step: 'sending', stage: 'stopping' })
        return 'pending'
      case 'preparing':
        attempt.current += 1
        setPhase({ step: 'choose' })
        return 'choose'
      case 'uploading':
        attempt.current += 1
        controller.current?.abort()
        controller.current = null
        running.current = false
        setPhase({ step: 'stopped', stop: 'cancelled', next: 'retry' })
        return 'retry'
    }
  }, [phase])

  return { phase, choose, retry: run, cancel }
}
