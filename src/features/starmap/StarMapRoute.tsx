/*
 * The star map for the current route (#47, #72): reads the subject, nebula
 * and star from the path, gets the map's data, and mounts the renderer. It
 * paints nothing around itself -- the page supplies the sky surface (today
 * `AppLayout surface="sky"`, and `AskHost` once Ask lands, #49) and the map
 * fills whatever box it is given, following that box's size.
 *
 * The data comes from the star map source (`starMapSource.ts`, #131; the
 * read model since #48). Until the sky is here the route shows a skeleton,
 * if it could not be read an error with a retry, and for a sky that came back
 * empty an empty state, each instead of the renderer (#329); the Demo notice
 * shows only when the source says its map is demo content (the design
 * preview, the bench).
 *
 * The map's nebulae are star clusters (#747, ADR 0007). On the whole view a
 * cluster chosen opens its learning route scene,
 * `/map/:subjectId/cluster/:clusterId` (`ClusterScene`), laid over the map:
 * the map stays mounted under it, inert and on the view the student left,
 * so back from the scene is back to that view.
 *
 * Every student sees the sky of clusters for the first time once, so every
 * one of them is walked through it by Murmi's guide (#787,
 * `features/guide`): its first stage starts by itself on the whole view, once
 * per account -- a newcomer's before their landing's bubble, a returning
 * student's in place of the clusters' hint, which is remembered as shown
 * once that stage is over -- and runs on into a cluster's route and back. The
 * star in the bottom-left corner holds the guide's menu. The plain hint is
 * left for an account whose guide has started but that has not had the hint.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { StarMapView, type StarMapControl } from '@/features/starmap/components/StarMapView'
import { LightingOverlay } from '@/features/starmap/lighting/LightingOverlay'
import { useLightingStage } from '@/features/starmap/lighting/useLightingStage'
import { FindStarBubble } from '@/features/starmap/findStar/FindStarBubble'
import { useFindStar } from '@/features/starmap/findStar/useFindStar'
import { ClusterHintBubble, ClusterLandingBubble, hintCluster, otherClusters, useClusterHint } from '@/features/starmap/onboarding/ClusterHint'
import { FirstLandingBubble } from '@/features/starmap/onboarding/FirstLandingBubble'
import { currentStep, routeShown, stageOf, type GuideStageId } from '@/features/guide/guideModel'
import { GuideMenu } from '@/features/guide/GuideMenu'
import { GuideTalk } from '@/features/guide/GuideTalk'
import { MapGuideStep } from '@/features/guide/MapGuideStep'
import { MapPageGuide } from '@/features/guide/MapPageGuide'
import { findOwnExamples } from '@/features/starmap/onboarding/findOwnStar'
import { FirstSubjectQuestion } from '@/features/starmap/onboarding/FirstSubjectQuestion'
import { AboutYou } from '@/features/starmap/onboarding/AboutYou'
import { LanguageFirst } from '@/features/starmap/onboarding/LanguageFirst'
import { useAboutYou } from '@/features/starmap/onboarding/useAboutYou'
import { useLanguageFirst } from '@/features/starmap/onboarding/useLanguageFirst'
import { useFirstLanding } from '@/features/starmap/onboarding/useFirstLanding'
import { isNewcomer } from '@/features/starmap/onboarding/firstLanding'
import { useFirstReveal } from '@/features/starmap/onboarding/useFirstReveal'
import { useZoomHint } from '@/features/starmap/onboarding/ZoomHint'
import { ReviewReminderBubble, ReviewReminderCorner } from '@/features/starmap/reviewReminder/ReviewReminderMurmi'
import { useReviewReminder } from '@/features/starmap/reviewReminder/useReviewReminder'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, foveationFrom, useStarMap } from '@/features/starmap/useStarMap'
import { clusterPath, pathForTarget, resolveTarget, type LayerTarget } from '@/features/starmap/view/layers'
import { ClusterScene, type ClusterSceneState } from '@/features/starmap/route/ClusterScene'
import { markLoginFirstScreenReady } from '@/lib/loginTiming'
import { subjectOfNebula } from '@/features/starmap/model/starMap'
import { defaultSubject, useStarMapSource } from '@/features/starmap/starMapSource'
import { useAskStore } from '@/store/askStore'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import { useGuideStore } from '@/store/guideStore'

export function StarMapRoute({ relations = false, longNames = false }: { relations?: boolean; longNames?: boolean } = {}) {
  const { t } = useTranslation('starmap')
  const params = useParams()
  const [search] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const ownerId = useAuthStore((state) => state.user?.id) ?? 'demo'
  const student = useAuthStore((state) => state.user?.role === 'student')
  const lastSubject = useStarMapStore((state) => state.lastSubjects[ownerId])
  const remember = useStarMapStore((state) => state.remember)
  const defaults = useStarMap(DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const subjectId = params.subjectId ?? defaultSubject(lastSubject, defaults.subjects)
  const map = useStarMap(subjectId, fixtureSizeFrom(search, DEMO_STAR_COUNT),
    relations, longNames)
  const { demo, status = 'success', provisional = false, retry, focus, arrive } = useStarMapSource()
  // Back on the map, a sky that went stale while the student practised is read again (#503).
  useEffect(() => arrive?.(), [arrive])
  useEffect(() => {
    if (map.subjects.some((s) => s.subjectId === map.subject.subjectId) && lastSubject !== map.subject.subjectId) {
      remember(ownerId, map.subject.subjectId)
    }
  }, [map, lastSubject, ownerId, remember])
  const { topicId, unitId, clusterId } = params
  const sceneUp = clusterId !== undefined
  const asked = useMemo(() => resolveTarget(map, topicId, unitId), [map, topicId, unitId])
  // Under a cluster's route scene the map keeps the choice it was left on, so back from the scene finds it as it was (#747).
  const [left, setLeft] = useState(asked)
  if (!sceneUp && left !== asked) setLeft(asked)
  const routeTarget = sceneUp ? left : asked
  // A point waiting for its lighting moment is drawn in progress until it, and its star's route
  // (or a tap on it) opens on its nebula (#140, #145).
  // A sky drawn from this browser's cache (#757) is only a picture: nothing below decides on it
  // (who is new, what waits to be celebrated, what is due) until the server's answer is here.
  const stage = useLightingStage(map, routeTarget, { hold: provisional })
  // A student whose account never stored a language picks one first (#627): "About you" and the landing wait.
  const language = useLanguageFirst(student, ownerId)
  // A student whose profile has no year group is asked it and their subjects first (#591): the landing waits.
  const aboutYou = useAboutYou(student, ownerId)
  const aboutYouUp = !language.hold && aboutYou.grades
  // A student who has not started anything is asked which subject school is on (plan B), unless the
  // profile says, lands on its recommended star with Murmi beside it, and after the first lighting sees
  // the galaxy (plan A).
  // Not under a cluster's route scene either: the landing is the map's, and the map is not on screen.
  const first = useFirstLanding(map, stage.target, ownerId, { hold: language.hold || aboutYou.hold || sceneUp || provisional, subjects: aboutYou.subjects })
  const firstReveal = useFirstReveal(map, first.target, stage.reveal)
  // A star found from Ask with stars missing on the way: the path to it, and Murmi beside it (#489).
  const findStar = useFindStar(map)
  // "Find my own star" (#586): Ask's docked composer offers what to say, for the landing star's subject.
  const offerExamples = useAskStore((state) => state.offerExamples)
  const landingStar = first.star
  const onFindOwn = useCallback(() => {
    if (landingStar) offerExamples(ownerId, findOwnExamples(t, subjectOfNebula(map, landingStar.nebulaId)))
  }, [landingStar, map, offerExamples, ownerId, t])
  // Reviews due: Murmi whistles in a corner, and a tap flies to the star with the most cards due (#593).
  const reminder = useReviewReminder(map, ownerId, student, { hold: provisional })
  // A lighting moment on the map: the clusters' hint waits for it (#747).
  const [lightingBusy, setLightingBusy] = useState(false)
  // A star picked -- by a tap, a link, a hint, a card from Ask -- loads its small stars if it has none yet;
  // with none picked, the stars around where the student last practised in the galaxy in focus (#503).
  // Before the sky is here, the star the route names: read beside the skeleton, the same read as after it (#757).
  const pickedStar = routeTarget.layer === 'star' ? routeTarget.unitId : map.stars.length === 0 ? (unitId ?? null) : null
  const focusSubject = routeTarget.layer === 'map' ? map.subject.subjectId : subjectOfNebula(map, routeTarget.nebulaId)
  // A galaxy the route names is known before the sky comes: its stars are read beside it (#757).
  const named = params.subjectId !== undefined
  useEffect(() => {
    focus?.({ subjectId: focusSubject, unitId: pickedStar, named })
  }, [focusSubject, pickedStar, named, focus])

  // Sign-in timing, handed over from ChatPage / LearnPage (#45): a student
  // lands on the map now, so its first drawn frame ends the wait. The mark is
  // a no-op unless a sign-in started the clock, and clears it once made.
  const landedAt = useRef(location.pathname)
  const onFirstFrame = useCallback(() => markLoginFirstScreenReady(landedAt.current), [])

  // The zoom hint (#756): each of its lines goes once the student has done what it says.
  const zoomHint = useZoomHint(ownerId)
  const zoomChose = zoomHint.chose
  // Murmi's guide (#787): this account's progress, read afresh whenever the map mounts; a run never carries over.
  const guideOwner = useGuideStore((state) => state.ownerId)
  const enterGuide = useGuideStore((state) => state.enter)
  const leaveGuide = useGuideStore((state) => state.leave)
  const guideRun = useGuideStore((state) => state.run)
  const guideProgress = useGuideStore((state) => state.progress)
  const guideDo = useGuideStore((state) => state.dispatch)
  // This mount, to the store: the same mount coming straight back (strict mode) keeps its run; one the guide
  // brings the student back to (from the demo classroom) takes the run over, and so does the map mounted afresh
  // in its own place (from `/` to a subject's route, which is another route's page).
  const guideVisit = useRef({ screen: 'map' })
  useLayoutEffect(() => {
    const visit = guideVisit.current
    enterGuide(ownerId, visit)
    return () => leaveGuide(visit)
  }, [enterGuide, leaveGuide, ownerId])
  const guideReady = guideOwner === ownerId
  const run = guideReady ? guideRun : null
  // A nebula or star lives under its own galaxy's route: one sky, so it may be another subject's.
  const onNavigate = useCallback(
    (next: LayerTarget) => {
      zoomChose(next, routeTarget)
      if (next.layer === 'star') guideDo({ type: 'act', action: 'pickStar' })
      navigate({ pathname: pathForTarget(next.layer === 'map' ? map.subject.subjectId : subjectOfNebula(map, next.nebulaId), next), search: location.search })
    },
    [navigate, map, location.search, zoomChose, routeTarget, guideDo],
  )
  // A star cluster chosen on the whole view (#747): its route scene, over the map; the sky stays the step back.
  // The clusters' hint has done its job then.
  const hintOpened = useRef<() => void>(() => {})
  // A newcomer's landing on a sky of clusters (#769) stands in for the hint: once it is over, so is the hint.
  const hintDone = useRef<() => void>(() => {})
  const zoomWentIn = zoomHint.wentIn
  const landingCluster = first.cluster
  const openLandingCluster = first.openCluster
  // A route opened from the sky arrives a render after the guide hears the tap: react-router navigates in a
  // transition, the guide's store at once. Until the route has moved, the map still drawn is not where the
  // student is (`guideAt` below), or the guide would take its step on the route back to the map's.
  const routeOpening = useRef<string | null>(null)
  const onOpenCluster = useCallback(
    (id: string) => {
      hintOpened.current()
      zoomWentIn()
      routeOpening.current = location.key
      guideDo({ type: 'act', action: 'openRoute' })
      if (landingCluster) {
        hintDone.current()
        // The recommended star's cluster opens on that star, its card open, Murmi there.
        if (openLandingCluster(id)) return
      }
      const state: ClusterSceneState = { fromSky: true }
      navigate({ pathname: clusterPath(subjectOfNebula(map, id), id), search: location.search }, { state })
    },
    [navigate, map, location.search, location.key, zoomWentIn, landingCluster, openLandingCluster, guideDo],
  )
  const firstDismiss = first.dismiss
  const dismissLanding = useCallback(() => {
    hintDone.current()
    firstDismiss()
  }, [firstDismiss])
  // Back from a scene, focus goes back to the cluster it opened, when nothing else has it.
  const openedCluster = useRef<string | null>(null)
  useEffect(() => {
    if (clusterId) {
      openedCluster.current = clusterId
      return
    }
    const opened = openedCluster.current
    openedCluster.current = null
    if (!opened) return
    const link = document.querySelector<HTMLElement>(`[data-nebula-link="${CSS.escape(opened)}"]`)
    if (link && (document.activeElement === null || document.activeElement === document.body)) link.focus({ preventScroll: true })
  }, [clusterId])

  // Panned to another galaxy: the route (and with it the header and the switcher) follows, in place.
  const onCentreGalaxy = useCallback(
    (id: string) => {
      if (id !== map.subject.subjectId) navigate({ pathname: pathForTarget(id, { layer: 'map' }), search: location.search }, { replace: true })
    },
    [navigate, map.subject.subjectId, location.search],
  )

  // Neither a skeleton nor an error is the first screen a student signing in waits for: the clock runs on.
  // One Murmi bubble on the map at a time: the reminder gives way to the first landing and to finding a star.
  const firstLandingUp = Boolean(language.open || aboutYouUp || first.asking || (first.star && !findStar.path) || (first.cluster && !findStar.path) || (firstReveal.star && firstReveal.next))
  const findStarUp = Boolean(findStar.star && findStar.first && !firstReveal.target)
  // The star clusters' hint (#747): once per account, on the whole view, after every first-run screen and Murmi above.
  const hint = useClusterHint(map, ownerId, {
    hold: provisional,
    blocked: sceneUp || routeTarget.layer !== 'map' || firstLandingUp || findStarUp || lightingBusy || Boolean(firstReveal.target),
  })
  const hintUp = hint.clusterId !== null
  useEffect(() => {
    hintOpened.current = hintUp ? hint.opened : () => {}
    hintDone.current = hint.dismiss
  }, [hintUp, hint.opened, hint.dismiss])
  // Murmi's guide (#787). Its first stage starts by itself once per account, for every student on the whole view of
  // a sky of clusters: a newcomer's before the landing's bubble, which waits for it (the landing's gold ring stays);
  // a returning student's in place of the clusters' hint, by its cluster, and however that stage ends the hint is
  // remembered too, so it never follows. Walked to the end, the zoom hint's lines have nothing left to say.
  const newcomerTour = Boolean(first.cluster && !findStar.path) && !sceneUp && !provisional
  // Only a student who has started anything takes the hint's way in: a newcomer's guide waits for their landing,
  // even through a frame where the hint is free and the landing not decided yet (after "About you", #591).
  const returningTour = !first.cluster && hint.clusterId !== null && !isNewcomer(map)
  const guideEligible = guideReady && (newcomerTour || returningTour) && !guideProgress.started
  useEffect(() => {
    if (guideEligible) guideDo({ type: 'start', stage: 'map', auto: true })
  }, [guideEligible, guideDo])
  // Where the student is: a stage's step on the other screen gives way to one on this screen.
  const guideStepping = run?.phase === 'step'
  const routeKey = location.key
  useEffect(() => {
    // A route opened from the sky and not here yet: the student is on their way there, not on the map.
    if (routeOpening.current !== null) {
      if (routeOpening.current === routeKey && !sceneUp) return
      routeOpening.current = null
    }
    // Not while the guide takes the student to the demo classroom: the run is the classroom's.
    if (guideStepping && !useGuideStore.getState().carry) guideDo({ type: 'at', surface: sceneUp ? 'route' : 'map' })
  }, [guideStepping, run, sceneUp, guideDo, routeKey])
  const guideStep = currentStep(run)
  const guideUp = run !== null
  const mapStep = run?.phase === 'step' && guideStep?.surface === 'map' && !sceneUp ? { run, step: guideStep } : null
  const guideTalk = run && run.phase !== 'step' && !sceneUp ? run : null
  // The cluster the guide is about: held for the whole stage, so a pan to another galaxy (whose route names
  // other clusters) or the landing ending mid-stage never swaps it for another.
  const freeCluster = useMemo(() => first.cluster?.clusterId ?? hintCluster(map), [first.cluster?.clusterId, map])
  const tourStage = run?.phase === 'step' ? run.stage : null
  const [tourPin, setTourPin] = useState<{ stage: GuideStageId | null; cluster: string | null }>({ stage: null, cluster: null })
  if (tourPin.stage !== tourStage) setTourPin({ stage: tourStage, cluster: tourStage ? freeCluster : null })
  const tourCluster = (tourPin.stage === tourStage ? tourPin.cluster : null) ?? freeCluster
  // A step about the gold ring is shown on the whole view of the galaxy holding that cluster (#787): the only view
  // that draws the ring. The guide brings the map there -- back to the galaxy's route, and out to its whole view.
  const mapControl = useRef<StarMapControl>(null)
  const tourGalaxy = tourCluster ? subjectOfNebula(map, tourCluster) : null
  const onTourGalaxy = routeTarget.layer === 'map' && map.subject.subjectId === tourGalaxy
  const bringWhole = useCallback(() => {
    if (!tourGalaxy) return
    // On that galaxy's route already: out to its whole view now (with a star chosen, as the route lets it go below).
    if (map.subject.subjectId === tourGalaxy) mapControl.current?.showWhole()
    // Another galaxy's route, or a star or nebula chosen: the galaxy's route, which flies there as the switcher does.
    if (!onTourGalaxy) navigate({ pathname: pathForTarget(tourGalaxy, { layer: 'map' }), search: location.search })
  }, [tourGalaxy, map.subject.subjectId, onTourGalaxy, navigate, location.search])
  // The first stage over, however: the hint is remembered (a newcomer's landing does it for theirs); walked to its end, the zoom hint's too.
  const hintDismiss = hint.dismiss
  const zoomLearnt = zoomHint.learnt
  const mapStageOn = run?.phase === 'step' && run.stage === 'map'
  const mapStageDone = guideProgress.done.includes('map')
  const mapStageWas = useRef(false)
  useEffect(() => {
    if (mapStageOn) {
      mapStageWas.current = true
      return
    }
    if (!mapStageWas.current) return
    mapStageWas.current = false
    if (!landingCluster) hintDismiss()
    if (mapStageDone) zoomLearnt()
  }, [mapStageOn, mapStageDone, landingCluster, hintDismiss, zoomLearnt])
  // A newcomer's landing (#769) once the guide has taken them into a route, walked or left there: over, in this tab
  // and any later one, so it never comes after the guide as a second first run. Not while Murmi still talks.
  const guideShowedRoute = guideReady && routeShown(guideProgress)
  const landingLeft = Boolean(first.cluster || first.star)
  useLayoutEffect(() => {
    if (guideShowedRoute && !guideUp && landingLeft) dismissLanding()
  }, [guideShowedRoute, guideUp, landingLeft, dismissLanding])
  // The plain hint only for an account whose guide has started, and never while Murmi guides.
  const hintBubble = guideProgress.started && !guideUp ? hint.clusterId : null
  const tourStars = useMemo(() => map.stars.filter((star) => subjectOfNebula(map, star.nebulaId) === map.subject.subjectId).map((star) => star.unitId), [map])
  const onGuideZoom = useCallback((whole: boolean) => guideDo({ type: 'act', action: whole ? 'zoomOut' : 'zoomIn' }), [guideDo])
  const onGuideNext = useCallback(() => {
    // The way into a route is the student's tap: Next does it for them, on the cluster it shows.
    if (guideStep?.nextPerforms === 'openRoute' && tourCluster) onOpenCluster(tourCluster)
    // Back to the whole view: Next zooms out for them. The step is done when the map gets there (`onGuideZoom`).
    else if (guideStep?.nextPerforms === 'zoomOut' && !(mapControl.current?.wholeView() ?? true)) bringWhole()
    else guideDo({ type: 'next' })
  }, [guideStep, tourCluster, onOpenCluster, guideDo, bringWhole])
  const onGuideBack = useCallback(() => guideDo({ type: 'back' }), [guideDo])
  const onGuideSkip = useCallback(() => guideDo({ type: 'skip' }), [guideDo])
  const onGuideAnswer = useCallback((yes: boolean) => guideDo({ type: 'answer', yes }), [guideDo])
  const onGuideClose = useCallback(() => guideDo({ type: 'close' }), [guideDo])
  const guideMenu = useCallback(
    (close: () => void) => (
      <GuideMenu
        progress={guideProgress}
        onStart={(stage) => {
          close()
          guideDo({ type: 'start', stage })
        }}
        onContinue={() => {
          close()
          guideDo({ type: 'continue' })
        }}
      />
    ),
    [guideProgress, guideDo],
  )
  const landingOthers = useMemo(() => otherClusters(map, first.cluster?.clusterId ?? null), [map, first.cluster?.clusterId])
  const reminderBubble = !firstLandingUp && !findStarUp && !hintUp && !guideUp ? reminder.star : null
  // The guide's step about the review reminder points at it: its corner stays (its bubble does not).
  const guideOnReminder = run?.phase === 'step' && run.stage === 'advanced' && guideStep?.id === 'review'
  // Not with a star chosen either: its card or sheet has that side of the map.
  const reminderCorner =
    !firstLandingUp && !findStarUp && !hintUp && (!guideUp || guideOnReminder) && (!reminder.star || guideOnReminder) && routeTarget.layer !== 'star' ? reminder.mood : null
  // The zoom hint's line (#756) waits for every first-run screen, Murmi bubble and lighting moment above.
  // Nor on a sky not confirmed yet (#757): nothing guiding shows on the last sky kept.
  const zoomGuide = provisional || sceneUp || firstLandingUp || findStarUp || hintUp || guideUp || reminderBubble || lightingBusy || firstReveal.target ? null : zoomHint.guide

  if (status === 'pending') return <StarMapLoading />
  if (status === 'error') return <StarMapError onRetry={retry} />
  if (map.subjects.length === 0) return <EmptyStarMap onShown={onFirstFrame} />

  const sky = (
    <StarMapView demo={demo} map={stage.map} target={firstReveal.target ?? findStar.target ?? (reminderBubble ? reminder.target : null) ?? first.target} path={findStar.path} marked={reminderBubble?.unitId ?? null} markCluster={first.cluster && !findStar.path ? first.cluster.clusterId : mapStep ? tourCluster : null} onNavigate={onNavigate} land={stage.land} onFirstFrame={onFirstFrame} onCentreGalaxy={onCentreGalaxy} onOpenCluster={onOpenCluster} guide={zoomGuide} onEnterNebula={zoomWentIn} foveate={search.has('foveation') ? foveationFrom(search) : false}
      guideMenu={guideMenu}
      control={mapControl}
      overlay={(locate, watch, wholeView) => (
        <>
          <LightingOverlay map={map} locate={locate} watch={watch} onReveal={firstReveal.onReveal} onBusy={setLightingBusy} />
          {/* The clusters' hint and a newcomer's landing speak of the gold ring, which is the whole view's only (#787):
              zoomed in they step aside -- faded, not waved away, nor remembered -- and come back with the whole view. */}
          {hintBubble && <ClusterHintBubble key={hintBubble} clusterId={hintBubble} others={hint.others} locate={locate} watch={watch} onDismiss={hint.dismiss} away={!wholeView} />}
          {language.open && <LanguageFirst chosen={language.chosen} saving={language.saving} onPick={language.pick} onConfirm={language.confirm} />}
          {aboutYouUp && (
            <AboutYou
              grades={aboutYouUp}
              galaxies={map.subjects}
              ticked={aboutYou.subjects}
              saving={aboutYou.saving}
              failed={aboutYou.failed}
              onSave={aboutYou.save}
              onLater={aboutYou.later}
            />
          )}
          {first.asking && <FirstSubjectQuestion subjects={first.asking} onChoose={first.choose} />}
          {/* Murmi's guide (#787) comes first, hands-on: a newcomer's landing bubble follows it only if it ended before the route; a returning student's hint is over with it. */}
          {mapStep && tourCluster && (
            <MapGuideStep
              stageId={mapStep.run.stage}
              stepId={mapStep.step.id}
              index={mapStep.run.index}
              count={stageOf(mapStep.run.stage).steps.length}
              canBack={stageOf(mapStep.run.stage).steps[mapStep.run.index - 1]?.surface === 'map'}
              clusterId={tourCluster}
              stars={tourStars}
              locate={locate}
              watch={watch}
              wholeView={wholeView}
              needsWhole={mapStep.step.wholeView === true}
              home={wholeView && onTourGalaxy}
              onBringHome={bringWhole}
              onZoom={onGuideZoom}
              onNext={onGuideNext}
              onBack={onGuideBack}
              onSkip={onGuideSkip}
            />
          )}
          {guideTalk && <GuideTalk key={guideTalk.phase} run={guideTalk} watch={watch} onAnswer={onGuideAnswer} onClose={onGuideClose} />}
          {first.cluster && !findStar.path && !guideUp && (
            <ClusterLandingBubble key={first.cluster.clusterId} clusterId={first.cluster.clusterId} star={first.cluster.star} others={landingOthers} locate={locate} watch={watch} onDismiss={dismissLanding} away={!wholeView} />
          )}
          {first.star && !findStar.path && !guideUp && (
            // In the design preview only the demo knowledge point has a chapter, as on the star's card.
            <FirstLandingBubble star={first.star} startable={!(demo && first.star.chapter.lessonCount === 0)} onFindOwn={onFindOwn} locate={locate} watch={watch} onDismiss={first.dismiss} />
          )}
          {firstReveal.star && firstReveal.next && (
            <FirstLandingBubble key={firstReveal.star.unitId} star={firstReveal.star} next={firstReveal.next} avoid={firstReveal.lit ? [firstReveal.lit] : undefined} locate={locate} watch={watch} onDismiss={firstReveal.dismiss} />
          )}
          {findStar.star && findStar.first && !firstReveal.target && (
            <FindStarBubble
              key={`${findStar.star.unitId}:${findStar.first.unitId}`}
              star={findStar.star}
              first={findStar.first}
              path={findStar.path?.missing}
              // In the design preview only the demo knowledge point has a chapter, as on the star's card.
              startable={(star) => !(demo && star.chapter.lessonCount === 0)}
              locate={locate}
              watch={watch}
              onDismiss={findStar.dismiss}
            />
          )}
          {reminderBubble && (
            <ReviewReminderBubble key={reminderBubble.unitId} star={reminderBubble} map={map} locate={locate} watch={watch} onDismiss={reminder.close} onWave={reminder.wave} />
          )}
          {reminderCorner && reminder.summary && (
            <ReviewReminderCorner key={reminderCorner} mood={reminderCorner} summary={reminder.summary} ownerId={ownerId} onOpen={reminder.mostDue ? reminder.open : undefined} />
          )}
        </>
      )} />
  )

  return (
    <div data-starmap-route className="relative flex h-full min-h-0 w-full flex-1 flex-col">
      {/* Under a cluster's route scene the map can be neither seen nor used, and nothing in it moves (#747). */}
      <div inert={sceneUp} className="flex h-full min-h-0 w-full flex-1 flex-col">
        {sky}
      </div>
      {clusterId !== undefined && <ClusterScene map={map} clusterId={clusterId} />}
      {/* The guide's steps over the map page: Ask's bar, a teacher, the reviews (#787); over Ask risen too. */}
      {guideReady && <MapPageGuide run={run} hidden={sceneUp} />}
    </div>
  )
}

