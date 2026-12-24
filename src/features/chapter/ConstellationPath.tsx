/*
 * A chapter's lessons as the route flown to its star (card 136; step 4 of the
 * combined design before it).
 *
 * Each lesson is a stop on the way, and the knowledge point itself is the end
 * of the route: finish it and the point becomes one lit star on the map. The
 * leg behind the student is solid gold, the leg ahead dashed and dark, so what
 * is behind, what is next and how much is left is the first thing seen.
 *
 * On a phone the stops run down a column; on a wide screen, with few enough
 * stops to fit, they climb towards the star (`flightPath.css`). The stop to go
 * on from is larger and carries the one lit button the page hands it, and the
 * skip link (#81).
 *
 * Every state is told by shape as well as by colour -- filled, ringed,
 * outlined -- so it survives being read by someone who cannot separate the
 * hues. Sizes are tokens; nothing here is a measurement.
 */
import type { CSSProperties, ReactNode } from 'react'
import { Check, Plus, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/base'
import { CARD_BUTTON, CARD_BUTTON_CSS, CARD_BUTTON_VARS, ICON } from '@/components/base/sizes'
import { Murmi } from '@/components/brand/Murmi'
import { chapterPath, coreLessonsOf, isOpenLesson, quizPath, type ChapterLesson } from '@/features/chapter/useChapter'
import { WAY_TEXT } from '@/features/starmap/components/bubbleWays'
import { ExtensionTag } from '@/features/starmap/components/SkillHints'
import { cn } from '@/lib/utils'
import '@/features/chapter/flightPath.css'

type NodeState = 'done' | 'doing' | 'ready' | 'review'

/** Murmi's line on a student's first chapter (`ChapterView`): said on the stop to go on from, done once that stop is clicked. */
export type ChapterIntro = { line: string; done: () => void }

/** More stops than this run down a column on a wide screen too: a climb that wide leaves no room for the cards. */
export const CLIMB_MAX_STOPS = 5

function nodeState(lesson: ChapterLesson, upNext: boolean): NodeState {
  if (lesson.status === 'completed') return 'done'
  if (lesson.status === 'review') return 'review'
  return upNext || lesson.status === 'current' ? 'doing' : 'ready'
}

/** Filled gold, gold-ringed, outlined, gold-outlined -- in that order of reading. */
const DISC: Record<NodeState, string> = {
  done: 'bg-lit text-[color:var(--on-sky-button-text)]',
  doing: 'border-solid border-[color:var(--lit)] bg-[color:var(--sky)] text-[color:var(--lit)]',
  ready: 'border-solid border-[color:var(--on-sky-text-body)] bg-[color:var(--sky)] text-on-sky',
  review: 'border-solid border-[color:var(--lit)] bg-[color:var(--sky)] text-[color:var(--lit)]',
}

/**
 * The outline width, as a value rather than a class.
 *
 * `border-[var(--token)]` compiles to a border *colour*, not a width: the
 * outlined states once shipped with no ring at all.
 */
const RING: Partial<Record<NodeState, string>> = {
  doing: 'var(--constellation-ring)',
  ready: 'var(--constellation-ring)',
  review: 'var(--constellation-ring)',
}

function NodeFace({ state, number }: { state: NodeState; number: number | null }) {
  if (state === 'done') return <Check size={ICON.chip} strokeWidth={3} aria-hidden="true" />
  if (state === 'review') return <Star size={ICON.chip} strokeWidth={2} aria-hidden="true" />
  if (number === null) return <Plus size={ICON.chip} strokeWidth={2} aria-hidden="true" />
  return <>{number}</>
}

/** The leg to the next stop: solid gold behind the student, dashed ahead. */
function Leg({ walked }: { walked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="flight-leg"
      data-flight-leg={walked ? 'walked' : 'ahead'}
      style={{
        background: walked
          ? 'var(--constellation-walked)'
          : 'repeating-linear-gradient(var(--flight-dash-angle), var(--constellation-ahead) 0 var(--constellation-dash), transparent 0 calc(var(--constellation-dash) * 2))',
      }}
    />
  )
}

function Disc({ state, number }: { state: NodeState; number: number | null }) {
  const size = state === 'doing' ? 'var(--constellation-node-current)' : 'var(--constellation-node)'
  return (
    <span className="flight-slot" aria-hidden="true">
      {state === 'doing' && (
        <span
          data-constellation-pulse
          className="absolute rounded-full border-solid border-[color:var(--constellation-current-ring)]"
          style={{
            width: 'calc(var(--constellation-node-current) + var(--constellation-ring) * 4)',
            height: 'calc(var(--constellation-node-current) + var(--constellation-ring) * 4)',
            borderWidth: 'var(--constellation-ring)',
          }}
        />
      )}
      <span
        className={cn('t-number relative inline-flex items-center justify-center rounded-full', DISC[state])}
        data-node-state={state}
        style={{ width: size, height: size, borderWidth: RING[state] }}
      >
        <NodeFace state={state} number={number} />
      </span>
    </span>
  )
}

/** One stop: its disc on the route, and its card. */
function Stop({
  unitId,
  lesson,
  number,
  upNext,
  step,
  primary,
  intro,
  leg,
}: {
  unitId: string
  lesson: ChapterLesson
  /** Its place among the core lessons; null on an extension, which is not counted. */
  number: number | null
  upNext: boolean
  step: number
  primary?: ReactNode
  /** Murmi's first-visit line, on the stop to go on from; a click on that stop is its `done`. */
  intro?: ChapterIntro
  /** The leg on to the next stop or the star; none after the last stop of a route with no star. */
  leg: 'walked' | 'ahead' | null
}) {
  const { t } = useTranslation('chapter')
  const state = nodeState(lesson, upNext)
  const status = upNext ? t('chapter.status.current') : t(`chapter.status.${lesson.status}`)
  const meta = t('chapter.lessonMeta', { minutes: lesson.estimatedMinutes ?? 10, count: lesson.exerciseCount })
  const goOn = upNext && primary ? primary : null
  const testOut = isOpenLesson(lesson.status)

  return (
    <li
      data-lesson-status={lesson.status}
      data-flight-current={upNext ? '' : undefined}
      className="flight-stop"
      style={{ '--flight-step': step } as CSSProperties}
    >
      {leg && <Leg walked={leg === 'walked'} />}
      <Disc state={state} number={number} />
      <div className="flight-card" onClickCapture={upNext ? intro?.done : undefined}>
        {upNext && intro && (
          <div data-chapter-intro className="mb-1 flex min-w-0 items-end gap-2">
            <Murmi mood="pointing" size={32} />
            <p className="t-label flight-bubble min-w-0 text-type-gold">{intro.line}</p>
          </div>
        )}
        <Link
          to={chapterPath(unitId, lesson.id)}
          aria-current={upNext ? 'step' : undefined}
          className="flight-stop-link flex min-w-0 flex-col gap-0.5 rounded-[var(--r-control)] text-left text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {number === null ? (
            <span aria-hidden="true">
              <ExtensionTag />
            </span>
          ) : (
            <span aria-hidden="true" className="t-eyebrow">
              {t('chapter.lessonNumber', { number })}
            </span>
          )}
          <span className="t-title-3 t-name t-clamp-2" title={lesson.title}>
            <span className="sr-only">{number === null ? t('starmap:star.extension') : t('chapter.lessonNumber', { number })}: </span>
            {lesson.title}
          </span>
          <span className="t-meta">{meta}</span>
          <span
            className={cn('t-meta font-bold', state === 'done' || state === 'doing' ? 'text-type-gold' : 'text-type-dim')}
            data-lesson-status-label
          >
            {status}
          </span>
        </Link>
        {/*
          "Continue ›" and "Skip this lesson" in one row under the card's words, 8 apart, as the star
          map's ways are; the skip goes under, at the left, when both do not fit. The row stands the
          card's padding ÷ φ under the words (`CARD_BUTTON.gapAbove`, the card's own 4 included).
        */}
        {(goOn || testOut) && (
          <div
            data-flight-actions
            className="flight-action flex flex-wrap items-center gap-2"
            style={{ marginTop: `calc(${CARD_BUTTON.gapAbove}px - var(--space-4))` }}
          >
            {goOn}
            {testOut && <TestOut unitId={unitId} lesson={lesson} />}
          </div>
        )}
      </div>
    </li>
  )
}

