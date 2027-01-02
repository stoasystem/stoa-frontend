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
 * The map's nebulae are constellation regions (卡 137). On the whole view a
 * region chosen opens `/map/:subjectId/cluster/:clusterId`: the same map,
 * flown to that region (`route/clusterFocus.ts`), `?star=` with that star's card.
 *
 * In the primary tier (ADR 0009, #904) a subject's address shows one path of
 * five constellations instead (`junior/JuniorMap.tsx`), and `?whole=1` this
 * map; a constellation, a star and a path to a star are this map in both tiers.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { GuideMenu } from '@/features/guide/GuideMenu'
import type { GuideStageId } from '@/features/guide/guideModel'
import { MapGuide } from '@/features/guide/MapGuide'
import { useMapGuide, type MapPlace } from '@/features/guide/useMapGuide'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { StarMapView, type GuideRoom } from '@/features/starmap/components/StarMapView'
import { regionMembers, withoutStar } from '@/features/starmap/components/RegionShell'
import { nextStarOf } from '@/features/starmap/constellation/regions'
import { LightingOverlay } from '@/features/starmap/lighting/LightingOverlay'
import { useLightingStage } from '@/features/starmap/lighting/useLightingStage'
import { FindStarBubble } from '@/features/starmap/findStar/FindStarBubble'
import { useFindStar } from '@/features/starmap/findStar/useFindStar'
import { chapterPath } from '@/features/chapter/useChapter'
import { LANDING, SUBJECT_MAP, SUBJECT_OTHER } from '@/features/solarSystem/landing/names'
import { usePassage, usePassageTo } from '@/motion'
import { CarouselLandingBubble } from '@/features/starmap/onboarding/CarouselLanding'
import { isNewcomer } from '@/features/starmap/onboarding/firstLanding'
import { FirstLandingBubble } from '@/features/starmap/onboarding/FirstLandingBubble'
import { findOwnExamples } from '@/features/starmap/onboarding/findOwnStar'
import { useFirstRunGate, type FirstRunReturn } from '@/features/starmap/onboarding/firstRunGate'
import { useFirstLanding } from '@/features/starmap/onboarding/useFirstLanding'
import { useFirstReveal } from '@/features/starmap/onboarding/useFirstReveal'
import { ContextTipBubble, useContextTip } from '@/features/starmap/onboarding/ContextTips'
import { starRelations } from '@/features/starmap/components/StarCard'
import { resetTips } from '@/features/starmap/onboarding/shownOnce'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { starBox } from '@/features/starmap/components/MurmiBubble'
import { useInterfaceTier } from '@/features/interfaceTier/interfaceTier'
import { JuniorNoSky } from '@/features/solarSystem/JuniorHome'
import { subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { JuniorMap } from '@/features/starmap/junior/JuniorMap'
import { cameFromJuniorPath, wantsWholeSky, withWholeSky } from '@/features/starmap/junior/wholeSky'
import { ReviewReminderBubble, ReviewReminderCorner } from '@/features/starmap/reviewReminder/ReviewReminderMurmi'
import { useReviewReminder } from '@/features/starmap/reviewReminder/useReviewReminder'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, foveationFrom, useStarMap } from '@/features/starmap/useStarMap'
import { clusterPath, pathForTarget, resolveTarget, type CarouselWish, type LayerTarget } from '@/features/starmap/view/layers'
import { jumpRoute, type JumpTarget } from '@/features/starmap/search/searchIndex'
import { clusterFocus } from '@/features/starmap/route/clusterFocus'
import { StartHere, useStartHere } from '@/features/starmap/onboarding/StartHere'
import { markLoginFirstScreenReady } from '@/lib/loginTiming'
import { subjectOfNebula } from '@/features/starmap/model/starMap'
import { defaultSubject, useStarMapSource } from '@/features/starmap/starMapSource'
import { isSupportedLanguage } from '@/i18n/languages'
import { useAskStore } from '@/store/askStore'
import { useAuthStore } from '@/store/authStore'
import { useGuideStore } from '@/store/guideStore'
import { useStarMapStore } from '@/store/starMapStore'

/** Navigation state of a region opened from the whole view: the sky is the entry before it in the history. */
export type ClusterSceneState = { fromSky: true }

export function StarMapRoute({ relations = false, longNames = false }: { relations?: boolean; longNames?: boolean } = {}) {
  const { t, i18n } = useTranslation('starmap')
  // On the way back from a chapter, or landing here from the home: what the map plays on arrival waits until it is there.
  const landing = usePassageTo(1, LANDING)
  const arriving = usePassageTo(0) || landing
  const passage = usePassage()
  const params = useParams()
  const [search] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  // `?star=` belongs to the region address alone: closed or left, the card must not come back from a later address (#923).
  const kept = withoutStar(location.search)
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
  const reading = i18n.resolvedLanguage ?? i18n.language
  const clusterStar = search.get('star')
  // 卡 137：星座区的地址就是同一张星图对准这个区；旧星团 id 换到新区。
  const focus137 = useMemo(
    () => (clusterId !== undefined && map.stars.length > 0 ? clusterFocus(map, clusterId, clusterStar, isSupportedLanguage(reading) ? reading : 'en') : null),
    [map, clusterId, clusterStar, reading],
  )
  const asked = useMemo(
    () => (focus137?.kind === 'focus' ? focus137.target : clusterId !== undefined ? ({ layer: 'map' } as const) : resolveTarget(map, topicId, unitId)),
    [focus137, clusterId, map, topicId, unitId],
  )
  /** 第 2/3 级对准的星座区，交给画布飞过去。 */
  const focusRegionId = focus137?.kind === 'focus' ? focus137.regionId : null
  const routeTarget = asked
  // 画布只在对准星座区本身时飞到第 2 级；带 ?star= 时由选中的星带到第 3 级。
  const viewRegionId = focusRegionId !== null && asked.layer === 'nebula' ? focusRegionId : null
  // 公告只属于全景：第 2 级底部有星座导航，公告会压住它
  const [canvasLevel, setCanvasLevel] = useState<1 | 2 | 3>(1)
  // The first landing is the whole view's: a region's address is past it.
  const sceneUp = clusterId !== undefined
  // The primary tier's path of five in place of the subject's whole map; not where the address, or a
  // path to a star, asks for something on that map. While the tier is not known it is neither.
  const tier = useInterfaceTier()
  const wholeSky = wantsWholeSky(location.search)
  const pathAsked = asked.layer === 'map' && !sceneUp && topicId === undefined && !wholeSky
  // A point waiting for its lighting moment is drawn in progress until it, and its star's route
  // (or a tap on it) opens on its nebula (#140, #145).
  // A sky drawn from this browser's cache (#757) is only a picture: nothing below decides on it
  // (who is new, what waits to be celebrated, what is due) until the server's answer is here.
  const stage = useLightingStage(map, routeTarget, { hold: provisional })
  // The language (#627) and "About you" (#591) are asked on the home: a student still to answer them is
  // sent there (and back here after), and the landing waits while the profile is read.
  const firstRun = useFirstRunGate(student, ownerId)
  // A student who has not started anything lands on the recommended star of the galaxy they chose (on
  // the home, or here) with Murmi beside it, and after the first lighting sees the galaxy (plan A).
  // Not under a cluster's route scene either: the landing is the map's, and the map is not on screen.
  const chosenSubject = useMemo(() => [map.subject.subjectId], [map.subject.subjectId])
  // Murmi's guide (#787): where the student is in it, and whether everything else that would speak here waits for it.
  const [picked, setPicked] = useState<string | null>(null)
  // Back from a constellation to its card on the tree, which opens once the tree is there: as good as picked until then.
  const [picking, setPicking] = useState<string | null>(null)
  if (picked !== null && picking !== null) setPicking(null)
  const [seenRegion, setSeenRegion] = useState<string | null>(null)
  const regionId = focusRegionId ?? (routeTarget.layer === 'map' ? seenRegion : routeTarget.nebulaId)
  const place = useMemo<MapPlace>(
    () => ({ screen: !sceneUp && routeTarget.layer === 'map' && canvasLevel === 1 ? 'tree' : 'zone', picked: picked ?? picking, star: routeTarget.layer === 'star' ? routeTarget.unitId : null }),
    [sceneUp, routeTarget, canvasLevel, picked, picking],
  )
  // A lighting moment on the map: the guide, the contextual tips and the start-here line wait for it.
  const [lightingBusy, setLightingBusy] = useState(false)
  // Not in the primary tier: it is about the tree, and the path there has a Murmi of its own.
  const guidable = student && tier === 'full'
  const guide = useMapGuide({
    ownerId,
    student: guidable,
    newcomer: isNewcomer(map),
    loaded: status === 'success',
    ready: firstRun === 'clear' && status === 'success' && !provisional && !lightingBusy && !arriving,
    place,
  })
  const [guideRoom, setGuideRoom] = useState<GuideRoom | null>(null)
  // Its map part walked to the end, there is nothing left for the landing to say.
  const toldAll = guide.progress.done.includes('map')
  const first = useFirstLanding(map, stage.target, ownerId, { hold: tier !== 'full' || firstRun !== 'clear' || sceneUp || provisional || guide.on || toldAll, subjects: chosenSubject })
  const revealed = useFirstReveal(map, stage.target, stage.reveal)
  // In the primary tier the path takes over there: Murmi says what is next on it.
  const firstReveal = tier === 'simple' ? { ...revealed, target: null, star: null, next: null } : revealed
  // A star found from Ask with stars missing on the way: the path to it, and Murmi beside it (#489).
  const findStar = useFindStar(map)
  // A subject without constellations has no path to show.
  const hasPath = useMemo(() => subjectRegionProgress(map, map.subject.subjectId).some(({ total }) => total > 0), [map])
  const pathUp = tier === 'simple' && pathAsked && hasPath && !findStar.path
  // "Find my own star" (#586): Ask's docked composer offers what to say, from the landing's bubble by the carousel.
  const offerExamples = useAskStore((state) => state.offerExamples)
  // Reviews due: Murmi whistles in a corner, and a tap flies to the star with the most cards due (#593).
  const reminder = useReviewReminder(map, ownerId, student, { hold: provisional })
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
  const onFirstFrame = useCallback(() => {
    markLoginFirstScreenReady(landedAt.current)
    passage?.page(SUBJECT_MAP, document.body)
  }, [passage])
  // Before the paint: while it is still in the document.
  useLayoutEffect(() => () => passage?.leaving(SUBJECT_MAP, document.body), [passage])
  // Nothing of the map to come: a landing ends, and the page says so itself.
  const noMap = status === 'error' || (status !== 'pending' && map.subjects.length === 0)
  useEffect(() => {
    if (noMap) passage?.page(SUBJECT_OTHER, document.body)
  }, [noMap, passage])

  // A nebula or star lives under its own galaxy's route: one sky, so it may be another subject's.
  const onNavigate = useCallback(
    (next: LayerTarget) => {
      navigate({ pathname: pathForTarget(next.layer === 'map' ? map.subject.subjectId : subjectOfNebula(map, next.nebulaId), next), search: kept })
    },
    [navigate, map, kept],
  )
  // A star cluster chosen on the whole view (#747): its route scene, over the map; the sky stays the step back.
  const landingCluster = guide.on ? null : first.cluster
  const openLandingCluster = first.openCluster
  // `star`: opened on that star (the carousel's primary button), its card open.
  // A newcomer's "Start" there goes straight into that star's chapter instead, the landing over.
  const onOpenCluster = useCallback(
    (id: string, star?: string) => {
      const starting = star ? map.stars.find((s) => s.unitId === star) : undefined
      // In the design preview only the demo knowledge point has a chapter, as on the star's card.
      const intoChapter = starting !== undefined && isNewcomer(map) && !(demo && starting.chapter.lessonCount === 0)
      if (landingCluster) {
        // The recommended star's cluster opens on that star, its card open.
        if (openLandingCluster(id, star, intoChapter)) return
      }
      if (intoChapter) {
        navigate(chapterPath(starting.unitId))
        return
      }
      const state: ClusterSceneState = { fromSky: true }
      const query = new URLSearchParams(kept)
      if (star) query.set('star', star)
      navigate({ pathname: clusterPath(subjectOfNebula(map, id), id), search: star ? `?${query}` : kept }, { state })
    },
    [navigate, map, demo, kept, landingCluster, openLandingCluster],
  )
  // Back from a scene, focus goes back to the cluster it opened, when nothing else has it.
  const openedCluster = useRef<string | null>(null)
  const openRegion = clusterId ?? (routeTarget.layer === 'map' ? null : routeTarget.nebulaId)
  useEffect(() => {
    if (openRegion) {
      openedCluster.current = openRegion
      return
    }
    const opened = openedCluster.current
    openedCluster.current = null
    if (!opened) return
    const id = CSS.escape(opened)
    const link = document.querySelector<HTMLElement>(`[data-tree-node="${id}"]:not([data-motion-copy] *)`) ?? document.querySelector<HTMLElement>(`[data-nebula-link="${id}"]`)
    const active = document.activeElement
    // 卡 137：回到全景时焦点可能落在舞台上（点掉的链接已不在了），一样交还给那个星座。
    if (link && (active === null || active === document.body || active.matches('[data-starmap-stage]'))) link.focus({ preventScroll: true })
  }, [openRegion])

  // Panned to another galaxy: the route (and with it the header and the switcher) follows, in place.
  const onCentreGalaxy = useCallback(
    (id: string) => {
      if (id !== map.subject.subjectId) navigate({ pathname: pathForTarget(id, { layer: 'map' }), search: kept }, { replace: true })
    },
    [navigate, map.subject.subjectId, kept],
  )

  // Neither a skeleton nor an error is the first screen a student signing in waits for: the clock runs on.
  // One Murmi bubble on the map at a time: the reminder gives way to the first landing and to finding a star.
  // None at all under the guide, which is the one bubble then.
  const landingUp = !guide.on && Boolean(first.cluster && !findStar.path)
  const revealUp = !guide.on && Boolean(firstReveal.star && firstReveal.next)
  const revealTarget = guide.on ? null : firstReveal.target
  const firstLandingUp = landingUp || revealUp
  const findStarUp = !guide.on && Boolean(findStar.star && findStar.first && !revealTarget)
  const reminderBubble = !guide.on && !firstLandingUp && !findStarUp ? reminder.star : null
  // Not with a star chosen either: its card or sheet has that side of the map.
  const reminderCorner = !firstLandingUp && !findStarUp && !reminder.star && routeTarget.layer !== 'star' ? reminder.mood : null
  // 卡 137：一个学科一颗都没开始时，首次进全景提示从哪个星座的哪颗星开始；首次落地与 Murmi 在时让路。
  // 卡 138 A：跳到一个星座区（搜索、星座列表）。只给区：回到那一科的第 1 级，转盘转到它；带星：拉近到那座并选中那颗星。
  // 卡 139：从首页行星进来时带着推荐起点那座星座，转盘先停在它。
  const [turnTo, setTurnTo] = useState<{ regionId: string; at: number } | null>(() => {
    const wish = (location.state as Partial<CarouselWish> | null)?.carouselTo
    return typeof wish === 'string' ? { regionId: wish, at: 0 } : null
  })
  // From one subject's constellation tree to what it is tied to in another (#868), or from the search: that subject's tree, with it picked if it is one.
  const [treePick, setTreePick] = useState<{ id: string | null; at: number } | null>(null)
  const onJump = useCallback(
    (jump: JumpTarget) => {
      const { regionId } = jump
      const subject = map.subjects.some((s) => s.subjectId === jump.subjectId) ? jump.subjectId : subjectOfNebula(map, regionId)
      if (jump.unitId) {
        const { to, state } = jumpRoute(map, jump, kept)
        navigate(to, { state })
        return
      }
      if (clusterId !== undefined || topicId !== undefined || subject !== map.subject.subjectId) {
        navigate({ pathname: pathForTarget(subject, { layer: 'map' }), search: kept })
      }
      setTurnTo({ regionId, at: Date.now() })
      if (tier === 'full' || wholeSky) setTreePick({ id: regionId, at: Date.now() })
    },
    [map, navigate, kept, clusterId, topicId, tier, wholeSky],
  )
  const onTreePicked = useCallback(() => setTreePick(null), [])
  const onTreeAcross = useCallback(
    (subject: string, id?: string) => {
      setTreePick(id ? { id, at: Date.now() } : null)
      navigate({ pathname: pathForTarget(subject, { layer: 'map' }), search: kept })
    },
    [navigate, kept],
  )
  const startHere = useStartHere(map, ownerId, {
    blocked: guide.on || pathUp || provisional || sceneUp || routeTarget.layer !== 'map' || firstLandingUp || findStarUp || Boolean(reminderBubble) || lightingBusy || Boolean(revealTarget),
  })
  // The first star lit, back on the whole view: the carousel turns to the next star's constellation, Murmi beside that star.
  const revealRegion = canvasLevel === 1 && revealUp && firstReveal.star ? firstReveal.star.nebulaId : null
  useEffect(() => {
    if (revealRegion) setTurnTo({ regionId: revealRegion, at: Date.now() })
  }, [revealRegion])
  // The landing's constellation: ringed on the canvas, and the carousel turned to it, its card's "Start" the way in.
  // Once the landing has stood there, the carousel stays when it goes ("Look around first" moves nothing).
  const landingRegion = landingUp && first.cluster ? first.cluster.clusterId : null
  const [landedRegion, setLandedRegion] = useState<string | null>(null)
  if (landingRegion && landingRegion !== landedRegion) setLandedRegion(landingRegion)
  // The landing wins over the constellation the home's planet asked for (card 139): Murmi stands on its card.
  useEffect(() => {
    if (landingRegion) setTurnTo({ regionId: landingRegion, at: Date.now() })
  }, [landingRegion])
  // Contextual tips, once per account each, the first time the student gets there (`ContextTips.tsx`):
  // after every first-run screen, Murmi bubble, lighting moment and the start-here line; one at a time.
  const prerequisitesTip = useContextTip('prerequisitesTip', ownerId)
  const reviewTip = useContextTip('reviewTip', ownerId)
  const tipsHeld =
    guide.on || !student || pathUp || provisional || firstLandingUp || findStarUp || Boolean(reminderBubble) || lightingBusy || Boolean(revealTarget) || Boolean(startHere.pick)
  // The level the map shows: a star chosen is level 3, a region asked for at least level 2 while the camera flies there.
  const viewLevel = routeTarget.layer === 'star' ? 3 : routeTarget.layer === 'nebula' ? Math.max(2, canvasLevel) : canvasLevel
  const tipStar = routeTarget.layer === 'star' ? map.stars.find((star) => star.unitId === routeTarget.unitId) : undefined
  const contextTip = tipsHeld
    ? null
    : reviewTip.pending && viewLevel === 1 && reminderCorner === 'calling' && reminder.mostDue
      ? 'reviewTip'
      : prerequisitesTip.pending && tipStar && starRelations(map, tipStar).before.length > 0
        ? 'prerequisitesTip'
        : null
  const openReview = reminder.open
  const reviewTipDone = reviewTip.done
  // A tap on the chip the review tip points at: it has been read.
  const onOpenReview = useCallback(() => {
    if (contextTip === 'reviewTip') reviewTipDone()
    openReview()
  }, [contextTip, reviewTipDone, openReview])
  // The guide's own ways about the map: the star it lights the way to, and back to what was open.
  const nextStar = useMemo(() => {
    if (regionId === null) return null
    const members = regionMembers(map, regionId)
    return (nextStarOf(members) ?? members[0])?.unitId ?? null
  }, [map, regionId])
  const located = useRef<Locate | null>(null)
  const [lastPlace, setLastPlace] = useState<LayerTarget | null>(null)
  if (routeTarget.layer !== 'map' && routeTarget !== lastPlace) setLastPlace(routeTarget)
  const guideDo = useGuideStore((state) => state.dispatch)
  // The map's part begins at the tree: asked for from inside a constellation, once the student is back there.
  const [starting, setStarting] = useState(false)
  useEffect(() => {
    if (!starting || place.screen !== 'tree') return
    setStarting(false)
    guideDo({ type: 'start', stage: 'map' })
  }, [starting, place.screen, guideDo])
  const startGuide = (id: GuideStageId) => {
    if (id !== 'map') return guideDo({ type: 'start', stage: id })
    if (place.screen !== 'tree') onNavigate({ layer: 'map' })
    setStarting(true)
  }
  // The path and the map are one page to the router: between them the pressed link is gone, and the focus is
  // looked after here -- on the way back from where it went, or on the way there again.
  const wasPath = useRef(pathUp)
  useEffect(() => {
    if (wasPath.current === pathUp) return
    wasPath.current = pathUp
    // The next frame: the path places its way to the whole map once it knows its size.
    const handle = requestAnimationFrame(() => {
      const active = document.activeElement
      if (active !== null && active !== document.body) return
      document.querySelector<HTMLElement>(pathUp ? '[data-junior-whole]' : '[data-junior-back], [data-starmap-map-link]')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(handle)
  }, [pathUp])

  if (status === 'pending') return <StarMapLoading />
  if (status === 'error') return tier === 'simple' ? <JuniorNoSky /> : <StarMapError onRetry={retry} />
  if (map.subjects.length === 0) return tier === 'simple' ? <JuniorNoSky /> : <EmptyStarMap onShown={onFirstFrame} />
  if (focus137?.kind === 'redirect') return <Navigate to={focus137.to} replace state={location.state} />
  if (firstRun === 'ask' && location.pathname !== '/') {
    const back: FirstRunReturn = { firstRunFrom: `${location.pathname}${location.search}` }
    return <Navigate to="/" replace state={back} />
  }

  if (tier === 'reading' && pathAsked) return <StarMapLoading />
  const pathBack =
    tier === 'simple' && wholeSky && hasPath
      ? {
          to: { pathname: pathForTarget(map.subject.subjectId, { layer: 'map' }), search: withWholeSky(location.search, false) },
          // Opened from the path: that is the entry before this one, so going there leaves no loop in the history.
          onClick: (event: MouseEvent) => {
            if (!cameFromJuniorPath(location.state) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            navigate(-1)
          },
        }
      : undefined

  const sky = pathUp ? (
    <JuniorMap
      map={map}
      shown={stage.map}
      waitingRegionId={stage.waitingNebulaId}
      ownerId={ownerId}
      review={reminder.mood === 'calling' && reminder.summary ? { summary: reminder.summary, onOpen: reminder.mostDue ? reminder.open : undefined } : null}
      onReveal={stage.reveal}
      onShown={onFirstFrame}
    />
  ) : (
    <StarMapView demo={demo} map={stage.map} target={revealTarget ?? findStar.target ?? (reminderBubble ? reminder.target : null) ?? stage.target} path={findStar.path} marked={reminderBubble?.unitId ?? null} markCluster={landingRegion} treeAside={revealRegion !== null} onNavigate={onNavigate} land={stage.land} onFirstFrame={onFirstFrame} onCentreGalaxy={onCentreGalaxy} onOpenCluster={onOpenCluster} foveate={search.has('foveation') ? foveationFrom(search) : false}
      focusRegionId={viewRegionId} onZoomLevelChange={setCanvasLevel} onRegionFocus={setSeenRegion} aimRegionId={landingRegion ?? landedRegion ?? startHere.pick?.region.regionId ?? null} onJump={onJump} turnTo={turnTo}
      // Not while a moment is on: the flare stays with its star, the next one's turn comes after it.
      waitingRegionId={lightingBusy ? null : stage.waitingNebulaId}
      treePick={treePick} onTreePicked={onTreePicked} onTreeAcross={onTreeAcross}
      onTreePickChange={setPicked}
      guided={guide.on ? { tree: guide.onTree, room: guideRoom } : null}
      guideMenu={
        guidable
          ? (close) => (
              <GuideMenu
                progress={guide.progress}
                onStart={(id) => {
                  close()
                  startGuide(id)
                }}
                onContinue={() => {
                  close()
                  guideDo({ type: 'continue' })
                }}
              />
            )
          : undefined
      }
      onReplayTips={() => resetTips(ownerId)} pathBack={pathBack}
      // What is due sits in the map's status strip (card 136), not in a corner of its own.
      status={() =>
        reminderCorner && reminder.summary ? (
          <ReviewReminderCorner key={reminderCorner} mood={reminderCorner} summary={reminder.summary} ownerId={ownerId} onOpen={reminder.mostDue ? onOpenReview : undefined} compact />
        ) : null
      }
      overlay={(locate, watch, ignite, treeUp) => (
        <>
          {!arriving && <LightingOverlay map={map} locate={locate} watch={watch} ignite={ignite} onReveal={firstReveal.onReveal} onBusy={setLightingBusy} shortNames={treeUp} raised={treeUp} />}
          <KeepLocate locate={locate} into={located} />
          {landingUp && first.cluster && (
            <CarouselLandingBubble
              key={first.cluster.clusterId}
              clusterId={first.cluster.clusterId}
              onFindOwn={() => offerExamples(ownerId, findOwnExamples(t, map.subject.subjectId))}
              watch={watch}
              onDismiss={first.dismiss}
            />
          )}
          {revealUp && firstReveal.star && firstReveal.next && (
            <FirstLandingBubble key={firstReveal.star.unitId} star={firstReveal.star} next={firstReveal.next} avoid={firstReveal.lit ? [firstReveal.lit] : undefined} locate={locate} watch={watch} onDismiss={firstReveal.dismiss} />
          )}
          {findStarUp && findStar.star && findStar.first && (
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
          {startHere.pick && <StartHere key={startHere.pick.region.regionId} pick={startHere.pick} subjectId={map.subject.subjectId} onDismiss={startHere.dismiss} />}
          {reminderBubble && (
            <ReviewReminderBubble key={reminderBubble.unitId} star={reminderBubble} map={map} locate={locate} watch={watch} onDismiss={reminder.close} onWave={reminder.wave} />
          )}
          {contextTip === 'prerequisitesTip' && tipStar && (
            <ContextTipBubble
              key={tipStar.unitId}
              tip="prerequisitesTip"
              // The card's columns; on a phone, once its sheet is pulled up and they are in sight.
              anchor='[data-star-card] [data-star-relations], [data-star-sheet="expanded"] [data-star-relations]'
              around={['[data-star-card]', '[data-star-sheet]']}
              sides={['left', 'above']}
              reveal
              // Never over the chosen star; on a phone, inside the sheet above its columns.
              avoid={() => {
                const spot = locate(tipStar.unitId)
                if (!spot) return null
                // The glyph and its name, plus the chosen ring drawn around it.
                const box = starBox(spot)
                const ring = Math.max(spot.size, 32)
                return { x0: box.x0 - ring, y0: box.y0 - ring, x1: box.x1 + ring, y1: box.y1 + ring }
              }}
              inline="[data-star-sheet] [data-star-tip-slot]"
              // Names only the column the card shows (#987): it has no "unlocks next" column, and the way on is not locked (ADR 0004).
              say={() => t('contextTips.prerequisites', { first: t('star.prerequisites') })}
              watch={watch}
              onDismiss={prerequisitesTip.done}
            />
          )}
          {contextTip === 'reviewTip' && (
            <ContextTipBubble
              tip="reviewTip"
              anchor="[data-review-reminder-open]"
              // On a phone the chip is in the top rows: the tip stands under all of them.
              around={['[data-starmap-phone-top]', '[data-review-reminder]']}
              sides={['below', 'left']}
              // On a phone the only room under the top rows is over the carousel's turn buttons:
              // they step aside while the tip is up (a swipe and the dots still turn it).
              clears="[data-carousel-step]"
              say={() => t('contextTips.review')}
              watch={watch}
              onDismiss={reviewTip.done}
            />
          )}
        </>
      )} />
  )

  return (
    <div data-starmap-route className="relative flex h-full min-h-0 w-full flex-1 flex-col">
      <div className="flex h-full min-h-0 w-full flex-1 flex-col">
        {sky}
      </div>
      {/* Beside the map, not in it: a tap in the bubble is not a tap on the sky. */}
      <MapGuide
        guide={guide}
        place={place}
        hidden={lightingBusy || arriving}
        subjectName={map.subject.name}
        nextStar={nextStar}
        stars={regionId === null ? [] : regionMembers(map, regionId).map((star) => star.unitId)}
        starBox={(unitId) => {
          const spot = located.current?.(unitId)
          const origin = document.querySelector('[data-starmap-stage]')?.getBoundingClientRect()
          if (!spot || !origin) return null
          // In a constellation a star's name is over, under or to the right of it.
          const half = spot.size / 2 + 4
          return { left: origin.left + spot.x - 40, top: origin.top + spot.y - half, width: 160, height: 2 * half }
        }}
        onRoom={setGuideRoom}
        onChooseStar={(unitId) => {
          const star = map.stars.find((s) => s.unitId === unitId)
          if (star) onNavigate({ layer: 'star', nebulaId: star.nebulaId, unitId })
        }}
        onCloseStar={() => {
          if (regionId !== null) onNavigate({ layer: 'nebula', nebulaId: regionId })
        }}
        onUnpick={() => {
          setPicking(null)
          setTreePick({ id: null, at: Date.now() })
        }}
        onPickOnTree={() => {
          setPicking(regionId)
          setTreePick({ id: regionId, at: Date.now() })
        }}
        onLastConstellation={() => {
          if (lastPlace) onNavigate(lastPlace)
        }}
      />
    </div>
  )
}

type Locate = (id: string) => StarOnScreen | null

/** Where the map draws a star, for the guide's bubble, which stands outside the map. */
function KeepLocate({ locate, into }: { locate: Locate; into: RefObject<Locate | null> }) {
  useEffect(() => {
    into.current = locate
    return () => {
      into.current = null
    }
  }, [locate, into])
  return null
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
