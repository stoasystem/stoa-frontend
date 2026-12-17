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
 * (#831, `enter/`): the view selects first and asks to enter; entering opens
 * the star map's own constellation view of that zone (the zones are its
 * constellation regions, one for one), and back puts the network where it
 * was, the zone still selected. The root fold's gaps come from `rootGaps.ts` (#832).
 *
 * Round it, the star map's own shell (`view/NetworkShell.tsx`): it reads the
 * subject's map from the same source the star map reads, for the planets,
 * the lit count, the tally and the constellation list and search. A
 * constellation or star chosen there selects the zone that holds it.
 */
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useNetworkEntry, zoneSceneHref } from '@/features/learningNetwork/enter/useNetworkEntry'
import { layoutNetwork } from '@/features/learningNetwork/layout/layoutNetwork'
import { LearningNetworkView, type NetworkShellControls } from '@/features/learningNetwork/view/LearningNetworkView'
import { NetworkShell } from '@/features/learningNetwork/view/NetworkShell'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import { networkSourceOf, type NetworkKnowledgeMap } from '@/features/learningNetwork/networkSource'
import { rootFoldOf } from '@/features/learningNetwork/rootGaps'
import { schoolYearOf } from '@/features/learningNetwork/schoolYear'
import { StarMapError, StarMapLoading } from '@/features/starmap/StarMapRoute'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import type { StarMap } from '@/features/starmap/model/starMap'
import type { JumpTarget } from '@/features/starmap/search/searchIndex'
import { DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { isSupportedLanguage } from '@/i18n/languages'

export function LearningNetworkRoute({ subjectId }: { subjectId: string }) {
  const { i18n } = useTranslation('starmap')
  const sky = useKnowledgeMapQuery()
  const profile = useStudentProfileQuery()
  const language = isSupportedLanguage(i18n.language) ? i18n.language : 'en'
  const studentYear = schoolYearOf(profile.data?.grade)
  const entry = useNetworkEntry(subjectId)
  const [search] = useSearchParams()
  const { search: query } = useLocation()
  const navigate = useNavigate()
  const map = useStarMap(subjectId, fixtureSizeFrom(search, DEMO_STAR_COUNT))

  const source = useMemo(() => (sky.data ? networkSourceOf(sky.data as NetworkKnowledgeMap) : null), [sky.data])
  const rootFold = useMemo(
    () => (source?.kind === 'ready' && sky.data ? rootFoldOf({ zones: source.zones, stars: sky.data.stars, studentYear, starYears: source.starSchoolYears }) : null),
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

  // A link naming a zone (`zone=`, as entering wrote it before): that zone's constellation view, in its place.
  const sharedZone = entry.sharedZone
  useEffect(() => {
    if (sharedZone) navigate(zoneSceneHref(subjectId, sharedZone, search), { replace: true })
  }, [sharedZone, subjectId, search, navigate])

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
      selectedZone={entry.selectedZone}
      shell={(controls: NetworkShellControls) => (
        <NetworkShell
          map={map}
          subjectId={subjectId}
          wide={controls.wide}
          compact={controls.selected}
          zoom={controls.zoom}
          onJump={(target) => {
            if (target.subjectId !== subjectId) {
              navigate(pathForTarget(target.subjectId, { layer: 'map' }) + query)
              return
            }
            const zoneId = zoneHolding(map, source.zones, target)
            if (zoneId) controls.select(zoneId)
          }}
        />
      )}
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

/** The zone that holds a star, or the most of a constellation's stars. */
export function zoneHolding(map: Pick<StarMap, 'stars'>, zones: readonly NetworkZone[], target: JumpTarget): string | null {
  const units = new Set(target.unitId ? [target.unitId] : regionMembers(map, target.regionId).map((star) => star.unitId))
  let best: { zoneId: string; count: number } | null = null
  for (const zone of zones) {
    const count = zone.unitIds.filter((unitId) => units.has(unitId)).length
    if (count > 0 && (!best || count > best.count)) best = { zoneId: zone.zoneId, count }
  }
  return best?.zoneId ?? null
}
