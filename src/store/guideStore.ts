/*
 * Murmi's guide on the page (#787): the step on screen and the account's
 * progress, in one place the star map, a cluster's route over it and the
 * star's menu all read, so a stage runs on from the map into a route and back.
 * The rules are `features/guide/guideModel.ts`'s reducer; this keeps its
 * state, and writes the progress through for the account
 * (`features/guide/guideProgress.ts`) whenever it changes.
 *
 * `load` reads an account's progress afresh and puts any run away: the star
 * map calls it when it mounts, and `unload` when it goes, so a guide never
 * runs on into another visit.
 */
import { create } from 'zustand'
import { guideReducer, NO_PROGRESS, type GuideEvent, type GuideState } from '@/features/guide/guideModel'
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'

type GuideStore = GuideState & {
  /** Whose progress this is; null until an account's is read. */
  ownerId: string | null
  load: (ownerId: string) => void
  /** The map has gone: nothing runs, and no account's progress is read until the next `load`. */
  unload: () => void
  dispatch: (event: GuideEvent) => void
}

export const useGuideStore = create<GuideStore>((set, get) => ({
  ownerId: null,
  run: null,
  progress: NO_PROGRESS,
  load: (ownerId) => set({ ownerId, run: null, progress: readGuideProgress(ownerId) }),
  unload: () => set({ ownerId: null, run: null, progress: NO_PROGRESS }),
  dispatch: (event) => {
    const { ownerId, run, progress } = get()
    if (ownerId === null) return
    const next = guideReducer({ run, progress }, event)
    if (next.run === run && next.progress === progress) return
    if (next.progress !== progress) writeGuideProgress(ownerId, next.progress)
    set({ run: next.run, progress: next.progress })
  },
}))

/** For tests: no account, nothing running. */
export function resetGuideStore() {
  useGuideStore.setState({ ownerId: null, run: null, progress: NO_PROGRESS })
}
