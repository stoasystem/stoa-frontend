/*
 * The first landing on the map (`firstLanding.ts`): decided once, on
 * arrival -- the first render that has the sky, as the lighting stage decides
 * its own (#330 M8).
 *
 * Every sky is laid out as constellation regions (卡 136/137; star clusters
 * before, #747, #769), so the landing is not a flight into a nebula: the
 * camera stays on the whole view of the chosen subject's galaxy (the route
 * follows to that galaxy if it is not the one in focus), and Murmi stands
 * beside the region holding the recommended star (`cluster`). That one bubble
 * says where to begin and takes the place of the regions' hint for a
 * newcomer. The student opens the region themselves (`openCluster`, also the
 * carousel's primary button): the recommended one opens its scene on that
 * star (`clusterPath`), its card open and Murmi there (`useSceneLanding`);
 * another opens as any region does. Either way the landing is over: the sky
 * under the scene is marked as landed (`SceneLandingState`), so back from the
 * scene is the whole view and the landing is not decided again. Moving on (a
 * region, a star, another galaxy) ends it too.
 *
 * A student who takes more than one subject is asked first (plan B): the
 * map stays on the galaxy until they answer, then Murmi goes to the answer's
 * recommended star.
 *
 * A student whose profile ticks subjects (`primarySubjects`, saved by "About
 * you", #591) is not asked: the landing goes to the first of them that has
 * somewhere to start, else the first such subject they take. The map's
 * galaxy ids are the ones the profile is written with, so nothing is mapped.
 *
 * "About you" comes before all of it (`hold`): the landing is decided only
 * once it is answered (and the sky read again) or put off, so it lands on the
 * star the backend recommends for the year group just saved.
 *
 * The answer and "Look around first" are remembered for this tab only
 * (sessionStorage, one key per account): a reload or a way back to the map in
 * this tab does not ask again. A new tab does; the answer only steers the
 * landing, and nothing about it is sent anywhere.
 */
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { firstLandingFor, isNewcomer, startableSubjects } from '@/features/starmap/onboarding/firstLanding'
import { subjectOfNebula, type Galaxy, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { isClusterSky } from '@/features/starmap/onboarding/ClusterHint'
import { clusterPath, pathForTarget, type LayerTarget } from '@/features/starmap/view/layers'

const DISMISSED_KEY = 'stoa.starmap.firstLanding.dismissed'
const ANSWER_KEY = 'stoa.starmap.firstLanding.subject'
/** "Not sure": the galaxy in focus. */
const UNSURE = ''

/** Router state of the sky once a newcomer's landing there is over (#747, #769): a cluster was opened from it. */
export type SceneLandingState = { firstLandingSeen: string }
/** Router state of that scene: opened from the sky (`ClusterSceneState`), as a newcomer's landing on this star. */
export type SceneLandingSceneState = { fromSky: true; firstLanding: string }

function sceneLandedIn(state: unknown): boolean {
  return typeof state === 'object' && state !== null && typeof (state as Partial<SceneLandingState>).firstLandingSeen === 'string'
}

/** The star a newcomer's landing opened a cluster's scene on, from the scene's router state. */
export function sceneLandingStar(state: unknown): string | null {
  const star = typeof state === 'object' && state !== null ? (state as Partial<SceneLandingSceneState>).firstLanding : undefined
  return typeof star === 'string' ? star : null
}

function readTab(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeTab(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Storage refused: the question or Murmi simply comes back next time.
  }
}

export type FirstLanding = {
  /** The cluster Murmi stands beside, holding the recommended star, while the landing lasts (#769). */
  cluster: { clusterId: string; star: Star } | null
  /**
   * A cluster tapped on the whole view, or opened on `onStar` (the carousel's button): true when the
   * landing opened it (on its star), false to open it as usual. Either way the landing is over.
   */
  openCluster: (clusterId: string, onStar?: string) => boolean
  /** "Look around first", or Escape: Murmi goes, the camera stays. */
  dismiss: () => void
  /** Plan B: the subjects to choose between, while the question is open. */
  asking: Galaxy[] | null
  /** The answer: a subject, or null for "Not sure". */
  choose: (subjectId: string | null) => void
}

export type FirstLandingOptions = {
  /** Not yet: "About you" is still up, or its answer still on its way (`useAboutYou`). */
  hold?: boolean
  /** The subjects the student's profile ticks, in its order; null when it ticks none or could not be read. */
  subjects?: readonly string[] | null
}

export function useFirstLanding(map: StarMap, target: LayerTarget, ownerId: string, { hold = false, subjects = null }: FirstLandingOptions = {}): FirstLanding {
  const navigate = useNavigate()
  const location = useLocation()
  const { search } = location
  const dismissedKey = `${DISMISSED_KEY}.${ownerId}`
  const answerKey = `${ANSWER_KEY}.${ownerId}`

  type Arrival = { landing: LayerTarget | null; asking: boolean }
  const nothing: Arrival = { landing: null, asking: false }
  const arriving = (): Arrival => {
    if (readTab(dismissedKey) === '1' || sceneLandedIn(location.state)) return nothing
    if (target.layer !== 'map' || !isNewcomer(map)) return nothing
    const answer = readTab(answerKey)
    const startable = startableSubjects(map)
    if (answer === null && startable.length > 1) {
      // The profile says what school is on: no need to ask.
      const taken = subjects?.length ? (subjects.find((id) => startable.some((galaxy) => galaxy.subjectId === id)) ?? startable[0].subjectId) : null
      if (taken === null) return { landing: null, asking: true }
      return { landing: firstLandingFor(map, target, taken), asking: false }
    }
    return { landing: firstLandingFor(map, target, answer || undefined), asking: false }
  }
  const [arrived, setArrived] = useState(() => !hold && map.stars.length > 0)
  const [first] = useState(() => (hold ? nothing : arriving()))
  const [landing, setLanding] = useState<LayerTarget | null>(first.landing)
  const [asking, setAsking] = useState(first.asking)
  /**
   * The route has reached the landing star's galaxy. From then on another
   * galaxy is the student panning on, and ends the landing; before, it is the
   * route still to be put right.
   */
  const [followed, setFollowed] = useState(false)
  if (!arrived && !hold && map.stars.length > 0) {
    const now = arriving()
    setArrived(true)
    setLanding(now.landing)
    setAsking(now.asking)
  }

  // The camera stays on the whole view, of the landing star's galaxy.
  const clusters = isClusterSky(map)
  const landingStarId = clusters && landing?.layer === 'nebula' ? landing.whole?.star : undefined
  const clusterStar = landingStarId ? (map.stars.find((candidate) => candidate.unitId === landingStarId) ?? null) : null
  const clusterSubject = clusterStar ? subjectOfNebula(map, clusterStar.nebulaId) : null
  useEffect(() => {
    if (!clusters || !landing) return
    if (!clusterStar || target.layer !== 'map') {
      // No star to stand by, or the student moved on (a nebula, a star): the landing is over.
      setLanding(null)
      return
    }
    if (clusterSubject === map.subject.subjectId) {
      if (!followed) setFollowed(true)
      return
    }
    // Panned or switched to another galaxy once there: the student moved on.
    if (followed) {
      setLanding(null)
      return
    }
    // Another galaxy's star (plan B's answer, the profile's subject): the route follows to that galaxy, in place.
    if (clusterSubject !== null) void navigate({ pathname: pathForTarget(clusterSubject, { layer: 'map' }), search }, { replace: true })
  }, [clusters, landing, clusterStar, clusterSubject, target, map, navigate, search, followed])

  /**
   * A cluster tapped on the whole view while the landing is up: the landing
   * is over, and the sky under the scene marked as landed. The recommended
   * star's cluster opens on that star, its card open (true); another is left
   * to open as any cluster does (false). The carousel's primary button opens
   * the cluster on the star it names (`onStar`), which may be another of the
   * cluster's stars: the scene opens there, and Murmi stands beside that one.
   */
  const openCluster = useCallback(
    (clusterId: string, onStar?: string): boolean => {
      if (!clusterStar) return false
      setLanding(null)
      const sky: SceneLandingState = { firstLandingSeen: clusterStar.unitId }
      // The galaxy's own route (from `/` too), so back from the scene names the subject, as the switcher does.
      void navigate({ pathname: pathForTarget(map.subject.subjectId, { layer: 'map' }), search }, { replace: true, state: sky })
      if (clusterId !== clusterStar.nebulaId) return false
      const unitId = onStar ?? clusterStar.unitId
      const scene: SceneLandingSceneState = { fromSky: true, firstLanding: unitId }
      const query = new URLSearchParams(search)
      query.set('star', unitId)
      void navigate({ pathname: clusterPath(subjectOfNebula(map, clusterStar.nebulaId), clusterStar.nebulaId), search: `?${query}` }, { state: scene })
      return true
    },
    [clusterStar, map, navigate, search],
  )

  const dismiss = useCallback(() => {
    writeTab(dismissedKey, '1')
    // The camera never left the whole view: nothing is left of the landing.
    setLanding(null)
  }, [dismissedKey])

  const choose = useCallback(
    (subjectId: string | null) => {
      writeTab(answerKey, subjectId ?? UNSURE)
      setAsking(false)
      setLanding(firstLandingFor(map, { layer: 'map' }, subjectId ?? undefined))
    },
    [answerKey, map],
  )

  const open = asking && target.layer === 'map' && isNewcomer(map)
  // Murmi by the cluster once the route is on the landing star's galaxy.
  const cluster = clusterStar && target.layer === 'map' && clusterSubject === map.subject.subjectId ? { clusterId: clusterStar.nebulaId, star: clusterStar } : null
  return { cluster, openCluster, dismiss, asking: open ? startableSubjects(map) : null, choose }
}
