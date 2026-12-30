/*
 * A star's card on a phone (#139, round two E2 of #123): a sheet along the
 * bottom of the map instead of a card over half of it. Collapsed -- as it
 * opens -- it shows one row: the star's glyph, its name and state, and its
 * main action ("Continue"); the map keeps the rest of the screen and frames
 * the star above it (`view/layers.ts`'s `starFrameY`). Pulled up, or the
 * name tapped, it opens to every detail the wide card shows, at most
 * `SHEET.expandedMax` of the map's height; pulled down, it collapses again,
 * and pulled down from there it closes, as a tap on empty map does.
 *
 * How it moves is `src/motion`'s (role `sheet`): out of its own bottom
 * edge, for a star on the canvas is nothing to open out of; between its two
 * heights with the finger; and, closed, back down as a copy, so the map and
 * the focus have what they had the moment it closes. Another star chosen
 * while it is up takes its place in the same sheet.
 *
 * It is still the star's card: an `article` named by the star's name, the
 * same way back, the same action. The name is a button that says whether the
 * details are open (`aria-expanded`); keyboard focus moving into the details
 * opens them, so nothing focused is ever hidden. Escape, the way back, a tap
 * on empty map and zooming out past the card close it, as before (the
 * stage's rules, `StarMapView`).
 *
 * Card 136: a flat sheet with a hard cast, the gold "Continue" the one solid
 * in its row; the review and the star quiz are the quieter rows in its details.
 */
