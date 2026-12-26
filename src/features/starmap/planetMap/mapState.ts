/* What the map says about each island and each leg, from what has been learned (stoa-frontend#859). */
import { UNTOUCHED, type PlaceProgress } from '@/features/starmap/surface/progress'

/** `now`: where the student goes on, whether begun or not. */
export type IslandLook = 'learned' | 'now' | 'ahead'
/** Gold is what has been learned, and nothing else is. */
export type LegLook = IslandLook

export function lookOf({ state }: PlaceProgress, current: boolean): IslandLook {
  return current ? 'now' : state === 'lit' ? 'learned' : 'ahead'
}

/** Never begun, and not where the student goes on: in grey. */
export function asleep({ state, done }: PlaceProgress, current: boolean): boolean {
  return !current && state !== 'lit' && state !== 'in_progress' && done === 0
}

/** What a place has just been learned for: the leg the rocket flies now. Null: nothing to fly. */
export function journeyOf(before: { currentId: string | null; progress: Readonly<Record<string, PlaceProgress>> }, now: { currentId: string | null; progress: Readonly<Record<string, PlaceProgress>> }): string | null {
  const { currentId } = before
  if (currentId === null || now.currentId === null || currentId === now.currentId) return null
  const lit = (progress: Readonly<Record<string, PlaceProgress>>) => (progress[currentId] ?? UNTOUCHED).state === 'lit'
  return !lit(before.progress) && lit(now.progress) ? now.currentId : null
}