/** 「跳过这一课」: the short quiz that tests out of an open lesson (#81). */
function TestOut({ unitId, lesson }: { unitId: string; lesson: ChapterLesson }) {
  const { t } = useTranslation('chapter')
  return (
    // The sky's text button (Material 3's, 12 each side), beside "Continue ›" on the stop to go on from.
    <Button
      asChild
      {...WAY_TEXT}
      // Its words wrap on a card too narrow for them (the climb on a 1024 screen, in German) rather than overflow.
      // Drawn with "Continue ›" as part of the card (`CARD_BUTTON`): the same label and height.
      style={
        {
          ...WAY_TEXT.style,
          ...CARD_BUTTON_VARS,
          fontSize: 'var(--card-button-label)',
          lineHeight: CARD_BUTTON_CSS.lineHeight,
          height: 'auto',
          minHeight: 'var(--card-button-height)',
          '--touch-reach': 'max(0px, calc((44px - var(--card-button-height)) / 2))',
        } as CSSProperties
      }
      className="max-w-full whitespace-normal text-left no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <Link to={quizPath(unitId, lesson.id)} data-test-out aria-label={t('quiz.testOut.label', { title: lesson.title })}>
        {t('quiz.testOut.action')}
      </Link>
    </Button>
  )
}

/** The end of the route: the knowledge point, its ring as full as the route is flown. */
function Destination({ title, progress, lit, children }: { title: string; progress: number; lit: boolean; children?: ReactNode }) {
  const { t } = useTranslation('chapter')
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * 100)
  return (
    <div className="flight-destination" data-flight-destination={lit ? 'lit' : 'dark'}>
      <span className="flex justify-center">
        <svg className="flight-star" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--constellation-ahead)" strokeWidth="5" />
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="var(--lit)"
            strokeWidth="5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${filled} 100`}
            transform="rotate(-90 50 50)"
            data-flight-star-ring={filled}
          />
          <circle cx="50" cy="50" r="22" fill={lit ? 'var(--lit)' : 'var(--sky-2)'} stroke="var(--lit)" strokeWidth="4" />
        </svg>
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="t-eyebrow text-type-gold">{t('route136.destination')}</span>
        <span className="t-title-3 t-name">{title}</span>
        {children && <div className="flight-action mt-2">{children}</div>}
      </div>
    </div>
  )
}

