/*
 * Murmi beside what it says: the whole figure, its lower body in the bubble's
 * left column, head and shoulders over the bubble's top edge, out on the sky
 * where it is seen. Every bubble Murmi speaks in uses this one; its sizes are
 * in `brand-tokens.css` (`--murmi-stands`, `--murmi-head-room`,
 * `--murmi-column`) and what makes the room in `murmiStands.css`:
 *
 *   <aside className="murmi-room …">             the bubble as placed and measured, the head's room its top padding
 *     <div data-motion-plate="top" … />          its ground, from under that room down (or one `murmi-ground`)
 *     <div data-motion-plate="end" … />
 *     <MurmiStands mood="pointing" facing={…} />
 *     <div className="relative pointer-events-auto px-4 py-3 …">
 *       <div className="murmi-beside …">first line, or title and words</div>
 *       …ways on, the full width
 *
 * The room is part of the bubble's size, so whatever places the bubble, or
 * keeps clear of it, keeps clear of the head. Beside the head the map is still
 * pressed: the room lets pointers through, and the content takes them only
 * while the bubble is not on its way out.
 */
import { Murmi, type MurmiMood } from '@/components/brand/Murmi'
import '@/components/brand/murmiStands.css'

/**
 * Murmi's middle from the bubble's left edge, CSS px, whichever way it faces
 * (`murmiStands.css` keeps the body in one place as it turns round).
 */
export const MURMI_MIDDLE_PX = 42

/**
 * Which way Murmi points from the bubble at `bubbleX` (its left edge) to the
 * star at `starX`: Murmi is drawn pointing right, and stands at the bubble's
 * left end, so a bubble to the right of its star has Murmi turn round.
 */
export function murmiFacing(starX: number, bubbleX: number): 'left' | 'right' {
  return starX < bubbleX + MURMI_MIDDLE_PX ? 'left' : 'right'
}

/** `animated` and `facing` as in `Murmi`. */
export function MurmiStands(figure: { mood: MurmiMood; facing?: 'left' | 'right'; animated?: boolean }) {
  return <Murmi {...figure} size="var(--murmi-stands)" className="murmi-stands" />
}
