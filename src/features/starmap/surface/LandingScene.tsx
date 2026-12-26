/*
 * What is only there while a planet is landed on (stoa-frontend#859): the
 * globe rushing closer, the clouds flown through, and the ground in pieces.
 * Every piece that moves is a drawing of its own, so that moving it paints
 * nothing again; at the end the ground in one piece, ready underneath, is all
 * that is left. What moves when is the `landing` of `src/motion`.
 */
import { memo, useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { planetOf } from '@/features/solarSystem/subjectPlanet'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { Cloud, tone } from '@/features/starmap/surface/art/bits'
import { linePath } from '@/features/starmap/surface/geometry/curve'
import { randomFrom } from '@/features/starmap/surface/geometry/random'
import type { LandShape, SurfaceGeometry } from '@/features/starmap/surface/geometry/types'
import { Craft, Land, SurfaceAloft, SurfaceGround } from '@/features/starmap/surface/SurfaceGround'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'
import { keepMoving } from '@/motion'

type Part = 'globe' | 'rays' | 'cloud' | 'space' | 'ground' | 'land' | 'late' | 'craft'

/** A drawing that reaches as far as what is in it, with its middle, for growing and turning, at (`x`, `y`). */
function Piece({ part, x = 0, y = 0, style, children }: { part?: Part; x?: number; y?: number; style?: CSSProperties; children: ReactNode }) {
  return (
    <svg className="planet-landing__piece" data-landing-part={part} width="1" height="1" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ transformOrigin: `${x}px ${y}px`, ...style }}>
      {children}
    </svg>
  )
}

type ScreenProps = { planet: SurfacePlanet; width: number; height: number; phone: boolean }

const RAYS = 14

/** Behind the page's words: the subject's own planet, as on the home, and the space it comes out of. */
export const LandingSpace = memo(function LandingSpace({ subjectId, planet, width, height, phone }: ScreenProps & { subjectId: string }) {
  const random = randomFrom(11)
  const stars = Array.from({ length: phone ? 22 : 60 }, () => [Math.round(random() * width), Math.round((0.2 + random() * 0.8) * height), 0.6 + random() * 0.8, 0.25 + random() * 0.4])
  // Its size at rest times four: it is drawn big and shown small, not the other way round (`SEQUENCE_ROLES.landing.globe`).
  const size = 4 * (phone ? 270 : 378)
  return (
    <div className="planet-landing" data-landing-part="space" aria-hidden="true">
      <Piece>
        {stars.map(([x, y, r, opacity]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r={r} opacity={opacity} fill="var(--planet-glint)" />
        ))}
      </Piece>
      <Piece part="rays" style={{ left: width / 2, top: height / 2 }}>
        <g stroke={tone('band-rim')} strokeWidth="3">
          {Array.from({ length: RAYS }, (_, i) => {
            const angle = ((i + 0.5) / RAYS) * 2 * Math.PI
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
            const from = height * (0.3 + 0.07 * (i % 3))
            const to = from + height * (0.24 + 0.08 * ((i * 5) % 3))
            return <path key={i} d={`M${Math.round(cos * from)} ${Math.round(sin * from)}L${Math.round(cos * to)} ${Math.round(sin * to)}`} />
          })}
        </g>
      </Piece>
      <div data-landing-part="globe" style={{ position: 'absolute', left: (width - size) / 2, top: (height - size) / 2, width: size, height: size }}>
        <PlanetGlyph body={planetOf(subjectId) ?? planet} size="100%" />
      </div>
    </div>
  )
})

/** Which side each cloud goes past on; they come from close to the middle. */
const PAST = [[-1, -0.62], [1, -0.55], [-1, 0.1], [1, 0.2], [-1, 0.75], [1, 0.8], [-0.2, -0.85], [0.25, 0.95]] as const

