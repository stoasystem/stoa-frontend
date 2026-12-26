/*
 * Murmi's guide on the page (#787): the step on screen and the account's
 * progress, in one place the star map, the demo classroom and the star's menu
 * all read. The rules are `features/guide/guideModel.ts`'s reducer; this keeps
 * its state, and writes the progress through for the account
 * (`features/guide/guideProgress.ts`) whenever it changes.
 *
 * A screen that shows the guide calls `enter` with the signed-in account. The
 * run belongs to the account, not to a mounted screen: whatever way the
 * student takes through the app -- `/` to `/map/...` is another page, the demo
 * classroom too -- the guide stands where it stood when they are back on a
 * screen that shows it. Another account signing in reads its own.
 */
import { create } from 'zustand'
import { guideReducer, NO_PROGRESS, type GuideEvent, type GuideState } from '@/features/guide/guideModel'
import type { GuideBubbleProps } from '@/features/guide/GuideBubble'
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'

type GuideStore = GuideState & {
  /** Whose progress this is; null until an account's is read. */
  ownerId: string | null
  /** A screen that shows the guide is up for this account: its progress is read, unless it is here already. */
  enter: (ownerId: string) => void
  dispatch: (event: GuideEvent) => void
  /** What the bubble comes out of next: the star whose menu started it, or, started by itself, the first thing it points at. */
  cameFrom: 'star' | 'target' | null
  /**
   * The step a press leads to by way of another screen (into a constellation,
   * back to the tree), until the student is there and the run is too: its words
   * answer the press.
   */
  coming: number | null
  /** The address that press was made at: a new one since, and the screen is on its way, however slow (`MapGuide` has the other signs). */
  comingFrom: string | null
  expect: (index: number | null) => void
  /** Next or Back pressed while that is on its way, and when (`performance.now`): done once there. */
  after: { way: 'next' | 'back'; at: number } | null
  press: (way: 'next' | 'back' | null) => void
  /** The bubble is up: from here on it is only coming back. */
  arrived: () => void
}

export const useGuideStore = create<GuideStore>((set, get) => ({
  ownerId: null,
  run: null,
  progress: NO_PROGRESS,
  cameFrom: null,
  coming: null,
  comingFrom: null,
  expect: (index) => {
    if (get().coming !== index) set({ coming: index, comingFrom: index === null ? null : window.location.pathname })
  },
  after: null,
  press: (way) => {
    if (way || get().after) set({ after: way && { way, at: performance.now() } })
  },
  arrived: () => {
    if (get().cameFrom !== null) set({ cameFrom: null })
  },
  enter: (ownerId) => {
    if (get().ownerId !== ownerId) set({ ownerId, run: null, progress: readGuideProgress(ownerId) })
  },
  dispatch: (event) => {
    const { ownerId, run, progress } = get()
    if (ownerId === null) return
    const next = guideReducer({ run, progress }, event)
    if (next.run === run && next.progress === progress) return
    if (next.progress !== progress) writeGuideProgress(ownerId, next.progress)
    const started = event.type === 'start' || event.type === 'continue'
    set({ run: next.run, progress: next.progress, ...(next.run === run ? {} : { coming: null }), ...(started && run === null ? { cameFrom: event.type === 'start' && event.auto ? 'target' : 'star' } : {}) })
  },
}))

/**
 * What the guide's one bubble says now, by the screen the student is on
 * (`GuideBubble`), for the layer above all screens that shows it
 * (`GuideLayer`). None for a moment as one screen gives way to another.
 */
export const useGuideBubble = create<{ bubble: GuideBubbleProps | null }>(() => ({ bubble: null }))

/** Nothing running, no account's progress read: on signing out. */
export function resetGuide() {
  useGuideStore.setState({ ownerId: null, run: null, progress: NO_PROGRESS, cameFrom: null, coming: null, after: null })
}
