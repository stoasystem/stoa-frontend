/*
 * Hints shown once per account (#747): the constellations' panorama hint,
 * and the zoom hint's two lines (#756), each given up
 * once its action was done. Kept in localStorage, one key per account, like
 * the review reminder's day (`reviewReminder.ts`): a hint seen once is not
 * shown again on this browser, whoever else signs in on it sees their own.
 * Storage refused or missing (a private window, blocked site data) is
 * treated as "not seen yet": the hint may come back, the page works.
 */

/**
 * The hints, by name: the panorama's "the map is in constellations now",
 * and the zoom hint's lines from far out ("tap a constellation") and up close
 * ("tap a star"); on the home, the galaxy shown to a newcomer once the first
 * cards are done (`galaxyReveal`), and the line that it got brighter after
 * the first star lit (`galaxyBrighter`).
 */
export type OnceHint = 'clusterHint' | 'zoomHintFar' | 'zoomHintNear' | 'galaxyReveal' | 'galaxyBrighter'

/** 卡 136 三轮：天区改画真实星座后公告换了文案，换键让每个人再看一次。 */
const KEY_NAME: Record<OnceHint, string> = {
  clusterHint: 'constellationHint',
  zoomHintFar: 'zoomHintFar',
  zoomHintNear: 'zoomHintNear',
  galaxyReveal: 'galaxyReveal',
  galaxyBrighter: 'galaxyBrighter',
}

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
