/*
 * `/chapter/:unitId/:lessonId`: the practice stage, with Ask beside it
 * (#13 point 1, #12 point 4, #50 point 2; canvas boards "Tap a point ·
 * practice on the planet" and "Phone · practice on the planet").
 *
 * The stage keeps the dark ground so tapping a star never feels like leaving.
 * Since card 136 it is the observatory: flat colour, no glow, the question
 * centred with room round it; the strip on top says where you are (the
 * chapter's lessons as dots, which question). Answers as flat dark rows, one
 * gold button
 * (Placement: "Practice row: primary left, large, min 200; plain right of it;
 * Hint plain at far right"; on a phone the primary is full width and docked).
 * Ask sits beside it as a light window and knows the exercise on screen.
 *
 * Skip gives no credit: the exercise goes to the back. Once only skipped
 * exercises are left, the short quiz is offered instead; with `?mode=quiz`
 * the stage opens on the quiz that tests out of the lesson. The quiz itself
 * is the backend's (stoa-backend#92): its paper, its hearts and its verdict
 * are drawn here exactly as they arrive. In a quiz there are no hints, no
 * skip, and Ask and 「问这段」 are off.
 */
import { BookOpen, ChevronLeft, Heart, Lightbulb, Sparkles } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Murmi } from '@/components/brand/Murmi'
import { Button } from '@/components/base'
import { BUTTON_SIZES, ICON } from '@/components/base/sizes'
import { Numerals } from '@/components/common/Numerals'
import { MathRenderer } from '@/components/ui/MathRenderer'
import { pathForTarget } from '@/features/starmap/view/layers'
import type { AskPractice } from '@/features/ask/practiceContext'
import { AnswerInput, BankText, revealVerdict, bodyOnSky, drawnOnGrid, FeedbackCard, feedbackSpokenText, figureChoices, flatCard, HARD_CAST, StandardDrawing, withoutBreaksAroundDisplayMath } from '@/features/chapter/answerControls'
import { ExerciseFigure } from '@/features/chapter/ExerciseFigure'
import { ExercisePassage } from '@/features/chapter/ExercisePassage'
import type { PassagePlace } from '@/features/chapter/passage'
import { promptSize } from '@/features/chapter/promptSize'
import { StageWithAsk, STAGE_PAGE_QUERY, STAGE_SHORT_QUERY, STAGE_SIDE_QUERY } from '@/features/chapter/StageAsk'
import type { StuckCue } from '@/features/chapter/StageAskTip'
import { quizTroubleIsRestartable, quizTroubleKey } from '@/features/chapter/quiz'
import { chapterPath, coreLessonsOf, isOpenLesson, lessonAfter, QUIZ_MODE, useChapter, type Chapter } from '@/features/chapter/useChapter'
import { useLessonRun, type LessonRun } from '@/features/chapter/useLessonRun'
import { formatRetryAt, starQuizTroubleIsRestartable, starQuizTroubleKey, useStarQuizRun, type StarQuizRun } from '@/features/chapter/useStarQuizRun'
import { recommendationReason } from '@/features/starmap/components/labels'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { subjectOfStar } from '@/hooks/practice/useKnowledgeMapStars'
import { useLessonQuery } from '@/hooks/practice/useLessonQuery'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { MotionFade, MotionGlide, MotionLabel, MotionTurn, MotionUnfold, useOnward, useRising } from '@/motion'
import { AppLayout } from '@/layouts/AppLayout'
import { cn } from '@/lib/utils'
import type { LessonSection, PracticeExercise, PracticeLesson } from '@/types/practice'
import '@/features/chapter/chapter.css'

/** The strip under the bar (card 136): flat, the sky's own ground, one rule under it. */
const strip = 'grid shrink-0 items-center gap-2 border-b border-[color:var(--sky-glass-border)] bg-sky'

const plainOnSky =
  't-label inline-flex min-h-11 min-w-11 items-center gap-1 text-[color:var(--on-sky-plain)] no-underline hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function LessonStage({ unitId, lessonId }: { unitId: string | undefined; lessonId: string | undefined }) {
  const lessonQuery = useLessonQuery(lessonId)
  const chapterQuery = useChapter(unitId)
  const chapter = chapterQuery.status === 'ready' ? chapterQuery.chapter : null
  const lesson = lessonQuery.data
  const [params] = useSearchParams()
  const askedForQuiz = params.get('mode') === QUIZ_MODE
  // A lesson from another unit is not this chapter's: a link that pairs them
  // finds nothing, as a chapter not in the catalog does.
  const inUnit = lesson !== undefined && (!unitId || lesson.unitId === unitId)
  // Whether the chapter says the lesson is open. Until the chapter is read the
  // stage waits rather than flash a quiz it may turn into the lesson; if the
  // chapter cannot be read the stage opens, and the backend still decides.
  const status = chapter?.lessons.find((item) => item.id === lesson?.id)?.status
  // Testing out of the lesson from the chapter: only where the chapter says the
  // lesson is open (#81). Until stoa-backend#83 checks it this is the only
  // gate, so a lesson done, or one the chapter could not be read for, opens
  // as the lesson itself. Nothing is locked (ADR 0004).
  // Decided once, when the chapter first says: passing the quiz turns the
  // lesson done, and that must not turn the quiz on screen into the lesson.
  // A reload starts the quiz again from the beginning; nothing of it is kept.
  const [openWhenEntered, setOpenWhenEntered] = useState<{ lessonId: string; open: boolean } | null>(null)
  if (lesson && status !== undefined && openWhenEntered?.lessonId !== lesson.id) {
    setOpenWhenEntered({ lessonId: lesson.id, open: isOpenLesson(status) })
  }
  const testOut = askedForQuiz && openWhenEntered?.lessonId === lesson?.id && openWhenEntered?.open === true
  // A lesson already on screen stays there when a refetch in the background
  // fails (finishing one refetches every practice query): only a lesson that
  // never arrived is "could not be loaded" (#342).
  const notice: StageNoticeKind | null = lessonQuery.isLoading
    ? 'loading'
    : lessonQuery.isError && !lesson
      ? 'failed'
      : !lesson || !inUnit
        ? 'missing'
        : chapterQuery.status === 'loading'
          ? 'loading'
          : null
  // Keyed by lesson and mode: the next lesson, or the quiz, starts a fresh run.
  return (
    <AppLayout bleed surface="sky">
      {lesson && notice === null ? (
        <LessonRunStage
          key={`${lesson.id}:${testOut ? 'quiz' : 'lesson'}`}
          lesson={lesson}
          unitId={unitId ?? lesson.unitId}
          chapter={chapter}
          testOut={testOut}
        />
      ) : (
        <div data-surface="sky" className="flex min-h-0 flex-1 flex-col items-start gap-3 bg-sky p-6 text-on-sky">
          <StageNotice
            unitId={unitId}
            kind={notice ?? 'missing'}
            retry={() => void lessonQuery.refetch()}
          />
        </div>
      )}
    </AppLayout>
  )
}

type StageNoticeKind = 'loading' | 'failed' | 'missing'

function StageNotice({ unitId, kind, retry }: { unitId?: string; kind: StageNoticeKind; retry: () => void }) {
  const { t } = useTranslation('chapter')
  return (
    <>
      {unitId && (
        <Link to={chapterPath(unitId)} className={plainOnSky}>
          <ChevronLeft size={18} strokeWidth={ICON.stroke} aria-hidden="true" />
          {t('stage.backToLessons')}
        </Link>
      )}
      {kind === 'loading' ? (
        <div className="flex items-center gap-2">
          <Murmi mood="reading" size="var(--murmi-inline)" />
          <p role="status" className={cn('m-0 text-[15px]', bodyOnSky)}>
            {t('stage.loading')}
          </p>
        </div>
      ) : kind === 'failed' ? (
        <>
          <Murmi mood="thinking" size="var(--murmi-state)" />
          <p role="alert" className={cn('m-0 text-[15px]', bodyOnSky)}>
            {t('stage.failed')}
          </p>
          <Button variant="onSkyPlain" onClick={retry}>
            {t('stage.retry')}
          </Button>
        </>
      ) : (
        <>
          <Murmi mood="curious" size="var(--murmi-state)" />
          <p role="alert" className={cn('m-0 text-[15px]', bodyOnSky)}>
            {t('stage.missing')}
          </p>
        </>
      )}
    </>
  )
}

