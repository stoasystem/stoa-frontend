/*
 * What entering a node draws over the network (#831): the entered zone's
 * line, or a horizon chapter's card. Reads the entry state of
 * `useNetworkEntry` and the page's data; draws nothing on the network itself.
 */
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { HorizonCard } from '@/features/learningNetwork/enter/HorizonCard'
import type { useNetworkEntry } from '@/features/learningNetwork/enter/useNetworkEntry'
import { ZoneLine } from '@/features/learningNetwork/enter/ZoneLine'
import { zoneLine } from '@/features/learningNetwork/enter/zoneLineStars'
import type { NetworkLayout } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import type { SupportedLanguage } from '@/i18n/languages'
import type { KnowledgeMapStar } from '@/types/practice'

type Props = {
  entry: ReturnType<typeof useNetworkEntry>
  layout: NetworkLayout
  zones: readonly NetworkZone[]
  stars: readonly KnowledgeMapStar[]
  subjectNames: ReadonlyMap<string, string>
  language: SupportedLanguage
}

export function NetworkEntryOverlay({ entry, layout, zones, stars, subjectNames, language }: Props) {
  const { t } = useTranslation('starmap')
  const location = useLocation()
  const subjectName = (id: string) => subjectNames.get(id) ?? id

  if (entry.zoneId) {
    const zone = zones.find((candidate) => candidate.zoneId === entry.zoneId)
    // A shared address may name a zone this map no longer has: say so in the same frame.
    const name = zone ? zone.names[language] : t('learningNetwork.zone.unknown')
    const { stars: line, lit } = zone ? zoneLine(zone, stars) : { stars: [], lit: 0 }
    return (
      <ZoneLine
        zoneId={entry.zoneId}
        name={name}
        subjectName={zone ? subjectName(zone.subjectId) : ''}
        stars={line}
        lit={lit}
        back={{ to: `${location.pathname}${location.search}`, name, networkCamera: entry.savedCamera }}
        onLeave={entry.leaveZone}
      />
    )
  }

  if (entry.horizonId) {
    const node = layout.nodes.find((candidate) => candidate.id === entry.horizonId && candidate.kind === 'horizon')
    if (!node) return null
    const nodeName = (id: string) => layout.nodes.find((candidate) => candidate.id === id)?.names[language] ?? id
    const dependsOn = layout.relations.filter((relation) => relation.to === node.id).map((relation) => nodeName(relation.from))
    return (
      <HorizonCard
        chapterId={node.id}
        name={node.names[language]}
        subjectName={subjectName(node.subjectId)}
        dependsOn={dependsOn}
        onClose={entry.closeHorizon}
      />
    )
  }

  return null
}