/** The sky is still on the wire (#329): the dark it will be drawn on, and a word for a screen reader. */
function StarMapLoading() {
  const { t } = useTranslation('starmap')
  return (
    <section data-starmap-loading aria-busy="true" className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-6">
      <span aria-hidden="true" className="block size-3 rounded-full bg-[color:var(--on-sky-text-caption)] opacity-60 motion-safe:animate-pulse" />
      <p role="status" className="sr-only">{t('loadingSky')}</p>
    </section>
  )
}

/** The sky could not be read (#329): say so, and let the student ask again. */
function StarMapError({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation('starmap')
  return (
    <section data-starmap-error role="alert" aria-labelledby="starmap-error-title" className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-6 text-center">
      <div className="max-w-sm">
        <h1 id="starmap-error-title" className="m-0 text-[17px] font-semibold text-[color:var(--on-sky-text)]">{t('skyError.title')}</h1>
        <p className="mt-2 mb-0 text-[14px] text-[color:var(--on-sky-text-body)]">{t('skyError.body')}</p>
        {onRetry && (
          <Button variant="onSky" size="regular" className="mt-4" onClick={onRetry}>
            {t('skyError.retry')}
          </Button>
        )}
      </div>
    </section>
  )
}

/** The sky came back with nothing in it (#131, #329): no subject has knowledge points yet. */
function EmptyStarMap({ onShown }: { onShown: () => void }) {
  const { t } = useTranslation('starmap')
  // Nothing will be drawn, so this is the first screen a student signing in waits for.
  useEffect(() => {
    onShown()
  }, [onShown])
  return (
    <section data-starmap-empty aria-labelledby="starmap-empty-title" className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-6 text-center">
      <div className="max-w-sm">
        <h1 id="starmap-empty-title" className="m-0 text-[17px] font-semibold text-[color:var(--on-sky-text)]">{t('emptySky.title')}</h1>
        <p className="mt-2 mb-0 text-[14px] text-[color:var(--on-sky-text-body)]">{t('emptySky.body')}</p>
      </div>
    </section>
  )
}
