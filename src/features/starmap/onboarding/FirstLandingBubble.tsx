/*
 * Murmi after the student's first star is lit, closing the first landing
 * (`useFirstReveal`): beside the star recommended now, it says the first star
 * is lit, that a constellation lit whole goes into the collection, and which
 * star is next, and leads to that star's card.
 *
 * How Murmi stands on the map -- following its star, arriving once the
 * camera has landed, docking on a phone, going on Escape -- is the star
 * map's one bubble (`components/MurmiBubble.tsx`), which finding a star
 * says its line in too (#489). The landing itself is said by the carousel's
 * card (`CarouselLanding.tsx`).
 */
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/base'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { FrameScheduler, StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import type { Star } from '@/features/starmap/model/starMap'

export { BUBBLE_EXIT_MS, dockedPlace, REDUCED_EXIT_MS } from '@/features/starmap/components/MurmiBubble'

export type FirstLandingBubbleProps = {
  /** The star recommended next, which Murmi stands beside. */
  star: Star
  /** Its route, which the bubble leads to. */
  next: string
  /** Other stars to keep clear, glyph and name (`MurmiBubble`'s `avoid`): the star just lit. */
  avoid?: readonly string[]
  /** Where a star is drawn now, from the map's engine. */
  locate: (unitId: string) => StarOnScreen | null
  /** Calls `listener` when the map comes to rest; returns the way to stop. */
  watch?: (listener: () => void) => () => void
  onDismiss: () => void
  /** For tests: the frame clock. */
  scheduler?: FrameScheduler
}

export function FirstLandingBubble({ star, next, avoid, locate, watch, onDismiss, scheduler }: FirstLandingBubbleProps) {
  const { t } = useTranslation('starmap')
  return (
    <MurmiBubble
      unitId={star.unitId}
      marker="data-first-landing"
      avoid={avoid}
      title={t('firstReveal.title')}
      body={t('firstReveal.body', { name: star.name })}
      locate={locate}
      watch={watch}
      onDismiss={onDismiss}
      scheduler={scheduler}
      stackDocked
      ways={({ leave }) => (
        <>
          <Button asChild {...WAY_FIRST}>
            <Link to={next}>{t('firstReveal.show')}</Link>
          </Button>
          <Button {...WAY_TEXT} onClick={leave}>
            {t('firstReveal.later')}
          </Button>
        </>
      )}
    />
  )
}
