import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'

/**
 * localStorage that never throws: storage refused (a private window, blocked
 * site data) keeps the choice for this page only, and the map still opens.
 */
const tolerantLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value)
    } catch {
      // Refused: remembered in memory only.
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name)
    } catch {
      // Refused: nothing to remove.
    }
  },
}

/** Demo browsing preference per account; no learning state is stored here. */
export const useStarMapStore = create(persist<{
  lastSubjects: Record<string, string>
  remember: (ownerId: string, subjectId: string) => void
}>((set) => ({
  lastSubjects: {},
  remember: (ownerId, subjectId) => set((state) => ({ lastSubjects: { ...state.lastSubjects, [ownerId]: subjectId } })),
}), {
  name: 'stoa_starmap_demo_subjects',
  storage: createJSONStorage(() => tolerantLocalStorage),
}))
