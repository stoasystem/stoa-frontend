/* What the student has done on a planet, and what of it the ground shows in gold. */
import type { LearningState } from '@/features/starmap/model/starMap'

export type PlaceProgress = {
  state: LearningState
  /** Lessons done, and lessons in all. */
  done: number
  total: number
}

export const UNTOUCHED: PlaceProgress = { state: 'ready', done: 0, total: 3 }

/**
 * How much of the way into a place is gold (ADR 0008, sixth revision): all of
 * it once the place is learned, whether or not the one before is; from a
 * learned place into one in progress, as far as its lessons are done.
 */
export function goldShare(before: PlaceProgress, into: PlaceProgress): number {
  if (into.state === 'lit') return 1
  if (before.state !== 'lit' || into.state !== 'in_progress' || into.total <= 0) return 0
  return Math.min(1, into.done / into.total)
}
