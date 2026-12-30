/*
 * The lighting moment's clock (#51). The star itself is drawn by the map, in
 * its own place (`render/ignition.ts`), so there is one star on screen from
 * beginning to end and never a second one laid over it. What the page needs
 * to know of it is when. The pace is the motion layer's (`IGNITE_ROLES.star`).
 */
import { IGNITE_ROLES } from '@/motion'

const { peak, words } = IGNITE_ROLES.star

/** The brightest moment, ms in: from here on the star is a lit one -- its gold, the counts and the recommendation change together (#140). */
export const FLARE_PEAK_MS = peak
/** The moment has been seen: the star is done, and its caption starts to go. */
export const FLARE_MS = words.out[0]
/** The caption is gone too: the moment is over, and acknowledged. */
export const FLARE_END_MS = words.out[1]

/** The size labels beside the star are laid out on: the glyph, never under 18 px, so a star of the panorama leaves room for its glow. */
export function flareBase(glyphSize: number): number {
  return Math.max(18, Math.min(64, glyphSize))
}
