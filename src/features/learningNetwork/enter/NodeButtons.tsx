/*
 * What makes a network node clickable (#831): one transparent button over
 * each node that can be opened, placed through the same camera as the
 * picture. A zone in view, a root gap or a zone under the nebula is entered
 * (the nebula only covers, ADR 0004: everything can be learnt); a horizon
 * chapter opens its card. Folded roots are not single nodes on screen.
 *
 * Real buttons, not SVG hit areas, so the keys reach every node (Tab, then
 * Enter, ADR 0008 decision 9) and a press never starts a drag: the frame
 * ignores a pointer that goes down on a button.
 *
 * Nodes off screen get no button, so Tab walks what is visible.
 */
import { useTranslation } from 'react-i18next'
import type { NetworkNode, Point } from '@/features/learningNetwork/layout/layoutNetwork'
import type { Viewport } from '@/features/learningNetwork/view/camera'
import type { SupportedLanguage } from '@/i18n/languages'

/** The hit area, in screen pixels: at least the 44 px touch target. */
const HIT = 44

export function openableNodes(nodes: readonly NetworkNode[]): NetworkNode[] {
  return nodes.filter((node) => node.kind === 'horizon' || !node.folded)
}

type Props = {
  nodes: readonly NetworkNode[]
  at: (point: Point) => Point
  viewport: Viewport
  language: SupportedLanguage
  onNode: (node: NetworkNode) => void
}

export function NodeButtons({ nodes, at, viewport, language, onNode }: Props) {
  const { t } = useTranslation('starmap')
  return (
    <div data-network-node-buttons className="pointer-events-none absolute inset-0">
      {openableNodes(nodes).map((node) => {
        const p = at(node.position)
        if (p.x < -HIT || p.y < -HIT || p.x > viewport.width + HIT || p.y > viewport.height + HIT) return null
        const name = node.names[language]
        const label =
          node.kind === 'horizon'
            ? t('learningNetwork.horizon.button', { name })
            : t('learningNetwork.zone.enter', { name, lit: node.litCount, total: node.starCount })
        return (
          <button
            key={node.id}
            type="button"
            data-network-node={node.id}
            data-network-node-kind={node.kind}
            aria-label={label}
            title={name}
            onClick={() => onNode(node)}
            className="pointer-events-auto absolute cursor-pointer rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            style={{ left: p.x - HIT / 2, top: p.y - HIT / 2, width: HIT, height: HIT }}
          />
        )
      })}
    </div>
  )
}
