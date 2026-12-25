/*
 * The review reminder's Murmi (#593): a chip in the map's status strip (card
 * 136; it stood in the bottom-right corner). While reviews are due it whistles (`calling`) beside the
 * count, and is a button: a tap flies to the star with the most cards due and
 * Murmi's bubble opens there (`ReviewReminderBubble`). While reviews are
 * scheduled but none is due it sleeps beside when the next one is, and is
 * only words. The figure is decorative; the words beside it say everything,
 * and are the button's name. On a phone (`compact`) the words are for a
 * screen reader and the chip shows Murmi and the count due.
 *
 * `calling` animates on the first star map visit of the student's day, then
 * holds still (and under reduced motion it always holds still, as `Murmi`
 * does).
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/base'
import { TOUCH_REACH } from '@/components/base/Button'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'
import { Murmi } from '@/components/brand/Murmi'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { FrameScheduler, StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { subjectOfNebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import type { ReviewReturnState } from '@/features/starmap/view/reviewReturn'
import { localDay, nextReview, readDay, reminderKeys, writeDay, type ReminderMood } from '@/features/starmap/reviewReminder/reviewReminder'
import { formattingLocale } from '@/i18n/languages'
import { useOnceInSession } from '@/lib/attention'
import { cn } from '@/lib/utils'
import type { ReviewSummary } from '@/types/practice'

export type ReviewReminderCornerProps = {
  mood: ReminderMood
  summary: Pick<ReviewSummary, 'dueCount' | 'nextDueAt'>
  ownerId: string
  /** The tap, while reviews are due; absent when no star on the map says it has cards due. */
  onOpen?: () => void
  /** A phone's strip: Murmi and the count, the words for a screen reader. */
  compact?: boolean
  /** Other words for it than the reminder's own (the primary tier's, shorter). */
  words?: string
}

/** What the reminder says: the count due, or when the next review is. */
export function useReminderWords(mood: ReminderMood, summary: Pick<ReviewSummary, 'dueCount' | 'nextDueAt'>): string {
  const { t, i18n } = useTranslation('starmap')
  if (mood === 'calling') return t('marker.reviewDue', { count: summary.dueCount })
  const next = nextReview(summary.nextDueAt, new Date(), formattingLocale(i18n.language))
  if (next.kind === 'today') return t('reviewReminder.nextToday')
  if (next.kind === 'tomorrow') return t('reviewReminder.nextTomorrow')
  if (next.kind === 'unknown') return t('reviewReminder.nextUnknown')
  return t('reviewReminder.next', { when: next.when })
}

export function ReviewReminderCorner({ mood, summary, ownerId, onOpen, compact = false, words: given }: ReviewReminderCornerProps) {
  const own = useReminderWords(mood, summary)
  const words = given ?? own
  const { seen } = reminderKeys(ownerId)
  const [today] = useState(() => localDay(new Date()))
  // The first visit of the day, read once: the animation plays through this visit, not the next.
  const [animated] = useState(() => mood === 'calling' && readDay(seen) !== today)
  useEffect(() => {
    if (mood === 'calling') writeDay(seen, today)
  }, [mood, seen, today])

  // 卡 137：有到期复习时按钮闪三下后静止，同一会话只闪一次。
  const blink = useOnceInSession('reviewDue', mood === 'calling')
  const figure = <Murmi mood={mood} size={28} animated={animated} facing="left" />
  const count = mood === 'calling' && compact ? (
    <span aria-hidden="true" className="text-[14px] font-medium leading-none">
      {summary.dueCount}
    </span>
  ) : null
  const text = <span className={cn('min-w-0 text-[14px] font-medium leading-tight', compact && 'sr-only')}>{words}</span>
  const shape = cn(
    // Gives way (its words onto two lines) only where a narrow wide stage has no room for the strip on one line.
    // 38 inside the status strip's 1 px border: the strip, like the tools beside it, is 40.
    'inline-flex min-h-[38px] max-w-[240px] items-center gap-1.5 rounded-[var(--corner-pill)] py-0 text-on-sky',
    compact ? 'pr-2 pl-1.5' : 'pr-3 pl-1.5',
    mood === 'calling' ? 'bg-[color:var(--shell136-gold-tint)] text-[color:var(--shell136-gold)]' : 'bg-transparent',
  )

  return (
    <div data-review-reminder={mood} data-starmap-overlay className="flex">
      {mood === 'calling' && onOpen ? (
        <button
          type="button"
          data-review-reminder-open
          onClick={onOpen}
          title={compact ? words : undefined}
          data-attn-blink={blink ? '' : undefined}
          className={cn(shape, TOUCH_REACH, '[--touch-reach:3px]', blink && 'attn-blink3', 'cursor-pointer border-0 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring')}
        >
          {figure}
          {count}
          {text}
        </button>
      ) : (
        <p className={cn(shape, 'm-0', mood === 'sleeping' && 'text-[color:var(--on-sky-text-body)]')} title={compact ? words : undefined}>
          {figure}
          {count}
          {text}
        </p>
      )}
    </div>
  )
}

export type ReviewReminderBubbleProps = {
  star: Star
  /** For the review's way back to this star (#411). */
  map: Pick<StarMap, 'nebulae' | 'subject'>
  locate: (unitId: string) => StarOnScreen | null
  watch?: (listener: () => void) => () => void
  /** The bubble waved away: the corner Murmi comes back. */
  onDismiss: () => void
  /** "Got it", once the bubble has gone: the reminder is gone for the rest of today. */
  onWave: () => void
  /** For tests: the frame clock. */
  scheduler?: FrameScheduler
}

/** Murmi beside the star with the most cards due: its count, and the way into its review. */
export function ReviewReminderBubble({ star, map, locate, watch, onDismiss, onWave, scheduler }: ReviewReminderBubbleProps) {
  const { t } = useTranslation('starmap')
  const { search } = useLocation()
  // The review's way back is to this star, as from the star's card (#411).
  const reviewFrom: ReviewReturnState = {
    star: pathForTarget(subjectOfNebula(map, star.nebulaId), { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }) + search,
  }
  // "Got it" goes with the same fade as the ✕, and only then for the day.
  const waving = useRef(false)
  return (
    <MurmiBubble
      unitId={star.unitId}
      marker="data-review-reminder-bubble"
      title={star.name}
      body={t('marker.reviewDue', { count: star.reviewDue })}
      announce={`${star.name}: ${t('marker.reviewDue', { count: star.reviewDue })}`}
      closeLabel={t('help.close')}
      leaveOnTap
      locate={locate}
      watch={watch}
      onDismiss={() => (waving.current ? onWave() : onDismiss())}
      scheduler={scheduler}
      ways={({ leave }) => (
        <>
          <Button asChild {...WAY_FIRST}>
            <Link to={`/review/${encodeURIComponent(star.unitId)}`} state={reviewFrom} data-review-reminder-way="review">
              {t('star.review', { count: star.reviewDue })}
            </Link>
          </Button>
          <Button
            {...WAY_TEXT}
            data-review-reminder-way="got-it"
            onClick={() => {
              waving.current = true
              leave()
            }}
          >
            {t('reviewReminder.gotIt')}
          </Button>
        </>
      )}
    />
  )
}
