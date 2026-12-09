/*
 * The third layer: one star in HTML/SVG (#11 points 3 and 4, #72 point 5) --
 * its skills, progress, recommendation and review marker, and the way into
 * its chapter. A flat card with a hard cast (card 136) beside the map on a
 * wide screen; on a phone the same card is a sheet along the bottom
 * (`StarSheet`, #139), built from the pieces below.
 *
 * One gold button, the next step into the chapter; the review and the star
 * quiz are quieter rows under it (icon, words, arrow), and the skills a row
 * of small dotted tags.
 */
import { ChevronLeft, ChevronRight, RotateCcw, Sparkles } from 'lucide-react'
import type { MouseEvent, ReactNode, RefObject } from 'react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { JumpState } from '@/features/chapter/jump'
import { skillPath } from '@/features/chapter/useChapter'
import { starQuizPath } from '@/features/chapter/useChapter'
import { formatRetryAt } from '@/features/chapter/useStarQuizRun'
import { Button } from '@/components/base'
import { ExtensionTag, SkillDot, SkillHints } from '@/features/starmap/components/SkillHints'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { recommendationReason } from '@/features/starmap/components/labels'
import { isQuestionType, prerequisiteHints } from '@/features/starmap/model/skillPractice'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { pathForTarget } from '@/features/starmap/view/layers'
import type { ReviewReturnState } from '@/features/starmap/view/reviewReturn'
import { nebulaCounts, orderedStars, starLook, subjectOfNebula, type Nebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { cn } from '@/lib/utils'

export type StarCardProps = {
  map: StarMap
  demo?: boolean
  star: Star
  nebula: Nebula
  reducedMotion: boolean
}

/** The id of the star's name: the card (or sheet) is labelled by it. */
export const STAR_TITLE_ID = 'starmap-star-title'

/**
 * What a star's card says and where its main action leads: the chapter, by
 * the jump from `glyph` (#50 point 5), or nothing for the preview's
 * placeholder stars. A star with prerequisites not lit yet opens all the same
 * (ADR 0004).
 */
export function useStarCardAction(star: Star, demo: boolean, glyph: RefObject<HTMLElement | null>) {
  const { t } = useTranslation('starmap')
  const navigate = useNavigate()
  const chapterTo = `/chapter/${encodeURIComponent(star.unitId)}`

  // Into the chapter by the jump (#50 point 5): it starts at this star.
  // A click that opens a new tab or window stays the link's own.
  function jump(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const rect = glyph.current?.getBoundingClientRect()
    if (!rect) return
    event.preventDefault()
    const state: JumpState = { jump: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } }
    navigate(chapterTo, { state })
  }

  const action =
    // In the design preview only the demo knowledge point has a chapter; a placeholder star has none.
    demo && star.chapter.lessonCount === 0
      ? null
      : star.state === 'lit'
        ? t('star.open')
        : star.state === 'in_progress'
          ? t('star.continue')
          : t('star.start')
  return { action, chapterTo, jump }
}

/**
 * The map's own query (`?points=`, the dev switches) on a path inside the map,
 * as the map's other links keep it (#123): the card's links lead back into
 * the same sky (#146, round three C7 of #142), on a wide screen and a phone.
 */
function useMapPath() {
  const { search } = useLocation()
  return (path: string) => path + search
}

/** The card's way back: the star's nebula (the card closes; the camera stays, #134). */
export function StarCardBack({ map, nebula }: { map: StarMap; nebula: Nebula }) {
  const { t } = useTranslation('starmap')
  const here = useMapPath()
  return (
    <Link
      data-star-back
      to={here(pathForTarget(subjectOfNebula(map, nebula.topicId), { layer: 'nebula', nebulaId: nebula.topicId }))}
      className="inline-flex min-h-11 min-w-0 items-center gap-1 self-start text-[15px] font-semibold text-[color:var(--on-sky-plain)] hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <ChevronLeft size={18} strokeWidth={1.6} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{t('nav.backToNebula', { nebula: nebula.name })}</span>
    </Link>
  )
}

/** Which star of its nebula this is, in course order, and how many it has (card 136). */
export function useStarPlace(map: StarMap, star: Star) {
  const inNebula = orderedStars(map).filter((candidate) => candidate.nebulaId === star.nebulaId)
  return { index: inNebula.findIndex((candidate) => candidate.unitId === star.unitId) + 1, total: nebulaCounts(map.stars, star.nebulaId).total }
}

