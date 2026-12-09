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

/** Subject to planet, in orbit order from the sun outwards. A subject not here is not drawn. */
export const SUBJECT_PLANETS: readonly { subjectId: string; body: PlanetBody }[] = [
  { subjectId: 'english', body: 'earth' },
  { subjectId: 'german', body: 'mars' },
  { subjectId: 'physics', body: 'jupiter' },
  { subjectId: 'math', body: 'saturn' },
]

export type Planet = Galaxy & { body: PlanetBody; orbit: number }

/** The planets to draw: the subjects the student takes, else every subject offered when they take none. */
export function planetsOf(subjects: readonly Galaxy[]): Planet[] {
  const offered = SUBJECT_PLANETS.flatMap(({ subjectId, body }, orbit) => {
    const galaxy = subjects.find((candidate) => candidate.subjectId === subjectId)
    return galaxy ? [{ ...galaxy, body, orbit }] : []
  })
  const taken = offered.filter((planet) => planet.enrolled)
  return taken.length > 0 ? taken : offered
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
