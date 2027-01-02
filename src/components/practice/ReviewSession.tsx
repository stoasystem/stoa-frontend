/**
 * The questions that have come back round.
 *
 * A student answers here rather than being sent to the lesson they came from,
 * because the point is the question, not the lesson. Each answer reschedules
 * the question on the server, so the list shortens as it is worked through.
 *
 * Every kind of question has to be answerable here, not just the ones with
 * options: a review that drew only `multiple_choice` left a typed question
 * with nothing but a Check button under it, so the question could never leave
 * the list (card 124). Each card is the practice stage's own: its glass, its
 * `AnswerInput` and `FeedbackCard` (`@/features/chapter/answerControls`) and
 * its buttons, so a question that comes back looks and answers as it did in
 * its lesson (#181: the review had drawn outlined buttons and a grey box).
 *
 * Card 136: a queue on the left and one question on the right; on a phone
 * the queue folds into a row across the top. Only the question on screen and
 * the next one are on the page, and any card holding what cannot be kept
 * off it (an answer on its way or not recorded, a reading text or drawing
 * once seen); the others keep what was answered and checked here, and come back
 * with it (#969: twenty cards on the page made every Next slow on a slow phone).
 *
 * Colour: nothing here names one. The page puts `data-surface="sky"` and
 * `data-review-surface` round this subtree, and the one remap in
 * brand-tokens.css points the light names these classes use at their sky
 * values, so the card, the options, the fields, the badge and the feedback
 * all darken together (#125). Where a class had an alpha the gate cannot
 * read (`bg-primary/10`, `bg-muted/40`), it is the whole token now, so what
 * `check:contrast` rates is what the screen shows.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { Button } from '@/components/base'
import { EmptyState } from '@/components/common/EmptyState'
import { Numerals } from '@/components/common/Numerals'
import { answerFilled } from '@/components/practice/practiceLessonReducer'
import { AnswerInput, BankText, bodyOnSky, drawnOnGrid, FeedbackCard, figureChoices, glass, SpokenMath, StandardDrawing, type AnswerValue } from '@/features/chapter/answerControls'
import { ExerciseFigure } from '@/features/chapter/ExerciseFigure'
import { ExercisePassage } from '@/features/chapter/ExercisePassage'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'
import { useDueReviewQuery } from '@/hooks/practice/useReviewQueries'
import { useSubmitChallengeAnswerMutation } from '@/hooks/practice/useSubmitChallengeAnswerMutation'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { cn } from '@/lib/utils'
import { asItOpens, MotionLabel, MotionPlace, MotionTurn, MotionUnfold, useOnward } from '@/motion'
import type { PracticeAnswerResult, ReviewCard, ReviewReason } from '@/types/practice'

/** The kinds that are answered by picking from what the card carries. */
const FROM_OPTIONS = ['multiple_choice', 'multi_select', 'ordering']

type Verdict = 'right' | 'wrong'

/**
 * 判题后把反馈到「下一题」整段滚进视口：卡底在视口下方时往上推，
 * 但反馈的开头不推到顶栏下面。
 */
export function revealAnswered(card: HTMLElement | null, start: HTMLElement | null, reducedMotion: boolean) {
  if (!card || !start) return
  const reveal = (share: number, behavior: ScrollBehavior) => {
    const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-16')) || 0
    const below = card.getBoundingClientRect().bottom + gap - window.innerHeight
    if (below <= 0) return
    const bar = document.querySelector('[data-top-bar]')?.getBoundingClientRect().bottom ?? 0
    const delta = Math.min(below, start.getBoundingClientRect().top - bar - gap) * share
    if (delta <= 0) return
    window.scrollBy?.({ top: delta, behavior })
  }
  // 反馈还在张开：腾出多少地方就滚多少，和它是同一个动作
  if (asItOpens(start, (share) => reveal(share, 'auto'))) return
  reveal(1, reducedMotion ? 'auto' : 'smooth')
}

/** Nothing picked yet: an empty order, an empty set of options (stoa-backend#593), or no text. */
const emptyAnswer = (type: string): AnswerValue => (type === 'ordering' || type === 'multi_select' ? [] : '')

