/*
 * Which landforms each planet has on its ground (stoa-frontend#859), in the
 * order a map goes round them. The moon in the sky every planet has: `moon`.
 */
import { EARTH_KINDS } from '@/features/starmap/planetMap/planets/earth/kinds'
import { JUPITER_KINDS } from '@/features/starmap/planetMap/planets/jupiter/kinds'
import { MARS_KINDS } from '@/features/starmap/planetMap/planets/mars/kinds'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

export const KINDS: Record<SurfacePlanet, readonly string[]> = {
  saturn: ['ice', 'sea', 'volcano', 'dunes', 'cloud'],
  earth: EARTH_KINDS,
  mars: MARS_KINDS,
  jupiter: JUPITER_KINDS,
}
