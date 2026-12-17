/*
 * Where the learning network opens (#835, ADR 0008 「后果」 last point): the
 * flows that used to land on one star now land on that star's constellation
 * zone, framed with a little of what is around it.
 *
 * In order, the first that applies:
 *   find     Ask's card sent the student to a star (`FindStarArrival`, #489).
 *   path     the address names a star (`/map/:subjectId/:topicId/:unitId`).
 *   firstLit the student's first star is lit, and it is in this subject: the
 *            old map pulled back to the galaxy at that moment; the network
 *            opens on that star's zone until a second star is lit.
 *   first    a newcomer (nothing lit, nothing in progress): the zone of this
 *            subject's recommended star, as the old first landing did.
 * None applies (or the star is in no zone): null, and the network opens on
 * the subject's lane as before.
 *
 * Like the old first landing, who is new is read from the sky, never kept in
 * this browser. A zone folded into its lane's roots is framed at the fold.
 */
import type { NetworkLayout } from '@/features/learningNetwork/layout/layoutNetwork'
import { COLUMN_WIDTH, ROW_HEIGHT } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import type { Bounds } from '@/features/learningNetwork/view/camera'

export type LandingStar = Readonly<{
  unitId: string
  state: 'lit' | 'in_progress' | 'ready' | 'locked'
  recommendation?: unknown
}>

export type LandingReason = 'find' | 'path' | 'firstLit' | 'first'

export type ZoneLanding = { reason: LandingReason; unitId: string; zoneId: string; bounds: Bounds }

/** Half the framed window around the zone, in world units: a column and a half, a row and a half. */
export const LANDING_HALF_WIDTH = 1.5 * COLUMN_WIDTH
export const LANDING_HALF_HEIGHT = 1.5 * ROW_HEIGHT

export function zoneOfStar(zones: readonly NetworkZone[], unitId: string): NetworkZone | null {
  return zones.find((zone) => zone.unitIds.includes(unitId)) ?? null
}

/** Nothing lit, nothing in progress (`locked` is read as ready, ADR 0004). */
export function isNewcomer(stars: readonly LandingStar[]): boolean {
  return stars.length > 0 && stars.every((star) => star.state !== 'lit' && star.state !== 'in_progress')
}

type LandingInput = {
  stars: readonly LandingStar[]
  zones: readonly NetworkZone[]
  subjectId: string
  /** From the navigation state (`askedToFind`). */
  findUnitId?: string | null
  /** From the address. */
  pathUnitId?: string | null
}

/** The star the network lands on, and why; null when it opens on the lane. */
export function landingStar({ stars, zones, subjectId, findUnitId, pathUnitId }: LandingInput): { unitId: string; reason: LandingReason } | null {
  const inSubject = (unitId: string) => zoneOfStar(zones, unitId)?.subjectId === subjectId
  if (findUnitId && zoneOfStar(zones, findUnitId)) return { unitId: findUnitId, reason: 'find' }
  if (pathUnitId && zoneOfStar(zones, pathUnitId)) return { unitId: pathUnitId, reason: 'path' }
  const lit = stars.filter((star) => star.state === 'lit')
  if (lit.length === 1 && inSubject(lit[0].unitId)) return { unitId: lit[0].unitId, reason: 'firstLit' }
  if (isNewcomer(stars)) {
    const recommended = stars.find((star) => star.recommendation && inSubject(star.unitId))
    if (recommended) return { unitId: recommended.unitId, reason: 'first' }
  }
  return null
}

/** The world window framed around a zone (or the root fold it is folded into). */
export function landingBounds(layout: NetworkLayout, zoneId: string): Bounds | null {
  const node = layout.nodes.find((candidate) => candidate.id === zoneId)
  if (!node) return null
  const fold = node.folded ? layout.folds.find((candidate) => candidate.zoneIds.includes(zoneId)) : undefined
  const { x, y } = fold?.position ?? node.position
  return { minX: x - LANDING_HALF_WIDTH, maxX: x + LANDING_HALF_WIDTH, minY: y - LANDING_HALF_HEIGHT, maxY: y + LANDING_HALF_HEIGHT }
}

export function sameBounds(a: Bounds | null, b: Bounds | null): boolean {
  if (a === null || b === null) return a === b
  return a.minX === b.minX && a.maxX === b.maxX && a.minY === b.minY && a.maxY === b.maxY
}

/** Everything above in one: where the network lands, or null for the lane. */
export function zoneLanding(input: LandingInput & { layout: NetworkLayout }): ZoneLanding | null {
  const star = landingStar(input)
  if (!star) return null
  const zone = zoneOfStar(input.zones, star.unitId)
  if (!zone) return null
  const bounds = landingBounds(input.layout, zone.zoneId)
  return bounds ? { ...star, zoneId: zone.zoneId, bounds } : null
}