export function ReviewSession({ unitId }: { unitId?: string } = {}) {
  const { t } = useTranslation('practice')
  const queryClient = useQueryClient()
  // With a knowledge point named, the server selects before it cuts a page,
  // so what opens here is what its star said was due (stoa-backend#70).
  const dueQuery = useDueReviewQuery({ unitId })
  const cards = dueQuery.data?.items ?? []

  // Every answer reschedules its question, so the list this session opened
  // with is out of date once one is sent. It stays on screen while the student
  // is here - each card keeps its feedback - but it must not outlive the
  // session: kept in the cache, a star opened again within the minute served
  // the same card from it and the student answered it a second time (#264).
  // Dropped rather than marked stale, because a stale list is still drawn
  // while it refetches, and a card drawn can be answered.
  const answered = useRef(false)
  const onAnswer = useCallback(() => {
    answered.current = true
  }, [])
  const [currentId, setCurrentId] = useState<string | null>(null)
  // How the question on screen was come to: with Next it follows the last one, whatever its number; picked, it lies where the queue has it.
  const [came, setCame] = useState<'next' | 'picked'>('picked')
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({})
  // What each card had answered and been told, for when it comes back on the page (#969).
  const kept = useRef(new Map<string, Kept>())
  const onKeep = useCallback((challengeId: string, state: Kept) => {
    kept.current.set(challengeId, state)
  }, [])
  // A card holding what `kept` cannot stays on the page (#969 review): an answer on its way (its
  // verdict), one that could not be recorded (its message), a reading text or drawing once seen (their own state).
  const [holding, setHolding] = useState<ReadonlySet<string>>(() => new Set())
  const onHolding = useCallback((challengeId: string, now: boolean) => {
    setHolding((known) => {
      if (known.has(challengeId) === now) return known
      const next = new Set(known)
      if (now) next.add(challengeId)
      else next.delete(challengeId)
      return next
    })
  }, [])
  const onVerdict = useCallback((challengeId: string, verdict: Verdict) => {
    setVerdicts((known) => (known[challengeId] === verdict ? known : { ...known, [challengeId]: verdict }))
  }, [])
  useEffect(
    () => () => {
      if (answered.current) {
        queryClient.removeQueries({ queryKey: [...practiceQueryKeys.all, 'review-due'] })
        // And the totals the map's review reminder reads (#593): back on the map it reads them again,
        // rather than whistling about cards just answered.
        queryClient.removeQueries({ queryKey: practiceQueryKeys.reviewSummary() })
      }
    },
    [queryClient],
  )

  const currentIndex = Math.max(0, cards.findIndex((card) => card.challengeId === currentId))
  const current = cards[currentIndex]
  // The next one not answered yet, after this one and round again.
  const nextIndex = [...cards.keys()]
    .map((offset) => (currentIndex + 1 + offset) % cards.length)
    .find((index) => index !== currentIndex && !verdicts[cards[index].challengeId])
  // The one Next shows is laid out ahead, out of sight (`laidOut`), so that Next has only to show it
  // (#969). It is put on the page once the page is still: built in the click, or while a card turns,
  // it would be laid out there.
  const nextId = nextIndex === undefined ? undefined : cards[nextIndex].challengeId
  const [ready, setReady] = useState<string | undefined>(undefined)
  const turning = useRef(false)
  const latestNext = useRef(nextId)
  useLayoutEffect(() => {
    latestNext.current = nextId
  })
  useEffect(() => {
    if (!turning.current) setReady(nextId)
  }, [nextId])
  const onTurning = useCallback((moving: boolean) => {
    turning.current = moving
    if (!moving) setReady(latestNext.current)
  }, [])

  if (dueQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">{t('review.loading')}</p>
  }

  // Only a list that never arrived is an error. One on screen stays when a
  // read behind it fails -- a language switch reads everything again, so does
  // a reconnect -- and with it the answers typed and the feedback (#457).
  if (dueQuery.isError && !dueQuery.data) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="m-0 text-sm text-destructive">{t('review.loadFailed')}</p>
        <Button
          lift
          variant="onSky"
          disabled={dueQuery.isFetching}
          onClick={() => void dueQuery.refetch()}
        >
          <RotateCcw size={16} aria-hidden="true" />
          {t('tryAgain')}
        </Button>
      </div>
    )
  }

  // No Try again here: a list read again drops the questions already
  // answered, and their feedback with them.
  const refreshFailed = dueQuery.isError ? (
    <p role="alert" className="m-0 text-sm text-destructive">{t('review.refreshFailed')}</p>
  ) : null

  if (cards.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          title={t('review.emptyTitle')}
          description={t('review.emptyBody')}
        />
        {refreshFailed}
      </div>
    )
  }

  const goTo = (index: number, how: 'next' | 'picked') => {
    setCurrentId(cards[index].challengeId)
    setCame(how)
  }

  // A queue of one is only the question: it is drawn alone.
  const queued = cards.length > 1
  // 服务端一轮最多给 20 题，星上的数是该知识点全部到期数
  const total = dueQuery.data?.dueCount ?? 0
  const dueLine = (
    <p data-review-due className="t-meta m-0 font-semibold">
      <Numerals>{total > cards.length ? t('review136.dueOfTotal', { shown: cards.length, total }) : t('review.due', { count: cards.length })}</Numerals>
    </p>
  )

  return (
    <div data-review-layout className={cn('grid gap-5', queued && 'lg:grid-cols-3 lg:items-start')}>
      {queued ? (
        <nav aria-label={t('review136.queueLabel')} className="flex min-w-0 flex-col gap-2">
          {dueLine}
          <QueueRow currentIndex={currentIndex}>
            {cards.map((card, index) => (
              <li key={card.challengeId} className="shrink-0 lg:shrink">
                <QueueItem
                  card={card}
                  index={index}
                  current={index === currentIndex}
                  verdict={verdicts[card.challengeId]}
                  onPick={() => goTo(index, 'picked')}
                />
              </li>
            ))}
          </QueueRow>
        </nav>
      ) : (
        dueLine
      )}
      <div className={cn('flex min-w-0 flex-col gap-4', queued && 'lg:col-span-2')}>
        {refreshFailed}
        <CardTurn id={current.challengeId} index={currentIndex} next={came === 'next'} onTurning={onTurning}>
        {cards.map((card, index) => (
          // On the page: the one on screen, the next once the page is still (Next shows it at once), and any holding what `kept` cannot.
          index === currentIndex || (index === nextIndex && ready === card.challengeId) || holding.has(card.challengeId) ? (
          <ReviewQuestion
            key={card.challengeId}
            card={card}
            unitId={unitId}
            hidden={card !== current}
            laidOut={card !== current && index === nextIndex}
            takesKeyboard={came === 'next'}
            kept={kept.current.get(card.challengeId)}
            onKeep={onKeep}
            onHolding={onHolding}
            onAnswer={onAnswer}
            onVerdict={onVerdict}
            next={
              card === current && verdicts[card.challengeId] && nextIndex !== undefined ? (
                <Button
                  lift
                  variant={verdicts[card.challengeId] === 'right' ? 'onSky' : 'onSkyPlain'}
                  data-review-next
                  className="self-start"
                  onClick={() => goTo(nextIndex, 'next')}
                >
                  {t('review136.next')}
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              ) : null
            }
          />
          ) : null
        ))}
        </CardTurn>
      </div>
    </div>
  )
}

