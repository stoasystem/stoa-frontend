/*
 * What a planet's ground (`surface/PlanetSurface.tsx`) is told about a
 * constellation, read off the star map: its places in learning order, what
 * each builds on, how far the student is, and where they go next. The order
 * is `regionMembers`' and the next place `nextStarOf`'s, the same as on every
 * other screen (CONTEXT.md, "Next step"); nothing here decides either anew.
 */
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { nextStarOf, regionById } from '@/features/starmap/constellation/regions'
import { shortNameOf, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { isArchipelago } from '@/features/starmap/surface/geometry/route'
import type { SurfacePlace } from '@/features/starmap/surface/geometry/types'
import type { PlaceProgress } from '@/features/starmap/surface/progress'

/** Whether this nebula is a constellation with ground to land on; any other sky (a bench's, a fixture's) keeps the canvas. */
export function hasGround(map: StarMap, nebulaId: string): boolean {
  return Boolean(map.figures?.length) && regionById(nebulaId) !== null && map.stars.some((star) => star.nebulaId === nebulaId)
}

export function regionPlaces(map: Pick<StarMap, 'stars' | 'prerequisites'>, nebulaId: string): SurfacePlace[] {
  const needs = new Map<string, string[]>()
  for (const { from, to } of map.prerequisites) needs.set(to, [...(needs.get(to) ?? []), from])
  return regionMembers(map, nebulaId).map((star) => ({ id: star.unitId, name: shortNameOf(star), needs: needs.get(star.unitId) ?? [] }))
}

/**
 * How far a place is. The lessons go by the star's drawn progress while it is
 * under way: a star waiting for its lighting moment is drawn as it was before
 * (`lighting/useLightingStage.ts`), and its last layer turns gold with it.
 */
export function placeProgress({ state, progress, chapter: { lessonCount, lessonsDone } }: Pick<Star, 'state' | 'progress' | 'chapter'>): PlaceProgress {
  return { state, done: state === 'in_progress' ? Math.min(lessonsDone, Math.round(progress * lessonCount)) : lessonsDone, total: lessonCount }
}

export function regionProgressById(map: Pick<StarMap, 'stars'>, nebulaId: string): Record<string, PlaceProgress> {
  return Object.fromEntries(regionMembers(map, nebulaId).map((star) => [star.unitId, placeProgress(star)]))
}

/** Where Murmi stands: the constellation's next star; none once all are learned. */
export function currentPlace(map: Pick<StarMap, 'stars'>, nebulaId: string): string | null {
  return nextStarOf(regionMembers(map, nebulaId))?.unitId ?? null
}

/** None of a constellation's places builds on another of them, and some are still to learn: the card says the student may start anywhere. */
export function startsAnywhere(map: StarMap, nebulaId: string): boolean {
  if (!hasGround(map, nebulaId)) return false
  const places = regionPlaces(map, nebulaId)
  return places.length > 1 && isArchipelago(places) && currentPlace(map, nebulaId) !== null
}