/** The star's state as a small pill: gold while it is being learned or lit, quiet otherwise. */
export function StarStatePill({ star }: { star: Star }) {
  const { t } = useTranslation('starmap')
  const warm = star.state === 'lit' || star.state === 'in_progress'
  return (
    <span
      data-star-state-pill={star.state}
      className={cn(
        'inline-flex h-7 shrink-0 items-center rounded-[var(--corner-pill)] border border-solid px-2.5 text-[13px] font-bold whitespace-nowrap',
        warm
          ? 'border-[color:var(--shell136-gold-deep)] bg-[color:var(--shell136-gold-tint)] text-[color:var(--shell136-gold)]'
          : 'border-[color:var(--shell136-line-strong)] text-[color:var(--on-sky-text-body)]',
      )}
    >
      {t(`state.${star.state}`)}
    </span>
  )
}

/** The star's lessons as segments, lit as far as the student has come (card 136); one bar past twelve. */
export function StarCardProgress({ star, demo = false }: { star: Star; demo?: boolean }) {
  const { t } = useTranslation('starmap')
  const { lessonCount, lessonsDone } = star.chapter
  if (demo && lessonCount === 0) return <p className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]">{t('demo.emptyStar')}</p>
  const percent = Math.round(Math.max(0, Math.min(1, star.progress)) * 100)
  const segments = lessonCount > 0 && lessonCount <= 12 ? lessonCount : 0
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-label={t('star.lessons', { done: lessonsDone, total: lessonCount })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        data-star-progress={segments > 0 ? 'segments' : 'bar'}
        className="flex h-1.5 gap-1.5"
      >
        {segments > 0 ? (
          Array.from({ length: segments }, (_, index) => (
            <span
              key={index}
              className={cn('h-full flex-1 rounded-[var(--corner-pill)]', index < lessonsDone ? 'bg-[color:var(--shell136-gold)]' : 'bg-[color:var(--shell136-line-strong)]')}
            />
          ))
        ) : (
          <span className="h-full flex-1 overflow-hidden rounded-[var(--corner-pill)] bg-[color:var(--shell136-line-strong)]">
            <span className="block h-full rounded-[var(--corner-pill)] bg-[color:var(--shell136-gold)]" style={{ width: `${percent}%` }} />
          </span>
        )}
      </div>
      <p className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]">{t('star.lessons', { done: lessonsDone, total: lessonCount })}</p>
    </div>
  )
}

/** The one gold button (card 136): into the chapter, the next lesson named under the action on a wide card. */
export function StarCardPrimary({
  star,
  action,
  chapterTo,
  jump,
  compact = false,
}: {
  star: Star
  action: string
  chapterTo: string
  jump: (event: MouseEvent<HTMLAnchorElement>) => void
  compact?: boolean
}) {
  const { t } = useTranslation('starmap')
  const noteId = useId()
  const next = compact ? null : star.chapter.nextLesson
  return (
    <Button
      asChild
      lift
      variant="onSky"
      size="regular"
      className={cn('starmap-gold', compact ? 'shrink-0' : 'w-full justify-between gap-3 text-left whitespace-normal')}
      // Two lines on a wide card: as tall as its words, never under the roomy floor.
      style={compact ? undefined : { height: 'auto', paddingInline: 'var(--space-20)', paddingBlock: 'var(--space-12)' }}
    >
      {/* Named by the action; the next lesson describes it. */}
      <Link to={chapterTo} onClick={jump} data-star-primary aria-describedby={next ? noteId : undefined}>
        {compact ? (
          action
        ) : (
          <>
            <span className="flex min-w-0 flex-col items-start gap-1">
              <span className="text-[17px] font-extrabold leading-tight">{action}</span>
              {next && (
                <span id={noteId} aria-hidden="true" className="text-[13px] font-bold leading-tight">
                  {t('shell136.nextNote', { title: next.title })}
                </span>
              )}
            </span>
            <ChevronRight size={20} strokeWidth={2} aria-hidden="true" className="shrink-0" />
          </>
        )}
      </Link>
    </Button>
  )
}