import { ChevronUp } from 'lucide-react'
import { useCallback, useId, useLayoutEffect, useRef, useState, type ComponentProps, type Dispatch, type MouseEvent, type SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/base'
import { cn } from '@/lib/utils'
import { primaryLook, STAR_TITLE_ID, StarCardDetails, StarCardProgress, useFocusStays, useStarCardAction, useStarOrder, type StarCardProps } from '@/features/starmap/components/StarCard'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { starLook } from '@/features/starmap/model/starMap'
import { SHEET } from '@/features/starmap/view/semanticZoom'
import { MotionSwap, useMotionSurface } from '@/motion'

export type SheetState = 'collapsed' | 'expanded'

type StarSheetProps = Omit<StarCardProps, 'star' | 'nebula'> & {
  /** The chosen star; none, and there is no sheet. */
  star: StarCardProps['star'] | null
  /** Dragged down and away. */
  onClose: () => void
  /** The sheet came to rest, collapsed or expanded, this many px tall. */
  onRest?: (height: number, state: SheetState) => void
}

export function StarSheet({ map, demo = false, star, reducedMotion, onClose, onRest }: StarSheetProps) {
  const [state, setState] = useState<SheetState>('collapsed')
  // Expanded: the row and every detail, but never over `SHEET.expandedMax` of the map.
  const [expandedPx, setExpandedPx] = useState<number>(SHEET.collapsedPx)
  // Each star opens collapsed (#139).
  const [shown, setShown] = useState(star?.unitId)
  // There from the start (a link, a phone turned upright): it did not come from anywhere.
  const [fromStart, setFromStart] = useState(star !== null)
  if (shown !== star?.unitId) {
    setShown(star?.unitId)
    setState('collapsed')
    if (!star) setFromStart(false)
  }

  const motion = useMotionSurface({
    role: 'sheet',
    open: star !== null,
    origin: 'bottom',
    entrance: !fromStart,
    linger: 'copy',
    levels: {
      low: SHEET.collapsedPx,
      high: expandedPx,
      at: state === 'expanded' ? 'high' : 'low',
      onSettle: (level) => setState(level === 'high' ? 'expanded' : 'collapsed'),
    },
    onClose: (reason) => {
      if (reason === 'arrived') onClose()
    },
  })

  const restPx = state === 'expanded' ? expandedPx : SHEET.collapsedPx
  const restRef = useRef(onRest)
  useLayoutEffect(() => {
    restRef.current = onRest
  })
  const open = star !== null
  useLayoutEffect(() => {
    if (open) restRef.current?.(restPx, state)
  }, [open, restPx, state])

  const sheet = useRef<HTMLElement>(null)
  useFocusStays(sheet, star?.unitId ?? '')
  const order = useStarOrder(map, star)

  if (!star) return null
  return (
    <article
      ref={sheet}
      aria-labelledby={STAR_TITLE_ID}
      // Focusable from code: a star asked for from Ask opens with its sheet focused (#487).
      tabIndex={-1}
      data-star-sheet={state}
      // As it is to rest, at once; what is drawn in it gets there. The map's corner controls stand clear of both.
      className="pointer-events-auto absolute inset-x-3 rounded-[var(--corner-card)]"
      style={{ bottom: `calc(${SHEET.marginPx}px + var(--page-bottom-inset, 0px))`, height: restPx }}
      {...motion.surfaceProps}
    >
      {/* Its own corners and ink: the copy that sees itself out has no article around it. */}
      <div ref={motion.surfaceRef} className="starmap-flat absolute inset-x-0 bottom-0 flex h-full flex-col overflow-hidden rounded-[var(--corner-card)] text-on-sky">
        <MotionSwap id={star.unitId} role="card" order={order} className="flex h-full w-full flex-col">
          <StarSheetBody
            map={map}
            demo={demo}
            star={star}
            reducedMotion={reducedMotion}
            state={state}
            setState={setState}
            setExpandedPx={setExpandedPx}
            dragHandle={motion.dragHandle}
          />
        </MotionSwap>
      </div>
    </article>
  )
}

function StarSheetBody({
  map,
  demo,
  star,
  reducedMotion,
  state,
  setState,
  setExpandedPx,
  dragHandle,
}: Pick<StarCardProps, 'map' | 'star' | 'reducedMotion'> & {
  demo: boolean
  state: SheetState
  setState: Dispatch<SetStateAction<SheetState>>
  setExpandedPx: (px: number) => void
  dragHandle: ComponentProps<'div'>
}) {
  const { t } = useTranslation('starmap')
  const details = useRef<HTMLDivElement>(null)
  const detailsId = useId()
  const hintId = useId()
  const { action, chapter } = useStarCardAction(map, star, demo)

  const measure = useCallback(() => {
    const content = details.current
    // On its way out, it says nothing about the sheet any more.
    if (!content || content.closest('[data-motion-swap="out"]')) return
    const room = (content.closest<HTMLElement>('[data-star-sheet]')?.offsetParent as HTMLElement | null)?.clientHeight ?? 0
    const natural = SHEET.collapsedPx + content.scrollHeight
    const most = room > 0 ? Math.max(SHEET.collapsedPx, Math.floor(room * SHEET.expandedMax)) : natural
    setExpandedPx(Math.min(natural, most))
  }, [setExpandedPx])

  useLayoutEffect(() => {
    measure()
    const content = details.current
    if (!content || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    if (content.firstElementChild) observer.observe(content.firstElementChild)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [measure])

  const toggle = () => setState((old) => (old === 'expanded' ? 'collapsed' : 'expanded'))

  // A tap on the head's empty space toggles too; the name's button and the action handle their own.
  const onHeadClick = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('a, button')) return
    toggle()
  }

  return (
    <>
      <div
        data-star-sheet-head
        className="flex shrink-0 cursor-grab touch-none flex-col"
        style={{ height: SHEET.collapsedPx - 2 }}
        // The grabber and the row are the handle: a drag is the motion's, a tap (not on the action) toggles.
        {...dragHandle}
        onClick={onHeadClick}
      >
        <div className="flex justify-center pt-1.5 pb-1" aria-hidden="true">
          <span className="block h-[5px] w-9 rounded-[var(--corner-pill)] bg-[color:var(--shell136-line-strong)]" />
        </div>
        <div className="flex min-h-0 flex-1 items-center gap-2.5 px-3 pb-2">
          <div className="shrink-0">
            <StarGlyph
              state={starLook(star)}
              size={36}
              progress={star.progress}
              recommended={Boolean(star.recommendation)}
              reviewDue={star.reviewDue > 0}
              breathe={!reducedMotion && Boolean(star.recommendation)}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 id={STAR_TITLE_ID} className="m-0 min-w-0 text-[17px] font-semibold leading-tight tracking-[-0.3px] text-on-sky">
              <button
                type="button"
                aria-expanded={state === 'expanded'}
                aria-controls={detailsId}
                aria-describedby={hintId}
                onClick={toggle}
                // The name is short; its touch target is 44 px tall all the same (it reaches over the grabber and the state line).
                className="relative -mx-1 inline-flex max-w-full cursor-pointer items-center gap-1 rounded-[8px] border-0 bg-transparent px-1 py-0 text-left before:absolute before:inset-x-0 before:-inset-y-3 before:content-[''] font-[inherit] text-[length:inherit] leading-[inherit] text-[color:inherit] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
              >
                <span className="truncate">{star.name}</span>
                <ChevronUp
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="shrink-0 text-[color:var(--on-sky-text-body)]"
                  style={{ transform: state === 'expanded' ? 'rotate(180deg)' : undefined, transition: reducedMotion ? undefined : 'transform var(--motion-sheet) var(--ease-standard)' }}
                />
              </button>
            </h1>
            <p className="m-0 truncate text-[13px] text-[color:var(--on-sky-text-body)]">
              {t(`state.${star.state}`)}
            </p>
            <span id={hintId} hidden>
              {t('star.sheetDetails')}
            </span>
          </div>
          {action && (
            <Button asChild lift={star.state !== 'lit'} variant="onSky" size="regular" className={cn(primaryLook(star), 'shrink-0')}>
              <Link {...chapter} data-star-primary={primaryLook(star) === 'starmap-outline' ? 'outline' : 'gold'}>{action}</Link>
            </Button>
          )}
        </div>
      </div>

      <div
        ref={details}
        id={detailsId}
        data-star-sheet-details
        // Keyboard focus moving into the details opens them: nothing focused is ever clipped away.
        onFocus={() => setState('expanded')}
        className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain"
      >
        <div className="flex flex-col gap-3 px-[18px] pt-1 pb-[18px]">
          <StarCardProgress star={star} demo={demo} />
          <StarCardDetails map={map} demo={demo} star={star} />
        </div>
      </div>
    </>
  )
}
