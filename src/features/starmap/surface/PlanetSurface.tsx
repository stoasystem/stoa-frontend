/*
 * A constellation as the surface of its subject's planet (stoa-frontend#859):
 * its knowledge points are places on the ground, in learning order. The
 * geometry is `surfaceGeometry.ts`'s; how it looks is docs/adr/0008 and the
 * drawings approved on #859.
 */
import { useMemo, useRef, type ReactNode } from 'react'
import { MotionSwap } from '@/motion'
import { Crafts, LandingClouds, LandingGround, LandingSpace } from '@/features/starmap/surface/LandingScene'
import { goldShare, UNTOUCHED, type PlaceProgress } from '@/features/starmap/surface/progress'
import type { SurfaceInput } from '@/features/starmap/surface/geometry/types'
import { SurfaceAloft, SurfaceGround } from '@/features/starmap/surface/SurfaceGround'
import { surfaceGeometry } from '@/features/starmap/surface/surfaceGeometry'
import { SurfacePlaceButton } from '@/features/starmap/surface/SurfacePlaceButton'
import { SurfaceRoute } from '@/features/starmap/surface/SurfaceRoute'
import { SurfaceSky } from '@/features/starmap/surface/SurfaceSky'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import { useLanding } from '@/features/starmap/surface/useLanding'
import '@/features/starmap/surface/surface.css'

export type PlanetSurfaceProps = Omit<SurfaceInput, 'planet'> & {
  subjectId: string
  /** Which constellation it is (its name, if not said), and in what order they come: on to another, one walks there along the horizon and the planet stays. */
  id?: string
  order?: readonly string[]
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
  /** Comes down to the planet first, about three seconds; read when it mounts. Any press, key or turn of the wheel skips the rest. */
  landing?: boolean
  /** Once, when the landing is over: at its end, at a skip, or at once where there is none to see (reduced motion, a page in the background). */
  onLanded?: () => void
}

export function PlanetSurface({ subjectId, name, id = name, order, places, progress, selectedId, currentId, onSelect, width, height, layout, reserved, children, landing = false, onLanded }: PlanetSurfaceProps) {
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const flying = useLanding(root, landing, onLanded)
  const planet = surfacePlanetOf(subjectId)
  // By value: a parent that builds its places anew on every render does not make the ground be worked out again.
  const key = JSON.stringify({ places, planet, width, height, layout, reserved } satisfies SurfaceInput)
  const geometry = useMemo(() => surfaceGeometry(JSON.parse(key) as SurfaceInput), [key])
  const { sites, legs, unit, horizon } = geometry
  const at = (id: string) => progress[id] ?? UNTOUCHED
  const phone = layout === 'phone'
  const top = Math.round(horizon.y - horizon.r)
  const routes = legs.map((leg) => (
    <SurfaceRoute key={leg.to} leg={leg} from={sites[leg.to - 1]} to={sites[leg.to]} thick={phone ? 1 : 1.25} gold={goldShare(at(sites[leg.to - 1].id), at(sites[leg.to].id))} />
  ))
  const whole = { className: 'planet-surface__ground', width, height: geometry.height, viewBox: `0 0 ${width} ${geometry.height}`, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false } as const
  const drawn = { planet, geometry }
  // Another planet is another page, not a walk.
  const walk = { id, order, scroller, pivot: horizon }
  return (
    <div ref={root} className="planet-surface" data-surface="sky" data-planet={planet} data-landing={flying || undefined} style={{ width, height }}>
      <SurfaceSky planet={planet} width={width} height={height} phone={phone} top={top} bottom={Math.round(top + (phone ? (26 * width) / 390 : (96 * width) / 1440))} />
      {flying ? <LandingSpace subjectId={subjectId} planet={planet} width={width} height={height} phone={phone} /> : null}
      {/* A place reached by keyboard comes to rest clear of the header and of what lies over the foot. */}
      <div ref={scroller} className="planet-surface__scroll" style={{ scrollPaddingTop: Math.min(reserved.top, 72), scrollPaddingBottom: reserved.bottom }}>
        <div style={{ position: 'relative', width, height: geometry.height }}>
          <div key={`ground ${subjectId}`} className="planet-surface__reach">
            <MotionSwap role="ground" {...walk}>
              <svg {...whole}>
                <SurfaceGround {...drawn} only="planet" />
              </svg>
            </MotionSwap>
            <MotionSwap role="terrain" {...walk}>
              <svg {...whole} data-archipelago={geometry.archipelago || undefined}>
                <SurfaceGround {...drawn} only="water" />
                <SurfaceGround {...drawn} only="land" />
                <SurfaceGround {...drawn} only="tufts" />
              </svg>
            </MotionSwap>
            <MotionSwap role="shade" {...walk}>
              <svg {...whole}>
                <SurfaceGround {...drawn} only="night" />
              </svg>
            </MotionSwap>
            <MotionSwap role="terrain" {...walk}>
              <svg {...whole}>
                {routes}
                <SurfaceAloft {...drawn} crafts={!landing} />
              </svg>
            </MotionSwap>
          </div>
          {flying ? <LandingGround planet={planet} geometry={geometry} screen={height} routes={routes} /> : null}
          {landing ? (
            <div key={`crafts ${subjectId}`} className="planet-surface__reach" style={{ pointerEvents: 'none' }}>
              <MotionSwap role="terrain" {...walk}>
                <Crafts planet={planet} geometry={geometry} flying={flying} />
              </MotionSwap>
            </div>
          ) : null}
          {children}
          <div key={`places ${subjectId}`} className="planet-surface__reach">
            <MotionSwap role="signs" {...walk}>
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
            </MotionSwap>
          </div>
        </div>
      </div>
      {flying ? <LandingClouds width={width} height={height} phone={phone} /> : null}
    </div>
  )
}
