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
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'

type GuideStore = GuideState & {
  /** Whose progress this is; null until an account's is read. */
  ownerId: string | null
  /** A screen that shows the guide is up for this account: its progress is read, unless it is here already. */
  enter: (ownerId: string) => void
  dispatch: (event: GuideEvent) => void
}

export const useGuideStore = create<GuideStore>((set, get) => ({
  ownerId: null,
  run: null,
  progress: NO_PROGRESS,
  enter: (ownerId) => {
    if (get().ownerId !== ownerId) set({ ownerId, run: null, progress: readGuideProgress(ownerId) })
  },
  dispatch: (event) => {
    const { ownerId, run, progress } = get()
    if (ownerId === null) return
    const next = guideReducer({ run, progress }, event)
    if (next.run === run && next.progress === progress) return
    if (next.progress !== progress) writeGuideProgress(ownerId, next.progress)
    set({ run: next.run, progress: next.progress })
  },
}))

/** Nothing running, no account's progress read: on signing out. */
export function resetGuide() {
  useGuideStore.setState({ ownerId: null, run: null, progress: NO_PROGRESS })
}
