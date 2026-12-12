/*
 * The solar system home (card 136): what `/` shows a student who is past the
 * first landing. Each subject the school offers is a planet; the sun is the
 * whole sky's progress. Everything here is read from the star map the route
 * already has (the knowledge map's galaxies and stars); nothing new is asked.
 */
import { recommendedIn } from '@/features/starmap/onboarding/firstLanding'
import { subjectOfNebula, type Galaxy, type Star, type StarMap } from '@/features/starmap/model/starMap'
import type { StarMapReadStatus } from '@/features/starmap/starMapSource'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { regionOfUnit, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { ORBIT_ORDER, SOLAR_ORDER, SUBJECT_PLANET, UNASSIGNED_PLANET, orbitOf, planetOrMoon } from '@/features/solarSystem/subjectPlanet'

/** The first orbit slot of a subject without a planet: moons go round outside the planets. */
export const MOON_ORBIT = SOLAR_ORDER.length

/** `taken`: the student takes it, or takes none; a subject not taken is drawn dimmed, as on the map. */
export type Planet = Galaxy & { body: PlanetBody; orbit: number; taken: boolean }

/** The old anchor of the collection on `/me`. */
export const CONSTELLATIONS_SECTION_ID = 'sternbilder'
/** 卡 138：收藏册拆到 /me/album；/me#sternbilder 仍由 MePage 转过去。 */
export const CONSTELLATIONS_PATH = '/me/album'

/**
 * The planets to draw: every subject the switcher lists. A subject with a
 * planet keeps its orbit slot; one without is a moon (`planetOrMoon`),
 * outside the outermost orbit, in the sky's order.
 */
export function planetsOf(subjects: readonly Galaxy[]): Planet[] {
  const none = !subjects.some((galaxy) => galaxy.enrolled)
  const planets: Planet[] = []
  const moons: Planet[] = []
  for (const galaxy of subjects) {
    const taken = galaxy.enrolled || none
    const body = planetOrMoon(galaxy.subjectId, galaxy.name)
    const orbit = ORBIT_ORDER.some((subjectId) => SUBJECT_PLANET[subjectId] === body) ? orbitOf(body) : -1
    // A second subject on a planet already drawn goes round as a moon.
    if (orbit >= 0 && !planets.some((planet) => planet.body === body)) planets.push({ ...galaxy, body, orbit, taken })
    else moons.push({ ...galaxy, body: UNASSIGNED_PLANET, orbit: MOON_ORBIT + moons.length, taken })
  }
  return [...planets.sort((a, b) => a.orbit - b.orbit), ...moons]
}

/** The planets the student takes: what "Continue", the review link and the sun count. */
export function takenOf(planets: readonly Planet[]): Planet[] {
  return planets.filter((planet) => planet.taken)
}

/** Review cards due in each subject, from the stars' own counts. */
export function reviewDueBySubject(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>): Map<string, number> {
  const due = new Map<string, number>()
  for (const star of map.stars) {
    if (star.reviewDue <= 0) continue
    const subjectId = subjectOfNebula(map, star.nebulaId)
    due.set(subjectId, (due.get(subjectId) ?? 0) + star.reviewDue)
  }
  return due
}

/** Where the home's review link leads: the star of a given subject with the most cards due, null when none is due. */
export function reviewTarget(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, planets: readonly Planet[]): ContinueTarget | null {
  const shown = new Set(planets.map((planet) => planet.subjectId))
  let best: ContinueTarget | null = null
  for (const star of map.stars) {
    if (star.reviewDue <= 0 || (best && star.reviewDue <= best.star.reviewDue)) continue
    const subjectId = subjectOfNebula(map, star.nebulaId)
    if (shown.has(subjectId)) best = { subjectId, star }
  }
  return best
}

export type HomeKind = 'pending' | 'starmap' | 'galaxy'

export type HomeInputs = {
  student: boolean
  status: StarMapReadStatus
  map: Pick<StarMap, 'stars' | 'subjects'>
}

/**
 * Which home `/` shows. Every student lands on the solar system, a newcomer
 * too: the first cards (the language, "About you") are asked there, and the
 * galaxy is shown to them once they are done (`useHomeFirstRun`). The star
 * map stays only for the states it handles itself (an error, an empty sky),
 * and for anyone who is not a student.
 */
export function homeKind({ student, status, map }: HomeInputs): HomeKind {
  if (!student) return 'starmap'
  if (status === 'pending') return 'pending'
  if (status === 'error' || map.subjects.length === 0) return 'starmap'
  if (planetsOf(map.subjects).length === 0) return 'starmap'
  return 'galaxy'
}

/**
 * The subject a newcomer is pointed to first on the home: the one "About you"
 * saved first ("Which one do you want to start with?", #591), else the first
 * subject taken that has somewhere to start, in the sky's order (the first
 * "About you" ticks, what "Later" leaves), else the first subject taken.
 */
export function startSubjectOf(map: StarMap, planets: readonly Planet[], named: readonly string[] | null | undefined): string | null {
  const startable = (subjectId: string) => recommendedIn(map, subjectId) !== null
  const fromProfile = named?.find((subjectId) => planets.some((planet) => planet.subjectId === subjectId) && startable(subjectId))
  const taken = map.subjects.filter((galaxy) => takenOf(planets).some((planet) => planet.subjectId === galaxy.subjectId))
  return fromProfile ?? taken.find((galaxy) => startable(galaxy.subjectId))?.subjectId ?? taken[0]?.subjectId ?? null
}

export type ContinueTarget = { subjectId: string; star: Star }

/**
 * The star "Continue" leads to. The subject is the one last opened on the map
 * (the same memory `defaultSubject` opens the map on), else the subject of a
 * star in progress, else the first planet. The star is that subject's
 * recommendation, which the read model points at the star in progress first
 * (reason `in_progress`), else a star in progress there.
 */
export function continueTarget(map: StarMap, planets: readonly Planet[], last: string | undefined): ContinueTarget | null {
  const shown = new Set(planets.map((planet) => planet.subjectId))
  const inProgress = map.stars.filter((star) => star.state === 'in_progress')
  const subjectId =
    (last && shown.has(last) ? last : undefined)
    ?? inProgress.map((star) => subjectOfNebula(map, star.nebulaId)).find((id) => shown.has(id))
    ?? planets[0]?.subjectId
  if (!subjectId) return null
  const star = recommendedIn(map, subjectId) ?? inProgress.find((candidate) => subjectOfNebula(map, candidate.nebulaId) === subjectId)
  return star ? { subjectId, star } : null
}

/** The share of a planet that is lit, 0..1. */
export function litShare({ lit, total }: Pick<Galaxy, 'lit' | 'total'>): number {
  return total > 0 ? Math.min(1, Math.max(0, lit / total)) : 0
}

/** 某学科 0 进度时首页给的起点：先学的那颗星与它所在的星座区；regionNameKey 是带命名空间的 i18n 键。 */
export type HomeStart = { star: Star; regionId: string; regionNameKey: string }

/**
 * 学科一颗星都没开始时从哪颗星起步；已开始的学科、没有星座区的学科返回 null。
 * 星座区取推荐星所在的区，没有推荐时按重组表顺序取第一个有起点的区；
 * 星取该区接着学的那颗（推荐星在区里时就是它，否则是起点星）。
 */
export function homeStartOf(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, subjectId: string): HomeStart | null {
  const stars = map.stars.filter((star) => subjectOfNebula(map, star.nebulaId) === subjectId)
  if (stars.some((star) => star.state !== 'ready' || star.progress > 0)) return null
  const regions = subjectRegionProgress(map, subjectId)
  const recommended = stars.find((star) => star.recommendation)
  const home = recommended ? regionOfUnit(recommended.unitId) : null
  const progress = regions.find((r) => r.region.regionId === home?.regionId && r.nextUnitId) ?? regions.find((r) => r.startUnitId)
  const unitId = progress ? (progress.region.regionId === home?.regionId ? progress.nextUnitId : progress.startUnitId) : null
  const star = unitId ? stars.find((candidate) => candidate.unitId === unitId) : undefined
  if (!progress || !star) return null
  return { star, regionId: progress.region.regionId, regionNameKey: progress.region.nameKey }
}
