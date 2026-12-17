/*
 * What entering a zone draws over the network (#831): the entered zone's
 * line. Reads the entry state of `useNetworkEntry` and the page's data;
 * draws nothing on the network itself. (A horizon chapter's card is the
 * view's: it takes the selected zone card's place.)
 */
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import type { useNetworkEntry } from '@/features/learningNetwork/enter/useNetworkEntry'
import { ZoneLine } from '@/features/learningNetwork/enter/ZoneLine'
import { zoneLine } from '@/features/learningNetwork/enter/zoneLineStars'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import type { SupportedLanguage } from '@/i18n/languages'
import type { KnowledgeMapStar } from '@/types/practice'

type Props = {
  entry: ReturnType<typeof useNetworkEntry>
  zones: readonly NetworkZone[]
  stars: readonly KnowledgeMapStar[]
  subjectNames: ReadonlyMap<string, string>
  language: SupportedLanguage
}

export function NetworkEntryOverlay({ entry, zones, stars, subjectNames, language }: Props) {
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

  return null
}
