/*
 * How large a planet is drawn on the primary tier's path, next to its progress
 * ring. Pure; `JuniorMap` draws it.
 */
import type { JuniorRole } from '@/features/starmap/junior/juniorPath'
import { PLANET_RADIUS, ringReach } from '@/features/starmap/regionPlanet/regionPlanetArt'

/** The planet across, of its progress ring; with no ring to leave room for, more. */
const BODY_SHARE = { learned: 0.7, current: 0.74, next: 0.84 } as const
/** Where there is no progress ring, a planet's own rings go this far out, in its picture's units. */
const NO_RING = 49.5
/** No smaller than this for the sake of its rings: enough for all of them on a phone of common size. */
const LEAST = 0.65

/** The width of the progress ring's line. */
export const ringStroke = (role: JuniorRole) => (role === 'current' ? 9 : 5)

/**
 * The planet across, of `2 * r`, the progress ring's. Its own rings, with a moon that rides one, stay inside
 * the progress ring's line; a free moon stands outside it, as on the whole map.
 */
export function bodyShare(regionId: string, role: JuniorRole, r: number, ring: boolean): number {
  const share = BODY_SHARE[role]
  const room = ring ? (PLANET_RADIUS / share) * (1 - ringStroke(role) / r) : NO_RING
  const reach = ringReach(regionId)
  return reach > PLANET_RADIUS ? share * Math.min(1, Math.max(LEAST, room / reach)) : share
}
