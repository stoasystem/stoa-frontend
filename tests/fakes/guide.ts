import { guideKey } from '@/features/guide/guideProgress'
import { resetGuide } from '@/store/guideStore'

/**
 * Murmi's guide (#787) already come and gone for this account. For tests about
 * something else on the star map: for a student who has started nothing the
 * guide starts by itself and, by design, holds every other bubble back.
 */
export function guideAlreadyOver(ownerId: string) {
  resetGuide()
  localStorage.setItem(guideKey(ownerId), JSON.stringify({ done: [], started: true, resume: null }))
}