/** One question for another, as on the lesson stage: the last goes off, this one follows; picked further up the queue, it comes from the other side. */
function CardTurn({ id, index, next, onTurning, children }: { id: string; index: number; next: boolean; onTurning: (moving: boolean) => void; children: ReactNode }) {
  const [at, setAt] = useState({ index, way: 1 as 1 | -1 })
  const way = at.index === index ? at.way : next || index > at.index ? 1 : -1
  if (at.index !== index) setAt({ index, way })
  const order = useOnward(id, way)
  return (
    // What is on its way out may be longer: that is not for the page to scroll to. Cut a little beside the card, short of the queue.
    <MotionPlace id={id} role="step" className="relative -mx-4 min-w-0 overflow-x-clip px-4 [contain:layout] lg:has-[>[data-motion-copy]]:[mask:var(--review-card-mask)]" style={{ '--review-card-mask': CARD_MASK } as CSSProperties}>
      <MotionTurn id={id} role="step" order={order} shows="[data-review-card]:not([hidden])" className="relative" onMoving={onTurning}>
        {children}
      </MotionTurn>
    </MotionPlace>
  )
}

/** Beside the queue a card on its way fades out over the gap instead of ending at a line; at rest the card is clear of it. The last card may be longer than the place: not cut below. */
const CARD_MASK = 'linear-gradient(to right, transparent, #000 var(--space-16), #000 calc(100% - var(--space-16)), transparent) repeat-y border-box no-clip'

