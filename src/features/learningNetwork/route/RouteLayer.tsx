/*
 * Draws a selected zone's route (#830) from its scene (`routeScene.ts`).
 *
 *   RouteLines       goes over the network's lines, under its stars: the up
 *                    path in cold blue, solid, on the skeleton's own geometry;
 *                    the first hops in cold white with an arrowhead at the
 *                    far end (direction is told by shape, not only colour).
 *                    Lines between math and physics are dashed and carry
 *                    flowing points of light; with reduced motion the points
 *                    stand still. No dark outline under any line.
 *   RouteMarks       over the stars: a ring round the selected zone, the
 *                    endpoints under the nebula shown through it, and every
 *                    placed name.
 *   RouteEdgeLabels  HTML over the frame: a named label at the edge for each
 *                    endpoint off screen; clicking one moves the camera there.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { NetworkLayout, Point } from '@/features/learningNetwork/layout/layoutNetwork'
import type { RouteScene } from '@/features/learningNetwork/route/routeScene'
import { placeOf, type RouteLine, type SelectionRoute } from '@/features/learningNetwork/route/selectionRoute'

/** The up path: cold blue (ADR 0008 decision 7: the route runs cold white to cold blue). */
export const ROUTE_UP = 'rgb(122, 170, 255)'
/** The first hops: cold white. */
export const ROUTE_DOWN = 'var(--starmap-ice)'
const DOT_GAP = 14

