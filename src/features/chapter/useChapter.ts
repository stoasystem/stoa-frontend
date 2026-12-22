/*
 * A knowledge point's chapter: its lessons in order, and how far the student
 * is (#13 point 1, #50).
 *
 * The route carries only the unit id. The curriculum catalog
 * (`GET /practice/curriculum/catalog`) says which subject and topic the unit
 * belongs to, and the topic's roadmap (`GET /practice/:subject/:topic/roadmap`)
 * gives the unit's lessons with this student's status for each. Both calls
 * exist today; nothing here changes their contract. When the star map's read
 * model lands (#48) it may carry the chapter itself, and this can read it
 * from there instead.
 *
 * Whether the knowledge point is lit, and which points it builds on are not
 * lit yet, is the star map's to say (`GET /practice/knowledge-map`), not the
 * lessons': a point lights once every exercise in it has been answered right
 * at least once, and a lesson finished by passing a quiz leaves some
 * unanswered (#342). Points it builds on are only a suggestion: nothing is
 * locked (ADR 0004), and every lesson stays open. Without the sky the chapter
 * still opens, and says neither.
 *
 * With the sky sent as a skeleton (#503) the point itself is read in full
 * from the stars around it (`/knowledge-map/stars?around=`): its state, its
 * small stars and which practice set is whose. Those stars are what an answer
 * reads again; without them (a backend before stoa-backend#127) the chapter
 * takes the point from the sky, as it always has. The points it builds on are
 * read from the sky either way: the skeleton keeps every star and edge.
 */
import { useMemo } from 'react'
import type { KnowledgeSkill, LearningState } from '@/features/starmap/model/starMap'
import { useCurriculumCatalogQuery } from '@/hooks/practice/useCurriculumCatalogQuery'
import { unlitPrerequisiteIdsOf } from '@/features/starmap/readModelSource'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { subjectOfStar, useKnowledgeMapStarsQuery } from '@/hooks/practice/useKnowledgeMapStars'
import { usePracticeRoadmapQuery } from '@/hooks/practice/usePracticeRoadmapQuery'
import type { KnowledgeMapPracticeSet, RoadmapLessonStatus } from '@/types/practice'

/** A lesson's status; nothing is locked (ADR 0004), so a backend's old `locked` is read as available. */
export type ChapterLessonStatus = Exclude<RoadmapLessonStatus, 'locked'>

export type ChapterLesson = {
  id: string
  title: string
  order: number
  status: ChapterLessonStatus
  estimatedMinutes?: number
  exerciseCount: number
  /**
   * Only on a lesson that deepens the point beside its core lessons: it lights
   * nothing and is not counted (`Chapter.done`, `total`). A point whose every
   * lesson is an extension lights from all of them, so there none is marked.
   */
  extension?: true
}

export type Chapter = {
  unitId: string
  title: string
  subjectId: string
  topicId: string
  lessons: ChapterLesson[]
  /** Core lessons completed, of all core lessons: the count on the star's card. */
  done: number
  total: number
  /** The lesson to go on with: the one in progress, else the first open one. */
  nextLessonId: string | null
  /** The knowledge point as the star map has it, or null while the sky cannot be read. */
  star: { state: LearningState; unmetExercises: number; unlitPrerequisites: ChapterPrerequisite[] } | null
  /** Its small stars as the star map has them (#501); `[]` while the sky cannot be read. */
  skills: KnowledgeSkill[]
  /** Its practice sets, each under its small star (#503); `[]` when the backend does not say. */
  practiceSets: KnowledgeMapPracticeSet[]
}

/** A point the knowledge point builds on, not lit yet: what to learn first (前置未点亮). */
export type ChapterPrerequisite = { unitId: string; name: string; nebulaId: string; subjectId: string }

export type ChapterQuery =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'missing' }
  | { status: 'ready'; chapter: Chapter }