const FADE = 'var(--space-32)'

/**
 * 手机上题号横排：只在自己的盒子里横向滚动，还有题的一侧渐隐，
 * 当前题滚到中间。桌面上是竖排列表，不滚不渐隐。
 */
function QueueRow({ currentIndex, children }: { currentIndex: number; children: ReactNode }) {
  const row = useRef<HTMLOListElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [edges, setEdges] = useState({ before: false, after: false })
  const measure = useCallback(() => {
    const el = row.current
    if (!el) return
    const before = el.scrollLeft > 1
    const after = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setEdges((known) => (known.before === before && known.after === after ? known : { before, after }))
  }, [])

  useEffect(() => {
    const el = row.current
    if (!el) return
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])

  useEffect(() => {
    const el = row.current
    const item = el?.children[currentIndex] as HTMLElement | undefined
    if (!el || !item || el.scrollWidth <= el.clientWidth) return
    const left = item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2
    el.scrollTo?.({ left: Math.max(0, left), behavior: reducedMotion ? 'auto' : 'smooth' })
  }, [currentIndex, reducedMotion])

  const solid = 'var(--sky)'
  const mask = `linear-gradient(to right, ${edges.before ? 'transparent' : solid}, ${solid} ${FADE}, ${solid} calc(100% - ${FADE}), ${edges.after ? 'transparent' : solid})`
  return (
    <ol
      ref={row}
      data-review-queue
      data-review-queue-edges={[edges.before && 'before', edges.after && 'after'].filter(Boolean).join(' ') || undefined}
      onScroll={measure}
      style={{ '--review-queue-mask': mask } as CSSProperties}
      className="relative m-0 flex min-w-0 list-none gap-2 overflow-x-auto overscroll-x-contain p-0 pb-1 max-lg:[mask-image:var(--review-queue-mask)] lg:flex-col lg:overflow-visible lg:pb-0"
    >
      {children}
    </ol>
  )
}

/** One question in the queue: where it stands, and a way to open it. */
function QueueItem({
  card,
  index,
  current,
  verdict,
  onPick,
}: {
  card: ReviewCard
  index: number
  current: boolean
  verdict?: Verdict
  onPick: () => void
}) {
  const { t } = useTranslation('practice')
  const firstLine = card.prompt.split('\n').find((line) => line.trim()) ?? card.prompt
  return (
    <button
      type="button"
      data-review-queue-item={verdict ?? 'open'}
      aria-current={current ? 'step' : undefined}
      onClick={onPick}
      className={cn(
        'relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[var(--corner-list)] border px-3 py-2 text-left text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        current ? 'border-[color:var(--lit)] bg-fill' : 'border-[color:var(--card-border)] bg-surface',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          't-number inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
          verdict === 'right' && 'bg-lit text-[color:var(--on-sky-button-text)]',
          verdict === 'wrong' && 'bg-[color:var(--red)] text-[color:var(--sky)]',
          !verdict && 'border border-[color:var(--separator)] text-muted-foreground',
        )}
      >
        {index + 1}
      </span>
      <span className="sr-only">{t('review136.position', { number: index + 1 })}</span>
      <span className="sr-only lg:not-sr-only lg:min-w-0 lg:flex-1 lg:truncate lg:text-[15px] lg:font-semibold">
        <SpokenMath plain>{firstLine}</SpokenMath>
      </span>
      <span className="sr-only">
        {t(verdict === 'right' ? 'review136.right' : verdict === 'wrong' ? 'review136.wrong' : 'review136.open')}
      </span>
    </button>
  )
}