function polyline(points: readonly Point[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

type LinesProps = {
  layout: NetworkLayout
  route: SelectionRoute
  at: (point: Point) => Point
  reducedMotion: boolean
}

export function Flow({ points, color, reducedMotion }: { points: string; color: string; reducedMotion: boolean }) {
  return (
    <polyline
      points={points}
      stroke={color}
      strokeWidth={3.5}
      strokeDasharray={`0 ${DOT_GAP}`}
      data-route-flow={reducedMotion ? 'still' : 'moving'}
    >
      {!reducedMotion && <animate attributeName="stroke-dashoffset" from="0" to={-2 * DOT_GAP} dur="1.6s" repeatCount="indefinite" />}
    </polyline>
  )
}

export function RouteLines({ layout, route, at, reducedMotion }: LinesProps) {
  const straight = (line: RouteLine, direction: 'up' | 'down'): ReactNode => {
    const a = placeOf(layout, line.from)
    const b = placeOf(layout, line.to)
    if (!a || !b) return null
    const points = polyline([at(a), at(b)])
    const color = direction === 'up' ? ROUTE_UP : ROUTE_DOWN
    return (
      <g key={`${direction}:${line.from}->${line.to}`} data-route-line={direction} data-route-from={line.from} data-route-to={line.to} data-cross-subject={line.crossSubject || undefined}>
        <polyline
          points={points}
          stroke={color}
          strokeWidth={direction === 'up' ? 2.25 : 1.75}
          strokeDasharray={line.crossSubject ? '6 6' : undefined}
          markerEnd={direction === 'down' ? 'url(#learning-network-route-arrow)' : undefined}
        />
        {line.crossSubject && <Flow points={points} color={color} reducedMotion={reducedMotion} />}
      </g>
    )
  }
  return (
    <g data-route-lines fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <marker id="learning-network-route-arrow" viewBox="0 0 10 10" refX="17" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 z" fill={ROUTE_DOWN} />
        </marker>
      </defs>
      {route.upTrunks.map((lit) => {
        const trunk = layout.trunks.find((candidate) => candidate.foldId === lit.foldId && candidate.targetSubjectId === lit.targetSubjectId)
        if (!trunk) return null
        const cross = trunk.targetSubjectId !== layout.folds.find((fold) => fold.id === trunk.foldId)?.subjectId
        return (
          <g key={`${lit.foldId}->${lit.targetSubjectId}`} data-route-line="up" data-route-trunk={lit.foldId} data-cross-subject={cross || undefined}>
            <polyline points={polyline(trunk.path.map(at))} stroke={ROUTE_UP} strokeWidth={2.5} strokeDasharray={cross ? '6 6' : undefined} />
            {cross && <Flow points={polyline(trunk.path.map(at))} color={ROUTE_UP} reducedMotion={reducedMotion} />}
            {trunk.branches
              .filter((branch) => lit.branchTo.includes(branch.to))
              .map((branch) => (
                <polyline key={branch.to} points={polyline(branch.path.map(at))} stroke={ROUTE_UP} strokeWidth={2.25} />
              ))}
          </g>
        )
      })}
      {route.upSkeleton.map((line) => straight(line, 'up'))}
      {route.upExtra.map((line) => straight(line, 'up'))}
      {route.down.map((line) => straight(line, 'down'))}
    </g>
  )
}

const LABEL = { stroke: 'var(--line-halo)', strokeWidth: 3, strokeLinejoin: 'round' as const, style: { paintOrder: 'stroke' as const }, fontFamily: 'var(--font-body)' }

type MarksProps = {
  route: SelectionRoute
  scene: RouteScene
  /** Draws a zone's glyph centred on a screen point (for endpoints shown through the nebula). */
  glyph: (id: string, point: Point) => ReactNode
}

export function RouteMarks({ route, scene, glyph }: MarksProps) {
  const selected = scene.points.get(route.selected)
  return (
    <g data-route-marks>
      {route.throughCloud.map((id) => {
        const point = scene.points.get(id)
        if (!point) return null
        return (
          <g key={id} data-zone={id} data-through-cloud>
            <circle cx={point.x} cy={point.y} r={16} fill="var(--sky-1, rgb(11, 14, 23))" opacity={0.85} />
            {glyph(id, point)}
          </g>
        )
      })}
      {route.up.map((id) => {
        const point = scene.points.get(id)
        return point ? <circle key={id} cx={point.x} cy={point.y} r={14} fill="none" stroke={ROUTE_UP} strokeWidth={1.5} data-route-up-ring={id} /> : null
      })}
      {selected && (
        <circle cx={selected.x} cy={selected.y} r={17} fill="none" stroke={ROUTE_DOWN} strokeWidth={2} data-route-selected-ring />
      )}
      {scene.names.map((name) => (
        <text
          key={name.id}
          data-name-for={name.id}
          data-route-name={name.route || undefined}
          x={name.rect.x + name.rect.width / 2}
          y={name.rect.y + name.rect.height / 2 + 4}
          textAnchor="middle"
          {...LABEL}
          fontSize={12}
          fontWeight={name.id === route.selected ? 700 : name.route ? 600 : 400}
          fill={name.route ? 'var(--on-sky-text)' : 'var(--starmap-constellation-name)'}
        >
          {name.text}
          <title>{name.full}</title>
        </text>
      ))}
    </g>
  )
}

type EdgeProps = { scene: RouteScene; onGo: (id: string) => void }

export function RouteEdgeLabels({ scene, onGo }: EdgeProps) {
  const { t } = useTranslation('starmap')
  return (
    <>
      {scene.edgeLabels.map((label) => (
        <button
          key={label.id}
          type="button"
          data-edge-label={label.id}
          onClick={() => onGo(label.id)}
          aria-label={t('learningNetwork.route.goTo', { name: label.full })}
          title={label.full}
          style={{ left: label.rect.x, top: label.rect.y, width: label.rect.width, height: label.rect.height }}
          className="absolute flex items-center gap-1 rounded-full border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)] px-2 text-[12px] font-semibold whitespace-nowrap text-[color:var(--on-sky-text)]"
        >
          <span aria-hidden="true" className="inline-block shrink-0" style={{ transform: `rotate(${label.angle}deg)`, color: ROUTE_DOWN }}>
            →
          </span>
          <span className="truncate">{label.text}</span>
        </button>
      ))}
    </>
  )
}