/** Where the student goes on in a chapter: the lesson marked current, else the first one they may open. */
export function nextLessonOf(lessons: readonly ChapterLesson[]): string | null {
  const current = lessons.find((lesson) => lesson.status === 'current')
  if (current) return current.id
  const open = lessons.find((lesson) => lesson.status === 'available' || lesson.status === 'review')
  return open?.id ?? null
}

/**
 * A lesson the student can work on now: open to them and not done yet. The
 * one to go on with next, and the only kind that can be tested out of (#81).
 */
export function isOpenLesson(status: ChapterLessonStatus): boolean {
  return status === 'available' || status === 'current' || status === 'review'
}

/** The lessons the star lights from, which are the ones counted and numbered. */
export function coreLessonsOf(lessons: readonly ChapterLesson[]): ChapterLesson[] {
  return lessons.filter((lesson) => !lesson.extension)
}

/** The lesson after `lessonId` in the chapter that is not done yet, if any. */
export function lessonAfter(chapter: Chapter, lessonId: string): ChapterLesson | null {
  const index = chapter.lessons.findIndex((lesson) => lesson.id === lessonId)
  const rest = index >= 0 ? chapter.lessons.slice(index + 1) : chapter.lessons
  return rest.find((lesson) => isOpenLesson(lesson.status)) ?? null
}

export type ChapterOptions = {
  /**
   * Wait for the point's small stars before the chapter is ready (#503): the
   * small star's own page cannot say which practice sets are its own without
   * them. The practice stage does not wait: its exercise does not need them.
   */
  waitForSkills?: boolean
}

