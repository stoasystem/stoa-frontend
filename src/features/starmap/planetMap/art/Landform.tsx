/** An island of a planet's map, drawn round (0, 0): each planet has its own drawings (`planets/`), Saturn's are in `Landforms.tsx`. */
import { memo, type ReactNode } from 'react'
import { SATURN_ON_MAP } from '@/features/starmap/planetMap/art/Landforms'
import type { LandformKind } from '@/features/starmap/planetMap/landforms'
import { EARTH_ON_MAP } from '@/features/starmap/planetMap/planets/earth/onMap'
import { JUPITER_ON_MAP } from '@/features/starmap/planetMap/planets/jupiter/onMap'
import { MARS_ON_MAP } from '@/features/starmap/planetMap/planets/mars/onMap'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

const ON_MAP: Record<SurfacePlanet, Record<string, () => ReactNode>> = { saturn: SATURN_ON_MAP, earth: EARTH_ON_MAP, mars: MARS_ON_MAP, jupiter: JUPITER_ON_MAP }

export const Landform = memo(function Landform({ planet, kind }: { planet: SurfacePlanet; kind: LandformKind }) {
  const Drawing = ON_MAP[planet][kind]
  return <Drawing />
})
