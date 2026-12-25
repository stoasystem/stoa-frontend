/*
 * The way between the places. A road where a place builds on the one before
 * it, dots across the sea where it does not: the line says which, not its
 * colour. Gold is what leads into a learned place (`goldShare`).
 */
import { memo } from 'react'
import { tone } from '@/features/starmap/surface/art/bits'
import { linePath, pathShare } from '@/features/starmap/surface/geometry/curve'
import type { Leg, Point, Site } from '@/features/starmap/surface/geometry/types'

/** The part of a sea leg that is on open ground: its dots do not run under the landforms at its ends. */
function between(points: readonly Point[], ends: readonly Site[]): Point[] {
  const inside = ([x, y]: Point) => ends.some(({ landform: box }) => x > box.left + 4 && x < box.right - 4 && y > box.top && y < box.bottom)
  return points.filter((point) => !inside(point))
}

export const SurfaceRoute = memo(function SurfaceRoute({ leg, from, to, gold, thick }: { leg: Leg; from: Site; to: Site; gold: number; thick: number }) {
  if (leg.kind === 'sea') {
    const points = between(leg.points, [from, to])
    const d = linePath(points)
    const dots = `0.1 ${13 * thick}`
    return (
      <g data-leg="sea" data-gold={gold || undefined}>
        <path d={d} stroke={tone('dot')} strokeWidth={7.6 * thick} strokeDasharray={dots} />
        <path d={d} stroke={tone('paper')} strokeWidth={4.4 * thick} strokeDasharray={dots} />
        {gold > 0 ? <path d={linePath(pathShare(points, gold))} stroke={tone('gold-road')} strokeWidth={4.6 * thick} strokeDasharray={dots} /> : null}
      </g>
    )
  }
  const d = linePath(leg.points)
  const walked = gold > 0 ? linePath(pathShare(leg.points, gold)) : null
  return (
    <g data-leg="land" data-gold={gold || undefined}>
      <path d={d} stroke={tone('road')} strokeWidth={10 * thick} />
      <path d={d} stroke={tone('paper')} strokeWidth={4.6 * thick} />
      {walked ? (
        <>
          <path d={walked} stroke={tone('road')} strokeWidth={12 * thick} />
          <path d={walked} stroke={tone('gold-road')} strokeWidth={7 * thick} />
        </>
      ) : null}
    </g>
  )
})
