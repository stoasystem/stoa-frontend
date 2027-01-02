/*
 * The sky gathered into its planets, the constellation regions (card 137; moved here from the cluster code, #835):
 * which planet each star is on, the planets in order with their names, and which stretch of its planet's route each
 * star is on. `layoutConstellationSky` places them.
 *
 *   - A star goes to the region listing it (`constellationSky.data.ts`); on a sky already gathered into planets, to its
 *     planet; else to the region of its first prerequisite that is listed and fed by the same topic; else to its
 *     topic's first region, else to a planet of its own under its topic's id. So a knowledge point the table does not
 *     know yet still has a planet.
 *   - The planets of each subject come in the table's order, a planet the table does not name where its first topic is.
 *
 * The backend's table (stoa-backend `constellation_zones.json`) is the authority (ADR 0008, point 8); this copy is for
 * the first paint and offline. `node scripts/check-zones.mjs --zones <file>` checks it against the backend's; it runs in
 * the pull request gate only (redesign-gate.yml), not in the production deploy.
 */
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { planetRoute, stretchesOf, type PlanetRoute } from '@/features/starmap/constellation/regionRoute'
import { orderedNebulae, type Nebula, type Prerequisite, type Star, type StarMap } from '@/features/starmap/model/starMap'
import type { SupportedLanguage } from '@/i18n/languages'

type Region = (typeof REGIONS_137)[number]

const listedIn = new Map(REGIONS_137.flatMap((region) => region.units.map((unitId) => [unitId, region] as const)))
const regionIds = new Set(REGIONS_137.map((region) => region.regionId))

/** A region's names in the four languages. */
export function regionNames(regionId: string): Record<SupportedLanguage, string> | undefined {
  return REGIONS_137.find((region) => region.regionId === regionId)?.names
}

/** The region a topic feeds first, or the region of that id: for a link made from the backend's own topic. */
export function regionFedBy(topicId: string): { regionId: string; names: Record<SupportedLanguage, string> } | undefined {
  return REGIONS_137.find((region) => region.topics.includes(topicId) || region.regionId === topicId)
}

/** The planet a topic's stars go to when the table does not list them: its first region, else its own id. */
export function regionOfTopic(topicId: string): string {
  return REGIONS_137.find((region) => region.topics.includes(topicId))?.regionId ?? topicId
}

/** Each star's planet (see the top of this file). */
export function regionOfEachStar(stars: readonly Pick<Star, 'unitId' | 'nebulaId'>[], prerequisites: readonly Prerequisite[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const star of stars) {
    const own = listedIn.get(star.unitId)
    if (own) out.set(star.unitId, own.regionId)
    else if (regionIds.has(star.nebulaId)) out.set(star.unitId, star.nebulaId)
    else {
      const via = prerequisites.find((p) => p.to === star.unitId && listedIn.get(p.from)?.topics.includes(star.nebulaId))
      out.set(star.unitId, via ? listedIn.get(via.from)!.regionId : regionOfTopic(star.nebulaId))
    }
  }
  return out
}

type Planet = { regionId: string; subjectId: string; name: string; region?: Region; stars: Star[]; route: PlanetRoute }

/** The planets with stars, each subject's in the table's order, their stars in route order. */
function planetsOf(map: Pick<StarMap, 'nebulae' | 'stars' | 'prerequisites' | 'subject'>, language: SupportedLanguage, regionOf: ReadonlyMap<string, string>): Planet[] {
  const planets: Omit<Planet, 'stars' | 'route'>[] = []
  for (const nebula of orderedNebulae(map)) {
    const own = map.stars.filter((s) => s.nebulaId === nebula.topicId).sort((a, b) => a.order - b.order || (a.unitId < b.unitId ? -1 : 1))
    for (const regionId of new Set(own.length > 0 ? own.map((s) => regionOf.get(s.unitId)!) : [regionOfTopic(nebula.topicId)])) {
      if (planets.some((p) => p.regionId === regionId)) continue
      const region = REGIONS_137.find((r) => r.regionId === regionId)
      planets.push({ regionId, subjectId: nebula.subjectId ?? map.subject.subjectId, name: region?.names[language] ?? nebula.name, region })
    }
  }
  // The table's planets in the table's order, each where its first topic would have put it among the others.
  const place = (p: Omit<Planet, 'stars' | 'route'>) => (p.region ? REGIONS_137.indexOf(p.region) : -1)
  const slots = planets.flatMap((p, i) => (p.region ? [i] : []))
  const inTableOrder = slots.map((i) => planets[i]).sort((a, b) => place(a) - place(b))
  slots.forEach((slot, i) => (planets[slot] = inTableOrder[i]))

  return planets.flatMap((planet) => {
    const members = map.stars.filter((s) => regionOf.get(s.unitId) === planet.regionId)
    if (members.length === 0) return []
    // The table's star order is the main line, where it goes with the prerequisites.
    const present = new Set(members.map((s) => s.unitId))
    const route = planetRoute(members, map.prerequisites, planet.region?.units.filter((unitId) => present.has(unitId)))
    const at = new Map(route.stars.map((s, i) => [s.unitId, i]))
    return [{ ...planet, stars: [...members].sort((a, b) => at.get(a.unitId)! - at.get(b.unitId)!), route }]
  })
}

/** The sky's planets, in order and named in `language`; each star with its planet and the stretch of its route. */
export function regionSky(map: Pick<StarMap, 'nebulae' | 'stars' | 'prerequisites' | 'subject'>, language: SupportedLanguage): { nebulae: Nebula[]; stars: Star[] } {
  const regionOf = regionOfEachStar(map.stars, map.prerequisites)
  const planets = planetsOf(map, language, regionOf)
  const stretchOf = new Map<string, string>()
  for (const planet of planets) for (const [unitId, stretch] of stretchesOf(planet.route, planet.regionId)) stretchOf.set(unitId, stretch)
  return {
    nebulae: planets.map((p, i) => ({ topicId: p.regionId, name: p.name, order: i + 1, subjectId: p.subjectId })),
    stars: map.stars.map((star) => ({ ...star, nebulaId: regionOf.get(star.unitId)!, routeChapterId: stretchOf.get(star.unitId)! })),
  }
}

/** The planets of the subject in focus, their stars in route order. */
export function planetsInRouteOrder(map: Pick<StarMap, 'nebulae' | 'stars' | 'prerequisites' | 'subject'>, language: SupportedLanguage): { regionId: string; stars: Star[] }[] {
  const planets = planetsOf(map, language, regionOfEachStar(map.stars, map.prerequisites))
  return planets.filter((p) => p.subjectId === map.subject.subjectId).map(({ regionId, stars }) => ({ regionId, stars }))
}