/** A quieter way on under the gold button: an icon, the words and an arrow (card 136). The note describes it; the name is its title. */
function StarCardRow({
  icon,
  title,
  note,
  children,
}: {
  icon: ReactNode
  title: string
  note?: string
  children: (row: { className: string; content: ReactNode; describedBy?: string }) => ReactNode
}) {
  const noteId = useId()
  const content = (
    <>
      <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--shell136-ask-tint)] text-[color:var(--shell136-ask)]">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-bold leading-snug">{title}</span>
        {note && (
          <span id={noteId} aria-hidden="true" className="text-[13px] leading-snug text-[color:var(--on-sky-text-body)]">
            {note}
          </span>
        )}
      </span>
      <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-[color:var(--on-sky-text-body)]" />
    </>
  )
  return children({
    className:
      'flex min-h-14 w-full items-center gap-3 rounded-[var(--corner-list)] border border-solid border-[color:var(--shell136-line)] bg-[color:var(--shell136-chip)] px-3 py-2 text-left text-on-sky no-underline hover:border-[color:var(--shell136-line-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    content,
    describedBy: note ? noteId : undefined,
  })
}

/** The quieter ways on (card 136): review the cards due, and the star quiz. */
export function StarCardMoves({ map, demo = false, star }: { map: StarMap; demo?: boolean; star: Star }) {
  const { t } = useTranslation('starmap')
  const here = useMapPath()
  const quiz = star.state !== 'lit' && !(demo && star.chapter.lessonCount === 0)
  if (star.reviewDue <= 0 && !quiz) return null
  // The review's way back is to this star, not to the whole sky (#411).
  const reviewFrom: ReviewReturnState = {
    star: here(pathForTarget(subjectOfNebula(map, star.nebulaId), { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })),
  }
  return (
    <div data-star-moves className="flex flex-col gap-2">
      {star.reviewDue > 0 && (
        <StarCardRow icon={<RotateCcw size={18} strokeWidth={1.8} />} title={t('star.review', { count: star.reviewDue })} note={t('shell136.reviewNote')}>
          {({ className, content, describedBy }) => (
            <Link to={`/review/${encodeURIComponent(star.unitId)}`} state={reviewFrom} data-star-review aria-describedby={describedBy} className={className}>
              {content}
            </Link>
          )}
        </StarCardRow>
      )}
      {quiz && <StarQuizEntry star={star} />}
    </div>
  )
}

