/*
 * What an island of the planet's map is (stoa-frontend#859): five landforms on
 * the ground, and the moon, which only ever hangs in the sky. They are there
 * to look at and to recognise a place by; they say nothing about difficulty.
 */
import { hashOf } from '@/features/starmap/surface/geometry/random'

export const GROUND_LANDFORMS = ['ice', 'sea', 'storm', 'dunes', 'cloud'] as const
export type LandformKind = (typeof GROUND_LANDFORMS)[number] | 'moon'

/** So that the first constellation of mathematics comes out as in the approved picture: ice, sea, storm, dunes, cloud, moon. */
const TURN = 3

/** The landform of each island, in learning order: always the same round, begun at another one for each constellation. */
export function landformsOf(ids: readonly string[], sky: boolean): LandformKind[] {
  const first = hashOf(ids.join(' ')) + TURN
  return ids.map((_, i) => (sky && i === ids.length - 1 ? 'moon' : GROUND_LANDFORMS[(first + i) % GROUND_LANDFORMS.length]))
}