function LessonRunStage({
  lesson,
  unitId,
  chapter,
  testOut,
}: {
  lesson: PracticeLesson
  unitId: string
  chapter: Chapter | null
  testOut: boolean
}) {
  const { t } = useTranslation('chapter')
  const run = useLessonRun(lesson, { testOut })
  const side = useMediaQuery(STAGE_SIDE_QUERY)
  // How far the chapter was as the lesson began: its star grows from there once it is done.
  const [doneBefore] = useState(chapter?.done)
  const host = useRef<HTMLDivElement>(null)
  // The first question on arrival keeps the page's focus; every one after it
  // (the next exercise, the quiz, back from the quiz) takes the keyboard.
  const arrived = useRef(true)
  const { challenge } = run
  const inQuiz = run.quiz !== null
  // The lesson's explanation cards come first, once, before its first
  // exercise (#692). Not before the quiz that tests out of the lesson: that
  // is for a student who says they know it already.
  const sections = lesson.sections ?? []
  const [reading, setReading] = useState(!testOut && sections.length > 0)
  // Opened again from the exercises (#788): the cards say "back", not "start",
  // and the run underneath keeps where it was.
  const [readAgain, setReadAgain] = useState(false)
  // The cards can be read again between exercises, never in a quiz (no help
  // there) and not once the lesson is over.
  const reviewCards =
    sections.length > 0 && !reading && challenge !== undefined && !inQuiz && !run.finished && !run.failed
      ? () => {
          setReadAgain(true)
          setReading(true)
        }
      : undefined

  // The exercise on screen, by id (#56): the backend reads its wording, the
  // chapter and the learning state from these three itself.
  const practice = useMemo<AskPractice | undefined>(
    () =>
      // Not during a quiz: Ask is off, and told nothing. Nor over the cards:
      // no exercise is on screen to name.
      challenge && !run.finished && !inQuiz && !reading
        ? { context: { unitId, lessonId: lesson.id, challengeId: challenge.challengeId } }
        : undefined,
    [challenge, inQuiz, lesson.id, reading, run.finished, unitId],
  )

  // For the "stuck?" tip (#586): a wrong answer, or which exercise waits for
  // one (a wrong answer starts its minute again).
  const answeredWrong = practice !== undefined && run.feedback?.correct === false
  const waiting = practice && !run.feedback ? `${practice.context.challengeId}:${run.wrong}` : null
  const stuck = useMemo<StuckCue>(() => ({ wrong: answeredWrong, waiting }), [answeredWrong, waiting])

  const lessonNumber = chapter ? coreLessonsOf(chapter.lessons).findIndex((item) => item.id === lesson.id) + 1 : 0

  return (
    <div ref={host} className="flex min-h-0 flex-1 flex-col">
      <StageWithAsk practice={practice} subjectId={lesson.subjectId} off={inQuiz ? t('quiz.askOff') : undefined} stuck={stuck}>
        <StageStrip
          lesson={lesson}
          unitId={unitId}
          chapter={chapter}
          lessonNumber={lessonNumber}
          run={run}
          side={side}
          reading={reading}
          reviewCards={reviewCards}
        />
        <StageShow view={reading ? 'cards' : stageView(run)}>
        {reading ? (
          <LessonCards
            sections={sections}
            side={side}
            again={readAgain}
            start={() => {
              // Leaving the cards is a step the student took: the keyboard
              // goes on to the first question, as it does to every next one.
              arrived.current = false
              setReading(false)
            }}
          />
        ) : run.finished ? (
          <LessonDone lesson={lesson} unitId={unitId} chapter={chapter} doneBefore={doneBefore} testedOut={run.passedQuiz} />
        ) : run.trouble?.inQuiz ? (
          <QuizTrouble run={run} unitId={unitId} />
        ) : run.failed ? (
          <QuizFailed run={run} unitId={unitId} />
        ) : run.quizPending ? (
          <div className="flex items-center gap-2 p-6">
            <Murmi mood="reading" size="var(--murmi-inline)" />
            <p role="status" className={cn('m-0 text-[15px]', bodyOnSky)}>
              {t('quiz.drawing')}
            </p>
          </div>
        ) : challenge ? (
          <Exercise run={run} challenge={challenge} side={side} arrived={arrived} />
        ) : (
          <div className="flex items-center gap-2 p-6">
            {/* A lesson with nothing in it is still an empty state. */}
            <Murmi mood="curious" size="var(--murmi-inline)" />
            <p className={cn('m-0 text-[15px]', bodyOnSky)}>{t('stage.empty')}</p>
          </div>
        )}
        </StageShow>
      </StageWithAsk>
    </div>
  )
}

/** What has the stage under the strip: told apart, so that the next takes over from the last (`StageShow`). */
function stageView(run: LessonRun): string {
  if (run.finished) return 'done'
  if (run.trouble?.inQuiz) return 'trouble'
  if (run.failed) return 'failed'
  if (run.quizPending) return 'drawing'
  return run.challenge ? 'exercise' : 'empty'
}

/**
 * All of the stage under the strip. When something else has it -- the cards
 * read, a quiz begun, the last question answered -- what was there goes off as
 * the next arrives, in the movement one question follows another with.
 * On arrival it fades in (chapter.css), once.
 */
function StageShow({ view, children }: { view: string; children: ReactNode }) {
  const order = useOnward(view)
  return (
    <div data-stage-show data-stage-fill className="relative flex min-h-0 flex-1 flex-col overflow-x-clip">
      <MotionTurn id={view} role="step" order={order} data-stage-fill className="relative flex min-h-0 flex-1 flex-col">
        {children}
      </MotionTurn>
    </div>
  )
}

/**
 * The lesson's explanation cards, in the lesson's order, before its first
 * exercise (#692): flat cards on the sky, formulas typeset, and the one lit
 * button on to the exercises. Each card's text is the backend's, already in
 * the student's language.
 */
function LessonCards({
  sections,
  side,
  again,
  start,
}: {
  sections: LessonSection[]
  side: boolean
  /** Opened again from an exercise: the keyboard comes to the cards, and the button goes back. */
  again: boolean
  start: () => void
}) {
  const { t } = useTranslation('chapter')
  const cardId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (again) heading.current?.focus()
  }, [again])
  const button = (
    <Button
      lift
      data-stage-primary
      variant="onSky"
      size="large"
      fullWidth={!side}
      onClick={start}
      style={side ? { minWidth: 200 } : undefined}
    >
      {again ? t('stage.cards.back') : t('stage.cards.start')}
    </Button>
  )
  return (
    <>
      <div data-stage-fill className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="relative flex min-h-full justify-center" style={{ padding: side ? '40px 48px' : '22px 16px 16px' }}>
          <section
            aria-labelledby="stage-cards-title"
            data-stage-cards
            className="flex w-full max-w-[620px] min-w-0 flex-col"
            style={{ gap: side ? 20 : 16 }}
          >
            <h2
              ref={heading}
              id="stage-cards-title"
              tabIndex={-1}
              className="m-0 text-on-sky outline-none"
              style={{ font: 'var(--t-title2)', letterSpacing: 'var(--t-title2-tracking)' }}
            >
              {t('stage.cards.title')}
            </h2>
            {sections.map((section, index) => (
              <article
                key={section.id}
                data-stage-card={section.id}
                aria-labelledby={`${cardId}-${index}`}
                className="flex min-w-0 flex-col gap-2 rounded-[16px] border p-4 text-on-sky"
                style={flatCard}
              >
                <h3 id={`${cardId}-${index}`} className="m-0 text-[17px] font-semibold">
                  <MathRenderer>{section.title}</MathRenderer>
                </h3>
                {/* The backend's line breaks are the card's paragraphs; a long
                  * formula scrolls inside the card, not the page. */}
                {/* Sideways only: `overflow-x: auto` alone turns the other
                  * axis to auto too, and a fraction's last pixels gave every
                  * card a vertical scrollbar (#788). The padding keeps them. */}
                <div className={cn('m-0 overflow-x-auto overflow-y-hidden py-1 text-[15px] leading-[1.5] whitespace-pre-line [overflow-wrap:anywhere]', bodyOnSky)}>
                  <MathRenderer>{withoutBreaksAroundDisplayMath(section.body)}</MathRenderer>
                </div>
              </article>
            ))}
            {side && <div className="pt-2">{button}</div>}
          </section>
        </div>
      </div>
      {!side && (
        <div data-stage-cards-action className="shrink-0 px-4 pt-2.5">
          {button}
        </div>
      )}
    </>
  )
}