/** Everything a card says under its gold button: the quieter ways on, markers, skills, what to learn first. */
export function StarCardDetails({ map, demo = false, star }: { map: StarMap; demo?: boolean; star: Star }) {
  const { t } = useTranslation('starmap')
  const here = useMapPath()
  const { lessonCount, lessonsDone } = star.chapter
  // What to learn first (前置未点亮): a suggestion, in the order the curriculum
  // states it; one the sky does not hold has nowhere to lead and is left out.
  const prerequisites = star.unlitPrerequisiteIds
    .map((unitId) => map.stars.find((candidate) => candidate.unitId === unitId))
    .filter((candidate): candidate is Star => candidate !== undefined)
  const allLessonsDone = lessonCount > 0 && lessonsDone >= lessonCount
  // Small stars as question types (#501) are listed one per line, each with its hints.
  const questionTypes = star.skills.some((skill) => isQuestionType(skill, star.unitId))
  const { retrySkills } = useStarMapSource()
  // Why the system recommends it (#485); a teacher's recommendation says nothing more.
  const reason = recommendationReason(t, map.stars, star.recommendation)

  return (
    <>
      <StarCardMoves map={map} demo={demo} star={star} />

      {star.state === 'lit' && star.litAtSource === 'quiz' && (
        <p data-lit-by-quiz className="m-0 text-[13px] text-on-sky">
          {t('star.quiz.litByQuiz')}
        </p>
      )}

      {(star.recommendation || star.reviewDue > 0 || star.unmetExercises > 0) && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-on-sky">
          {star.recommendation && <li>{t('marker.recommended')}</li>}
          {reason && <li data-recommendation-reason>{reason}</li>}
          {star.state === 'in_progress' && star.unmetExercises > 0 && (
            <li>
              {allLessonsDone
                ? t('star.unmet', { count: star.unmetExercises })
                : t('star.unmetPartial', { count: star.unmetExercises })}
            </li>
          )}
          {star.state === 'in_progress' && star.unmetExercises > 0 && allLessonsDone && <li data-star-quiz-also>{t('star.quiz.alsoTest')}</li>}
          {star.reviewDue > 0 && <li>{t('marker.reviewDue', { count: star.reviewDue })}</li>}
        </ul>
      )}

      {/* A skeleton's star whose small stars are on their way, not a star without any (#503). */}
      {star.skillsKnown === false && !star.skillsFailed && (
        <p data-skills-loading role="status" className="m-0 text-[13px] text-[color:var(--on-sky-text-caption)]">
          {t('star.skillsLoading')}
        </p>
      )}
      {star.skillsFailed && (
        <div data-skills-failed className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[color:var(--on-sky-text-body)]">
          <p role="alert" className="m-0">{t('star.skillsFailed')}</p>
          <button
            type="button"
            onClick={retrySkills}
            className="inline-flex min-h-11 items-center bg-transparent p-0 font-semibold text-[color:var(--on-sky-plain)] underline decoration-white/40 underline-offset-2 hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('star.skillsRetry')}
          </button>
        </div>
      )}

      {star.skills.length > 0 && (
        <section aria-labelledby="starmap-star-skills" className="flex flex-col gap-1.5">
          <h2 id="starmap-star-skills" className="m-0 text-[13px] font-semibold text-[color:var(--on-sky-text-body)]">
            {t('star.skills')}
          </h2>
          {/* Compact dotted tags (card 136); a question type keeps its own line for its hints. */}
          <ul className={cn('m-0 flex list-none gap-1.5 p-0', questionTypes ? 'flex-col items-start' : 'flex-wrap')}>
            {star.skills.map((skill) => (
              <li key={skill.skillId} data-skill={skill.skillId} className="flex max-w-full flex-col gap-0.5 text-[13px] text-on-sky">
                <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-[var(--corner-pill)] border border-solid border-[color:var(--shell136-line)] bg-[color:var(--shell136-chip)] py-0.5 pr-2.5 pl-2">
                  <SkillDot skill={skill} />
                  <span className="sr-only">{t(skill.lit ? 'star.skillLit' : 'star.skillDark', { name: skill.name })}</span>
                  {/* A question type is a way into practice (#501); a ZAP skill is a name. */}
                  {isQuestionType(skill, star.unitId) && !(demo && lessonCount === 0) ? (
                    <Link
                      to={skillPath(star.unitId, skill.skillId)}
                      aria-label={t('star.practise', { name: skill.name })}
                      className="inline-flex min-h-8 items-center font-semibold text-on-sky underline decoration-white/30 underline-offset-2 hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {skill.name}
                    </Link>
                  ) : (
                    <span aria-hidden="true">{skill.name}</span>
                  )}
                  {skill.extension && <ExtensionTag />}
                </span>
                <SkillHints
                  className="pl-3.5"
                  hints={prerequisiteHints(skill, star.unitId, map)}
                  to={(target) =>
                    target.nebulaId
                      ? here(pathForTarget(subjectOfNebula(map, target.nebulaId), { layer: 'star', nebulaId: target.nebulaId, unitId: target.unitId }))
                      : null
                  }
                />
              </li>
            ))}
          </ul>
          {star.skills.some((skill) => skill.extension) && (
            <p data-skill-legend className="m-0 inline-flex items-center gap-1.5 text-[12px] text-[color:var(--on-sky-text-caption)]">
              <SkillDot skill={{ lit: false, extension: true }} />
              {t('star.extensionNote')}
            </p>
          )}
        </section>
      )}

      {prerequisites.length > 0 && (
        <section aria-labelledby="starmap-star-prerequisites" className="flex flex-col gap-1">
          <h2 id="starmap-star-prerequisites" className="m-0 text-[13px] font-semibold text-[color:var(--on-sky-text-body)]">
            {t('star.prerequisites')}
          </h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {prerequisites.map((before) => (
              <li key={before.unitId}>
                <Link
                  to={here(pathForTarget(subjectOfNebula(map, before.nebulaId), { layer: 'star', nebulaId: before.nebulaId, unitId: before.unitId }))}
                  className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[color:var(--on-sky-plain)] hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {before.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/**
 * 「我会了，测一下」(#486): the star quiz, for every star not lit, whatever its
 * lessons or prerequisites -- a quieter row under the gold button (card 136).
 * After a lost one the backend says when it can be taken again
 * (`starQuizRetryAt`); until then the button is there, off, with the time
 * beside it.
 */
function StarQuizEntry({ star }: { star: Star }) {
  const { t, i18n } = useTranslation('starmap')
  const noteId = useId()
  const retryAt = star.starQuizRetryAt ? Date.parse(star.starQuizRetryAt) : Number.NaN
  if (star.starQuizRetryAt && retryAt > Date.now()) {
    return (
      <div className="flex flex-col items-start gap-1" data-star-quiz-cooling>
        <Button variant="onSkyPlain" disabled aria-describedby={noteId}>
          {t('star.quiz.take')}
        </Button>
        <p id={noteId} className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]">
          {t('star.quiz.cooling', { when: formatRetryAt(star.starQuizRetryAt, i18n.language) })}
        </p>
      </div>
    )
  }
  return (
    <StarCardRow icon={<Sparkles size={18} strokeWidth={1.8} />} title={t('star.quiz.take')} note={t('shell136.quizNote')}>
      {({ className, content, describedBy }) => (
        <Link to={starQuizPath(star.unitId)} data-star-quiz-take aria-describedby={describedBy} className={className}>
          {content}
        </Link>
      )}
    </StarCardRow>
  )
}

/**
 * Where the wide card stands, CSS px (#638). It was centred on the stage at 48
 * px from the right, as tall as its details: at 1280 x 800 its "Continue" went
 * under the docked Ask composer (a press on its left half sent the draft), and
 * the zoom pair sat over its lower corner.
 *
 * Now it keeps to the band between the page's controls: 12 px under the top
 * line (as `controlBands` does: 76, or the measured line when that is lower,
 * and under the demo line) and 12 px over the docked composer
 * (`--page-bottom-inset`). Centred in that band; taller than it, the details
 * scroll and the head and its gold button stay in sight. Since card 136 the
 * zoom folds into the status strip at the top, so the card keeps the stage's
 * own 24 px margin on the right.
 */
export const STAR_CARD_PLACE = {
  /** The stage's margin, as the status strip above keeps. */
  right: 24,
  top: 'max(calc(76px + var(--starmap-notice-height, 0px)), calc(var(--starmap-top-line, 0px) + 12px))',
  bottom: 'calc(var(--page-bottom-inset, 0px) + 12px)',
} as const

/** The star's card on a wide screen: beside the map, every detail at once. */
export function StarCard({ map, demo = false, star, nebula, reducedMotion }: StarCardProps) {
  const { t } = useTranslation('starmap')
  const glyph = useRef<HTMLDivElement>(null)
  const { action, chapterTo, jump } = useStarCardAction(star, demo, glyph)
  const place = useStarPlace(map, star)

  return (
    <article
      aria-labelledby={STAR_TITLE_ID}
      // Focusable from code: a star asked for from Ask opens with its card focused (#487).
      tabIndex={-1}
      data-star-card
      // Inset on both sides, as tall as its content at most: the auto margins centre it in the band.
      className="starmap-flat pointer-events-auto absolute my-auto flex h-fit w-[360px] flex-col gap-3 rounded-[var(--corner-card)] p-5 text-on-sky"
      style={{
        right: STAR_CARD_PLACE.right,
        top: STAR_CARD_PLACE.top,
        bottom: STAR_CARD_PLACE.bottom,
        // A fit-content height is not held to the band by its insets: the band's height, said outright.
        maxHeight: `calc(100% - ${STAR_CARD_PLACE.top} - ${STAR_CARD_PLACE.bottom})`,
      }}
    >
      <div data-star-card-head className="flex shrink-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <StarCardBack map={map} nebula={nebula} />
          {place.index > 0 && (
            <span className="shrink-0 text-[12px] font-bold tracking-[0.06em] text-[color:var(--on-sky-text-caption)]">{t('shell136.starOf', place)}</span>
          )}
        </div>

        <div className="flex items-center gap-3.5">
          <div ref={glyph} className="shrink-0">
            <StarGlyph
              state={starLook(star)}
              size={64}
              progress={star.progress}
              recommended={Boolean(star.recommendation)}
              reviewDue={star.reviewDue > 0}
              breathe={!reducedMotion && Boolean(star.recommendation)}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <h1 id={STAR_TITLE_ID} className="m-0 text-[22px] font-bold leading-tight tracking-[-0.3px] text-on-sky">
              {star.name}
            </h1>
            <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[color:var(--on-sky-text-body)]">
              <span>{nebula.name}</span>
              <StarStatePill star={star} />
            </p>
          </div>
        </div>

        <StarCardProgress star={star} demo={demo} />
      </div>

      {action && (
        <div data-star-card-action className="shrink-0">
          <StarCardPrimary star={star} action={action} chapterTo={chapterTo} jump={jump} />
        </div>
      )}

      {/*
        Taller than the band, the details scroll; the head and its gold button
        stay in sight above them. The padding reaches the card's edge, so a
        focus ring is not clipped.
      */}
      <div data-star-card-scroll className="-mx-5 -mb-5 flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">
        <StarCardDetails map={map} demo={demo} star={star} />
      </div>
    </article>
  )
}
