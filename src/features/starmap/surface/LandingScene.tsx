/*
 * What is only there while a planet is landed on (stoa-frontend#859): the
 * globe rushing closer and the clouds flown through. Every piece that moves
 * is a drawing of its own, so that moving it paints nothing again. What moves
 * when is the `landing` of `src/motion`.
 */
import { memo, type CSSProperties, type ReactNode } from 'react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { planetOf } from '@/features/solarSystem/subjectPlanet'
import { Cloud, tone } from '@/features/starmap/surface/art/bits'
import { randomFrom } from '@/features/starmap/surface/geometry/random'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

/** A drawing that reaches as far as what is in it, grown and turned round its (0, 0). */
function Piece({ part, style, children }: { part?: 'rays' | 'cloud'; style?: CSSProperties; children: ReactNode }) {
  return (
    <svg className="planet-landing__piece" data-landing-part={part} width="1" height="1" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ transformOrigin: '0px 0px', ...style }}>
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
