/*
 * A constellation as the surface of its subject's planet (stoa-frontend#859):
 * its knowledge points are places on the ground, in learning order. The
 * geometry is `surfaceGeometry.ts`'s; how it looks is docs/adr/0008 and the
 * drawings approved on #859.
 */
import { useMemo, type ReactNode } from 'react'
import { goldShare, UNTOUCHED, type PlaceProgress } from '@/features/starmap/surface/progress'
import type { SurfaceInput } from '@/features/starmap/surface/geometry/types'
import { SurfaceAloft, SurfaceGround } from '@/features/starmap/surface/SurfaceGround'
import { surfaceGeometry } from '@/features/starmap/surface/surfaceGeometry'
import { SurfacePlaceButton } from '@/features/starmap/surface/SurfacePlaceButton'
import { SurfaceRoute } from '@/features/starmap/surface/SurfaceRoute'
import { SurfaceSky } from '@/features/starmap/surface/SurfaceSky'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import '@/features/starmap/surface/surface.css'

export type PlanetSurfaceProps = Omit<SurfaceInput, 'planet'> & {
  subjectId: string
  /** The constellation's name: what the list of places is called. */
  name: string
  /** By place id; a place without any is untouched. */
  progress: Readonly<Record<string, PlaceProgress>>
  selectedId: string | null
  /** Where the student is: Murmi stands there. */
  currentId: string | null
  onSelect: (id: string) => void
  /** Over the sky, and scrolls away with the ground: the header. */
  children?: ReactNode
}

export function PlanetSurface({ subjectId, name, places, progress, selectedId, currentId, onSelect, width, height, layout, reserved, children }: PlanetSurfaceProps) {
  const planet = surfacePlanetOf(subjectId)
  // By value: a parent that builds its places anew on every render does not make the ground be worked out again.
  const key = JSON.stringify({ places, planet, width, height, layout, reserved } satisfies SurfaceInput)
  const geometry = useMemo(() => surfaceGeometry(JSON.parse(key) as SurfaceInput), [key])
  const { sites, legs, unit, horizon } = geometry
  const at = (id: string) => progress[id] ?? UNTOUCHED
  const phone = layout === 'phone'
  const top = Math.round(horizon.y - horizon.r)
  return (
    <div className="planet-surface" data-surface="sky" data-planet={planet} data-archipelago={geometry.archipelago || undefined} style={{ width, height }}>
      <SurfaceSky planet={planet} width={width} height={height} phone={phone} top={top} bottom={Math.round(top + (phone ? (26 * width) / 390 : (96 * width) / 1440))} />
      {/* A place reached by keyboard comes to rest clear of the header and of what lies over the foot. */}
      <div className="planet-surface__scroll" style={{ scrollPaddingTop: Math.min(reserved.top, 72), scrollPaddingBottom: reserved.bottom }}>
        <div style={{ position: 'relative', width, height: geometry.height }}>
          <svg
            className="planet-surface__ground"
            width={width}
            height={geometry.height}
            viewBox={`0 0 ${width} ${geometry.height}`}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <SurfaceGround planet={planet} geometry={geometry} />
            {legs.map((leg) => (
              <SurfaceRoute key={leg.to} leg={leg} from={sites[leg.to - 1]} to={sites[leg.to]} thick={phone ? 1 : 1.25} gold={goldShare(at(sites[leg.to - 1].id), at(sites[leg.to].id))} />
            ))}
            <SurfaceAloft planet={planet} geometry={geometry} />
          </svg>
          {children}
          <ol className="planet-surface__places" aria-label={name}>
            {sites.map((site, i) => (
              <SurfacePlaceButton
                key={site.id}
                site={site}
                name={places[i].name}
                planet={planet}
                unit={unit}
                progress={at(site.id)}
                selected={site.id === selectedId}
                current={site.id === currentId}
                onSelect={onSelect}
              />
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}
