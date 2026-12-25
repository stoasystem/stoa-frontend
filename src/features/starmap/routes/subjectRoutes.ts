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
import { SECTORS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { regionsOf, subjectRegionProgress, type ConstellationRegion, type RegionProgress } from '@/features/starmap/constellation/regions'
import { allBefore } from '@/features/starmap/fold/dependencies'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import type { StarMap } from '@/features/starmap/model/starMap'

export type SubjectRoute = {
  /** The sector's id; the subject's where it is all one route. */
  id: string
  /** The i18n key of its name; null where the subject is one route and needs none. */
  nameKey: string | null
  /** Its constellations in the order they are learnt: the first is number 1. */
  regionIds: readonly string[]
}

/** Subjects drawn as one route, whatever their sectors. */
const ONE_ROUTE: ReadonlySet<string> = new Set(['physics'])

/** Sectors that are no route of their own, and the one whose route they are on: after its own constellations, and under its name. */
const JOINS: Readonly<Record<string, string>> = { 'german-vocabulary': 'german-words' }

type Region = Pick<ConstellationRegion, 'regionId' | 'subjectId' | 'sector' | 'sectorNameKey' | 'parent' | 'also'>

/** Everything a constellation needs straight, by the table. */
export function tableNeeds(region: Pick<Region, 'parent' | 'also'>): string[] {
  return [...(region.parent ? [region.parent] : []), ...region.also]
}

/** `ids`, each after all of them it builds on, else in the order given. */
export function learningOrder(ids: readonly string[], needs: (id: string) => readonly string[]): string[] {
  const own = new Set(ids)
  const waitsFor = new Map(ids.map((id) => [id, [...allBefore(id, needs)].filter((need) => need !== id && own.has(need))]))
  const out: string[] = []
  const left = [...ids]
  while (left.length > 0) {
    const at = left.findIndex((id) => waitsFor.get(id)!.every((need) => out.includes(need)))
    out.push(...left.splice(Math.max(0, at), 1))
  }
  return out
}

/** The routes a list of regions falls into, in the order the course gives its sectors. */
export function routesFrom(regions: readonly Region[]): SubjectRoute[] {
  const byId = new Map(regions.map((region) => [region.regionId, region]))
  const needs = (id: string) => {
    const region = byId.get(id)
    return region ? tableNeeds(region) : []
  }
  const groups = new Map<string, Region[]>()
  for (const region of regions) {
    const id = ONE_ROUTE.has(region.subjectId) ? region.subjectId : (JOINS[region.sector] ?? region.sector)
    groups.set(id, [...(groups.get(id) ?? []), region])
  }
  const place = (id: string) => SECTORS_137.findIndex((sector) => sector.id === id)
  return [...groups].sort(([a], [b]) => place(a) - place(b)).map(([id, all]) => {
    const joined = (region: Region) => Number(region.sector in JOINS)
    const own = [...all].sort((a, b) => joined(a) - joined(b))
    return {
      id,
      nameKey: ONE_ROUTE.has(own[0].subjectId) ? null : own[0].sectorNameKey,
      regionIds: learningOrder(own.map((region) => region.regionId), needs),
    }
  })
}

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

/** The route its path comes to this one from, where that part is not walked yet: the student goes there first. Null once it is, and where it sets out here. */
export function pathComesFrom(steps: readonly RouteStep[], routeId: string, routeOf: (id: string) => string | null, walked: (id: string) => boolean): string | null {
  const stops = new Set(steps.map((step) => step.to))
  const way = steps.find((step) => stops.has(step.from) && routeOf(step.to) === routeId && routeOf(step.from) !== routeId && !walked(step.from))
  return way ? routeOf(way.from) : null
}
