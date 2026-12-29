/* Behind a planet's map (stoa-frontend#859): space, with Saturn's ring, and the planet's banded edge. They scroll with the islands. */
import { memo } from 'react'
import { isle, night } from '@/features/starmap/planetMap/art/tone'
import type { MapGeometry } from '@/features/starmap/planetMap/mapSites'
import { randomFrom } from '@/features/starmap/surface/geometry/random'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

/** How far under the planet's edge each band begins, on a ground 660 px high. */
const BANDS = [0, 9, 26, 96, 150, 270, 400, 520]
const GROUND = 660

export const PlanetSky = memo(function PlanetSky({ planet, geometry: { width, height, horizon }, screen, phone }: { planet: SurfacePlanet; geometry: Pick<MapGeometry, 'width' | 'height' | 'horizon'>; screen: number; phone: boolean }) {
  const random = randomFrom(7)
  const { x, y, r } = horizon
  const stars = Array.from({ length: Math.round((width * y) / 5200) }, () => [Math.round(random() * width), Math.round(random() * y * 1.1), 0.7 + Math.round(random() * 11) / 10, 0.4 + Math.round(random() * 5) / 10])
  const grain = Math.max(width / 1440, 0.45)
  const high = Math.min(y, screen * 0.3)
  const at = (share: number) => Math.round(y - high + high * share)
  const ring = phone ? `M-40 ${at(1.08)}Q${width * 0.5} ${at(0.42)} ${width + 40} ${at(0.62)}` : `M-60 ${at(1.02)}Q${width * 0.55} ${at(-0.22)} ${width + 60} ${at(0.42)}`
  const unit = (Math.max(height, screen) - y) / GROUND
  const box = { width, height, viewBox: `0 0 ${width} ${height}`, fill: 'none', 'aria-hidden': true, focusable: false } as const
  return (
    <>
      <svg className="planet-map__planet" {...box}>
        {stars.map(([cx, cy, size, opacity], i) => (
          <circle key={i} cx={cx} cy={cy} r={size} opacity={opacity} fill={isle('star')} />
        ))}
        {planet === 'saturn' ? <g data-part="rings">
          <path d={ring} stroke={isle('ring')} strokeWidth={26 * grain} />
          <path d={ring} stroke={isle('ring-light')} strokeWidth={7 * grain} transform={`translate(0 ${-4 * grain})`} />
        </g> : null}
      </svg>
      <svg className="planet-map__planet" data-landing-part="ground" style={{ transformOrigin: `50% ${screen / 2}px` }} {...box}>
        {BANDS.map((from, i) => (
          <circle key={from} cx={x} cy={Math.round(y + r + from * unit)} r={r} fill={night(`band-${i + 1}`)} />
        ))}
      </svg>
    </>
  )
})