/** Over everything: the clouds on the way down. */
export const LandingClouds = memo(function LandingClouds({ width, height, phone }: Omit<ScreenProps, 'planet'>) {
  return (
    <div className="planet-landing" aria-hidden="true">
      {PAST.map(([x, y], i) => (
        <Piece
          key={i}
          part="cloud"
          style={{ left: width * (0.5 + x * 0.2), top: height * (0.5 + y * 0.3), '--past-x': `${Math.round(x * (width * 0.75 + (phone ? 130 : 0)))}px`, '--past-y': `${Math.round(y * height * 0.75)}px` } as CSSProperties}
        >
          <g transform={`scale(${(phone ? 2.6 : 5) * (i % 2 ? 1 : 1.15)})`}>
            <Cloud />
          </g>
        </Piece>
      ))}
    </div>
  )
})

type GroundProps = { planet: SurfacePlanet; geometry: SurfaceGeometry }

function Rising({ planet, land, geometry, index }: GroundProps & { land: LandShape; index: number }) {
  const on = geometry.sites.filter((site) => site.land === index)
  const middle = (axis: 'x' | 'y') => on.reduce((sum, site) => sum + site[axis], 0) / Math.max(1, on.length)
  return (
    <Piece part="land" x={middle('x')} y={middle('y')}>
      <Land planet={planet} land={land} grain={geometry.grain} />
    </Piece>
  )
}

/** The ground in pieces, exactly over the one that stays. `routes`: the way into each place, as it stays. */
export function LandingGround({ planet, geometry, screen, routes }: GroundProps & { screen: number; routes: readonly ReactNode[] }) {
  const id = `road-${useId().replace(/\W/g, '')}`
  const { width, height, lands, legs, grain } = geometry
  const whole = { width, height, viewBox: `0 0 ${width} ${height}`, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false } as const
  return (
    <div className="planet-landing" data-landing-part="ground" data-archipelago={geometry.archipelago || undefined} aria-hidden="true" style={{ height, transformOrigin: `50% ${screen / 2}px` }}>
      <svg className="planet-landing__piece" {...whole}>
        <SurfaceGround planet={planet} geometry={geometry} only="planet" />
        <SurfaceGround planet={planet} geometry={geometry} only="water" />
      </svg>
      {lands.map((land, i) => (
        <Rising key={i} planet={planet} land={land} geometry={geometry} index={i} />
      ))}
      <svg className="planet-landing__piece" {...whole}>
        <SurfaceGround planet={planet} geometry={geometry} only="night" />
      </svg>
      {legs.map((leg, i) => (
        <Piece key={leg.to}>
          <mask id={`${id}-${i}`} maskUnits="userSpaceOnUse" x="-20" y="0" width={width + 40} height={height}>
            <path data-landing-part="road" d={linePath(leg.points)} pathLength="1" stroke="#fff" strokeWidth={22 * Math.max(1, grain)} strokeLinecap="butt" strokeDasharray="1 2" />
          </mask>
          <g mask={`url(#${id}-${i})`}>{routes[i]}</g>
        </Piece>
      ))}
      <svg className="planet-landing__piece" data-landing-part="late" {...whole}>
        <SurfaceGround planet={planet} geometry={geometry} only="tufts" />
        <SurfaceAloft planet={planet} geometry={geometry} crafts={false} />
      </svg>
    </div>
  )
}

/** The vehicles, each a drawing of its own from the start: they go on bobbing after the landing. */
export const Crafts = memo(function Crafts({ planet, geometry, flying }: GroundProps & { flying: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  // Landed, they go on bobbing where they are: those of a ground being left too, until it is gone.
  useEffect(() => {
    if (flying || reduced || !root.current) return
    return keepMoving('bob', root.current.querySelectorAll('[data-landing-part="craft"]'))
  }, [flying, reduced, geometry])
  return (
    <div ref={root} className="planet-landing" data-landing-part={flying ? 'late' : undefined} aria-hidden="true" style={{ height: geometry.height }}>
      {geometry.vehicles.map((vehicle) => (
        <Piece key={`${vehicle.x} ${vehicle.y}`} part="craft" x={Math.round(vehicle.x)} y={Math.round(vehicle.y)}>
          <Craft planet={planet} vehicle={vehicle} />
        </Piece>
      ))}
    </div>
  )
})