/** The strip under the bar: back to the chapter, where you are, the chapter's lessons as dots. */
function StageStrip({
  lesson,
  unitId,
  chapter,
  lessonNumber,
  run,
  side,
  reading,
  reviewCards,
}: {
  lesson: PracticeLesson
  unitId: string
  chapter: Chapter | null
  lessonNumber: number
  run: LessonRun
  side: boolean
  /** The explanation cards are on screen: no question is, so none is counted or hinted at (#788). */
  reading: boolean
  /** Opens the explanation cards again, when they can be. */
  reviewCards?: () => void
}) {
  const { t } = useTranslation('chapter')
  const chapterTitle = chapter?.title ?? lesson.topic
  // The chapter's name is on the way back at the left; the centre says where in it (card 136).
  const onQuestion = !reading && !run.finished && !run.failed
  const where = [
    chapter && lessonNumber > 0 ? t('stage.lessonOf', { lesson: lessonNumber, lessons: chapter.total }) : null,
    // An extension has no number: the count is of the core lessons.
    chapter?.lessons.some((item) => item.id === lesson.id && item.extension) ? t('starmap:star.extension') : null,
    run.quiz ? t('quiz.label') : null,
    run.count > 0 && onQuestion ? t('stage.questionOf', { question: run.position, questions: run.count }) : null,
    // A skipped exercise come round again says so, beside its own number (#734, #729).
    run.skippedBefore && onQuestion ? t('stage.skippedBefore') : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div data-stage-strip className={strip} style={{ gridTemplateColumns: '1fr auto 1fr', padding: side ? '10px 20px' : '6px 8px' }}>
      <Link to={chapterPath(unitId)} className={cn(plainOnSky, 'justify-self-start')} aria-label={t('stage.backToChapter', { chapter: chapterTitle })}>
        <ChevronLeft size={side ? 18 : 24} strokeWidth={ICON.stroke} aria-hidden="true" />
        {side && (
          <span className="t-clamp-1 max-w-[220px]" title={chapterTitle}>
            {chapterTitle}
          </span>
        )}
      </Link>
      <div className={cn('flex min-w-0 items-center', side ? 'flex-row gap-3.5' : 'flex-col gap-1.5')}>
        <h1 className="sr-only">{lesson.title}</h1>
        {/* "You are here" is the strip itself now (card 136): the dots, and the line beside them. */}
        {chapter && chapter.total > 0 && (
          <span
            data-stage-you-are-here
            role="img"
            aria-label={`${t('stage.youAreHere')}: ${chapterTitle}, ${t('chapter.lessons', { done: chapter.done, total: chapter.total })}`}
            className="inline-flex"
          >
            <LessonDots chapter={chapter} lessonId={lesson.id} width={side ? Math.min(220, chapter.lessons.length * 48) : 150} />
          </span>
        )}
        <p className="t-meta m-0 truncate font-semibold">
          <Numerals moving>{where}</Numerals>
        </p>
      </div>
      <div className="flex items-center justify-self-end">
        {reviewCards && (
          <Button
            variant="onSkyPlain"
            data-stage-cards-again
            onClick={reviewCards}
            aria-label={side ? undefined : t('stage.cards.review')}
            title={side ? undefined : t('stage.cards.review')}
          >
            <BookOpen size={18} strokeWidth={ICON.stroke} aria-hidden="true" />
            {side && t('stage.cards.review')}
          </Button>
        )}
        {run.quiz ? (
          <Hearts left={run.quiz.hearts} total={run.quiz.total} />
        ) : (
          !side && !reading && !run.finished && run.hintOffered && !run.feedback && <HintButton run={run} />
        )}
      </div>
    </div>
  )
}

/** Where the dots last said "here", of which chapter: on to the next lesson the stage is a new one, and they go on from there. */
let lastHere: { unitId: string; lessonId: string } | null = null

const DOT_MOVES = 'duration-[var(--motion-panel)] ease-[var(--ease-standard)] motion-reduce:transition-none'

function LessonDots({ chapter, lessonId, width }: { chapter: Chapter; lessonId: string; width: number }) {
  const { unitId } = chapter
  const row = useRef<HTMLDivElement>(null)
  const [hereId, setHereId] = useState(() => (lastHere?.unitId === unitId ? lastHere.lessonId : lessonId))
  useLayoutEffect(() => {
    lastHere = { unitId, lessonId }
    // Laid out as it was, or there would be nothing for the change to go on from.
    row.current?.getBoundingClientRect()
    setHereId(lessonId)
  }, [unitId, lessonId])
  return (
    <div ref={row} aria-hidden="true" data-lesson-dots className="flex items-center" style={{ width }}>
      {chapter.lessons.map((item, index) => {
        const here = item.id === hereId
        const done = item.status === 'completed'
        return (
          <span key={item.id} className="contents">
            {index > 0 && (
              <span className="relative flex h-[var(--constellation-line)] flex-1 items-center">
                <span className={cn('flex-1 border-t-2 border-dashed border-[color:var(--constellation-ahead)] transition-opacity', DOT_MOVES, (done || here) && 'opacity-0')} />
                <span className={cn('absolute inset-0 origin-left bg-lit transition-transform', DOT_MOVES, !done && !here && 'scale-x-0')} />
              </span>
            )}
            <span
              data-dot={here ? 'here' : done ? 'done' : 'open'}
              className={cn(
                'shrink-0 rounded-full transition-[width,height,background-color,border-color,border-width]',
                DOT_MOVES,
                here
                  ? 'size-4 border-[length:var(--constellation-ring)] border-lit bg-[var(--node-fill)]'
                  : done
                    ? 'size-3 bg-lit'
                    : 'size-2.5 border border-[color:var(--constellation-ahead)] bg-[color:var(--constellation-ahead)]',
              )}
            />
          </span>
        )
      })}
    </div>
  )
}

function HintButton({ run }: { run: LessonRun }) {
  const { t } = useTranslation('chapter')
  return (
    <MotionFade name="hint">
      <Button variant="onSkyPlain" onClick={run.askHint} disabled={run.hinting} aria-busy={run.hinting || undefined}>
        <Lightbulb size={18} strokeWidth={ICON.stroke} aria-hidden="true" />
        {t('stage.hint')}
      </Button>
    </MotionFade>
  )
}

/** The quiz's hearts, exactly as many as the backend says are left. */
function Hearts({ left, total }: { left: number; total: number }) {
  const { t } = useTranslation('chapter')
  // A heart lost gives a small beat (chapter.css); held still under reduced motion.
  const reducedMotion = usePrefersReducedMotion()
  return (
    <p
      role="img"
      data-quiz-hearts={left}
      data-motion={reducedMotion ? 'none' : 'beat'}
      aria-label={t('quiz.hearts', { count: left, total })}
      className="m-0 flex items-center gap-1 px-2 text-lit"
    >
      {Array.from({ length: total }, (_, index) => (
        <Heart
          key={index}
          aria-hidden="true"
          data-heart={index < left ? 'full' : 'lost'}
          size={20}
          strokeWidth={ICON.stroke}
          fill={index < left ? 'currentColor' : 'none'}
          className={index < left ? undefined : 'text-[color:var(--on-sky-text-caption)]'}
        />
      ))}
    </p>
  )
}

