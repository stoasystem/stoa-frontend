/*
 * A newcomer's first landing on the subject's carousel (card 138 A): the
 * carousel rests on the constellation that holds the recommended star, and
 * Murmi stands over the card's primary button with one line on what a
 * constellation and its stars are, and to start with the first one. The
 * button itself is the way on: a newcomer's "Start" goes straight into that
 * star's chapter (`StarMapRoute`). In the bubble, "Find my own star" (#586)
 * hands over to Ask's docked composer with things to say, and "Look around
 * first" (or Escape) is the quiet way out.
 *
 * It stands by the card, not by a star: `locate` reads where the primary
 * button is drawn, and the bubble sits just above the card, centred on the
 * button; on a phone it spans the map just above the card. It comes out of
 * that button and goes back into it. The page hands
 * the bubble's band to the canvas, so the constellation in the middle makes
 * room for it (`StarMapView`, `setCarouselBubble`). Turned to another
 * constellation, the card names another star: the bubble waits, hidden,
 * until the carousel is back.
 */
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { M3_COMMON_BUTTON } from '@/components/base/sizes'
import { WAY_TEXT } from '@/features/starmap/components/bubbleWays'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { FrameScheduler, StarOnScreen } from '@/features/starmap/engine/starMapEngine'

/** Between the bubble and the card's top, CSS px. */
const GAP_PX = 12
/** The gutter the bubble keeps from the map's edges, CSS px. */
const GUTTER_PX = 16

/**
 * Where the bubble points: the top of the carousel's card over the middle of
 * its primary button, in the stage's CSS px; with the button's left edge
 * (`left`) and its middle (`middle`), for the bubble beside it, and the stars'
 * legend in the map's corner (`legend`) and the top of Ask's docked composer
 * (`floor`), which the bubble never covers. Null while the carousel does not
 * show `regionId`'s card.
 */
export type CardSpot = StarOnScreen & { left?: number; middle?: number; legend?: { x0: number; y0: number; x1: number; y1: number } | null; floor?: number }

export function carouselPrimarySpot(regionId: string): CardSpot | null {
  const card = document.querySelector<HTMLElement>(`[data-carousel-card][data-carousel-region="${CSS.escape(regionId)}"]`)
  const button = card?.querySelector<HTMLElement>('[data-carousel-primary]')
  const stage = card?.closest<HTMLElement>('[data-starmap-stage]')
  // Left already, it only fades.
  if (!card || !stage || card.closest('[data-motion-copy]')) return null
  const origin = stage.getBoundingClientRect()
  const box = card.getBoundingClientRect()
  // A constellation the regions' table does not know has no way in on its card: over the card's middle.
  if (!button) return { x: box.left + box.width / 2 - origin.left, y: box.top - origin.top, size: 0 }
  const at = button.getBoundingClientRect()
  const key = stage.querySelector<HTMLElement>('[data-starmap-key]')?.getBoundingClientRect()
  const legend = key && key.width > 0 && key.height > 0 ? { x0: key.left - origin.left, y0: key.top - origin.top, x1: key.right - origin.left, y1: key.bottom - origin.top } : null
  const composer = document.querySelector<HTMLElement>('[data-ask-docked] [data-composer]')?.getBoundingClientRect()
  const floor = composer && composer.height > 0 ? composer.top - origin.top : undefined
  return { x: at.left + at.width / 2 - origin.left, y: box.top - origin.top, size: 0, left: at.left - origin.left, middle: at.top + at.height / 2 - origin.top, legend, floor }
}

/**
 * Docked (a phone): across the map just above the card, which the constellation makes room for.
 * Wide: left of the button, level with it or as low as Ask's composer leaves it room, clear of the
 * constellation over the card and of the stars' legend in the corner; only where that does not fit, just above the card, centred on the button.
 */
export function placeOverCard(spot: CardSpot, size: { width: number; height: number }, layer: { width: number; height: number }, docked: boolean) {
  const y = Math.round(Math.max(GUTTER_PX, spot.y - GAP_PX - size.height))
  if (docked) return { x: GUTTER_PX, y, width: layer.width - 2 * GUTTER_PX, side: 'docked-bottom' }
  if (spot.left !== undefined && spot.middle !== undefined) {
    const x = Math.round(spot.left - GAP_PX - size.width)
    const lowest = Math.min(layer.height - GUTTER_PX, (spot.floor ?? Infinity) - GAP_PX) - size.height
    const top = Math.round(Math.max(GUTTER_PX, Math.min(lowest, spot.middle - size.height / 2)))
    const legend = spot.legend
    const coversLegend = legend != null && x < legend.x1 + GAP_PX && x + size.width > legend.x0 - GAP_PX && top < legend.y1 + GAP_PX && top + size.height > legend.y0 - GAP_PX
    if (x >= GUTTER_PX && !coversLegend) return { x, y: top, side: 'left' }
  }
  const x = Math.round(Math.max(GUTTER_PX, Math.min(layer.width - GUTTER_PX - size.width, spot.x - size.width / 2)))
  return { x, y, side: 'above' }
}

export type CarouselLandingBubbleProps = {
  /** The constellation holding the recommended star, which the carousel rests on. */
  clusterId: string
  /** "Find my own star" (#586): Ask's docked composer offers what to say; Murmi goes. */
  onFindOwn: () => void
  /** "Look around first", or Escape. */
  onDismiss: () => void
  /** Calls `listener` when the map comes to rest; returns the way to stop. */
  watch?: (listener: () => void) => () => void
  /** For tests: where the card's button is drawn. */
  locate?: (id: string) => StarOnScreen | null
  /** For tests: the frame clock. */
  scheduler?: FrameScheduler
}

export function CarouselLandingBubble({ clusterId, onFindOwn, onDismiss, watch, locate, scheduler }: CarouselLandingBubbleProps) {
  const { t } = useTranslation('starmap')
  return (
    <MurmiBubble
      unitId={clusterId}
      marker="data-cluster-landing"
      title={t('firstLanding.carousel')}
      locate={locate ?? carouselPrimarySpot}
      place={placeOverCard}
      from={() => document.querySelector(`[data-carousel-card][data-carousel-region="${CSS.escape(clusterId)}"] [data-carousel-primary]`)}
      watch={watch}
      onDismiss={onDismiss}
      scheduler={scheduler}
      stackDocked
      ways={({ leave }) => (
        <>
          {/* Outlined, as the card's "See all stars": the card's "Start" is the one filled button. Material 3's
              common button as the bubble's other ways (`bubbleWays.ts`), 24 each side as an outlined one is. */}
          <Button
            {...WAY_TEXT}
            variant="onSkyPlain"
            style={{ ...WAY_TEXT.style, paddingInline: M3_COMMON_BUTTON.filledPaddingX }}
            className="border border-solid border-[color:var(--shell136-line-strong)]"
            onClick={() => {
              // Ask takes the focus first, so Murmi going does not hand it back to the map.
              onFindOwn()
              leave()
            }}
          >
            {t('firstLanding.findOwn')}
          </Button>
          <Button {...WAY_TEXT} onClick={leave}>
            {t('firstLanding.later')}
          </Button>
        </>
      )}
    />
  )
}