export function useChapter(unitId: string | undefined, { waitForSkills = false }: ChapterOptions = {}): ChapterQuery {
  const catalogQuery = useCurriculumCatalogQuery()
  const catalog = catalogQuery.data
  const unit = catalog?.units.find((candidate) => candidate.id === unitId)
  const roadmapQuery = usePracticeRoadmapQuery(unit?.subjectId, unit?.topicId)
  const roadmap = roadmapQuery.data
  // The parts each query is read for, not the query objects: those are new
  // on every render, which would rebuild the chapter every time.
  const { isLoading: catalogLoading, isError: catalogFailed, refetch: refetchCatalog } = catalogQuery
  const { isLoading: roadmapLoading, refetch: refetchRoadmap } = roadmapQuery
  const skyQuery = useKnowledgeMapQuery()
  // Waited for on the first read only: a sky that failed once goes back to
  // pending on every refetch (an answer asks for one), and the stage would
  // take the exercise away each time.
  const skyLoading = skyQuery.isLoading && skyQuery.errorUpdateCount === 0
  const sky = skyQuery.data
  const skeleton = sky?.view === 'skeleton'
  // In the point's own galaxy: the backend finds `around` only in the subject it is asked about.
  const subjectId = (unitId && subjectOfStar(sky, unitId)) || unit?.subjectId || null
  const aroundQuery = useKnowledgeMapStarsQuery(subjectId, unitId ?? null, { enabled: Boolean(unitId) && skeleton })
  // Waited for once, like the sky, and only when asked to; a refusal leaves the point to the sky.
  const aroundLoading = waitForSkills && aroundQuery.isLoading && aroundQuery.errorUpdateCount === 0
  const full = aroundQuery.data?.stars.find((candidate) => candidate.unitId === unitId)
  const inSky = sky?.stars.find((candidate) => candidate.unitId === unitId)
  const found = full ?? inSky
  // A backend from before ADR 0004 may still say locked: that point is ready.
  const starState = found ? (found.state === 'locked' ? 'ready' : found.state) : undefined
  const unmetExercises = found?.unmetExercises ?? 0
  // A skeleton's own small stars are not known, not none.
  const skills = full ? full.skills : skeleton ? undefined : found?.skills
  const practiceSets = full?.practiceSets
  const unlitPrerequisites = useMemo<ChapterPrerequisite[]>(() => {
    if (!sky || !inSky) return []
    return unlitPrerequisiteIdsOf(inSky, sky).flatMap((id) => {
      const before = sky.stars.find((candidate) => candidate.unitId === id)
      const beforeSubject = sky.nebulae.find((nebula) => nebula.topicId === before?.nebulaId)?.subjectId
      return before && beforeSubject ? [{ unitId: id, name: before.name, nebulaId: before.nebulaId, subjectId: beforeSubject }] : []
    })
  }, [sky, inSky])

  return useMemo<ChapterQuery>(() => {
    if (!unitId) return { status: 'missing' }
    if (catalogLoading) return { status: 'loading' }
    // A chapter already read stays when a read in the background fails
    // (finishing a lesson reads every practice query again): only a catalog
    // or roadmap that never arrived is an error (#417).
    if (catalogFailed && !catalog) return { status: 'error', retry: () => void refetchCatalog() }
    if (!unit) return { status: 'missing' }
    if (roadmapLoading || skyLoading || aroundLoading) return { status: 'loading' }
    if (!roadmap) return { status: 'error', retry: () => void refetchRoadmap() }
    const roadmapUnit = roadmap.units.find((candidate) => candidate.id === unitId)
    if (!roadmapUnit) return { status: 'missing' }

    const inCatalog = new Map(
      (catalog?.lessons ?? []).filter((lesson) => lesson.unitId === unitId).map((lesson) => [lesson.id, lesson] as const),
    )
    const hasCore = roadmapUnit.lessons.some((lesson) => !inCatalog.get(lesson.id)?.extension)
    const lessons = [...roadmapUnit.lessons]
      .sort((a, b) => a.order - b.order)
      .map<ChapterLesson>((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        order: lesson.order,
        status: lesson.status === 'locked' ? 'available' : lesson.status,
        estimatedMinutes: lesson.estimatedMinutes,
        exerciseCount: inCatalog.get(lesson.id)?.exerciseCount ?? lesson.challengeCount,
        ...(hasCore && inCatalog.get(lesson.id)?.extension ? { extension: true as const } : {}),
      }))
    const core = coreLessonsOf(lessons)
    return {
      status: 'ready',
      chapter: {
        unitId,
        title: roadmapUnit.title || unit.title,
        subjectId: unit.subjectId,
        topicId: unit.topicId,
        lessons,
        done: core.filter((lesson) => lesson.status === 'completed').length,
        total: core.length,
        nextLessonId: nextLessonOf(lessons),
        star: starState ? { state: starState, unmetExercises, unlitPrerequisites } : null,
        skills: skills ?? [],
        practiceSets: practiceSets ?? [],
      },
    }
  }, [unitId, unit, catalog, catalogLoading, catalogFailed, refetchCatalog, roadmap, roadmapLoading, refetchRoadmap, skyLoading, aroundLoading, starState, unmetExercises, unlitPrerequisites, skills, practiceSets])
}

/** `/chapter/:unitId` and `/chapter/:unitId/:lessonId`, each segment encoded once. */
export function chapterPath(unitId: string, lessonId?: string) {
  const base = `/chapter/${encodeURIComponent(unitId)}`
  return lessonId ? `${base}/${encodeURIComponent(lessonId)}` : base
}

/**
 * A small star's own page (#501): its star's chapter, narrowed to the practice
 * sets of the small star, as `?skill=`.
 */
export const SKILL_PARAM = 'skill'

export function skillPath(unitId: string, skillId: string) {
  return `${chapterPath(unitId)}?${new URLSearchParams({ [SKILL_PARAM]: skillId })}`
}

/** `/star-quiz/:unitId`: the star quiz of a knowledge point (#486), the segment encoded once. */
export function starQuizPath(unitId: string) {
  return `/star-quiz/${encodeURIComponent(unitId)}`
}

/** Test out of a lesson: the short quiz on `/chapter/:unitId/:lessonId`, as `?mode=quiz`. */
export const QUIZ_MODE = 'quiz'

export function quizPath(unitId: string, lessonId: string) {
  return `${chapterPath(unitId, lessonId)}?mode=${QUIZ_MODE}`
}
