/*
 * What a constellation leads to (stoa-frontend#867), and what it is tied to
 * in the other subject (#868). Pure; `ConstellationTree.tsx` draws them.
 *
 *   - It leads to every constellation, and every horizon chapter, that has it
 *     among its direct prerequisites (`directNeeds`): the first hop only, and
 *     the same relation whichever of the two is picked.
 *   - Across subjects the prerequisites come star by star, as ordinary edges of
 *     the knowledge map (`prerequisites`, stoa-backend#759), and as zones of
 *     the other subject under a horizon chapter (stoa-backend#763). They are
 *     gathered by constellation; one that another prerequisite *of that same
 *     subject* already builds on is left out, as inside a subject. What the own
 *     subject's prerequisites need across is not counted, or "Waves" would
 *     drop "Sine & cosine" for "Throws & orbits" needing it too.
 */
import { regionById, regionOfUnit, regionsInOrder } from '@/features/starmap/constellation/regions'
import { directNeeds } from '@/features/starmap/fold/dependencies'
import type { HorizonChapter } from '@/features/starmap/lighthouse/horizonChapters'
import type { StarMap } from '@/features/starmap/model/starMap'
import { normalSubjectId } from '@/lib/subjects'

/** Of `ids`, those that have `id` among their direct prerequisites, in the order given. */
export function leadsTo(id: string, ids: readonly string[], needs: (id: string) => readonly string[]): string[] {
  return ids.filter((other) => other !== id && directNeeds(other, needs).includes(id))
}

export type CrossSubjectLinks = {
  /** Constellations of the other subject it directly builds on. */
  before: ReadonlyMap<string, readonly string[]>
  /** Constellations and horizon chapters of the other subject it directly leads to. */
  after: ReadonlyMap<string, readonly string[]>
}

const subjectKey = (subjectId: string) => normalSubjectId(subjectId) ?? subjectId

/** The subject's constellations a constellation needs by the table: what it hangs from, and the others. */
function tableNeeds(id: string): readonly string[] {
  const region = regionById(id)
  return region ? [...(region.parent ? [region.parent] : []), ...region.also] : []
}

export function crossSubjectLinks(
  map: Pick<StarMap, 'stars' | 'prerequisites'>,
  horizons: readonly Pick<HorizonChapter, 'chapterId' | 'subjectId' | 'zoneIds'>[] = [],
): CrossSubjectLinks {
  // As `inRegion` has it: the table's constellation, else the one the star was laid out in.
  const regionOf = new Map(map.stars.map((star) => [star.unitId, regionOfUnit(star.unitId) ?? regionById(star.nebulaId)]))
  const across = new Map<string, Set<string>>()
  const add = (to: string, from: string) => across.set(to, (across.get(to) ?? new Set()).add(from))
  for (const { from, to } of map.prerequisites) {
    const [a, b] = [regionOf.get(from), regionOf.get(to)]
    if (a && b && a.subjectId !== b.subjectId) add(b.regionId, a.regionId)
  }
  for (const horizon of horizons) {
    for (const zoneId of horizon.zoneIds) {
      const zone = regionById(zoneId)
      if (zone && zone.subjectId !== subjectKey(horizon.subjectId)) add(horizon.chapterId, zoneId)
    }
  }
  const before = new Map<string, string[]>()
  const after = new Map<string, string[]>()
  for (const [to, from] of across) {
    // In the order of their numbers, whatever order the edges came in.
    const inOrder = [...new Set([...from].map((id) => regionById(id)!.subjectId))].flatMap((subject) => regionsInOrder(subject).map((r) => r.regionId).filter((id) => from.has(id)))
    const direct = directNeeds(to, (id) => (id === to ? inOrder : tableNeeds(id)))
    before.set(to, direct)
    for (const id of direct) after.set(id, [...(after.get(id) ?? []), to])
  }
  return { before, after }
}
