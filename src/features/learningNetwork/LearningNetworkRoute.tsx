/*
 * The learning network for a subject (#829, ADR 0008), read only, shown in
 * place of the star map when the switch is on (`networkSwitch.ts`).
 *
 * Reads the one sky query the star map reads (`GET /practice/knowledge-map`,
 * every subject at once) and the student's profile for the school year, lays
 * the network out (#828) and draws it. While the backend sends no zones
 * (stoa-backend#758, #760 not merged) it says so instead of drawing.
 *
 * Out of scope here: choosing a node and its paths (#830), entering a node
 * (#831), gap glyphs (#832).
 */
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { layoutNetwork } from '@/features/learningNetwork/layout/layoutNetwork'
import { LearningNetworkView } from '@/features/learningNetwork/view/LearningNetworkView'
import { lighthousesOf } from '@/features/learningNetwork/lighthouse/contract'
import { WithLighthouses } from '@/features/learningNetwork/lighthouse/LighthouseGuide'
import { networkSourceOf, type NetworkKnowledgeMap } from '@/features/learningNetwork/networkSource'
import { rootGapZoneIds } from '@/features/learningNetwork/rootGaps'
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
  const storedLighthouses = useMemo(() => lighthousesOf(profile.data), [profile.data])

  const source = useMemo(() => (sky.data ? networkSourceOf(sky.data as NetworkKnowledgeMap) : null), [sky.data])
  const layout = useMemo(() => {
    if (source?.kind !== 'ready' || !sky.data) return null
    return layoutNetwork({
      zones: source.zones,
      zoneDependencies: source.zoneDependencies,
      starSchoolYears: source.starSchoolYears,
      studentYear,
      litUnitIds: source.litUnitIds,
      rootGapZoneIds: rootGapZoneIds({ zones: source.zones, stars: sky.data.stars, studentYear }),
    })
  }, [source, sky.data, studentYear])

  if (sky.isPending || profile.isPending) return <StarMapLoading />
  if (sky.isError) return <StarMapError onRetry={() => void sky.refetch()} />
  if (!source || source.kind !== 'ready' || !layout) return <NetworkNotReady empty={source?.kind === 'empty'} />
  return (
    <WithLighthouses layout={layout} subjectId={subjectId} language={language} subjectNames={source.subjectNames} stored={storedLighthouses}>
      {(lighthouses) => (
        <LearningNetworkView
          layout={layout}
          subjectId={subjectId}
          language={language}
          zones={source.zones}
          starStates={source.starStates}
          subjectNames={source.subjectNames}
          lighthouses={lighthouses}
        />
      )}
    </WithLighthouses>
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
