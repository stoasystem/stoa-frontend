/*
 * What makes a network node reachable by the keys (#831): one transparent
 * button over each node that can be opened, placed through the same camera as
 * the picture. A zone in view, a root gap, a zone of an opened root fold (#832)
 * or a zone under the nebula can be entered (the nebula only covers, ADR 0004:
 * everything can be learnt); a horizon chapter only shows its card. Folded
 * roots are not single nodes on screen.
 *
 * Real buttons, not SVG hit areas, so the keys reach every node (Tab, then
 * Enter, ADR 0008 decision 9). Pointers are not theirs: a press on one goes
 * to the frame's one tap hook (`view/useZoneTap.ts`), which selects first and
 * enters on a second tap; a drag that starts on a node pans. So a button acts
 * only on what is not a pointer: Enter, Space, or a screen reader's click
 * (a click whose `detail` is 0).
 *
 * Nodes off screen get no button, so Tab walks what is visible.
 */
import type { KeyboardEvent, MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { NetworkNode, Point } from '@/features/learningNetwork/layout/layoutNetwork'
import type { Viewport } from '@/features/learningNetwork/view/camera'
import type { SupportedLanguage } from '@/i18n/languages'

/** The hit area, in screen pixels: at least the 44 px touch target. */
const HIT = 44

const NONE: ReadonlySet<string> = new Set()

/** Nodes with a button: horizon chapters and every unfolded node, plus the zones of opened root folds. */
export function openableNodes(nodes: readonly NetworkNode[], opened: ReadonlySet<string> = NONE): NetworkNode[] {
  return nodes.filter((node) => node.kind === 'horizon' || !node.folded || opened.has(node.id))
}

type Props = {
  nodes: readonly NetworkNode[]
  /** Folded zones shown in place because their root fold is open (#832). */
  opened?: ReadonlySet<string>
  at: (point: Point) => Point
  viewport: Viewport
  language: SupportedLanguage
  /** Enter or Space on a node (not a pointer): a zone is entered, a horizon chapter shows its card. */
  onActivate: (node: NetworkNode) => void
}

export function NodeButtons({ nodes, opened = NONE, at, viewport, language, onActivate }: Props) {
  const { t } = useTranslation('starmap')
  return (
    <div data-network-node-buttons className="pointer-events-none absolute inset-0">
      {openableNodes(nodes, opened).map((node) => {
        const p = at(node.position)
        if (p.x < -HIT || p.y < -HIT || p.x > viewport.width + HIT || p.y > viewport.height + HIT) return null
        const name = node.names[language]
        const label =
          node.kind === 'horizon'
            ? t('learningNetwork.horizon.button', { name })
            : t('learningNetwork.zone.enter', { name, lit: node.litCount, total: node.starCount })
        const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
          if (event.key !== 'Enter') return
          // Handled here, so the browser's own click for Enter does not act a second time.
          event.preventDefault()
          onActivate(node)
        }
        const onClick = (event: MouseEvent<HTMLButtonElement>) => {
          if (event.detail === 0) onActivate(node)
        }
        return (
          <button
            key={node.id}
            type="button"
            data-network-node={node.id}
            data-network-node-kind={node.kind}
            aria-label={label}
            title={name}
            onKeyDown={onKeyDown}
            onClick={onClick}
            className="pointer-events-auto absolute cursor-pointer rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            style={{ left: p.x - HIT / 2, top: p.y - HIT / 2, width: HIT, height: HIT }}
          />
        )
      })}
    </div>
  )
}
