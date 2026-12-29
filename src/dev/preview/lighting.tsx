/*
 * The design preview's side of the lighting moment (#51) and of the star
 * map's data (#131): the two seams the app leaves open, filled from the demo
 * backend (`demoSource.ts`) and the demo sky (`src/dev/demo/sky`).
 *
 *   - `demoLightingSource`: stoa-backend#71's unacknowledged lit points and
 *     their acknowledgement, kept by the demo backend (so a reload of the tab
 *     does not replay the celebration); known at once (`known`, #140), so
 *     the point is drawn in progress until the flare's brightest moment and
 *     its star's route opens on its nebula seen whole.
 *   - the star map's data: by default none of its own -- the app's
 *     production source (`readModelSource.tsx`) reads the demo backend's
 *     `GET /practice/knowledge-map` (`demoKnowledgeMap`), whose mathematics,
 *     physics, German and English are the real knowledge base gathered into
 *     star clusters (#747, `withKnowledgeBase`). The demo sky behind it is passed through
 *     `demoStarMapOverride`, so the star map follows the lessons completed on the
 *     page. The demo knowledge point's state is #116's
 *     `demoKnowledgePointState(completed)`; once it is lit, "Refraction" in
 *     physics, whose only unlit prerequisite it was, becomes ready to start,
 *     and the subject's recommendation moves on by the backend's rule (#9
 *     point 8: first in progress, else first ready, in order). It also
 *     carries the demo sky's prerequisites (#121), across subjects too, as
 *     the read model will: the connection lines are drawn from them. The
 *     application's own source has no sky at all (#131); only this preview,
 *     like the bench's `&relations=fixture`, puts the prerequisites in.
 *
 * `PreviewLighting` provides the lighting source around the app. Only with
 * `longNames` (the preview's `&longNames=1`: the nebulae get long names) or
 * `newcomer` (`&newcomer=1`, the `map-newcomer` surface: the sky of a student
 * who has not started anything, `src/dev/demo/sky/newcomer.ts`, which follows
 * the demo knowledge point's lessons completed on the page) does it put a
 * star map source of its own in front of the app's: the demo sky as it was
 * before star clusters -- for `newcomer` gathered into star clusters as
 * production lays every sky out (`layoutConstellationSky`), so the first landing
 * opens a cluster's route scene as it does for a real newcomer (#747).
 */
