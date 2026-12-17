/*
 * The learning network for a subject (#829, ADR 0008), read only, shown in
 * place of the star map when the switch is on (`networkSwitch.ts`).
 *
 * Reads the one sky query the star map reads (`GET /practice/knowledge-map`,
 * every subject at once) and the student's profile for the school year, lays
 * the network out (#828) and draws it. While the backend sends no zones
 * (stoa-backend#758, #760 not merged) it says so instead of drawing.
 *
 * Choosing a node and its paths (#830) and entering it (#831): a zone's stars
 * as one line over the network, a horizon chapter's card (`enter/`). The root
 * fold's gaps come from `rootGaps.ts` (#832).
 */
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { NetworkEntryOverlay } from '@/features/learningNetwork/enter/NetworkEntryOverlay'
import { useNetworkEntry } from '@/features/learningNetwork/enter/useNetworkEntry'
import { layoutNetwork } from '@/features/learningNetwork/layout/layoutNetwork'
import { LearningNetworkView } from '@/features/learningNetwork/view/LearningNetworkView'
import { networkSourceOf, type NetworkKnowledgeMap } from '@/features/learningNetwork/networkSource'
import { rootFoldOf } from '@/features/learningNetwork/rootGaps'
import { schoolYearOf } from '@/features/learningNetwork/schoolYear'
import { StarMapError, StarMapLoading } from '@/features/starmap/StarMapRoute'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { isSupportedLanguage } from '@/i18n/languages'

export function LearningNetworkRoute({ subjectId }: { subjectId: string }) {
  const { i18n } = useTranslation('starmap')
  const sky = useKnowledgeMapQuery()
  const profile = useStudentProfileQuery()
  const language = isSupportedLanguage(i18n.language) ? i18n.language : 'en'
  const studentYear = schoolYearOf(profile.data?.grade)
  const entry = useNetworkEntry()

  const source = useMemo(() => (sky.data ? networkSourceOf(sky.data as NetworkKnowledgeMap) : null), [sky.data])
  const rootFold = useMemo(
    () => (source?.kind === 'ready' && sky.data ? rootFoldOf({ zones: source.zones, stars: sky.data.stars, studentYear }) : null),
    [source, sky.data, studentYear],
  )
  const layout = useMemo(() => {
    if (source?.kind !== 'ready' || !rootFold) return null
    return layoutNetwork({
      zones: source.zones,
      zoneDependencies: source.zoneDependencies,
      horizonChapters: source.horizonChapters,
      starSchoolYears: source.starSchoolYears,
      studentYear,
      litUnitIds: source.litUnitIds,
      rootGapZoneIds: rootFold.outside,
    })
  }, [source, rootFold, studentYear])

  if (sky.isPending || profile.isPending) return <StarMapLoading />
  if (sky.isError) return <StarMapError onRetry={() => void sky.refetch()} />
  if (!source || source.kind !== 'ready' || !layout || !rootFold) return <NetworkNotReady empty={source?.kind === 'empty'} />
  return (
    <LearningNetworkView
      layout={layout}
      subjectId={subjectId}
      language={language}
      zones={source.zones}
      starStates={source.starStates}
      subjectNames={source.subjectNames}
      rootStars={rootFold.stars}
      onNode={(node, camera) => (node.kind === 'horizon' ? entry.openHorizon(node.id) : entry.enterZone(node.id, camera))}
      savedCamera={entry.savedCamera}
      covered={entry.zoneId !== null}
      overlay={
        <NetworkEntryOverlay
          entry={entry}
          layout={layout}
          zones={source.zones}
          stars={sky.data?.stars ?? []}
          subjectNames={source.subjectNames}
          language={language}
        />
      }
    />
  )
}

/** The backend sends no zones yet (or none at all): say so plainly, nothing drawn. */
function NetworkNotReady({ empty }: { empty: boolean }) {
  const { t } = useTranslation('starmap')
  const key = empty ? 'learningNetwork.empty' : 'learningNetwork.notReady'
  return (
    <section
      data-learning-network-missing={empty ? 'empty' : 'fields'}
      aria-labelledby="learning-network-missing-title"
      className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-6 text-center"
    >
      <div className="max-w-sm">
        <h1 id="learning-network-missing-title" className="m-0 text-[17px] font-semibold text-[color:var(--on-sky-text)]">
          {t(`${key}.title`)}
        </h1>
        <p className="mt-2 mb-0 text-[14px] text-[color:var(--on-sky-text-body)]">{t(`${key}.body`)}</p>
      </div>
    </section>
  )
}
