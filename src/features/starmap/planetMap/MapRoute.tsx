/*
 * The way from island to island (stoa-frontend#859): solid gold into a place
 * learned, solid cream into the one where the student goes on, dots ahead;
 * and the rocket on the cream leg. An arrow at the end of each says which way.
 */
import { memo, useId } from 'react'
import { isle, night } from '@/features/starmap/planetMap/art/tone'
import { Rocket } from '@/features/starmap/planetMap/art/Rocket'
import type { MapGeometry } from '@/features/starmap/planetMap/mapSites'
import type { LegLook } from '@/features/starmap/planetMap/mapState'

const COLOURS: Record<LegLook, string> = { learned: 'gold', now: 'now', ahead: 'ahead' }

/** On past the end of a leg, so that what uncovers it uncovers the point of its arrow too. */
function beyond(points: MapGeometry['legs'][number]['points'], by: number) {
  const [[ax, ay], [bx, endY]] = points.slice(-2)
  const long = Math.hypot(bx - ax, endY - ay) || 1
  return `L${(bx + ((bx - ax) / long) * by).toFixed(1)} ${(endY + ((endY - ay) / long) * by).toFixed(1)}`
}

type MapRouteProps = {
  geometry: Pick<MapGeometry, 'width' | 'height' | 'legs' | 'scale'>
  /** Of each leg, in order. */
  looks: readonly LegLook[]
  phone: boolean
  /** Being landed on: the way is drawn along as the islands come up. */
  flying: boolean
}

export const MapRoute = memo(function MapRoute({ geometry: { width, height, legs, scale }, looks, phone, flying }: MapRouteProps) {
  const id = useId()
  const wide = phone ? 5 : 6
  const dots = `.1 ${phone ? 11 : 17}`
  const arrow = phone ? 13 : 18
  const rocketLeg = legs[looks.indexOf('now')]
  const back = rocketLeg ? rocketLeg.points[rocketLeg.points.length - 1][0] < rocketLeg.points[0][0] : false
  return (
    <svg className="planet-map__route" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" strokeLinecap="round" aria-hidden="true" focusable="false">
      <defs>
        {Object.entries(COLOURS).map(([look, colour]) => (
          <marker key={look} id={`${id}${look}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth={arrow} markerHeight={arrow} markerUnits="userSpaceOnUse" orient="auto">
            <path d="M2 1.5L7 5L2 8.5" stroke={isle(colour)} strokeWidth="2.4" strokeLinejoin="round" />
          </marker>
        ))}
      </defs>
      {legs.map(({ to, kind, path, points }, i) => {
        const look = looks[i]
        const dash = look === 'ahead' ? dots : undefined
        return (
          <g key={to} data-leg={look} data-leg-kind={kind} mask={flying ? `url(#${id}leg${to})` : undefined}>
            {flying ? (
              <mask id={`${id}leg${to}`} maskUnits="userSpaceOnUse" x="-20" y="0" width={width + 40} height={height}>
                <path data-landing-part="road" d={path + beyond(points, arrow / 2)} pathLength="1" stroke="#fff" strokeWidth={wide * 5} strokeLinecap="butt" strokeDasharray="1 2" />
              </mask>
            ) : null}
            <path d={path} stroke={night('cast')} strokeWidth={wide} strokeDasharray={dash} transform={`translate(0 ${phone ? 2 : 3})`} />
            <path d={path} stroke={isle(COLOURS[look])} strokeWidth={wide} strokeDasharray={dash} markerEnd={`url(#${id}${look})`} />
          </g>
        )
      })}
      {rocketLeg ? (
        <g data-landing-part={flying ? 'late' : undefined}>
          <g key={rocketLeg.path} className="planet-map__rocket" data-idle="hover" style={{ offsetPath: `path('${rocketLeg.path}')` }}>
            <g transform={`scale(${0.62 * scale} ${0.62 * scale * (back ? -1 : 1)})`}>
              <Rocket />
            </g>
          </g>
        </g>
      ) : null}
    </svg>
  )
})