import type { TFunction } from 'i18next'
import { useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DEMO_BRIDGE_STAR, DEMO_KNOWLEDGE_POINT, demoKnowledgePointState, demoPracticeSets, demoSkillsAfter, demoSky, localize } from '@/dev/demo/data'
import {
  acknowledgeLit,
  completedLessons,
  demoGradeNow,
  demoLanguage,
  demoReviewState,
  demoServerVersion,
  newcomerOnKnowledgeBase,
  onDemoServerChange,
  unacknowledgedLit,
} from '@/dev/preview/demoSource'
import { withKnowledgeBase } from '@/dev/demo/clusters/demoClusterMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { allRegions } from '@/features/starmap/constellation/regions'
import type { SupportedLanguage } from '@/i18n/languages'
import { readDemoStarMap } from '@/dev/demo/sky/source'
import { LightingEventSourceContext, type LightingEventSource, type LitEvent } from '@/features/starmap/lighting/lightingEvents'
import { orderedStars, subjectOfNebula, type Nebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { islandsLit, islandsShown, onIslandLit } from '@/dev/demo/islandLessons'
import { StarMapSourceContext, type FixtureSize, type StarMapSource } from '@/features/starmap/starMapSource'
import type { KnowledgeMapNeighbour, KnowledgeMapNeighbourhood, KnowledgeMapResponse } from '@/types/practice'

const UNLOCK_KNOWN: { events: LitEvent[] } = { events: [] }

const eventsNow = (): LitEvent[] => [...unacknowledgedLit(), ...unlockEvents(), ...islandsLit()]

export const demoLightingSource: LightingEventSource = {
  unacknowledged: async () => eventsNow(),
  acknowledge: async (unitIds) => {
    if (unitIds.includes(UNLOCK_PREVIEW_STAR) && !unlockShown) {
      unlockShown = true
      for (const listener of unlockListeners) listener()
    }
    islandsShown(unitIds)
    acknowledgeLit(unitIds)
  },
  subscribe: (onChange) => {
    unlockListeners.add(onChange)
    const stop = onDemoServerChange(onChange)
    const stopIslands = onIslandLit(onChange)
    return () => {
      unlockListeners.delete(onChange)
      stop()
      stopIslands()
    }
  },
  // The demo backend's state is at hand: the map draws the point in progress from its first frame (#140).
  // The same array while nothing changed: `useLightingStage` reads it as a store snapshot.
  known: () => {
    const events = eventsNow()
    const same = events.length === UNLOCK_KNOWN.events.length && events.every((event, i) => event.unitId === UNLOCK_KNOWN.events[i].unitId && event.litAt === UNLOCK_KNOWN.events[i].litAt)
    if (!same) UNLOCK_KNOWN.events = events
    return UNLOCK_KNOWN.events
  },
}

/** `map` as the demo backend would send it after the lessons completed so far. */
export function demoStarMapOverride(map: StarMap, size: FixtureSize, completed: readonly string[] = completedLessons()): StarMap {
  const kp = DEMO_KNOWLEDGE_POINT
  const sky = demoSky(size)
  const fixtureState = sky.stars.find((star) => star.unitId === kp.unitId)?.state
  const state = demoKnowledgePointState(completed)
  const isLit = (unitId: string) => (unitId === kp.unitId ? state === 'lit' : sky.stars.find((star) => star.unitId === unitId)?.state === 'lit')
  const hasPoint = map.stars.some((star) => star.unitId === kp.unitId)
  const hasBridge = map.stars.some((star) => star.unitId === DEMO_BRIDGE_STAR)
  // The same array every time, so a new state keeps the engine's sky (it compares by identity).
  const prerequisites = map.prerequisites.length > 0 || map.stars.length === 0 ? map.prerequisites : sky.prerequisites
  if (!hasPoint && !hasBridge) return { ...map, prerequisites }

  const remaining = kp.lessons.filter((lesson) => !completed.includes(lesson.lessonId))
  const nameOf = (unitId: string) => map.stars.find((star) => star.unitId === unitId)?.name ?? unitId
  // The core first, then the extension practice sets (#501), as the backend's `nextLesson` does.
  const next = demoPracticeSets().find((lesson) => !completed.includes(lesson.lessonId))
  const bridgeOpens = sky.prerequisites.filter((edge) => edge.to === DEMO_BRIDGE_STAR).every((edge) => isLit(edge.from))

  let stars: Star[] = map.stars.map((star) => {
    if (star.unitId === kp.unitId) {
      return {
        ...star,
        state,
        progress: (kp.lessons.length - remaining.length) / kp.lessons.length,
        unmetExercises: remaining.reduce((sum, lesson) => sum + lesson.exercises, 0),
        // Each small star lights from its own practice sets (#501): the extension one on its own.
        skills: demoSkillsAfter(star.skills, completed, sky.extensionPrerequisite, nameOf),
        chapter: {
          lessonCount: kp.lessons.length,
          lessonsDone: kp.lessons.length - remaining.length,
          nextLesson: next ? { lessonId: next.lessonId, title: localize(next.title, demoLanguage()) } : null,
        },
      }
    }
    // Refraction stops waiting once the point it builds on is lit.
    if (star.unitId === DEMO_BRIDGE_STAR && bridgeOpens) return { ...star, unlitPrerequisiteIds: [] }
    return star
  })

  // A lit point is no longer what to learn next. The next pick is its own galaxy's: at most one
  // per subject (#9 point 8), so another galaxy's recommendation is never touched.
  if (hasPoint && state === 'lit' && stars.some((star) => star.unitId === kp.unitId && star.recommendation)) {
    const ordered = orderedStars({ ...map, stars }).filter((star) => subjectOfNebula(map, star.nebulaId) === kp.subjectId)
    const pick = ordered.find((star) => star.state === 'in_progress' && star.unitId !== kp.unitId) ?? ordered.find((star) => star.state === 'ready' && star.unlitPrerequisiteIds.length === 0)
    // Why, as the backend says it (#485): the star in progress, else the one after the point just lit.
    const recommendation: Star['recommendation'] =
      pick?.state === 'in_progress'
        ? { source: 'system', reason: 'in_progress', relatedUnitId: null }
        : { source: 'system', reason: 'after_lit', relatedUnitId: kp.unitId }
    stars = stars.map((star) =>
      star.unitId === kp.unitId ? { ...star, recommendation: null } : star.unitId === pick?.unitId ? { ...star, recommendation } : star,
    )
  }

  const delta = (state === 'lit' ? 1 : 0) - (fixtureState === 'lit' ? 1 : 0)
  // `summary` counts the galaxy in focus only; the map holds the whole sky (#119), so the point is
  // on every galaxy's map but counts only on its own.
  const inFocus = hasPoint && map.subject.subjectId === kp.subjectId
  return {
    ...map,
    stars,
    prerequisites,
    summary: inFocus ? { ...map.summary, lit: map.summary.lit + delta } : map.summary,
    subjects: map.subjects.map((subject) => (subject.subjectId === kp.subjectId ? { ...subject, lit: subject.lit + delta } : subject)),
  }
}

/**
 * `GET /practice/knowledge-map` as the demo backend answers it: the sky of
 * `size` stars after the lessons completed so far, as the star map is drawn.
 * The map takes its sky through the source seam; the chapter reads this one
 * for what the sky says of its knowledge point, its small stars among it (#501).
 * Asked for the skeleton (#503), every star comes without its small stars.
 */
export function demoKnowledgeMap(size: FixtureSize, view: 'full' | 'skeleton' = 'full'): KnowledgeMapResponse {
  const sky = demoFollowedSky(size)
  if (view === 'full') return sky
  return { ...sky, view: 'skeleton', stars: sky.stars.map((star) => ({ ...star, skills: [] })) }
}

/** How many stars of a nebula on each side of the one in focus come with it, and the most one answer sends. */
const NEIGHBOURS_EACH_SIDE = 2
const MAX_NEIGHBOURHOOD = 15

/**
 * `GET /practice/knowledge-map/stars` as the demo backend answers it (#503):
 * the star `around` (else the demo knowledge point, where the demo student
 * last practised) in full, with its prerequisites, the stars that need it and
 * its neighbours in its nebula, as stoa-backend's `neighbourhood` picks them.
 * Only the demo knowledge point has practice sets.
 */
export function demoKnowledgeStars(size: FixtureSize, around: string | null): KnowledgeMapNeighbourhood {
  const sky = demoFollowedSky(size)
  const kp = DEMO_KNOWLEDGE_POINT
  const byId = new Map(sky.stars.map((star) => [star.unitId, star]))
  const focus = around && byId.has(around) ? around : kp.unitId
  if (!byId.has(focus)) return { subjectId: kp.subjectId, focus: null, stars: [] }
  const picked = new Map<string, KnowledgeMapNeighbour['relation']>([[focus, 'focus']])
  const add = (unitId: string, relation: KnowledgeMapNeighbour['relation']) => {
    if (byId.has(unitId) && !picked.has(unitId) && picked.size < MAX_NEIGHBOURHOOD) picked.set(unitId, relation)
  }
  const needs = (unitId: string) => sky.prerequisites.filter((edge) => edge.to === unitId).map((edge) => edge.from)
  for (const unitId of needs(focus)) add(unitId, 'prerequisite')
  for (const edge of sky.prerequisites) if (edge.from === focus) add(edge.to, 'next')
  const nebula = sky.stars.filter((star) => star.nebulaId === byId.get(focus)!.nebulaId).sort((a, b) => a.order - b.order)
  const at = nebula.findIndex((star) => star.unitId === focus)
  for (const star of nebula.slice(Math.max(0, at - NEIGHBOURS_EACH_SIDE), at + NEIGHBOURS_EACH_SIDE + 1)) add(star.unitId, 'neighbour')

  const completed = completedLessons()
  const language = demoLanguage()
  const practiceSets = demoPracticeSets().map((lesson, index) => ({
    lessonId: lesson.lessonId,
    title: localize(lesson.title, language),
    order: index + 1,
    exerciseCount: lesson.exercises,
    skillId: lesson.skillId,
    status: completed.includes(lesson.lessonId) ? ('completed' as const) : ('available' as const),
    ...(kp.extensionLessons.some((extension) => extension.lessonId === lesson.lessonId) ? { extension: true } : {}),
  }))
  return {
    subjectId: kp.subjectId,
    focus,
    stars: [...picked].map(([unitId, relation]) => ({
      ...byId.get(unitId)!,
      relation,
      prerequisiteUnitIds: needs(unitId),
      practiceSets: unitId === kp.unitId ? practiceSets : [],
    })),
  }
}

const reviewsNotDue = new WeakMap<Star[], Star[]>()

/**
 * The sky's review cards as the demo backend has them (#593): with reviews scheduled and none due
 * (`makeReviewScheduled`), no star has cards due; otherwise the demo sky's own. The same array for
 * the same stars, so the engine keeps its sky.
 */
export function withDemoReviews<T extends { stars: Star[] }>(map: T): T {
  if (demoReviewState() !== 'scheduled') return map
  let stars = reviewsNotDue.get(map.stars)
  if (!stars) {
    stars = map.stars.map((star) => (star.reviewDue > 0 ? { ...star, reviewDue: 0 } : star))
    reviewsNotDue.set(map.stars, stars)
  }
  return { ...map, stars }
}

/** The cards due on the whole sky, its stars' `reviewDue` summed: what the review summary says is due (#593). */
export function demoSkyReviewDue(size: FixtureSize): number {
  return demoFollowedSky(size).stars.reduce((sum, star) => sum + star.reviewDue, 0)
}

/** The whole sky as the demo backend has it after the lessons completed so far, small stars included. */
function demoFollowedSky(size: FixtureSize): KnowledgeMapResponse {
  // Mathematics, physics, German and English are the real knowledge base, which the read model gathers into star clusters (#747).
  const sky = withKnowledgeBase(demoSky(size, demoLanguage()), demoLanguage())
  const subjectId = DEMO_KNOWLEDGE_POINT.subjectId
  const base: StarMap = {
    subject: { subjectId, name: sky.galaxies.find((galaxy) => galaxy.subjectId === subjectId)?.name ?? subjectId },
    nebulae: sky.nebulae,
    stars: sky.stars,
    prerequisites: sky.prerequisites,
    summary: sky.summary,
    subjects: sky.galaxies,
  }
  // `&newcomer=kb`: the newcomer's sky on the knowledge base's own constellations.
  const map = newcomerOnKnowledgeBase()
    ? asNewcomer(base, completedLessons(), demoLanguage(), demoGradeNow())
    : withDemoReviews(demoStarMapOverride(base, size))
  return withUnlockPreview(withAlbumPreview({ subjectId, galaxies: map.subjects, nebulae: sky.nebulae, stars: map.stars, prerequisites: map.prerequisites, summary: map.summary }))
}

/**
 * `&unlock=1` (the `lighting-unlock` surface, card 137 follow-up): a star that is not the student's
 * first, lit just now, whose lighting unlocks the next star of its constellation -- the map's unlock
 * moment. The sky says it is lit (and the star it unlocks no longer waits on it); the lighting source
 * below says it has not been celebrated yet, until the moment has been shown on this page.
 */
export const UNLOCK_PREVIEW_STAR = 'geometrie-strecken-geraden-senkrechte-und-parallelen'
const unlockPreview = () => new URLSearchParams(window.location.search).get('unlock') === '1'
const unlockSkies = new WeakMap<KnowledgeMapResponse['stars'], KnowledgeMapResponse['stars']>()
let unlockShown = false

function withUnlockPreview(sky: KnowledgeMapResponse): KnowledgeMapResponse {
  if (!unlockPreview() || !sky.stars.some((star) => star.unitId === UNLOCK_PREVIEW_STAR)) return sky
  // The same array for the same sky, so the engine keeps its tiles.
  let stars = unlockSkies.get(sky.stars)
  if (!stars) {
    stars = sky.stars.map((star) =>
      star.unitId === UNLOCK_PREVIEW_STAR
        ? { ...star, state: 'lit' as const, progress: 1, recommendation: null }
        : star.unlitPrerequisiteIds?.includes(UNLOCK_PREVIEW_STAR)
          ? { ...star, unlitPrerequisiteIds: star.unlitPrerequisiteIds.filter((id) => id !== UNLOCK_PREVIEW_STAR) }
          : star,
    )
    unlockSkies.set(sky.stars, stars)
  }
  return { ...sky, stars }
}

/** The unlock preview's lighting event, until it has been shown (then acknowledged, for this page load). */
function unlockEvents(): LitEvent[] {
  return unlockPreview() && !unlockShown ? [{ unitId: UNLOCK_PREVIEW_STAR, litAt: new Date(0).toISOString(), litAtSource: 'observed' }] : []
}
const unlockListeners = new Set<() => void>()

const albumSkies = new WeakMap<KnowledgeMapResponse['stars'], { mode: string; stars: KnowledgeMapResponse['stars'] }>()

/**
 * `&album=near` / `&album=start`: the album's empty states, on the demo sky. `near`: every
 * constellation the demo student has collected loses its last star, so none is collected
 * and the closest shows; `start`: nothing lit, nothing in progress, no recommendation, so
 * the album points at the first start. Only the preview reads it; the same array for the
 * same sky, so the engine keeps its tiles.
 */
function withAlbumPreview(sky: KnowledgeMapResponse): KnowledgeMapResponse {
  const mode = new URLSearchParams(window.location.search).get('album')
  if (mode !== 'near' && mode !== 'start') return sky
  const known = albumSkies.get(sky.stars)
  let stars = known?.mode === mode ? known.stars : null
  if (!stars) {
    if (mode === 'start') {
      stars = sky.stars.map((star) => ({ ...star, state: 'ready' as const, progress: 0, recommendation: null }))
    } else {
      const byId = new Map(sky.stars.map((star) => [star.unitId, star]))
      const dim = new Set<string>()
      for (const region of allRegions()) {
        const members = region.units.filter((unitId) => byId.has(unitId))
        if (members.length > 0 && members.every((unitId) => byId.get(unitId)!.state === 'lit')) dim.add(members[members.length - 1])
      }
      stars = sky.stars.map((star) => (dim.has(star.unitId) ? { ...star, state: 'ready' as const, progress: 0 } : star))
    }
    albumSkies.set(sky.stars, { mode, stars })
  }
  const litIn = (subjectId: string) => stars.filter((star) => star.state === 'lit' && sky.nebulae.find((n) => n.topicId === star.nebulaId)?.subjectId === subjectId).length
  return {
    ...sky,
    stars,
    galaxies: sky.galaxies.map((galaxy) => ({ ...galaxy, lit: litIn(galaxy.subjectId) })),
    summary: { ...sky.summary, lit: stars.filter((star) => star.state === 'lit').length },
  }
}

const longNebulae = new WeakMap<Nebula[], { t: TFunction<'starmap'>; nebulae: Nebula[] }>()

/**
 * The map with long nebula names, to check labels in four languages: what
 * the bench's `&longNames=1` gives the route by its `longNames` prop, which
 * the app's routes do not pass. The same names `demoStarMap` makes, in the
 * same array for the same sky and language, so the engine keeps its tiles.
 */
export function withLongNebulaNames(map: StarMap, t: TFunction<'starmap'>): StarMap {
  const known = longNebulae.get(map.nebulae)
  if (known?.t === t) return { ...map, nebulae: known.nebulae }
  const nebulae = map.nebulae.map((nebula) => ({ ...nebula, name: t('demo.longNebula', { index: nebula.order }) }))
  longNebulae.set(map.nebulae, { t, nebulae })
  return { ...map, nebulae }
}

const clustered = new WeakMap<Star[], Map<string, StarMap>>()

/** `map` gathered into star clusters, as production places every sky (#747); the same map for the same stars and language. */
function asClusters(map: StarMap, language: SupportedLanguage): StarMap {
  const known = clustered.get(map.stars) ?? new Map<string, StarMap>()
  clustered.set(map.stars, known)
  const hit = known.get(language)
  if (hit) return { ...map, nebulae: hit.nebulae, stars: hit.stars, figures: hit.figures }
  const sky = layoutConstellationSky(map, language, { seed: 116 })
  const made = { ...map, nebulae: sky.nebulae, stars: sky.stars, figures: sky.figures }
  known.set(language, made)
  return made
}

export function PreviewLighting({ children, longNames = false, newcomer = false }: { children: ReactNode; longNames?: boolean; newcomer?: boolean }) {
  const version = useSyncExternalStore(onDemoServerChange, demoServerVersion)
  const { t } = useTranslation('starmap')
  // A new source when the demo backend changes, so the map is drawn again.
  // None by default: the app's own source reads the demo backend (#747).
  const source = useMemo<StarMapSource | null>(() => {
    void version
    if (!newcomer && !longNames) return null
    const completed = completedLessons()
    // The year group saved in "About you" moves a newcomer's start (#591).
    const grade = demoGradeNow()
    return {
      demo: true,
      read: (request) => {
        const read = readDemoStarMap(request)
        // The newcomer's sky is built from the demo sky's own arrays, so the engine keeps its tiles.
        const followed = newcomer
          ? asClusters(asNewcomer({ ...read, prerequisites: read.prerequisites.length > 0 ? read.prerequisites : demoSky(request.size).prerequisites }, completed, demoLanguage(), grade), demoLanguage())
          : withDemoReviews(demoStarMapOverride(read, request.size, completed))
        return longNames ? withLongNebulaNames(followed, t) : followed
      },
    }
  }, [version, longNames, newcomer, t])
  return (
    <LightingEventSourceContext.Provider value={demoLightingSource}>
      {source ? <StarMapSourceContext.Provider value={source}>{children}</StarMapSourceContext.Provider> : children}
    </LightingEventSourceContext.Provider>
  )
}
