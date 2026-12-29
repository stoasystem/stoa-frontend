/*
 * What Murmi's tips about Ask keep on this browser.
 *
 * Whether a student is new to Ask is read from the server -- the
 * conversations they have (ADR 0003, as the first landing reads the sky).
 * Kept here: whether the practice stage's "stuck?" tip has been dealt with,
 * and how far Ask's first-time tour got.
 */

/*
 * The practice stage's "stuck?" tip (#586 step 3, reworked): once per
 * account, in localStorage, like the star map's one-time hints
 * (`shownOnce.ts`). Set once it is done -- Ask opened while it stood there,
 * "Got it" or Escape. Storage refused counts as "not yet": the tip may come
 * back, the page works. "Show the tips again" forgets it (`forgetStuckTip`).
 */
const STUCK_KEY = 'stoa.ask.stuckTip'

export function stuckTipDone(ownerId: string): boolean {
  try {
    return localStorage.getItem(`${STUCK_KEY}.${ownerId}`) === '1'
  } catch {
    return false
  }
}

export function markStuckTipDone(ownerId: string) {
  try {
    localStorage.setItem(`${STUCK_KEY}.${ownerId}`, '1')
  } catch {
    // Storage refused: the tip may come back next time.
  }
}

export function forgetStuckTip(ownerId: string) {
  try {
    localStorage.removeItem(`${STUCK_KEY}.${ownerId}`)
  } catch {
    // Storage refused: nothing was kept, so nothing to forget.
  }
}

/*
 * Ask's first-time tour (#677), slimmed to one step: after the first answer,
 * Murmi points at "Ask a teacher" under it. The microphone and the + are
 * said by Ask's empty state instead. Whether it is due is read from the
 * server (no conversation before this open); how far it got is kept here, in
 * this tab only, one key per account: `teacher` once begun, `done` once over
 * ("Got it", Escape, or typing while it stands there).
 */
export type AskTourStep = 'teacher'
/** `null`: never begun in this tab. */
export type AskTourProgress = AskTourStep | 'done' | null

const TOUR_KEY = 'stoa.ask.tour'
const TOUR_VALUES: readonly string[] = ['teacher', 'done']
const tourListeners = new Set<() => void>()
/** What this tab holds when storage refuses it: the tour still ends, in this tab's memory. */
const tourMemory = new Map<string, AskTourProgress>()

export function askTourProgress(ownerId: string | null): AskTourProgress {
  if (!ownerId) return null
  try {
    const value = sessionStorage.getItem(`${TOUR_KEY}.${ownerId}`)
    if (value !== null) return TOUR_VALUES.includes(value) ? (value as AskTourProgress) : null
    return null
  } catch {
    return tourMemory.get(ownerId) ?? null
  }
}

export function setAskTourProgress(ownerId: string, progress: Exclude<AskTourProgress, null>) {
  tourMemory.set(ownerId, progress)
  try {
    sessionStorage.setItem(`${TOUR_KEY}.${ownerId}`, progress)
  } catch {
    // Storage refused: kept in this tab's memory only.
  }
  for (const listener of tourListeners) listener()
}

/** For `useSyncExternalStore`: told whenever the tour moves on. */
export function subscribeAskTour(listener: () => void) {
  tourListeners.add(listener)
  return () => {
    tourListeners.delete(listener)
  }
}
