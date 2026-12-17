/*
 * Draws the student's lighthouses and their routes over the network (#834).
 *
 *   LighthouseLines  over the network's lines, under its stars: each route's
 *                    segments, in the route colours of #830 (`RouteLayer`):
 *                    cold blue ahead, gold once both ends are lit (ADR 0008
 *                    decision 7: gold means learnt). A segment still ahead
 *                    between math and physics is drawn as #830 draws one:
 *                    dashed, with points of light flowing along it toward the
 *                    lighthouse, standing still under reduced motion.
 *   LighthouseMarks  over the stars: each lighthouse shows through the nebula
 *                    as a cold-white four-point star (the product's sparkle,
 *                    `StarGlyph.sparklePoints`) with its name always shown;
 *                    zones of a route under the nebula get a small ring so the
 *                    line visibly passes them.
 *
 * Direction and state are told by shape too, not only colour: walked segments
 * are thicker and solid, the lighthouse is the only four-point star.
 */
import { foldIdOf, type NetworkLayout, type Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { isNodeLit } from '@/features/learningNetwork/lighthouse/lighthouseRoute'
import { Flow, ROUTE_DOWN, ROUTE_UP } from '@/features/learningNetwork/route/RouteLayer'
import { placeOf } from '@/features/learningNetwork/route/selectionRoute'
import { fitName } from '@/features/learningNetwork/view/names'
import { sparklePoints } from '@/features/starmap/components/StarGlyph'
import type { ZoneLocale } from '@/features/learningNetwork/layout/networkInput'

export const WALKED = 'var(--lit)'
const LABEL = { stroke: 'var(--line-halo)', strokeWidth: 3, strokeLinejoin: 'round' as const, style: { paintOrder: 'stroke' as const }, fontFamily: 'var(--font-body)' }
const SPARKLE = sparklePoints(11, 0.3)
  .map(([x, y]) => `${x},${y}`)
  .join(' ')

type Props = {
  layout: NetworkLayout
  routes: ReadonlyMap<string, readonly string[]>
  at: (point: Point) => Point
}

type LinesProps = Props & { reducedMotion: boolean }

/** Where a route id is drawn: the zone itself, or its lane's root fold when it is folded. */
function drawnAt(layout: NetworkLayout, id: string): Point | null {
  const node = layout.nodes.find((candidate) => candidate.id === id)
  if (node?.folded) return placeOf(layout, foldIdOf(node.subjectId)) ?? node.position
  return placeOf(layout, id)
}

export function LighthouseLines({ layout, routes, at, reducedMotion }: LinesProps) {
  const byId = new Map(layout.nodes.map((node) => [node.id, node]))
  const lit = (id: string) => {
    const node = byId.get(id)
    return node ? isNodeLit(node) : false
  }
  return (
    <g data-lighthouse-lines fill="none" strokeLinecap="round">
      {[...routes].map(([target, route]) => (
        <g key={target} data-lighthouse-route={target}>
          {route.slice(1).map((id, index) => {
            const from = route[index]
            const a = drawnAt(layout, from)
            const b = drawnAt(layout, id)
            if (!a || !b) return null
            const pa = at(a)
            const pb = at(b)
            const walked = lit(from) && lit(id)
            const cross = byId.get(from)?.subjectId !== byId.get(id)?.subjectId
            const flows = cross && !walked
            return (
              <g key={`${from}->${id}`}>
                <line
                  data-lighthouse-segment={walked ? 'walked' : 'ahead'}
                  data-route-from={from}
                  data-route-to={id}
                  data-cross-subject={cross || undefined}
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  stroke={walked ? WALKED : ROUTE_UP}
                  strokeWidth={walked ? 3 : 2}
                  strokeDasharray={flows ? '6 6' : undefined}
                  opacity={walked ? 0.95 : 0.8}
                />
                {flows && <Flow points={`${pa.x.toFixed(1)},${pa.y.toFixed(1)} ${pb.x.toFixed(1)},${pb.y.toFixed(1)}`} color={ROUTE_UP} reducedMotion={reducedMotion} />}
              </g>
            )
          })}
        </g>
      ))}
    </g>
  )
}

type MarksProps = Props & { language: ZoneLocale; columnPx: number }

export function LighthouseMarks({ layout, routes, at, language, columnPx }: MarksProps) {
  const byId = new Map(layout.nodes.map((node) => [node.id, node]))
  const targets = new Set(routes.keys())
  const clouded = new Set<string>()
  for (const route of routes.values()) {
    for (const id of route) if (!targets.has(id) && byId.get(id)?.band === 'cloud') clouded.add(id)
  }
  return (
    <g data-lighthouse-marks>
      {[...clouded].map((id) => {
        const p = at(byId.get(id)!.position)
        return <circle key={id} data-lighthouse-way={id} cx={p.x} cy={p.y} r={4.5} fill="var(--sky-1, rgb(11, 14, 23))" stroke={ROUTE_UP} strokeWidth={1.5} />
      })}
      {[...targets].map((id) => {
        const node = byId.get(id)
        if (!node) return null
        const p = at(node.position)
        const name = node.names[language]
        return (
          <g key={id} data-lighthouse={id} data-lighthouse-band={node.band}>
            <circle cx={p.x} cy={p.y} r={16} fill="var(--sky-1, rgb(11, 14, 23))" opacity={0.8} />
            <polygon points={SPARKLE} transform={`translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`} fill={ROUTE_DOWN} stroke={ROUTE_UP} strokeWidth={1} />
            <text x={p.x} y={p.y + 28} textAnchor="middle" {...LABEL} fontSize={12} fontWeight={700} fill="var(--on-sky-text)">
              {fitName(name, Math.max(columnPx, 120))}
              <title>{name}</title>
            </text>
          </g>
        )
      })}
    </g>
  )
}
