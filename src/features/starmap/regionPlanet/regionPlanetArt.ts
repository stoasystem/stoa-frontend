/*
 * What a constellation's planet is made of, and which one is whose. Each of the
 * 71 has a drawing of its own, by its id: it keeps its look when the course's
 * order changes. `tests/component/regionPlanets.test.tsx` fails when two look
 * the same or one is missing.
 */
import type { ReactNode } from 'react'
import { ENGLISH_PLANETS } from '@/features/starmap/regionPlanet/englishPlanets'
import { GERMAN_PLANETS } from '@/features/starmap/regionPlanet/germanPlanets'
import { MATH_PLANETS } from '@/features/starmap/regionPlanet/mathPlanets'
import { PHYSICS_PLANETS } from '@/features/starmap/regionPlanet/physicsPlanets'

/** An ellipse round the planet; `dots`: beads, as an SVG dash pattern. */
export type PlanetRing = { rx: number; ry: number; width: number; color: string; dots?: string }

/** `angle`: where it stands, degrees clockwise from the right. `orbit`: how far out, `MOON.orbit` unless it rides a ring. */
export type PlanetMoon = { angle: number; color: string; orbit?: number }

export type RegionPlanetArt = {
  base: string
  /** On the disc. */
  surface: ReactNode
  rings?: readonly PlanetRing[]
  /** How far the rings are turned, degrees. */
  tilt?: number
  moons?: readonly PlanetMoon[]
}

export const PLANET_RADIUS = 40
/**
 * A free moon: outside the star map's progress ring, which reaches 58 round the smallest planet, and inside the
 * picture, which ends at 72. Not at the upper left, where the number is, nor at the upper right, where the
 * primary tier's tick is: from -8 to 172 degrees, the lower half and just above it on the right.
 */
export const MOON = { orbit: 65, r: 6 } as const

const PLANETS: ReadonlyMap<string, RegionPlanetArt> = new Map(Object.entries({ ...MATH_PLANETS, ...ENGLISH_PLANETS, ...GERMAN_PLANETS, ...PHYSICS_PLANETS }))

/** A constellation's own drawing; null when it has none (yet). */
export function regionPlanetArt(regionId: string): RegionPlanetArt | null {
  return PLANETS.get(regionId) ?? null
}

/** How far the planet reaches with its rings and a moon that rides one; free moons left out. */
export function ringReach(regionId: string): number {
  const { rings = [], moons = [] } = regionPlanetArt(regionId) ?? {}
  return Math.max(PLANET_RADIUS, ...rings.map(({ rx, width }) => rx + width / 2), ...moons.map(({ orbit }) => (orbit ? orbit + MOON.r : 0)))
}
