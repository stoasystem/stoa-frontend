/*
 * The learning network for a subject (#829, ADR 0008), read only, shown in
 * place of the star map when the switch is on (`networkSwitch.ts`).
 *
 * Reads the one sky query the star map reads (`GET /practice/knowledge-map`,
 * every subject at once) and the student's profile for the school year, lays
 * the network out (#828) and draws it. While the backend sends no zones
 * (stoa-backend#758, #760 not merged) it says so instead of drawing.
 *
 * Choosing a node and its paths (#830, in the view) and entering a zone
 * (#831, `enter/`): the view selects first and asks to enter; entering draws
 * the zone's stars as one line over the network, the address carrying the
 * zone and the camera. The root fold's gaps come from `rootGaps.ts` (#832).
 *
 * It opens on a star's zone when a flow asks for one (#835: find a star, a
 * star in the address, the first star lit, a newcomer's recommended star;
 * `landing/zoneLanding.ts`), else on the subject's lane. A camera kept by the
 * history entry (back from a zone) still wins.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router-dom'
import { NetworkEntryOverlay } from '@/features/learningNetwork/enter/NetworkEntryOverlay'
import { useNetworkEntry } from '@/features/learningNetwork/enter/useNetworkEntry'
import { sameBounds, zoneLanding } from '@/features/learningNetwork/landing/zoneLanding'
import { layoutNetwork } from '@/features/learningNetwork/layout/layoutNetwork'
import { LearningNetworkView } from '@/features/learningNetwork/view/LearningNetworkView'
import { networkSourceOf, type NetworkKnowledgeMap } from '@/features/learningNetwork/networkSource'
import { rootFoldOf } from '@/features/learningNetwork/rootGaps'
import { schoolYearOf } from '@/features/learningNetwork/schoolYear'
import { askedToFind } from '@/features/starmap/findStar/useFindStar'
import { StarMapError, StarMapLoading } from '@/features/starmap/StarMapRoute'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { isSupportedLanguage } from '@/i18n/languages'

type RouteProps = {
  subjectId: string
  /**
   * Shown instead of the network while the backend sends no zones, or no sky
   * could be read (#835: the network is the default now, and the old map
   * stands in until stoa-backend#758 is deployed). Without it the page says
   * it is not ready.
   */
  fallback?: ReactNode
}

export function LearningNetworkRoute({ subjectId, fallback }: RouteProps) {
  const { i18n } = useTranslation('starmap')
  const { unitId: pathUnitId } = useParams()
  const findUnitId = askedToFind(useLocation().state)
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
  const landingNow = useMemo(() => {
    if (!layout || source?.kind !== 'ready' || !sky.data) return null
    return zoneLanding({ layout, zones: source.zones, stars: sky.data.stars, subjectId, findUnitId, pathUnitId })?.bounds ?? null
  }, [layout, source, sky.data, subjectId, findUnitId, pathUnitId])
  // The same window kept as the same object, so a refetched sky does not pull the camera back.
  const [landing, setLanding] = useState(landingNow)
  if (!sameBounds(landing, landingNow)) setLanding(landingNow)

  // With a fallback, the sky alone decides: no zones yet, or no sky read, and the old map
  // takes over at once (it has its own loading, error and retry), without waiting for the profile.
  if (fallback !== undefined && (sky.isError || source?.kind === 'missing')) return fallback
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
      onEnter={entry.enterZone}
      savedCamera={entry.savedCamera}
      landing={landing}
      covered={entry.zoneId !== null}
      overlay={
        <NetworkEntryOverlay
          entry={entry}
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
