/*
 * The two still drawings of an island's page (stoa-frontend#859): the sky with
 * the planet's ground under it, and the land with everything on it but the
 * stones' buttons and Murmi.
 */
import { memo, useId } from 'react'
import { DETAILS } from '@/features/chapter/island/landDetails'
import { At, ink, LandmarkDrawing, Rocket, Stone } from '@/features/chapter/island/drawings'
import type { StopState } from '@/features/chapter/island/buttonSize'
import { takeTurns, type IslandGeometry } from '@/features/chapter/island/geometry'
import { InsideLand } from '@/features/chapter/island/InsideLand'
import type { Land } from '@/features/chapter/island/lands'
import { night } from '@/features/starmap/planetMap/art/tone'
import { Island } from '@/features/starmap/islands/Island'
import { polygon } from '@/features/starmap/islands/shape'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

/** Bands of the ground, how far each begins under the horizon. */
const BANDS = [[0, 'edge'], [9, 'edge-light'], [26, 'ground-1'], [96, 'ground-2'], [150, 'ground-3'], [270, 'ground-4'], [400, 'ground-5'], [520, 'ground-6']] as const
/** Further down, for an island taller than a window, they go on in turn. */
const FURTHER = ['ground-3', 'ground-4', 'ground-5', 'ground-6'] as const

export const IslandSky = memo(function IslandSky({ planet, width, height, horizon }: { planet: SurfacePlanet; width: number; height: number; horizon: number }) {
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const stars = Array.from({ length: Math.round((width * horizon) / 5200) }, () => ({ x: random() * width, y: random() * horizon * 1.1, r: 0.7 + random() * 1.1, opacity: 0.4 + random() * 0.5 }))
  const far = width * 1.55
  const phone = width < 700
  const u = Math.min(1.15, (height - horizon) / 660)
  const more = Array.from({ length: Math.max(0, Math.ceil((height - horizon - 650 * u) / (130 * u))) }, (_, i) => [650 + 130 * i, FURTHER[i % FURTHER.length]] as const)
  const ring = phone
    ? `M-40 ${horizon * 1.08}Q${width * 0.5} ${horizon * 0.42} ${width + 40} ${horizon * 0.62}`
    : `M-60 ${horizon * 1.02}Q${width * 0.55} ${-horizon * 0.22} ${width + 60} ${horizon * 0.42}`
  const thick = Math.max(width / 1440, 0.45)
  return (
    <svg className="isle-picture" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true" focusable="false">
      {stars.map(({ x, y, r, opacity }) => <circle key={`${x} ${y}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={r.toFixed(1)} opacity={opacity.toFixed(1)} fill={ink('star')} />)}
      {planet === 'saturn' ? (
        <>
          <path d={ring} stroke={ink('ring')} strokeWidth={26 * thick} />
          <path d={ring} stroke={ink('ring-light')} strokeWidth={7 * thick} transform={`translate(0 ${-4 * thick})`} />
        </>
      ) : null}
      {[...BANDS, ...more].map(([under, colour]) => <circle key={under} cx={width / 2} cy={horizon + far + under * u} r={far} fill={night(colour)} />)}
    </svg>
  )
})

const COLOURS = { rim: ink('rim'), top: ink('top'), wall: ink('wall'), wallLayer: ink('wall-layer'), wallShade: ink('wall-shade'), shadow: night('shadow') }

export const IslandLand = memo(function IslandLand({ planet, land, width, geometry, states }: { planet: SurfacePlanet; land: Land; width: number; geometry: IslandGeometry; states: readonly StopState[] }) {
  const id = useId()
  const { island, phone, legs, stops, rocket, landmarks, small, ripples, height } = geometry
  const own = DETAILS[planet][land] ?? {}
  const things = own.small ?? []
  const turns = things.length ? takeTurns(small, things.length) : []
  const wide = phone ? 9 : Math.max(11, 16 * (stops[0]?.scale ?? 1.1) / 1.1)
  const drop = phone ? 3 : 5
  return (
    <svg className="isle-picture" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true" focusable="false">
      <clipPath id={`${id}land`}><path d={polygon(island.top)} transform={`translate(${island.x} ${island.y})`} /></clipPath>
      <g transform={`translate(${island.x} ${island.y})`}>
        <Island top={island.top} depth={island.depth} colours={COLOURS} />
      </g>
      <InsideLand planet={planet} land={land} geometry={geometry} clip={`${id}land`} />
      {ripples.map(({ x, y, scale }) => (
        <path key={`${x} ${y}`} d={`M${x} ${y}q${40 * scale} ${-14 * scale} ${80 * scale} 0t${80 * scale} 0`} stroke={ink('ripple')} strokeWidth={phone ? 3 : 5} strokeLinecap="round" />
      ))}
      {landmarks.map(({ kind, x, y, scale }) => {
        const Own = own.landmarks?.[kind]
        return Own === null ? null : (
          <At key={`${x} ${y}`} x={x} y={y} scale={scale}>
            {Own ? <Own /> : <LandmarkDrawing kind={kind} />}
          </At>
        )
      })}
      {turns.map((kind, i) => {
        const [Small, { x, y, scale }] = [things[kind], small[i]]
        return (
          <At key={`${x} ${y}`} x={x} y={y} scale={scale}>
            <Small />
          </At>
        )
      })}
      <g strokeLinecap="round">
        {legs.map(({ d }, i) => (
          <g key={i} data-isle-leg={states[i] === 'done' ? 'walked' : 'ahead'}>
            <path d={d} stroke={ink('dot')} strokeWidth={wide * 0.62} strokeDasharray={`.1 ${wide * 1.63}`} />
            {states[i] === 'done' && (
              // Its whole length is 1, so that it can be drawn from its beginning (`useIslandMotion`).
              <>
                <path data-isle-road={i} d={d} pathLength="1" strokeDasharray="1 2" stroke={ink('road-shade')} strokeWidth={wide} transform={`translate(0 ${drop})`} />
                <path data-isle-road={i} d={d} pathLength="1" strokeDasharray="1 2" stroke={ink('road')} strokeWidth={wide} />
              </>
            )}
          </g>
        ))}
      </g>
      {stops.map(({ x, y, scale }, i) => (
        <At key={i} x={x} y={y} scale={scale}>
          {/* What it was a moment ago stays under the gold while that comes up over it. */}
          {states[i] === 'done' && <Stone look="now" />}
          <g data-isle-stone={i} data-isle-bob={states[i] === 'now' ? '' : undefined}>
            <Stone look={states[i] === 'review' ? 'next' : states[i]} />
          </g>
        </At>
      ))}
      <At x={rocket.x} y={rocket.y} scale={rocket.scale}>
        <Rocket />
      </At>
    </svg>
  )
})