/** What a card had answered and been told, kept while it is off the page (#969). */
type Kept = { value: AnswerValue; result: PracticeAnswerResult | null }

function ReviewQuestion({
  card,
  unitId,
  hidden,
  laidOut = false,
  takesKeyboard,
  kept,
  onKeep,
  onHolding,
  onAnswer,
  onVerdict,
  next,
}: {
  card: ReviewCard
  /** The point under review; a card does not name its own. */
  unitId?: string
  hidden: boolean
  /**
   * Hidden, but the one Next shows: laid out already, out of sight and out of reach, so that
   * Next has only to show it. Kept `hidden` it was laid out in the click, on top of the copy
   * of the card leaving (#969).
   */
  laidOut?: boolean
  /** Shown, it was gone on to with Next, whose button is off the page: the keyboard goes to its question. */
  takesKeyboard: boolean
  /** What it had when it was last on the page. */
  kept?: Kept
  onKeep: (challengeId: string, kept: Kept) => void
  /** Whether it holds what `kept` cannot, and so must stay on the page. */
  onHolding: (challengeId: string, holding: boolean) => void
  onAnswer: () => void
  onVerdict: (challengeId: string, verdict: Verdict) => void
  next: ReactNode
}) {
  const { t } = useTranslation('practice')
  const { t: tStage } = useTranslation('chapter')
  const promptId = useId()
  const [answerValue, setAnswerValue] = useState<AnswerValue>(() => kept?.value ?? emptyAnswer(card.type))
  const [result, setResult] = useState<PracticeAnswerResult | null>(() => kept?.result ?? null)
  // Back on the page with its verdict: nothing has just been checked, so nothing takes the keyboard or scrolls.
  const restored = useRef(result !== null)
  // Check goes away with the verdict, and Try again with the next attempt, so
  // the keyboard was left on the page (#342): it goes to what took their
  // place -- Try again, or the verdict -- and back to the answer.
  const answerArea = useRef<HTMLDivElement>(null)
  const verdictArea = useRef<HTMLDivElement>(null)
  const tryAgain = useRef<HTMLButtonElement>(null)
  const retried = useRef(false)
  const cardRef = useRef<HTMLElement>(null)
  const feedbackStart = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  useEffect(() => {
    if (restored.current) {
      restored.current = false
      return
    }
    if (result) {
      ;(result.correct ? verdictArea.current : tryAgain.current)?.focus({ preventScroll: true })
      revealAnswered(cardRef.current, feedbackStart.current, reducedMotion)
    } else if (retried.current) {
      retried.current = false
      answerArea.current?.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), button:not([disabled])')?.focus()
    }
  }, [result])

  // `hidden` is `display: none !important` (Tailwind's base layer), which no class outranks; only its own style does.
  useLayoutEffect(() => {
    const style = cardRef.current?.style
    if (laidOut) style?.setProperty('display', 'flex', 'important')
    else style?.removeProperty('display')
  }, [laidOut])

  const prompt = useRef<HTMLParagraphElement>(null)
  // Put on the page as the one Next shows (Next pressed while the last turn was still going, before
  // it was laid out ahead), it is shown all the same (#969 review).
  const wasHidden = useRef(hidden || takesKeyboard)
  useEffect(() => {
    const shown = wasHidden.current && !hidden
    wasHidden.current = hidden
    if (!shown || !takesKeyboard) return
    prompt.current?.focus({ preventScroll: true })
    // Next stood at the foot of the last one: a long one was read further down than this one begins.
    const bar = document.querySelector('[data-top-bar]')?.getBoundingClientRect().bottom ?? 0
    const above = (cardRef.current?.getBoundingClientRect().top ?? 0) - bar - 16
    if (above < 0) window.scrollBy?.({ top: above, behavior: reducedMotion ? 'auto' : 'smooth' })
  }, [hidden, takesKeyboard, reducedMotion])

  const answer = useSubmitChallengeAnswerMutation({ unitId, inReview: true })
  // Kept for when it leaves the page, before it may be let go once its answer has landed.
  const { challengeId } = card
  useEffect(() => onKeep(challengeId, { value: answerValue, result }), [challengeId, answerValue, result, onKeep])
  // A reading text keeps where it was read to and what is folded, a drawing its tools: once seen, they
  // stay, judged or not (a wrong answer is read again). Few cards have one, so few stay.
  const [seen, setSeen] = useState(!hidden)
  if (!hidden && !seen) setSeen(true)
  const ownState = Boolean(card.passage) || drawnOnGrid(card)
  const holding = answer.isPending || answer.isError || (seen && ownState)
  useEffect(() => onHolding(challengeId, holding), [challengeId, holding, onHolding])
  const check = (value: AnswerValue) => {
    // Counted when it is sent, not when it lands: a student who leaves before
    // the reply still moved the schedule.
    onAnswer()
    answer.mutate(
      { challengeId: card.challengeId, payload: { answer: value } },
      {
        onSuccess: (data) => {
          setResult(data)
          onVerdict(card.challengeId, data.correct ? 'right' : 'wrong')
        },
      },
    )
  }

  const options = card.options ?? []
  // A question that is answered by picking, but that arrived with nothing to
  // pick from. The stage would offer a text box; here that box would submit an
  // answer the question was never asking for and push its next date out, so
  // the review says plainly that this one belongs in its lesson.
  // A drawing on a grid that arrived without its grid is the same (#744).
  const unanswerable =
    (options.length === 0 && FROM_OPTIONS.includes(card.type)) || (card.type === 'grid_drawing' && !card.grid)
  // The set just checked stays picked beside its verdict, in the list and in
  // the figure alike, until Try again (stoa-backend#593).
  const answering = {
    challenge: card,
    value: answerValue,
    onChange: setAnswerValue,
    verdict: result ? (result.correct ? 'right' : 'wrong') : null,
    disabled: result !== null || answer.isPending,
  } as const

  return (
    <article
      ref={cardRef}
      data-review-card
      data-review-laid-out={laidOut || undefined}
      hidden={hidden}
      inert={laidOut || undefined}
      // Hidden all the same: not seen, not read out, not reached. Only laid out.
      className={cn('flex flex-col gap-4', laidOut && 'pointer-events-none invisible absolute inset-x-0 top-0', 'rounded-[var(--corner-card)] border px-[18px] py-5 text-on-sky shadow-[var(--shadow-hard)]')}
      style={glass}
    >
      {card.passage && <ExercisePassage passage={card.passage} subjectId={card.subjectId} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p ref={prompt} id={promptId} tabIndex={-1} className="m-0 min-w-0 flex-1 text-[17px] font-semibold leading-[1.4] text-on-sky outline-none">
          <BankText spoken>{card.prompt}</BankText>
        </p>
        {card.lapses > 0 ? (
          <span className="whitespace-nowrap rounded-full bg-accent-tint px-2 py-1 text-xs font-medium text-primary">
            {t('review.missed', { count: card.lapses })}
          </span>
        ) : null}
      </div>

      <ReasonLabel reason={card.reason} />

      {/* A drawing on a grid shows its grid in the answer instead (#744). */}
      {card.figure && !drawnOnGrid(card) && (
        <ExerciseFigure svg={card.figure} labelledBy={promptId} question choices={unanswerable ? undefined : figureChoices(answering)} />
      )}

      {unanswerable ? (
        <p className={cn('m-0 text-[15px]', bodyOnSky)}>{t('review.answerInLesson')}</p>
      ) : (
        <>
          <div ref={answerArea} className="contents">
            <AnswerInput {...answering} />
          </div>

          {/* The verdict opens under the answer, and what is under it moves down for it. */}
          <MotionUnfold ref={feedbackStart} open={result !== null} role="reply" gone>
            {/* Here before the verdict, so a wrong one is read when it arrives,
                while the focus goes on to Try again (#408). */}
            <div
              role="status"
              aria-live="polite"
              data-review-feedback={result && !result.correct ? 'wrong' : undefined}
            >
              {/* The explanation states the answer, so the card holds it back
                  until the student has found it; the feedback points the way. */}
              {result && !result.correct && (
                <FeedbackCard correct={false} feedback={result.feedback} />
              )}
            </div>
            {/* A right one takes the focus, which reads it, so it stays out of
                the region: in it, it was read a second time (#453). */}
            {result?.correct && (
              <div ref={verdictArea} tabIndex={-1} data-review-feedback="correct" className="outline-none">
                <FeedbackCard correct feedback={result.feedback} explanation={result.explanation}>
                  {/* The student's drawing stays in the grid above; beside it, the
                      drawing the exercise keeps as right (#744). Held back from a
                      wrong answer, as the explanation is. */}
                  {card.grid && result.standardDrawing && (
                    <StandardDrawing data-review-standard-drawing grid={card.grid} drawing={result.standardDrawing} />
                  )}
                  <p className={cn('m-0 text-[13px]', bodyOnSky)}>{t('review.comesBackLater')}</p>
                </FeedbackCard>
              </div>
            )}
          </MotionUnfold>
          {/* One button, for what there is to do: check, or after a wrong answer try again. */}
          <MotionUnfold open={!result?.correct} role="control" gone>
            {!result?.correct && (
              <Button
                ref={tryAgain}
                lift
                variant="onSky"
                className="self-start"
                disabled={!result && (!answerFilled(answerValue) || answer.isPending)}
                onClick={() => {
                  if (result) {
                    retried.current = true
                    setResult(null)
                    setAnswerValue(emptyAnswer(card.type))
                  } else if (answerFilled(answerValue)) check(answerValue)
                }}
              >
                <MotionLabel id={result ? 'again' : answer.isPending ? 'checking' : 'check'} row className="items-center gap-1.5">
                  {result && <RotateCcw size={16} aria-hidden="true" />}
                  {result ? tStage('stage.tryAgain') : answer.isPending ? tStage('stage.checking') : tStage('stage.check')}
                </MotionLabel>
              </Button>
            )}
          </MotionUnfold>
        </>
      )}

      <MotionUnfold open={Boolean(next)} role="control" gone>
        {next}
      </MotionUnfold>

      {answer.isError ? (
        <p role="alert" className={cn('m-0 text-[13px]', bodyOnSky)}>{t('review.answerFailed')}</p>
      ) : null}
    </article>
  )
}