function Exercise({
  run,
  challenge,
  side,
  arrived,
}: {
  run: LessonRun
  challenge: PracticeExercise
  side: boolean
  arrived: MutableRefObject<boolean>
}) {
  const { t } = useTranslation('chapter')
  const prompt = useRef<HTMLHeadingElement>(null)
  const promptId = useId()
  const skippedId = useId()
  const mode = run.quiz ? 'quiz' : 'lesson'
  // Where the reading text was left, for the next question about it (stoa-backend#807).
  const passagePlace = useRef<PassagePlace | null>(null)
  const hasPassage = Boolean(challenge.passage)
  const scroll = useRef<HTMLDivElement>(null)
  // Under about 500 px the page scrolls as one, not the exercise alone (#975): what is scrolled is that.
  const pageScrolls = useMediaQuery(STAGE_PAGE_QUERY)
  const scroller = () => (pageScrolls ? (scroll.current?.closest<HTMLElement>('[data-stage-page]') ?? scroll.current) : scroll.current)
  // The next question always comes from the same side: also a skipped one come round again, and the quiz's.
  const question = `${mode}:${challenge.challengeId}`
  const order = useOnward(question)
  // It starts at its top, from the first frame of its way in, wherever the last one was left.
  useLayoutEffect(() => {
    const box = scroller()
    if (box) box.scrollTop = 0
  }, [question])

  // A new exercise, the quiz begun, or back from it: the keyboard and the
  // screen reader start on its question. Not on arrival.
  useEffect(() => {
    if (arrived.current) {
      arrived.current = false
      return
    }
    // The question of a reading text stands under it: focusing it must not scroll
    // the text's title away, so the stage starts at its top (stoa-backend#807).
    prompt.current?.focus({ preventScroll: hasPassage })
    const box = scroller()
    if (hasPassage && box) box.scrollTop = 0
  }, [arrived, challenge.challengeId, mode, hasPassage])

  // "Try again" clears the answer and goes away with its button, which left the
  // focus on the page (app.stoaedu.ch, 2026-10-10): the keyboard goes back to
  // the answer instead, the first field or option still open.
  // Only for the same exercise: moving on to the next one (a quiz goes on after
  // a wrong answer) puts the keyboard on its question, above.
  // The first control of the answer, whatever kind it is: a field, an
  // option, or an ordering's first piece (#342: an ordering kept none).
  const exercise = useRef<HTMLDivElement>(null)
  const wrongOn = useRef<string | null>(null)
  useEffect(() => {
    if (wrongOn.current === challenge.challengeId && !run.feedback) {
      exercise.current
        ?.querySelector<HTMLElement>('form input:not([disabled]), form textarea:not([disabled]), form button:not([disabled])')
        ?.focus()
    }
    wrongOn.current = run.feedback && !run.feedback.correct ? challenge.challengeId : null
  }, [run.feedback, challenge.challengeId])

  // Checking turns the answer off (and Check with it while it is on its way),
  // so the keyboard was left on the page (#342). With the verdict it goes to
  // the one lit button, which now says what comes next.
  const verdict = run.feedback ? `${challenge.challengeId}:${run.feedback.correct}` : null
  const verdictCard = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  // While more of the question is below the cut, the action row takes a hairline edge (chapter.css).
  useEffect(() => {
    const box = scroll.current
    if (!box) return
    const mark = () => box.toggleAttribute('data-stage-more-below', box.scrollTop + box.clientHeight < box.scrollHeight - 1)
    mark()
    box.addEventListener('scroll', mark, { passive: true })
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark)
    watch?.observe(box)
    if (box.firstElementChild) watch?.observe(box.firstElementChild)
    return () => {
      box.removeEventListener('scroll', mark)
      watch?.disconnect()
    }
  }, [])
  useEffect(() => {
    if (!verdict) return
    document.querySelector<HTMLElement>('[data-stage-primary]')?.focus({ preventScroll: true })
    // The verdict is brought up over the docked action bar, never past the question's top.
    // Where the page scrolls the bar is not docked but follows the verdict: it comes up too (#975).
    const box = scroller()
    const bar = pageScrolls ? box?.querySelector<HTMLElement>('[data-stage-action-bar]:not([data-motion-copy] *)') : null
    revealVerdict(box, verdictCard.current, reducedMotion, bar)
  }, [verdict, reducedMotion])

  // Large, between, or at reading size, by what is seen of it (#979, chapter.css).
  const size = promptSize(challenge.prompt)
  // Keep the checked answer with its result; another attempt starts with Try again.
  const locked = Boolean(run.feedback) || run.checking
  const answering = {
    challenge,
    value: run.answer,
    onChange: run.setAnswer,
    verdict: run.feedback ? (run.feedback.correct ? 'right' : 'wrong') : null,
    disabled: locked,
  } as const

  return (
    <>
      <div data-stage-fill className="relative flex min-h-0 flex-1 flex-col overflow-x-clip">
      {/* What goes is a still copy of all that scrolled, as far as it was scrolled; the action row stays. */}
      <MotionTurn id={question} role="step" order={order} ref={scroll} data-stage-scroll data-stage-fill className="relative min-h-0 flex-1 overflow-y-auto">
        {/* The question has the whole stage: "You are here" is in the strip (chapter.css, #735). */}
        <div data-stage-center={side ? 'side' : 'phone'} className="relative flex min-h-full items-center justify-center">
          <div
            key={challenge.challengeId}
            ref={exercise}
            data-stage-exercise
            // Which exercise a passage chosen anywhere in here was taken from (#56).
            data-quote-id={challenge.challengeId}
            className="flex w-full max-w-[var(--stage-column)] flex-col"
            style={{ gap: side ? 24 : 20 }}
          >
            {/* The strip says it; the question, which takes the keyboard, says it to a screen reader (#734). */}
            {run.skippedBefore && (
              <span id={skippedId} data-stage-skipped-before className="sr-only">
                {t('stage.skippedBefore')}
              </span>
            )}
            {challenge.passage && (
              <div data-quote-source="exercise">
                <ExercisePassage passage={challenge.passage} subjectId={challenge.subjectId} place={passagePlace} />
              </div>
            )}
            <div data-quote-source="exercise" className="flex flex-col gap-2">
              {challenge.topic && <p className={cn('m-0 text-[17px]', bodyOnSky)}>{challenge.topic}</p>}
              <h2
                ref={prompt}
                id={promptId}
                tabIndex={-1}
                aria-describedby={run.skippedBefore ? skippedId : undefined}
                data-stage-prompt={size}
                className="m-0 text-on-sky outline-none"
                // Sized by its column, long or short (chapter.css).
              >
                <BankText spoken>{challenge.prompt}</BankText>
              </h2>
              {/* A drawing on a grid shows its grid in the answer instead (#744). */}
              {challenge.figure && !drawnOnGrid(challenge) && (
                // A set of options may be picked in the figure too (stoa-backend#593).
                <ExerciseFigure svg={challenge.figure} labelledBy={promptId} className="mt-2" question choices={figureChoices(answering)} />
              )}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (!run.feedback) run.check()
              }}
            >
              {/* Enter in a text answer checks it (a form with one field submits on Enter). */}
              <AnswerInput {...answering} />
            </form>

            <Hint run={run} />

            <Feedback run={run} challenge={challenge} anchor={verdictCard} />
          </div>
        </div>
      </MotionTurn>
      </div>
      {/* Docked under the question at every width, above Ask's composer (card 136 review P0-3). */}
      <div data-stage-action-bar={side ? 'side' : 'phone'} className="flex shrink-0 justify-center">
        <div className="w-full max-w-[var(--stage-column)]">
          <ActionRow run={run} side={side} />
        </div>
      </div>
    </>
  )
}

function Nudge({ children }: { children: ReactNode }) {
  return (
    <div data-stage-nudge className="flex items-start gap-2 px-0.5">
      <span aria-hidden="true" className="inline-flex size-[26px] shrink-0 items-center justify-center rounded-[9px] bg-lit/20 text-lit">
        <Sparkles size={ICON.chip} strokeWidth={ICON.stroke} />
      </span>
      <div
        className="flex-1 rounded-[14px] rounded-tl-[6px] border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)] px-3 py-[9px] text-[14px] leading-[1.4] text-on-sky"
        style={{ boxShadow: HARD_CAST }}
        data-quote-source="exercise"
      >
        {children}
      </div>
    </div>
  )
}

