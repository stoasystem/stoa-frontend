/** What stands on an island from inside: each planet draws its own (`starmap/planetMap/planets`), Saturn's are in `Landforms.tsx`. */
import type { ReactNode } from 'react'
import type { Land } from '@/features/chapter/island/lands'
import { SATURN_INSIDE, type InsideProps } from '@/features/chapter/island/Landforms'
import { EARTH_INSIDE } from '@/features/starmap/planetMap/planets/earth/inside'
import { JUPITER_INSIDE } from '@/features/starmap/planetMap/planets/jupiter/inside'
import { MARS_INSIDE } from '@/features/starmap/planetMap/planets/mars/inside'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

const INSIDE: Record<SurfacePlanet, Record<string, (props: InsideProps) => ReactNode>> = { saturn: SATURN_INSIDE, earth: EARTH_INSIDE, mars: MARS_INSIDE, jupiter: JUPITER_INSIDE }

export function InsideLand({ planet, land, ...props }: InsideProps & { planet: SurfacePlanet; land: Land }) {
  const Drawing = INSIDE[planet][land]
  return <Drawing {...props} />
}
