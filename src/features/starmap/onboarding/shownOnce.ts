/*
 * Hints shown once per account (#747): the constellations' panorama hint,
 * the zoom hint's two lines (#756) and the chapter's first-visit line, each given up
 * once its action was done, and the three contextual tips (`ContextTips.tsx`):
 * the learning order, a star's prerequisites, the first review due. Kept in localStorage, one key per account, like
 * the review reminder's day (`reviewReminder.ts`): a hint seen once is not
 * shown again on this browser, whoever else signs in on it sees their own.
 * Storage refused or missing (a private window, blocked site data) is
 * treated as "not seen yet": the hint may come back, the page works.
 *
 * "Show the tips again" in the help star's dialog clears every key of the
 * union below (`resetTips`) and tells the hooks on screen to read again
 * (`useTipsReset`). Every hint in the union is a tip: a new hint added to
 * `KEY_NAME` is covered without touching the reset.
 */
import { useEffect, useRef } from 'react'

/**
 * The hints, by name: the panorama's "the map is in constellations now",
 * and the zoom hint's lines from far out ("tap a constellation") and up close
 * ("tap a star"); the chapter's "finish these stops" on a first visit
 * (`chapterIntro`); on the home, the galaxy shown to a newcomer once the first
 * cards are done (`galaxyReveal`), and the line that it got brighter after
 * the first star lit (`galaxyBrighter`).
 */
export type OnceHint =
  | 'clusterHint'
  | 'zoomHintFar'
  | 'zoomHintNear'
  | 'orderTip'
  | 'prerequisitesTip'
  | 'reviewTip'
  | 'galaxyReveal'
  | 'galaxyBrighter'
  | 'chapterIntro'

/** 卡 136 三轮：天区改画真实星座后公告换了文案，换键让每个人再看一次。 */
const KEY_NAME: Record<OnceHint, string> = {
  clusterHint: 'constellationHint',
  zoomHintFar: 'zoomHintFar',
  zoomHintNear: 'zoomHintNear',
  orderTip: 'orderTip',
  prerequisitesTip: 'prerequisitesTip',
  reviewTip: 'reviewTip',
  galaxyReveal: 'galaxyReveal',
  galaxyBrighter: 'galaxyBrighter',
  chapterIntro: 'chapterIntro',
}

/** Every hint in the union, read off `KEY_NAME` so a new one needs no second list. */
export const ONCE_HINTS = Object.keys(KEY_NAME) as OnceHint[]

export function onceKey(hint: OnceHint, ownerId: string): string {
  return `stoa.starmap.${KEY_NAME[hint]}.${ownerId}`
}

export function shownBefore(hint: OnceHint, ownerId: string): boolean {
  try {
    return localStorage.getItem(onceKey(hint, ownerId)) === '1'
  } catch {
    return false
  }
}

export function markShown(hint: OnceHint, ownerId: string): void {
  try {
    localStorage.setItem(onceKey(hint, ownerId), '1')
  } catch {
    // Storage refused: the hint may come back next time.
  }
}

const resetListeners = new Set<(ownerId: string) => void>()

/**
 * "Show the tips again": forgets every one-time tip of this account on this
 * browser, and tells the hooks on screen. Only these keys: the language and
 * About-you answers, other accounts' keys and anything the backend keeps stay.
 */
export function resetTips(ownerId: string): void {
  for (const hint of ONCE_HINTS) {
    try {
      localStorage.removeItem(onceKey(hint, ownerId))
    } catch {
      // Storage refused: nothing was kept, so nothing to forget.
    }
  }
  for (const listener of [...resetListeners]) listener(ownerId)
}

/** Calls `onReset` when this account's tips are reset, so a hook holding "seen" in state reads again. */
export function useTipsReset(ownerId: string, onReset: () => void): void {
  const latest = useRef(onReset)
  useEffect(() => {
    latest.current = onReset
  })
  useEffect(() => {
    const listener = (id: string) => {
      if (id === ownerId) latest.current()
    }
    resetListeners.add(listener)
    return () => {
      resetListeners.delete(listener)
    }
  }, [ownerId])
}
