/*
 * What a constellation's ground leaves free at its edges (`SurfaceInput.reserved`),
 * from the header, the card's column, the way to the next constellations and
 * Ask's field as they are laid out. The same with a card open and without one:
 * the ground does not move as one opens. Saturn's map has the whole width while
 * there is no card (`card` 0): there a card opens by address only, not by a tap.
 */
import type { GuideRoom } from '@/features/starmap/components/StarMapView'
import type { SurfaceInput } from '@/features/starmap/surface/geometry/types'
import { sheetBand } from '@/features/starmap/view/layers'
import { CLUSTER_FRAME, SHEET } from '@/features/starmap/view/semanticZoom'

/** Room between what is laid over the ground and the places, CSS px. */
const GAP = 12

/** Less room than this beside the card, and three places in a row run into each other: the phone's rows of two instead (a narrow tablet, a phone on its side). */
const WIDE_ROWS_PX = 520

export function groundLayout(wide: boolean, width: number, reserved: SurfaceInput['reserved']): SurfaceInput['layout'] {
  return wide && width - reserved.right >= WIDE_ROWS_PX ? 'wide' : 'phone'
}

export type GroundParts = {
  wide: boolean
  /** The header's bottom from the stage's top, before any scrolling. */
  header: number
  /** The card's column from the stage's right edge, its margin included; 0 on a phone. */
  card: number
  /** The top of the way to the next constellations, from the stage's bottom; 0: not measured (a card was open from the start). */
  nav: number
  /** Ask's docked field. */
  bottomInset: number
  /** Murmi's guide bubble on a phone. */
  guide: GuideRoom | null
}

export function groundReserve({ wide, header, card, nav, bottomInset, guide }: GroundParts): SurfaceInput['reserved'] {
  const top = header + GAP
  if (wide) return { top, right: card + GAP, bottom: Math.max(nav, bottomInset) + GAP }
  // A chosen place stands clear of the sheet as it rests, collapsed.
  const bottom = Math.max(nav + GAP, sheetBand(bottomInset))
  if (!guide) return { top, right: 0, bottom }
  const taken = guide.height + CLUSTER_FRAME.phone.guideGapPx
  if (guide.at === 'header' || guide.at === 'help') return { top: top + taken, right: 0, bottom }
  const under = guide.at === 'sheet' ? sheetBand(bottomInset) - SHEET.clearancePx : bottomInset
  return { top, right: 0, bottom: Math.max(bottom, under + taken + GAP) }
}
