/*
 * Which planet a subject lands on (stoa-frontend#859). What its map and its
 * islands look like is `planetMap/`'s.
 */
import { planetOf } from '@/features/solarSystem/subjectPlanet'

export const SURFACE_PLANETS = ['saturn', 'earth', 'mars', 'jupiter'] as const
export type SurfacePlanet = (typeof SURFACE_PLANETS)[number]

/** The ground a subject lands on. One without a planet of its own, or on a planet with no map drawn yet, gets the plainest: Mars. */
export function surfacePlanetOf(subjectId: string): SurfacePlanet {
  const planet = planetOf(subjectId)
  return SURFACE_PLANETS.find((candidate) => candidate === planet) ?? 'mars'
}
