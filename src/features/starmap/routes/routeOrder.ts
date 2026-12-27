/*
 * How a list of constellations falls into routes, and the order along each
 * (the rules are told in `subjectRoutes.ts`). By the course's table alone and
 * apart from `regions.ts`, which goes by it for the next step.
 */
import { SECTORS_137 } from '@/features/starmap/constellation/constellationSky.data'
import type { ConstellationRegion } from '@/features/starmap/constellation/regions'

/** Everything `id` builds on, however far back; itself too when that comes round to it. */
export function allBefore(id: string, needs: (id: string) => readonly string[]): Set<string> {
  const seen = new Set<string>()
  const open = [...needs(id)]
  while (open.length > 0) {
    const at = open.pop()!
    if (seen.has(at)) continue
    seen.add(at)
    open.push(...needs(at))
  }
  return seen
}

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

type Region = Pick<ConstellationRegion, 'regionId' | 'subjectId' | 'level' | 'parent' | 'also'>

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
  const bySubject = new Map<string, Region[]>()
  for (const region of regions) bySubject.set(region.subjectId, [...(bySubject.get(region.subjectId) ?? []), region])
  return [...bySubject].map(([id, own]) => ({
    id,
    nameKey: null,
    // What builds on little first, else as the table has them.
    regionIds: learningOrder([...own].sort((a, b) => a.level - b.level).map((region) => region.regionId), needs),
  }))
}

/**
 * The one way through a whole subject, for what comes next in it: route by route and by the numbers, but what a
 * constellation needs on another route comes right before it, with what stands before that on its own route. So no
 * number is skipped on a route, and nothing comes before something it needs.
 */
export function needsFirst(regions: readonly Region[]): string[] {
  const needs = new Map(regions.map((region) => [region.regionId, tableNeeds(region)]))
  const numbered = routesFrom(regions).map(({ regionIds }) => regionIds)
  for (const ids of numbered) ids.forEach((id, i) => i > 0 && needs.get(id)!.unshift(ids[i - 1]))
  const place = new Map(numbered.flat().map((id, i) => [id, i]))
  const seen = new Set<string>()
  const out: string[] = []
  const visit = (id: string) => {
    if (seen.has(id) || !place.has(id)) return
    seen.add(id)
    for (const need of [...needs.get(id)!].sort((a, b) => (place.get(a) ?? 0) - (place.get(b) ?? 0))) visit(need)
    out.push(id)
  }
  numbered.flat().forEach(visit)
  return out
}
