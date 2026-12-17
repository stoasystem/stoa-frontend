import { create } from 'zustand'

/** A camera of the learning network, as `features/learningNetwork/view/camera.ts` has it. */
type NetworkCamera = { x: number; y: number; scale: number }

/**
 * Where the learning network was when a zone was entered (#831, the user on
 * 2026-12-17: entering opens the star map's constellation view), per subject:
 * the camera and the zone selected. In memory only, for this tab; read once
 * when the network comes back by a link rather than by the browser's back
 * (which has it in its history entry). No learning state.
 */
export type NetworkReturn = { camera: NetworkCamera | null; zoneId: string }

export const useNetworkReturnStore = create<{
  returns: Record<string, NetworkReturn>
  save: (subjectId: string, value: NetworkReturn) => void
  take: (subjectId: string) => NetworkReturn | null
}>((set, get) => ({
  returns: {},
  save: (subjectId, value) => set((state) => ({ returns: { ...state.returns, [subjectId]: value } })),
  take: (subjectId) => {
    const value = get().returns[subjectId] ?? null
    if (value) {
      set((state) => {
        const rest = { ...state.returns }
        delete rest[subjectId]
        return { returns: rest }
      })
    }
    return value
  },
}))
