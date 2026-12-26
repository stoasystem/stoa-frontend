/*
 * What an island of the planet's map is (stoa-frontend#859): the landforms its
 * planet has on the ground, and the moon, which only ever hangs in the sky. They are there
 * to look at and to recognise a place by; they say nothing about difficulty.
 */
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { KINDS } from '@/features/starmap/planetMap/planets/kinds'
import { hashOf } from '@/features/starmap/surface/geometry/random'
import { surfacePlanetOf, type SurfacePlanet } from '@/features/starmap/surface/themes'

/** One of its planet's (`planets/kinds.ts`), or `moon`. */
export type LandformKind = string

/** So that the first constellation of mathematics comes out as in the approved picture: ice, sea, volcano, dunes, cloud, moon. */
const TURN = 4

/** The landform of each island, in learning order: always the same round, begun at another one for each constellation (its first place says which). */
export function landformsOf(ids: readonly string[], sky: boolean, planet: SurfacePlanet = 'saturn'): LandformKind[] {
  const kinds = KINDS[planet]
  const first = hashOf(ids[0] ?? '') + TURN
  return ids.map((_, i) => (sky && i === ids.length - 1 ? 'moon' : kinds[(first + i) % kinds.length]))
}

/** From how many places on the last one hangs in the sky (`mapLayout.ts` plans it so). */
export const SKY_FROM = 4

/**
 * The land of one place, as its map shows it: for the page inside
 * (`features/chapter/island`). `stars`: the sky's, for the places the map has;
 * until it is here, all that the constellation is meant to have.
 */
export function landformOf(unitId: string, stars?: readonly { unitId: string }[]): LandformKind {
  const region = regionOfUnit(unitId)
  const units = region?.units ?? [unitId]
  const there = stars && new Set(stars.map((star) => star.unitId))
  const ids = there?.has(unitId) ? units.filter((id) => there.has(id)) : units
  return landformsOf(ids, ids.length >= SKY_FROM, region ? surfacePlanetOf(region.subjectId) : undefined)[ids.indexOf(unitId)]
}