/**
 * What Hint brought, in a region that is there before it, so the hint is read
 * when it arrives (#408). Empty, it is lifted out of the column so it adds no
 * gap there (`gone`); it stays in the accessibility tree all the same.
 */
function Hint({ run }: { run: LessonRun }) {
  const { t } = useTranslation('chapter')
  return (
    <MotionUnfold open={Boolean(run.hint) || run.hintFailed} role="reply" gone>
      <div role="status" aria-live="polite" data-stage-hint>
        {run.hint && <Nudge>{run.hint.hint ?? t('stage.noHint')}</Nudge>}
        {run.hintFailed && !run.hint && (
          <p role="alert" className={cn('m-0 text-[13px]', bodyOnSky)}>
            {t('stage.hintFailed')}
          </p>
        )}
      </div>
    </MotionUnfold>
  )
}

function Feedback({ run, challenge, anchor }: { run: LessonRun; challenge: PracticeExercise; anchor?: Ref<HTMLDivElement> }) {
  const { t, i18n } = useTranslation('chapter')
  const feedback = run.feedback
  const said = Boolean(feedback) || run.checkFailed || Boolean(run.trouble && !run.trouble.inQuiz)
  const standard = Boolean(feedback?.correct && challenge.grid && feedback.standardDrawing)
  const hearts = run.quiz && feedback && !feedback.correct ? (run.quiz.hearts > 0 ? t('quiz.heartLost', { count: run.quiz.hearts }) : t('quiz.noHeartsLeft')) : null
  const spoken = feedback
    ? feedbackSpokenText(feedback, t, i18n.resolvedLanguage ?? i18n.language, [
        ...(standard ? [t('stage.grid.standard'), t('stage.grid.standardNote')] : []),
        ...(hearts ? [hearts] : []),
      ])
    : ''
  return (
    <>
    {/* The verdict is read once, from its words (#974): the card below is
      * not live, so its formulas being set when KaTeX arrives is not read
      * again. There before the verdict, so the verdict arriving is read. The
      * failures below are alerts of their own. */}
    <p role="status" aria-live="polite" className="sr-only" data-stage-verdict-announcer>
      {spoken}
    </p>
    <MotionUnfold open={said} role="reply">
    <div ref={anchor} data-stage-feedback={feedback ? (feedback.correct ? 'correct' : 'wrong') : undefined}>
      {feedback && (
        <FeedbackCard correct={feedback.correct} feedback={feedback.feedback} explanation={feedback.explanation}>
          {/* The student's drawing stays in the grid above; under a right one,
            * the drawing the exercise keeps as right, as in the review (#744,
            * #788). Held back from a wrong answer, as the explanation is. */}
          {feedback.correct && challenge.grid && feedback.standardDrawing && (
            <StandardDrawing data-stage-standard-drawing grid={challenge.grid} drawing={feedback.standardDrawing} />
          )}
          {hearts && (
            <p data-quiz-hearts-left className={cn('m-0 text-[15px]', bodyOnSky)}>
              {hearts}
            </p>
          )}
        </FeedbackCard>
      )}
      {run.checkFailed && !feedback && (
        <p role="alert" className={cn('m-0 text-[13px]', bodyOnSky)}>
          {t('stage.checkFailed')}
        </p>
      )}
      {run.trouble && !run.trouble.inQuiz && (
        <p role="alert" data-stage-trouble={run.trouble.code} className={cn('m-0 text-[13px]', bodyOnSky)}>
          {t(quizTroubleKey(run.trouble.code))}
        </p>
      )}
    </div>
    </MotionUnfold>
    </>
  )
}

/**
 * One lit button, a plain one beside it, Hint at the far right (the phone
 * keeps Hint in the strip). The plain one is Skip -- no credit, the exercise
 * goes to the back -- or, once only skipped exercises are left, the short
 * quiz. A quiz has neither, nor Hint.
 */
function ActionRow({ run, side }: { run: LessonRun; side: boolean }) {
  const { t } = useTranslation('chapter')
  // A short window has no height for Skip under Check (#975): on a phone it goes beside it.
  const short = useMediaQuery(STAGE_SHORT_QUERY)
  const feedback = run.feedback
  const quiz = run.quiz
  const finishLabel = quiz ? t('quiz.finish') : t('stage.finish')
  const primary = !feedback
    ? { label: run.checking ? t('stage.checking') : t('stage.check'), onClick: run.check, disabled: !run.answered || run.checking }
    : feedback.correct
      ? { label: run.finishing ? t('stage.finishing') : run.last ? finishLabel : t('stage.next'), onClick: run.advance, disabled: run.finishing }
      : quiz
        ? { label: t('quiz.continue'), onClick: run.advance, disabled: false }
        : { label: t('stage.tryAgain'), onClick: run.retry, disabled: false }
  const secondary = quiz || feedback?.correct
    ? null
    : run.quizOffered
      ? { label: t('quiz.offer.action'), onClick: run.startQuiz, disabled: run.checking, offer: true }
      : { label: t('stage.skip'), onClick: run.skip, disabled: run.checking, offer: false }

  // Beside each other only where both labels fit, in this language, beside Ask's button; else Skip goes under (#975).
  // By the longest label the lit button has while Skip is there, so Check turning to "Checking…" does not move it.
  const rowRef = useRef<HTMLDivElement>(null)
  const [cramped, setCramped] = useState(false)
  const inline = side || (short && !cramped)
  const tight = !side && short
  const lit = (secondary ? [t('stage.check'), t('stage.checking'), t('stage.tryAgain')] : [primary.label]).join('\n')
  useLayoutEffect(() => {
    const row = rowRef.current
    if (side || !short || !row) {
      setCramped(false)
      return
    }
    const measure = () => setCramped(!rowFits(row, lit.split('\n'), secondary?.label ?? null))
    // Measured again as the Ask button comes back (its panel closed, perhaps on a phone turned meanwhile).
    const page = row.closest('[data-stage-page]')
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    let ask: Element | null = null
    const follow = () => {
      const now = page?.querySelector('[data-ask-compact] button') ?? null
      if (now !== ask) {
        if (ask) sizes?.unobserve(ask)
        if (now) sizes?.observe(now)
        ask = now
      }
      measure()
    }
    follow()
    sizes?.observe(row)
    const comes = page && typeof MutationObserver !== 'undefined' ? new MutationObserver(follow) : null
    if (page) comes?.observe(page, { childList: true })
    return () => {
      sizes?.disconnect()
      comes?.disconnect()
    }
  }, [side, short, lit, secondary?.label])

  const plain = secondary && (
    <Button
      variant="onSkyPlain"
      onClick={secondary.onClick}
      disabled={secondary.disabled}
      aria-describedby={secondary.offer ? 'stage-quiz-offer' : undefined}
      data-quiz-start={secondary.offer || undefined}
    >
      <MotionLabel id={secondary.label}>{secondary.label}</MotionLabel>
    </Button>
  )

  const row = (
    <div
      ref={rowRef}
      // Stacked in a short window, the Ask button stands beside Skip only, not the lit button (chapter.css).
      data-stage-actions={!side && short && cramped ? 'stacked' : 'row'}
      className={cn('flex', side ? 'items-center gap-5' : inline ? 'w-full items-center gap-3' : 'w-full flex-col items-center gap-1')}
    >
      <Button
        lift
        data-stage-primary
        variant="onSky"
        size="large"
        fullWidth={!inline}
        // Beside Skip on a short phone it takes what Skip leaves (#975).
        className={!side && inline ? 'min-w-0 flex-1' : undefined}
        onClick={primary.onClick}
        disabled={primary.disabled}
        style={side ? { minWidth: 200 } : tight ? { paddingInline: ROW_PADDING } : undefined}
      >
        <MotionLabel id={primary.label}>{primary.label}</MotionLabel>
      </Button>
      {/* Beside the lit button it comes and goes in its place; under it, on a phone, room is made, and the lit button moves with it. */}
      {inline ? (
        plain && <MotionFade name="plain">{plain}</MotionFade>
      ) : (
        <MotionUnfold open={Boolean(plain)} role="control" gone>
          {plain}
        </MotionUnfold>
      )}
      {side && !feedback && run.hintOffered && (
        <>
          <span className="flex-1" />
          <HintButton run={run} />
        </>
      )}
    </div>
  )
  return (
    <div className={cn('flex flex-col gap-2', !inline && 'items-center')}>
      <MotionUnfold open={Boolean(secondary?.offer)} role="control" gone>
        {secondary?.offer && (
          <p id="stage-quiz-offer" data-quiz-offer className={cn('m-0 text-[15px]', bodyOnSky, !side && 'text-center')}>
            {t('quiz.offer.body')}
          </p>
        )}
      </MotionUnfold>
      {row}
    </div>
  )
}

