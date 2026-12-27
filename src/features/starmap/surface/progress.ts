/* What the student has done on a planet. */
import type { LearningState } from '@/features/starmap/model/starMap'

export type PlaceProgress = {
  state: LearningState
  /** Lessons done, and lessons in all. */
  done: number
  total: number
}

export const UNTOUCHED: PlaceProgress = { state: 'ready', done: 0, total: 3 }
