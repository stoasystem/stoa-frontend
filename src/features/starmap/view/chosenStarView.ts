/*
 * The star layer kept clean (2026-12): with a star chosen, the map shows only
 * what the student needs for that star -- its own name and its neighbours'
 * (the stars it needs and the stars it opens), its own relation lines, and
 * where those lines lead out of the cluster. Everything else steps aside and
 * comes back on hover or focus. With no star chosen the map is as before,
 * only easier to read.
 *
 * Every number of the cleanup is here, so it can be tuned in one place after
 * a look at the design preview.
 */
import type { Circle } from '@/features/starmap/render/labels'

export const CHOSEN_VIEW: {
  otherNames: number
  neighbourNamesInsist: boolean
  otherLines: number
  ringClearPx: number
  ring: { readonly gap: number; readonly pad: number; readonly width: number; readonly alpha: number; readonly glowWide: number; readonly glowAlpha: number }
} = {
  /**
   * Names of stars that are neither the chosen star nor one of its direct
   * neighbours: this share of their ink while a star is chosen (0 = not
   * written). A hovered or focused star is named whatever this says.
   */
  otherNames: 0,
  /**
   * The neighbours' names may sit over another star or across a line, on
   * their dark backing, rather than be left out: there are few of them, and
   * they are the point of the view.
   */
  neighbourNamesInsist: true,
  /**
   * Relation lines of other stars while a star is chosen: this share of their
   * ink (0 = gone). Before, they faded with the zoom and kept 15 % at rest.
   */
  otherLines: 0,
  /**
   * Room (px) between the chosen star's ring and its name, or a chip at the
   * edge of its lines: neither may sit on the ring.
   */
  ringClearPx: 3,
  /**
   * The chosen star's mark: one clean ring of gold at `gap` times the star's
   * radius plus `pad` px, `width` px wide at `alpha`, with a faint glow under
   * it `glowWide` times as wide at `glowAlpha` (0 = no glow). It used to be four
   * arcs, a glow under each and a faint inner ring.
   */
  ring: { gap: 1.7, pad: 5, width: 1.5, alpha: 0.95, glowWide: 3.2, glowAlpha: 0.1 },
}

/**
 * Names (#755, 2026-12): a name's ink and how it is drawn, so a name that is
 * written reads crisply. `waitingInk`: the theme colour of a waiting star's name
 * (`textBody`; it was `textCaption`, and multiplied by the zoom's fade and the
 * focus dim it came out near a quarter of white). `snap`: text anchored on
 * whole device pixels.
 */
export const NAME_INK: { waitingInk: 'textBody' | 'textCaption'; snap: boolean } = {
  waitingInk: 'textBody',
  snap: true,
}

/** The outer edge (px) of the chosen star's ring for a star of radius `r`, its glow and `ringClearPx` included. */
export function chosenRingReach(r: number): number {
  const ring = CHOSEN_VIEW.ring
  const wide = ring.glowAlpha > 0 ? ring.glowWide : 1
  return r * ring.gap + ring.pad + (ring.width * wide) / 2 + CHOSEN_VIEW.ringClearPx
}

/**
 * The chosen star's direct neighbours in `links` (its prerequisites and the
 * stars it opens), and the star itself.
 */
export function neighboursOf(star: number, links: readonly { from: number; to: number }[]): Set<number> {
  const out = new Set<number>()
  if (star < 0) return out
  out.add(star)
  for (const { from, to } of links) {
    if (from === star) out.add(to)
    else if (to === star) out.add(from)
  }
  return out
}

/** The disc a chip at the edge of the chosen star's lines keeps off: the star and its ring. */
export function chosenRingDisc(x: number, y: number, r: number): Circle {
  return { x, y, r: chosenRingReach(r) }
}