/** The lit button's side padding beside Skip in a short window: half its own, for the label's room (#975). */
const ROW_PADDING = 16
/** Between the lit button and Skip beside it (`gap-3`). */
const ROW_GAP = 12

/**
 * Whether the lit button and Skip fit side by side in the action row, with
 * their labels whole: measured from the labels in the buttons' own font, not
 * from where they stand now, so it does not flip as the row changes.
 */
function rowFits(row: HTMLElement, primaries: string[], secondary: string | null): boolean {
  const lit = row.querySelector<HTMLElement>('[data-stage-primary]')
  // Not laid out (a test's page): nothing to measure by.
  if (!lit || row.clientWidth === 0) return true
  const other = row.querySelector<HTMLElement>('button:not([data-stage-primary])') ?? lit
  // Out of the row: there the stacked row's rules would pad it (chapter.css), and stacked it would stay.
  const width = (text: string, of: HTMLElement) => {
    const probe = document.createElement('span')
    const style = getComputedStyle(of)
    probe.textContent = text
    probe.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden;white-space:nowrap;pointer-events:none;padding:0'
    for (const key of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'letterSpacing'] as const) probe.style[key] = style[key]
    document.body.append(probe)
    const measured = probe.getBoundingClientRect().width
    probe.remove()
    return measured
  }
  // The Ask button where it stands over the row's end (a short phone, StageAsk), and its gap: not the
  // row's own padding, which the stacked row gives up (chapter.css), so the answer does not flip.
  const ask = row.closest('[data-stage-page]')?.querySelector<HTMLElement>('[data-ask-compact] button')
  const beside = ask && getComputedStyle(ask.closest('[data-ask-compact]')!).position === 'absolute' ? ask.offsetWidth + ROW_GAP : 0
  const room = row.clientWidth - (parseFloat(getComputedStyle(row).paddingLeft) || 0) - beside
  const need = Math.max(...primaries.map((label) => width(label, lit))) + 2 * ROW_PADDING + (secondary ? ROW_GAP + width(secondary, other) : 0)
  return need <= room
}

/**
 * The backend refused the quiz, or the completion it earned, or the paper
 * could not be drawn at all: what happened, in the student's own words, and
 * the way on. Which troubles a fresh paper gets past is `quiz.ts`; the rest
 * end at the chapter.
 */
function QuizTrouble({ run, unitId }: { run: LessonRun; unitId: string }) {
  const { t } = useTranslation('chapter')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const code = run.trouble?.code ?? 'unknown'

  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
      <section
        aria-labelledby="stage-quiz-trouble-title"
        data-quiz-trouble={code}
        className="flex max-w-[520px] flex-col items-center gap-4 text-center"
      >
        <Murmi mood="thinking" size="var(--murmi-state)" />
        <h2
          ref={heading}
          id="stage-quiz-trouble-title"
          tabIndex={-1}
          className="m-0 text-on-sky outline-none"
          style={{ font: 'var(--t-title1)', letterSpacing: 'var(--t-title1-tracking)' }}
        >
          {t('stage.trouble.title')}
        </h2>
        <p role="alert" className={cn('m-0 text-[17px]', bodyOnSky)}>
          {t(quizTroubleKey(code))}
        </p>
        <div className="flex flex-col items-center gap-2 pt-2 sm:flex-row sm:gap-5">
          {quizTroubleIsRestartable(code) ? (
            <>
              <Button lift variant="onSky" size="large" onClick={run.restartQuiz} style={{ minWidth: 200 }}>
                {t('stage.trouble.restart')}
              </Button>
              <Link to={chapterPath(unitId)} className={plainOnSky}>
                {t('stage.done.backToChapter')}
              </Link>
            </>
          ) : (
            <Button asChild lift variant="onSky" size="large" style={{ minWidth: 200 }}>
              <Link to={chapterPath(unitId)}>{t('stage.done.backToChapter')}</Link>
            </Button>
          )}
        </div>
      </section>
    </div>
  )
}

/**
 * The quiz is lost: calm, and the way on. After the skip quiz, back to the
 * lesson with the skipped exercises still there (the quiz is offered again);
 * after testing out, back to the chapter, nothing changed, or the quiz again.
 */
