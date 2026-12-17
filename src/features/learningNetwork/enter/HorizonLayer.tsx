/*
 * Horizon chapters in the network (#831, ADR 0008 decision 5): the strip
 * above everything. Not a star: there is nothing to learn yet, so the glyph
 * is the star map's hub drawn empty -- a dashed ring round a small dim core,
 * in the map's ice white, never gold; its name, in italics, shows within the
 * name budget like any node (#828).
 *
 * The horizon chapter's shape is provisional (stoa-backend#754 has none
 * yet; `networkInput.ts`), so this layer stays apart from the page's own.
 */
import { COLUMN_WIDTH, type NetworkNode, type Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { fitName } from '@/features/learningNetwork/view/names'
import type { SupportedLanguage } from '@/i18n/languages'

type Props = {
  nodes: readonly NetworkNode[]
  at: (point: Point) => Point
  named: ReadonlySet<string>
  language: SupportedLanguage
  /** Screen pixels per world unit: a name gets one column's width, as a zone's does. */
  scale: number
  opacityOf: (subjectId: string) => number
  label: { stroke: string; strokeWidth: number; strokeLinejoin: 'round'; style: { paintOrder: 'stroke' }; fontFamily: string }
  /** A hub's radius on screen, px (`view/HubGlyph.tsx`). */
  radius: number
}

export function HorizonLayer({ nodes, at, named, language, scale, opacityOf, label, radius }: Props) {
  const horizon = nodes.filter((node) => node.kind === 'horizon')
  if (horizon.length === 0) return null
  return (
    <g data-band="horizon">
      {horizon.map((node) => {
        const p = at(node.position)
        return (
          <g key={node.id} data-horizon={node.id} opacity={opacityOf(node.subjectId)}>
            <circle cx={p.x} cy={p.y} r={radius} fill="var(--starmap-star-fill)" stroke="var(--starmap-ice)" strokeWidth={1.2} strokeDasharray="2 3" strokeLinecap="round" opacity={0.85} />
            <circle cx={p.x} cy={p.y} r={Math.max(1.5, radius * 0.22)} fill="var(--starmap-ice)" opacity={0.7} />
            {named.has(node.id) && (
              <text x={p.x} y={p.y - radius - 8} textAnchor="middle" {...label} fontSize={11} fontWeight={500} fontStyle="italic" fill="var(--starmap-ice)">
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