const BANDS = ['fresh', 'fading', 'forgetting', 'forgotten'] as const

/**
 * Why the question is back now (#684, from stoa-backend#447): how well it is
 * likely still remembered, in words, and how many days it has waited. Never
 * the chance of recall as a percentage: a child cannot act on "62 %".
 *
 * A miss comes back the next day while its recall is still high, so "still
 * fresh" would not say why it is here; that card says it was wrong last time
 * instead. A card from before the server sent a reason, or one with no answer
 * behind it (`band` null), shows nothing. A band this build does not know
 * falls back to the server's own label, which it sends in the request's
 * language.
 */
function ReasonLabel({ reason }: { reason?: ReviewReason | null }) {
  const { t } = useTranslation('practice')
  if (!reason?.band) return null
  const known = (BANDS as readonly string[]).includes(reason.band)
  const label =
    reason.latestWrong && reason.band === 'fresh'
      ? t('review.reason.latestWrong')
      : known
        ? t(`review.reason.${reason.band}`)
        : reason.bandLabel
  if (!label) return null
  const overdue = Math.floor(reason.daysOverdue ?? 0)
  return (
    <p data-review-reason={reason.band} className={cn('m-0 -mt-2 text-[13px]', bodyOnSky)}>
      {overdue > 0 ? `${label} · ${t('review.reason.overdue', { count: overdue })}` : label}
    </p>
  )
}