function QuizFailed({ run, unitId }: { run: LessonRun; unitId: string }) {
  const { t } = useTranslation('chapter')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
      <section aria-labelledby="stage-quiz-failed-title" data-quiz-failed={run.failed} className="flex max-w-[520px] flex-col items-center gap-4 text-center">
        {/* Losing the quiz is one of the four moments the marmot is for, and
          * it was the only one of them on this page without it: the heading
          * said "not this time" to an empty space. Thinking, like every other
          * setback here -- looking again, not disappointed. */}
        <Murmi mood="thinking" size="var(--murmi-state)" />
        <h2
          ref={heading}
          id="stage-quiz-failed-title"
          tabIndex={-1}
          className="m-0 text-on-sky outline-none"
          style={{ font: 'var(--t-title1)', letterSpacing: 'var(--t-title1-tracking)' }}
        >
          {t('quiz.failed.title')}
        </h2>
        <p className={cn('m-0 text-[17px]', bodyOnSky)}>{t('quiz.failed.body')}</p>
        <div className="flex flex-col items-center gap-2 pt-2 sm:flex-row sm:gap-5">
          {run.failed === 'skip' ? (
            <Button lift variant="onSky" size="large" onClick={run.backToLesson} style={{ minWidth: 200 }}>
              {t('quiz.failed.backToLesson')}
            </Button>
          ) : (
            <>
              <Button asChild lift variant="onSky" size="large" style={{ minWidth: 200 }}>
                <Link to={chapterPath(unitId)}>{t('stage.done.backToChapter')}</Link>
              </Button>
              <Button variant="onSkyPlain" onClick={run.restartQuiz}>
                {t('quiz.failed.retry')}
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

/**
 * The lesson is done: how far the chapter is now, and where to go on. Done by
 * passing a quiz, testing out or after skips, it also says that the star is
 * not lit by that alone (#81, #342).
 */
function LessonDone({
  lesson,
  unitId,
  chapter,
  doneBefore,
  testedOut,
}: {
  lesson: PracticeLesson
  unitId: string
  chapter: Chapter | null
  /** Lessons done when this one began, if the chapter was read then. */
  doneBefore?: number
  testedOut: boolean
}) {
  const { t } = useTranslation('chapter')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const next = chapter ? lessonAfter(chapter, lesson.id) : null
  const chapterTitle = chapter?.title ?? lesson.topic
  // This lesson is done now, whether or not the chapter was read since: when
  // that read fails, the chapter on hand is the one from before (#417).
  const done = chapter
    ? chapter.done + (chapter.lessons.some((item) => item.id === lesson.id && !item.extension && item.status !== 'completed') ? 1 : 0)
    : 0
  const allDone = chapter ? chapter.total > 0 && done >= chapter.total : false
  const share = chapter?.total ? done / chapter.total : 0
  const starProgress = useRising(share, chapter?.total && doneBefore !== undefined ? doneBefore / chapter.total : share)

  return (
    <div data-stage-done-page className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
      <section aria-labelledby="stage-done-title" data-stage-done className="flex max-w-[520px] flex-col items-center gap-4 text-center">
        {chapter && (
          <StarGlyph state="in_progress" size={96} progress={starProgress} />
        )}
        {/* Finishing is the fourth of the marmot's moments, and the chapter
          * page already draws exactly this pair a level up: at the telescope
          * while there is a lesson left to look at, cheering once the
          * chapter is whole. The star above says how far; this says how it
          * went. */}
        <Murmi mood={allDone ? 'cheering' : 'watching'} size={56} animated={allDone} />
        <h2
          ref={heading}
          id="stage-done-title"
          tabIndex={-1}
          className="m-0 text-on-sky outline-none"
          style={{ font: 'var(--t-title1)', letterSpacing: 'var(--t-title1-tracking)' }}
        >
          {t('stage.done.title')}
        </h2>
        {chapter && (
          <p data-stage-done-progress className={cn('m-0 text-[17px]', bodyOnSky)}>
            {allDone
              ? t('stage.done.allDone', { chapter: chapterTitle })
              : t('stage.done.progress', { done, total: chapter.total, chapter: chapterTitle })}
          </p>
        )}
        {testedOut && (
          <p className={cn('m-0 text-[15px]', bodyOnSky)}>
            {t('stage.done.testedOut')}
          </p>
        )}
        <div className="flex max-w-full flex-col items-center gap-2 pt-2 sm:flex-row sm:gap-5">
          {/* The last lesson leads to the star map, where the point lights: the
            * chapter in between was a step with nothing to do (#182). Its way
            * back stays, second. */}
          <Button asChild lift variant="onSky" size="large" className="max-w-full py-3" style={{ minWidth: 200, minHeight: BUTTON_SIZES.large.height, height: 'auto' }}>
            {next ? (
              <Link to={chapterPath(unitId, next.id)}>
                <span className="min-w-0 whitespace-normal leading-5 [overflow-wrap:anywhere]">{t('stage.done.next', { title: next.title })}</span>
              </Link>
            ) : allDone && chapter ? (
              <Link
                data-stage-done-to-map
                to={pathForTarget(chapter.subjectId, { layer: 'star', nebulaId: chapter.topicId, unitId: chapter.unitId })}
              >
                {t('stage.done.toMap')}
              </Link>
            ) : (
              <Link to={chapterPath(unitId)}>{t('stage.done.backToChapter')}</Link>
            )}
          </Button>
          {(next || allDone) && (
            <Link to={chapterPath(unitId)} className={plainOnSky}>
              {t('stage.done.backToChapter')}
            </Link>
          )}
        </div>
        {allDone && chapter?.star?.state === 'lit' && <NextStar unitId={chapter.unitId} />}
      </section>
    </div>
  )
}

/**
 * The star just lit leads on (#485): to the star its subject's system
 * recommendation is on now, straight into that star's card, with the same
 * sentence the card gives for why. Read from the sky already on hand -- the
 * chapter read it -- not asked for again. Nothing while the subject has no
 * recommendation, or while it is still on this star (the backend recomputes
 * it once the lighting is in).
 */
function NextStar({ unitId }: { unitId: string }) {
  const { t } = useTranslation('chapter')
  const { t: tMap } = useTranslation('starmap')
  const sky = useKnowledgeMapQuery().data
  if (!sky) return null
  const subjectId = subjectOfStar(sky, unitId)
  const star = subjectId
    ? sky.stars.find((candidate) => candidate.recommendation?.source === 'system' && subjectOfStar(sky, candidate.unitId) === subjectId)
    : undefined
  if (!star || !subjectId || star.unitId === unitId) return null
  const reason = recommendationReason(tMap, sky.stars, star.recommendation)
  return (
    <div data-stage-done-next-star className="flex max-w-full flex-col items-center gap-1">
      <Button asChild lift variant="onSky" className="max-w-full py-2" style={{ height: 'auto' }}>
        <Link to={pathForTarget(subjectId, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })}>
          <span className="min-w-0 whitespace-normal leading-5 [overflow-wrap:anywhere]">{t('stage.done.nextStar', { name: star.name })}</span>
        </Link>
      </Button>
      {reason && (
        <p data-stage-done-next-star-reason className={cn('m-0 text-[15px]', bodyOnSky)}>
          {reason}
        </p>
      )}
    </div>
  )
}

/**
 * `/star-quiz/:unitId`: the star quiz (#486), on the stage and in the manner
 * of the lesson quiz -- two hearts, no hint, no Ask, no skip. The paper and
 * every verdict are the backend's (`useStarQuizRun`). Passed, the whole star
 * is lit and the map celebrates it; lost, it can be taken again after a day,
 * and its lessons are the way on meanwhile.
 */
export function StarQuizStage({ unitId }: { unitId: string | undefined }) {
  const { t } = useTranslation('chapter')
  const chapterQuery = useChapter(unitId)
  const chapter = chapterQuery.status === 'ready' ? chapterQuery.chapter : null
  const run = useStarQuizRun(unitId)
  const side = useMediaQuery(STAGE_SIDE_QUERY)
  const arrived = useRef(true)
  const starPath = chapter
    ? pathForTarget(chapter.subjectId, { layer: 'star', nebulaId: chapter.topicId, unitId: chapter.unitId })
    : '/'
  const { challenge } = run

  return (
    <AppLayout bleed surface="sky">
      <div className="flex min-h-0 flex-1 flex-col">
        <StageWithAsk subjectId={chapter?.subjectId ?? ''} off={t('quiz.askOff')}>
          <StarQuizStrip run={run} chapter={chapter} starPath={starPath} side={side} />
          <StageShow view={run.starTrouble ? 'trouble' : stageView(run)}>
          {run.finished ? (
            <StarQuizPassed chapter={chapter} starPath={starPath} mistakes={run.passedMistakes ?? 0} />
          ) : run.starTrouble ? (
            <StarQuizTroubleView run={run} trouble={run.starTrouble} unitId={unitId} starPath={starPath} />
          ) : run.failed ? (
            <StarQuizFailed run={run} unitId={unitId} />
          ) : run.quizPending ? (
            <div className="flex items-center gap-2 p-6">
              <Murmi mood="reading" size="var(--murmi-inline)" />
              <p role="status" className={cn('m-0 text-[15px]', bodyOnSky)}>
                {t('starQuiz.drawing')}
              </p>
            </div>
          ) : challenge ? (
            <Exercise run={run} challenge={challenge} side={side} arrived={arrived} />
          ) : (
            // Nothing to ask and nothing said why: never a blank stage (#788),
            // but the way to open the paper again.
            <StarQuizTroubleView run={run} trouble={{ code: 'star_quiz_not_started', retryAt: null }} unitId={unitId} starPath={starPath} />
          )}
          </StageShow>
        </StageWithAsk>
      </div>
    </AppLayout>
  )
}

/** The strip under the bar: back to the star, which star and which question, the hearts. */
function StarQuizStrip({ run, chapter, starPath, side }: { run: StarQuizRun; chapter: Chapter | null; starPath: string; side: boolean }) {
  const { t } = useTranslation('chapter')
  const title = chapter?.title ?? ''
  const halo = run.quiz !== null && run.count > 0
  const where = [
    t('starQuiz.label'),
    run.count > 0 && run.quiz ? t('stage.questionOf', { question: run.position, questions: run.count }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div data-stage-strip className={strip} style={{ gridTemplateColumns: '1fr auto 1fr', padding: side ? '8px 20px' : '6px 8px' }}>
      <Link to={starPath} className={cn(plainOnSky, 'justify-self-start')} aria-label={t('starQuiz.backToStar', { star: title })}>
        <ChevronLeft size={side ? 18 : 24} strokeWidth={ICON.stroke} aria-hidden="true" />
        {side && (
          <span className="t-clamp-1 max-w-[220px]" title={title}>
            {title}
          </span>
        )}
      </Link>
      {/* As high with the halo as without it: the stage under it does not move as the paper comes or is over. */}
      <div className={cn('flex min-w-0 items-center justify-center', side ? 'flex-row gap-3.5' : 'flex-col gap-1')} style={{ minHeight: side ? 64 : 48 + 4 + 18 }}>
        <h1 className="sr-only">{t('starQuiz.heading', { star: title })}</h1>
        {halo && (
          <MotionFade name="halo" className="flex">
            <StarQuizHalo run={run} size={side ? 64 : 48} />
          </MotionFade>
        )}
        <MotionGlide id={String(halo)} role="heading" className="min-w-0">
          <p className="t-meta m-0 truncate font-semibold">
            <Numerals moving>{where}</Numerals>
          </p>
        </MotionGlide>
      </div>
      <div className="justify-self-end">{run.quiz && <Hearts left={run.quiz.hearts} total={run.quiz.total} />}</div>
    </div>
  )
}

/**
 * The star quiz's halo (card 136): the star it lights in the middle, ringed by
 * one arc for each question on this paper -- as many as the backend set, not a
 * fixed six. An arc answered right is lit gold; the one being asked is drawn a
 * little brighter than those ahead. How many are right is told in words too.
 */
export function StarQuizHalo({ run, size }: { run: StarQuizRun; size: number }) {
  const { t } = useTranslation('chapter')
  const count = run.count
  const total = run.quiz?.total ?? 0
  const mistakes = run.quiz ? Math.max(0, total - run.quiz.hearts) : 0
  const right = Math.max(0, Math.min(count, run.index - mistakes))
  const answered = Math.min(count, run.index)
  const stroke = Math.max(3, Math.round(size / 14))
  const radius = (size - stroke) / 2
  const round = 2 * Math.PI * radius
  // A gap between arcs a little wider than the stroke, so the round caps do not meet.
  const gap = count > 1 ? stroke * 1.6 : 0
  const arc = Math.max(0, round / count - gap)
  return (
    <span
      data-star-quiz-halo
      data-segments={count}
      data-lit={right}
      role="img"
      aria-label={t('stage136.halo', { right, count })}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        {Array.from({ length: count }, (_, index) => (
          <circle
            key={index}
            data-arc={index < right ? 'lit' : index === answered ? 'now' : 'dark'}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={stroke}
            strokeDasharray={`${arc} ${round - arc}`}
            strokeDashoffset={-(index * (round / count) + gap / 2)}
          />
        ))}
        {/* The gold runs along an arc as it is answered right, over the dark one (chapter.css). */}
        {Array.from({ length: count }, (_, index) => (
          <circle
            key={`gold-${index}`}
            data-arc-gold={index < right ? 'full' : 'none'}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={stroke}
            strokeDasharray={index < right ? `${arc} ${round - arc}` : `0.01 ${round - 0.01}`}
            strokeDashoffset={-(index * (round / count) + gap / 2)}
          />
        ))}
      </svg>
      {/* The star it lights: dark and ringed in gold until every arc is lit. */}
      <span
        data-star-quiz-star={right >= count && count > 0 ? 'lit' : 'dark'}
        className="rounded-full border-2 border-solid border-lit transition-[background-color] duration-[var(--motion-panel)] motion-reduce:transition-none"
        style={{
          width: Math.round(size * 0.42),
          height: Math.round(size * 0.42),
          background: right >= count && count > 0 ? 'var(--lit)' : 'var(--sky-2)',
        }}
      />
    </span>
  )
}

/**
 * One end of the star quiz: Murmi, a title that takes the keyboard, a
 * sentence, the way on, and under it what comes after (the next star, #578).
 */
function StarQuizEnd({
  name,
  mood,
  title,
  body,
  children,
  after,
}: {
  name: string
  mood: 'cheering' | 'clapping' | 'calm' | 'thinking'
  title: string
  body: string
  children: ReactNode
  after?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
      {/* A flat card on the sky (card 136): a raised solid, a hard cast, no glow. */}
      <section
        aria-labelledby={`star-quiz-${name}-title`}
        data-star-quiz-end={name}
        className="flex w-full max-w-[520px] flex-col items-center gap-4 rounded-[var(--corner-card)] border px-6 py-8 text-center"
        style={flatCard}
      >
        {/* Animated only at the big moment: the star lit by its quiz. */}
        <Murmi mood={mood} size="var(--murmi-state)" animated={mood === 'cheering' || mood === 'clapping'} />
        <h2
          ref={heading}
          id={`star-quiz-${name}-title`}
          tabIndex={-1}
          className="m-0 text-on-sky outline-none"
          style={{ font: 'var(--t-title1)', letterSpacing: 'var(--t-title1-tracking)' }}
        >
          {title}
        </h2>
        <p role={mood === 'thinking' ? 'alert' : undefined} className={cn('m-0 text-[17px]', bodyOnSky)}>
          {body}
        </p>
        <div className="flex flex-col items-center gap-2 pt-2 sm:flex-row sm:gap-5">{children}</div>
        {after}
      </section>
    </div>
  )
}

function StarQuizPassed({ chapter, starPath, mistakes }: { chapter: Chapter | null; starPath: string; mistakes: number }) {
  const { t } = useTranslation('chapter')
  return (
    <StarQuizEnd
      name="passed"
      // Every answer right is the big one; passed with a slip, well done (#592).
      mood={mistakes === 0 ? 'cheering' : 'clapping'}
      title={t('starQuiz.passed.title')}
      body={t('starQuiz.passed.body', { star: chapter?.title ?? '' })}
      // The whole star is lit, as at the end of its last lesson: the way on (#578).
      after={chapter && <NextStar unitId={chapter.unitId} />}
    >
      <Button asChild lift variant="onSky" size="large" style={{ minWidth: 200 }}>
        <Link to={starPath}>{t('starQuiz.passed.toMap')}</Link>
      </Button>
    </StarQuizEnd>
  )
}

function StarQuizFailed({ run, unitId }: { run: StarQuizRun; unitId: string | undefined }) {
  const { t, i18n } = useTranslation('chapter')
  const when = run.retryAt ? formatRetryAt(run.retryAt, i18n.language) : null
  return (
    <StarQuizEnd
      name="failed"
      mood="calm"
      title={t('starQuiz.failed.title')}
      body={when ? t('starQuiz.failed.body', { when }) : t('starQuiz.failed.bodyLater')}
    >
      {unitId && (
        <Button asChild lift variant="onSky" size="large" style={{ minWidth: 200 }}>
          <Link to={chapterPath(unitId)}>{t('starQuiz.failed.toLessons')}</Link>
        </Button>
      )}
    </StarQuizEnd>
  )
}

function StarQuizTroubleView({
  run,
  trouble,
  unitId,
  starPath,
}: {
  run: StarQuizRun
  trouble: NonNullable<StarQuizRun['starTrouble']>
  unitId: string | undefined
  starPath: string
}) {
  const { t, i18n } = useTranslation('chapter')
  const when = trouble.retryAt ? formatRetryAt(trouble.retryAt, i18n.language) : null
  const body =
    trouble.code === 'star_quiz_cooling_down' && when
      ? t('starQuiz.trouble.coolingUntil', { when })
      : t(starQuizTroubleKey(trouble.code))
  return (
    <StarQuizEnd name="trouble" mood="thinking" title={t('stage.trouble.title')} body={body}>
      {starQuizTroubleIsRestartable(trouble.code) ? (
        <>
          <Button lift variant="onSky" size="large" onClick={run.restartQuiz} style={{ minWidth: 200 }}>
            {t('starQuiz.trouble.restart')}
          </Button>
          <Link to={starPath} className={plainOnSky}>
            {t('starQuiz.backToMap')}
          </Link>
        </>
      ) : trouble.code === 'star_quiz_cooling_down' && unitId ? (
        <>
          <Button asChild lift variant="onSky" size="large" style={{ minWidth: 200 }}>
            <Link to={chapterPath(unitId)}>{t('starQuiz.failed.toLessons')}</Link>
          </Button>
          <Link to={starPath} className={plainOnSky}>
            {t('starQuiz.backToMap')}
          </Link>
        </>
      ) : (
        <Button asChild lift variant="onSky" size="large" style={{ minWidth: 200 }}>
          <Link to={starPath}>{t('starQuiz.backToMap')}</Link>
        </Button>
      )}
    </StarQuizEnd>
  )
}