export function ConstellationPath({
  unitId,
  lessons,
  nextLessonId,
  label,
  primary,
  intro,
  destination,
}: {
  unitId: string
  lessons: readonly ChapterLesson[]
  nextLessonId: string | null | undefined
  /** The list's heading: the chapter's lessons, or a small star's practice sets (#501). */
  label?: string
  /** The page's one lit button, shown on the stop to go on from, or at the star once no stop is left. */
  primary?: ReactNode
  /** Murmi's line on a student's first chapter, on the stop to go on from. */
  intro?: ChapterIntro
  /** The star the route flies to. */
  destination?: { title: string; progress: number; lit: boolean }
}) {
  const { t } = useTranslation('chapter')
  const upNextShown = lessons.some((lesson) => lesson.id === nextLessonId)
  const count = lessons.length
  const core = coreLessonsOf(lessons)
  return (
    <section
      aria-labelledby="chapter-lessons-heading"
      className="flight"
      data-flight-layout={count <= CLIMB_MAX_STOPS ? 'climb' : 'column'}
      style={{ '--flight-count': count } as CSSProperties}
    >
      {/* The route says what it is; the heading is for a screen reader. */}
      <h2 id="chapter-lessons-heading" className="sr-only">
        {label ?? t('chapter.listLabel')}
      </h2>
      <div className="flight-track">
        <ol data-chapter-lessons data-constellation className="flight-stops">
          {lessons.map((lesson, index) => (
            <Stop
              key={lesson.id}
              unitId={unitId}
              lesson={lesson}
              number={lesson.extension ? null : core.indexOf(lesson) + 1}
              upNext={lesson.id === nextLessonId}
              step={count - index}
              primary={primary}
              intro={intro}
              leg={index < count - 1 || destination ? (lesson.status === 'completed' ? 'walked' : 'ahead') : null}
            />
          ))}
        </ol>
        {destination && (
          <Destination title={destination.title} progress={destination.progress} lit={destination.lit}>
            {!upNextShown ? primary : null}
          </Destination>
        )}
      </div>
    </section>
  )
}
