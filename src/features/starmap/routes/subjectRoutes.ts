/*
 * A subject's routes (stoa-frontend#859): its sectors, shown one at a time on
 * the constellation map, and the order its constellations are learnt in along
 * each. Pure, and by the course alone: neither the student's progress nor
 * their school year moves a constellation or its number.
 *
 *   - The order is the table's, except that a constellation waits until all it
 *     builds on has its number -- also what it builds on by way of another
 *     route. So none stands before something it needs.
 *   - Where constellations need each other in a round (no course does,
 *     stoa-backend#811) the first of the table goes first and what then stands
 *     the wrong way round is told by `orderConflicts`.
 *   - Physics has ten constellations and two sectors of a single one: it is one route.
 *   - German's vocabulary is a sector of a single constellation: it is on the route of the words,
 *     after the words' own.
 */
import { regionsOf, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import type { StarMap } from '@/features/starmap/model/starMap'
import { allBefore, routesFrom, type SubjectRoute } from '@/features/starmap/routes/routeOrder'

/** A subject's routes; none for a subject without constellations. */
export function routesOf(subjectId: string): SubjectRoute[] {
  return routesFrom(regionsOf(subjectId))
}

export type RouteProgress = { route: SubjectRoute; rows: RegionProgress[] }

/**
 * A subject's routes with how far each constellation is, in the order of their numbers, without those the map has
 * no star of. The carousel, the bar to other constellations and the list of them all go by it, so that one order
 * is seen everywhere.
 */
export function routeProgress(map: Pick<StarMap, 'stars'>, subjectId: string): RouteProgress[] {
  const rowOf = new Map(subjectRegionProgress(map, subjectId).map((row) => [row.region.regionId, row]))
  return routesOf(subjectId)
    .map((route) => ({ route, rows: route.regionIds.map((id) => rowOf.get(id)!).filter((row) => row.total > 0) }))
    .filter(({ rows }) => rows.length > 0)
}

/** Every constellation that stands before one it needs on the same route: only where the course has a loop. */
export function orderConflicts(route: SubjectRoute, needs: (id: string) => readonly string[]): { id: string; needs: string }[] {
  return route.regionIds.flatMap((id, i) => {
    const before = allBefore(id, needs)
    return route.regionIds.slice(i + 1).filter((later) => before.has(later)).map((later) => ({ id, needs: later }))
  })
}

/**
 * Where a lighthouse's path goes on from this route: the route of the first step
 * out of it that is not walked yet, else of the last one out. Null where the path never leaves it.
 */
export function pathGoesOn(steps: readonly RouteStep[], routeId: string, routeOf: (id: string) => string | null, walked: (id: string) => boolean): string | null {
  // Where it sets out is not on it: what is folded into the Foundations is behind the student.
  const stops = new Set(steps.map((step) => step.to))
  const out = steps.filter((step) => stops.has(step.from) && routeOf(step.from) === routeId && routeOf(step.to) !== routeId)
  const next = out.find((step) => !walked(step.to)) ?? out[out.length - 1]
  return next ? routeOf(next.to) : null
}

/** The route its path comes to this one from, where that part is not walked yet: the student goes there first. Null once it is, and where what is next on it is here. */
export function pathComesFrom(steps: readonly RouteStep[], routeId: string, routeOf: (id: string) => string | null, walked: (id: string) => boolean): string | null {
  const stops = new Set(steps.map((step) => step.to))
  // It may leave a route and come back to it: then this is where to begin.
  const next = steps.find((step) => !walked(step.to))
  if (!next || routeOf(next.to) === routeId) return null
  const way = steps.find((step) => stops.has(step.from) && routeOf(step.to) === routeId && routeOf(step.from) !== routeId && !walked(step.from))
  return way ? routeOf(way.from) : null
}
