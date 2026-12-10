/*
 * The solar system home (card 136): what `/` shows a student who is past the
 * first landing. Each subject the school offers is a planet; the sun is the
 * whole sky's progress. Everything here is read from the star map the route
 * already has (the knowledge map's galaxies and stars); nothing new is asked.
 */
import { isNewcomer, recommendedIn } from '@/features/starmap/onboarding/firstLanding'
import { subjectOfNebula, type Galaxy, type Star, type StarMap } from '@/features/starmap/model/starMap'
import type { StarMapReadStatus } from '@/features/starmap/starMapSource'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { ORBIT_ORDER, SUBJECT_PLANET, UNASSIGNED_PLANET, planetOrMoon } from '@/features/solarSystem/subjectPlanet'

/** The first orbit slot of a subject without a planet: moons go round outside the planets. */
export const MOON_ORBIT = ORBIT_ORDER.length

/** `taken`: the student takes it, or takes none; a subject not taken is drawn dimmed, as on the map. */
export type Planet = Galaxy & { body: PlanetBody; orbit: number; taken: boolean }

/** Where the sun links to: the collection of constellations on `/me`. */
export const CONSTELLATIONS_SECTION_ID = 'sternbilder'
export const CONSTELLATIONS_PATH = `/me#${CONSTELLATIONS_SECTION_ID}`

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
    const orbit = ORBIT_ORDER.findIndex((subjectId) => SUBJECT_PLANET[subjectId] === body)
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
  /** The student profile's read: what the language card and "About you" decide on. */
  profile: { status: 'pending' | 'error' | 'success'; asks: boolean }
}

/**
 * Which home `/` shows. The star map stays for everyone the first landing is
 * still for -- a newcomer, a student the language card or "About you" asks --
 * and for every state the map already handles itself (an error, an empty sky).
 */
export function homeKind({ student, status, map, profile }: HomeInputs): HomeKind {
  if (!student) return 'starmap'
  if (status === 'pending') return 'pending'
  if (status === 'error' || map.subjects.length === 0) return 'starmap'
  if (isNewcomer(map)) return 'starmap'
  if (planetsOf(map.subjects).length === 0) return 'starmap'
  if (profile.status === 'pending') return 'pending'
  if (profile.status === 'success' && profile.asks) return 'starmap'
  return 'galaxy'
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

/** 某学科 0 进度时首页给的起点：先学的那颗星与它所在的星座。 */
export type HomeStart = { star: Star; regionName: string }

/**
 * 学科一颗星都没开始时从哪颗星起步；已开始的学科返回 null。
 * 第一阶段按现有数据：推荐星，没有推荐取星序最前的 ready 星，星座名暂用它所在主题名。
 * 第二阶段换成星座接口的 regionProgress(...).startUnitId 与星座名。
 */
export function homeStartOf(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, subjectId: string): HomeStart | null {
  const stars = map.stars.filter((star) => subjectOfNebula(map, star.nebulaId) === subjectId)
  if (stars.some((star) => star.state !== 'ready' || star.progress > 0)) return null
  const byOrder = [...stars].sort((a, b) => a.order - b.order)
  const star = byOrder.find((candidate) => candidate.recommendation) ?? byOrder[0]
  if (!star) return null
  const regionName = map.nebulae.find((nebula) => nebula.topicId === star.nebulaId)?.name ?? star.name
  return { star, regionName }
}
