/*
 * Horizon chapters in the network (#831, ADR 0008 decision 5): the strip
 * above everything. Not a star: there is nothing to learn yet, so the glyph
 * is an empty dashed ring in the route's cold colour, never gold; its name
 * shows within the name budget like any node (#828).
 *
 * The horizon chapter's shape is provisional (stoa-backend#754 has none
 * yet; `networkInput.ts`), so this layer stays apart from the page's own.
 */
import { COLUMN_WIDTH, type NetworkNode, type Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { fitName } from '@/features/learningNetwork/view/names'
import type { SupportedLanguage } from '@/i18n/languages'

const RING = 9

type Props = {
  nodes: readonly NetworkNode[]
  at: (point: Point) => Point
  named: ReadonlySet<string>
  language: SupportedLanguage
  /** Screen pixels per world unit: a name gets one column's width, as a zone's does. */
  scale: number
  opacityOf: (subjectId: string) => number
  label: { stroke: string; strokeWidth: number; strokeLinejoin: 'round'; style: { paintOrder: 'stroke' }; fontFamily: string }
}

export function HorizonLayer({ nodes, at, named, language, scale, opacityOf, label }: Props) {
  const horizon = nodes.filter((node) => node.kind === 'horizon')
  if (horizon.length === 0) return null
  return (
    <g data-band="horizon">
      {horizon.map((node) => {
        const p = at(node.position)
        return (
          <g key={node.id} data-horizon={node.id} opacity={opacityOf(node.subjectId)}>
            <circle cx={p.x} cy={p.y} r={RING} fill="var(--sky)" stroke="var(--accent-on-sky)" strokeWidth={1.5} strokeDasharray="3 3" />
            <circle cx={p.x} cy={p.y} r={2} fill="var(--accent-on-sky)" />
            {named.has(node.id) && (
              <text x={p.x} y={p.y - RING - 8} textAnchor="middle" {...label} fontSize={12} fontStyle="italic" fill="var(--accent-on-sky)">
                {fitName(node.names[language], COLUMN_WIDTH * scale)}
                <title>{node.names[language]}</title>
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
