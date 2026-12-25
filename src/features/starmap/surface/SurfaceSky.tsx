/* Over the horizon: stars, the planet's moons and, on Saturn, its rings. Stays put while the ground scrolls. */
import { memo } from 'react'
import { tone } from '@/features/starmap/surface/art/bits'
import { randomFrom } from '@/features/starmap/surface/geometry/random'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

type Moon = readonly [x: number, y: number, r: number, colour?: string]

/** Where they hang, on a canvas 1440 px wide and on one of 390. */
const MOONS: Record<SurfacePlanet, { wide: readonly Moon[]; phone: readonly Moon[] }> = {
  saturn: { wide: [[640, 62, 15], [694, 90, 6], [1196, 30, 7]], phone: [[236, 78, 8], [262, 64, 3.5]] },
  earth: { wide: [[640, 62, 17]], phone: [[300, 82, 10]] },
  mars: { wide: [[640, 62, 9], [720, 88, 5]], phone: [[240, 76, 5], [268, 86, 3]] },
  jupiter: {
    wide: [[600, 60, 10, 'moon-io'], [640, 84, 8, 'moon-europa'], [684, 58, 13, 'moon-callisto'], [1196, 30, 9, 'moon-callisto']],
    phone: [[226, 80, 5, 'moon-io'], [244, 68, 4, 'moon-europa'], [264, 82, 6, 'moon-callisto']],
  },
}

type SurfaceSkyProps = {
  planet: SurfacePlanet
  width: number
  height: number
  phone: boolean
  /** Where the horizon is, over the middle and at the sides. */
  top: number
  bottom: number
}

export const SurfaceSky = memo(function SurfaceSky({ planet, width, height, phone, top, bottom }: SurfaceSkyProps) {
  const random = randomFrom(7)
  const stars = Array.from({ length: phone ? 26 : 80 }, () => ({ x: Math.round(random() * width), y: Math.round(random() * bottom), r: 0.6 + Math.round(random() * 8) / 10, opacity: 0.25 + Math.round(random() * 4) / 10 }))
  const across = width / (phone ? 390 : 1440)
  return (
    <svg className="planet-surface__sky" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true" focusable="false">
      {stars.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={star.r} opacity={star.opacity} fill="var(--planet-glint)" />
      ))}
      {planet === 'saturn' ? (
        <g data-part="rings" transform={`rotate(${phone ? -16 : -9} ${width / 2} ${bottom})`}>
          <ellipse cx={width / 2} cy={bottom + (bottom - top) * 0.2} rx={width * 0.66} ry={phone ? 88 : 176 * across} stroke={tone('ring')} strokeWidth={phone ? 15 : 26} opacity={phone ? 0.6 : 1} />
          <ellipse cx={width / 2} cy={bottom + (bottom - top) * 0.2} rx={width * 0.61} ry={phone ? 74 : 150 * across} stroke={tone('ring-inner')} strokeWidth={phone ? 5 : 8} opacity={phone ? 0.7 : 1} />
        </g>
      ) : null}
      {MOONS[planet][phone ? 'phone' : 'wide'].map(([x, y, r, colour = 'moon']) => (
        <g key={x} transform={`translate(${Math.round(x * across)} ${y}) scale(${r})`}>
          <circle r="1" fill={tone(colour)} />
          <path d="M-.54 -.2A.24 .24 0 1 1 -.06 -.2A.24 .24 0 1 1 -.54 -.2ZM.08 .4A.17 .17 0 1 1 .42 .4A.17 .17 0 1 1 .08 .4Z" fill={tone(`${colour}-spot`)} />
          <path d="M.35 -.937A1 1 0 1 1 -.75 .66A1.15 1.15 0 0 0 .35 -.937Z" fill={tone('shade')} opacity="0.4" />
        </g>
      ))}
    </svg>
  )
})
