/*
 * `/chapter/:unitId` (stoa-frontend#859): the knowledge point's own island,
 * seen from inside, with Ask along the bottom as on the map it was entered
 * from.
 *
 * The way back is the planet's map, not the point's card: tapping an island
 * comes straight here, and what the card said is behind "More about this".
 */
import { ChevronLeft } from 'lucide-react'
import { useMemo, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/base'
import { Murmi, type MurmiMood } from '@/components/brand/Murmi'
import { Fraction } from '@/components/common/Numerals'
import { AskHost } from '@/features/ask/AskHost'
import { backToConstellation } from '@/features/chapter/chapterFrom'
import type { StopState } from '@/features/chapter/island/buttonSize'
import { IslandMore } from '@/features/chapter/island/IslandMore'
import { IslandScene, type IslandStop } from '@/features/chapter/island/IslandScene'
import { standingOf } from '@/features/chapter/standing'
import { CHAPTER_PAGE, chapterPath, coreLessonsOf, type Chapter, type ChapterLesson, type ChapterQuery } from '@/features/chapter/useChapter'
import { useChapterIntro } from '@/features/chapter/useChapterIntro'
import { wayBackOf } from '@/features/chapter/wayBack'
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { landformOf } from '@/features/starmap/planetMap/landforms'
import { surfacePlanetOf, type SurfacePlanet } from '@/features/starmap/surface/themes'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { AppLayout } from '@/layouts/AppLayout'
import { usePassagePage } from '@/motion'
import { useAuthStore } from '@/store/authStore'

const NO_STOPS: readonly IslandStop[] = []

/** The planet it is on: its subject's; Saturn's while that is not known. */
const planetOfUnit = (unitId: string, subjectId = regionOfUnit(unitId)?.subjectId) => (subjectId ? surfacePlanetOf(subjectId) : 'saturn')

/** The same land as the point's island on the map. */
function useLand(unitId: string, planet: SurfacePlanet) {
  const stars = useKnowledgeMapQuery().data?.stars
  return useMemo(() => landformOf(unitId, planet, stars), [unitId, planet, stars])
}

/** The planet's map this point is on, and its name; before the chapter is here, as far as the point's own id says. */
function useWayBack(unitId: string, chapter: Chapter | null): { to: string; name: string } {
  const { t, i18n } = useTranslation('chapter')
  const { state } = useLocation()
  const sky = useKnowledgeMapQuery().data
  const own = chapter ?? { unitId, subjectId: regionOfUnit(unitId)?.subjectId ?? '', topicId: '' }
  const back = chapter || own.subjectId ? wayBackOf(own, sky, i18n.resolvedLanguage ?? i18n.language) : null
  return { to: backToConstellation(state) ?? back?.to ?? '/', name: back?.name ?? t('chapter.backToMap') }
}

function WayBack({ to, name }: { to: string; name: string }) {
  return (
    <Link to={to} className="isle-head__back" data-chapter-back>
      <ChevronLeft size={16} strokeWidth={3} aria-hidden="true" />
      {name}
    </Link>
  )
}

export function IslandPage({ unitId = '', query }: { unitId: string | undefined; query: ChapterQuery }) {
  const subjectId = query.status === 'ready' ? query.chapter.subjectId : regionOfUnit(unitId)?.subjectId
  // The way in from the map (`islandZoom`) waits for this before it shows the land.
  const page = useRef<HTMLDivElement>(null)
  usePassagePage(CHAPTER_PAGE, page)
  return (
    <AppLayout bleed surface="sky" seamlessBar>
      <AskHost browsingSubjectId={subjectId}>
        <div ref={query.status === 'loading' ? undefined : page} data-chapter-state={query.status} className="absolute inset-0 flex">
          {query.status === 'ready' ? <OwnIsland chapter={query.chapter} /> : <NoIsland unitId={unitId} query={query} />}
        </div>
      </AskHost>
    </AppLayout>
  )
}

/** Murmi and one sentence on the empty land. */
function Notice({ mood, role, words, children }: { mood: MurmiMood; role: 'status' | 'alert'; words: string; children?: ReactNode }) {
  return (
    <>
      <Murmi mood={mood} size={72} />
      <p role={role} className="t-body m-0">
        {words}
      </p>
      {children}
    </>
  )
}

function NoIsland({ unitId, query }: { unitId: string; query: Exclude<ChapterQuery, { status: 'ready' }> }) {
  const { t } = useTranslation('chapter')
  const back = useWayBack(unitId, null)
  const planet = planetOfUnit(unitId)
  const land = useLand(unitId, planet)
  return (
    <IslandScene id="" planet={planet} land={land} header={<WayBack {...back} />} stops={NO_STOPS} at={null}>
      {query.status === 'loading' ? (
        <Notice mood="reading" role="status" words={t('chapter.loading')} />
      ) : query.status === 'error' ? (
        <Notice mood="thinking" role="alert" words={t('chapter.failed')}>
          <Button variant="onSkyPlain" onClick={query.retry}>
            {t('chapter.retry')}
          </Button>
        </Notice>
      ) : (
        <Notice mood="curious" role="alert" words={t('chapter.missing')} />
      )}
    </IslandScene>
  )
}

const LOOK: Record<ChapterLesson['status'], StopState> = { completed: 'done', review: 'review', current: 'next', available: 'next' }

function OwnIsland({ chapter }: { chapter: Chapter }) {
  const { t } = useTranslation('chapter')
  const back = useWayBack(chapter.unitId, chapter)
  const planet = planetOfUnit(chapter.unitId, chapter.subjectId)
  const land = useLand(chapter.unitId, planet)
  const ownerId = useAuthStore((state) => state.user?.id) ?? 'demo'
  const { lessons, done, total, unitId } = chapter
  // An extension left open does not keep Murmi from the rocket: it lights nothing and is not counted.
  const allDone = total > 0 && done >= total
  const nextId = allDone ? null : chapter.nextLessonId
  const next = lessons.findIndex((lesson) => lesson.id === nextId)
  const at = allDone ? lessons.length : next >= 0 ? next : null
  const lit = chapter.star?.state === 'lit'
  const intro = useChapterIntro(next >= 0 && !lit && done === 0)
  const lessonsDone = t('chapter.lessons', { done, total })
  const standing = standingOf(t, chapter)

  const stops = useMemo(() => {
    const core = coreLessonsOf(lessons)
    return lessons.map((lesson): IslandStop => {
      const state = lesson.id === nextId ? 'now' : LOOK[lesson.status]
      const status = t(`chapter.status.${lesson.id === nextId ? 'current' : lesson.status}`)
      return {
        id: lesson.id,
        title: lesson.title,
        to: chapterPath(unitId, lesson.id),
        state,
        about: lesson.extension ? t('island859.stopExtra', { status }) : t('island859.stop', { number: core.indexOf(lesson) + 1, status }),
        extension: lesson.extension,
      }
    })
  }, [lessons, nextId, unitId, t])

  return (
    <IslandScene
      id={`${ownerId}:${unitId}`}
      planet={planet}
      land={land}
      stops={stops}
      at={at}
      mood={allDone ? 'cheering' : 'calm'}
      goal={allDone ? { to: back.to, label: t('island859.backToMap') } : null}
      says={intro}
      header={
        <>
          <WayBack {...back} />
          <h1 className="isle-head__name t-display t-name">{chapter.title}</h1>
          <div className="isle-head__row">
            <span
              role="progressbar"
              aria-label={t('chapter.progress')}
              aria-valuetext={`${lessonsDone}. ${standing}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={total > 0 ? Math.round((done / total) * 100) : 0}
            >
              <span aria-hidden="true">
                <Fraction done={done} total={total} />
              </span>
            </span>
            <IslandMore chapter={chapter} />
          </div>
          {/* Said out loud only when it is news: how far along is what the stones show. */}
          {(lit || allDone) && <p className="isle-head__standing">{standing}</p>}
        </>
      }
    >
      {lessons.length === 0 ? <Notice mood="curious" role="status" words={t('chapter.empty')} /> : null}
    </IslandScene>
  )
}
