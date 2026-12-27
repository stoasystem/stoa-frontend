/*
 * What a land has of its own besides what stands along its back
 * (stoa-frontend#859): its own drawings where every island would have the
 * same arch, pool and crystals, and a few small things for the open land.
 */
import type { ComponentType } from 'react'
import type { Landmark } from '@/features/chapter/island/geometry'
import { SATURN_DETAILS } from '@/features/chapter/island/saturnDetails'
import { EARTH_DETAILS } from '@/features/starmap/planetMap/planets/earth/details'
import { JUPITER_DETAILS } from '@/features/starmap/planetMap/planets/jupiter/details'
import { MARS_DETAILS } from '@/features/starmap/planetMap/planets/mars/details'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

export type LandDetails = {
  /**
   * In place of the shared three, foot at (0, 0), no larger than they are:
   * `arch` -84..84 wide and 116 high, `pool` -94..94 and 38 up and down (lies
   * flat), `crystals` -54..78 and 106 high. `null`: nothing there.
   */
  landmarks?: Partial<Record<Landmark['kind'], ComponentType | null>>
  /** Two to four small things, foot at (0, 0), -34..34 wide and 58 high at the most. They take turns. */
  small?: readonly ComponentType[]
}

export const DETAILS: Record<SurfacePlanet, Partial<Record<string, LandDetails>>> = { saturn: SATURN_DETAILS, earth: EARTH_DETAILS, mars: MARS_DETAILS, jupiter: JUPITER_DETAILS }
