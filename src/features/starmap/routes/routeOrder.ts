/*
 * The order a subject's constellations are learnt in (stoa-frontend#859): one
 * way through the whole subject, the first is number 1. By the course's table
 * alone: neither the student's progress nor their school year moves a
 * constellation or its number. `regions.ts` hands it out (`regionsInOrder`).
 *
 *   - What builds on little comes first (`level`), else the table's order,
 *     except that a constellation waits until all it builds on has its number:
 *     none stands before something it needs.
 *   - Where constellations need each other in a round (no course does,
 *     stoa-backend#811) the first of them goes first.
 */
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

type Region = Pick<ConstellationRegion, 'regionId' | 'level' | 'parent' | 'also'>

/** Everything a constellation needs straight, by the table. */
export function tableNeeds(region: Pick<Region, 'parent' | 'also'>): string[] {
  return [...(region.parent ? [region.parent] : []), ...region.also]
}

/** The constellations of one subject, by id, in the order they are learnt. */
export function courseOrder(regions: readonly Region[]): string[] {
  const byId = new Map(regions.map((region) => [region.regionId, region]))
  const needs = (id: string) => {
    const region = byId.get(id)
    return region ? tableNeeds(region) : []
  }
  const left = [...regions].sort((a, b) => a.level - b.level).map((region) => region.regionId)
  const waitsFor = new Map(left.map((id) => [id, [...allBefore(id, needs)].filter((need) => need !== id && byId.has(need))]))
  const out: string[] = []
  while (left.length > 0) {
    const at = left.findIndex((id) => waitsFor.get(id)!.every((need) => out.includes(need)))
    out.push(...left.splice(Math.max(0, at), 1))
  }
  return out
}
