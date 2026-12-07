/*
 * Murmi's guide on the page (#787): the step on screen and the account's
 * progress, in one place the star map, a cluster's route over it, Ask's layer,
 * the demo classroom and the star's menu all read, so a stage runs on from the
 * map into a route, into the demo classroom, and back. The rules are
 * `features/guide/guideModel.ts`'s reducer; this keeps its state, and writes
 * the progress through for the account (`features/guide/guideProgress.ts`)
 * whenever it changes.
 *
 * A screen that shows the guide (the star map, the demo classroom) calls
 * `enter` when it mounts and `leave` when it goes: entering reads the
 * account's progress afresh and puts any run away, so a guide never runs on
 * into another visit -- except where the guide itself took the student from
 * one screen to the other (`carryOver`, before that navigation): the run goes
 * with them. The same screen entered again by the same mount (React's strict
 * mode tries every effect twice) finds the run as it left it, and so does
 * the same screen swapped for a new mount of itself in one commit: the star
 * map at `/` is another route's page than at `/map/...`, so a way from one to
 * the other (a cluster's route, a star, another galaxy) mounts the map afresh
 * while the student never left it.
 */
import { create } from 'zustand'
import { guideReducer, NO_PROGRESS, type GuideEvent, type GuideRun, type GuideState, type GuideProgress } from '@/features/guide/guideModel'
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'

/** Who entered: one per mounted screen; `screen` names the screen, so a new mount of the same one swapped in takes the run over. */
export type GuideVisit = { readonly screen?: string }

/** `swapping`: put away in the commit still running, so a mount of the same screen in it is that screen swapped, not a new visit. */
type Kept = { visit: GuideVisit; ownerId: string; run: GuideRun | null; progress: GuideProgress; swapping: boolean }

type GuideStore = GuideState & {
  /** Whose progress this is; null until an account's is read. */
  ownerId: string | null
  /** The guide is taking the student to the other screen: the next `enter` for this account keeps the run. */
  carry: boolean
  /** What the last `leave` put away, for its own mount coming straight back, or a carry. */
  kept: Kept | null
  /** The mounted screen the guide is on now. */
  holder: GuideVisit | null
  /** A screen showing the guide is up: this account's progress, and the run if it is coming along. */
  enter: (ownerId: string, visit: GuideVisit) => void
  /** That screen has gone: nothing runs, unless the guide is taking the student on. */
  leave: (visit: GuideVisit) => void
  /** The guide moves the student to the other screen now: the run goes along. */
  carryOver: () => void
  /** Reads an account's progress afresh, nothing running. */
  load: (ownerId: string) => void
  /** Nothing runs, and no account's progress is read until the next `load` or `enter`. */
  unload: () => void
  dispatch: (event: GuideEvent) => void
}

export const useGuideStore = create<GuideStore>((set, get) => ({
  ownerId: null,
  carry: false,
  kept: null,
  holder: null,
  run: null,
  progress: NO_PROGRESS,
  enter: (ownerId, visit) => {
    const state = get()
    // Taken over from the screen the guide is leaving, still up (its cleanup comes after this mount).
    if (state.carry && state.holder !== null && state.ownerId === ownerId) {
      set({ holder: visit, kept: null, carry: false })
      return
    }
    const kept = state.kept
    const swapped = kept !== null && kept.swapping && kept.visit.screen !== undefined && kept.visit.screen === visit.screen
    if (kept && kept.ownerId === ownerId && (kept.visit === visit || state.carry || swapped)) {
      set({ ownerId, run: kept.run, progress: kept.progress, holder: visit, kept: null, carry: false })
      return
    }
    set({ ownerId, run: null, progress: readGuideProgress(ownerId), holder: visit, kept: null, carry: false })
  },
  leave: (visit) => {
    const { ownerId, run, progress, holder } = get()
    // Another screen has taken the guide over: nothing of this one's to put away.
    if (holder !== visit) return
    const kept: Kept | null = ownerId === null ? null : { visit, ownerId, run, progress, swapping: true }
    set({ ownerId: null, run: null, progress: NO_PROGRESS, holder: null, kept })
    // React unmounts a swapped page and mounts its successor in one synchronous commit: past it, a mount is a new visit.
    if (kept) {
      queueMicrotask(() => {
        if (get().kept === kept) set({ kept: { ...kept, swapping: false } })
      })
    }
  },
  carryOver: () => set({ carry: true }),
  load: (ownerId) => set({ ownerId, run: null, progress: readGuideProgress(ownerId), holder: null, kept: null, carry: false }),
  unload: () => set({ ownerId: null, run: null, progress: NO_PROGRESS, holder: null, kept: null, carry: false }),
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
  useGuideStore.setState({ ownerId: null, run: null, progress: NO_PROGRESS, holder: null, kept: null, carry: false })
}
