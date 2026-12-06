/*
 * The star map's hands-on tour for a newcomer (#787; the steps and what moves
 * them on are `mapTourSteps.ts`). Animation leads, not words: the student does each
 * gesture once themselves.
 *
 *   1. cluster  -- a ghost pointer (a hand on touch, a cursor with a mouse)
 *                  glides to the landing cluster, whose gold ring breathes on
 *                  the canvas, and taps it: a ripple. It only shows; nothing
 *                  opens.
 *   2. zoom     -- two fingertips pinching out over the map's middle (touch),
 *                  or, just left of the zoom-in button and level with it, a
 *                  mouse with its wheel rolling up and a "+" (mouse); the
 *                  zoom-in button pulses (`data-map-tour` on the page, `starmap.css`).
 *   3. explore  -- zoomed in: ripples spread from the centre and the ghost
 *                  pointer hovers two nearby stars, a hover ring at each. No
 *                  ring round a cluster here: zoomed in is free exploration.
 *   4. overview -- the pinch in reverse, or the wheel rolling down and a "−"
 *                  beside the zoom-out button; that button pulses. The mouse's
 *                  cue is placed from the buttons as drawn, measured again on a
 *                  resize, and never over the Skip pill (above it if need be).
 *
 * Shown once per account (`shownOnce.ts`, `mapTour`): remembered when it is
 * walked to the end, skipped, or left (the landing over another way: the
 * cluster opened, a star chosen). Only for a newcomer landing on a sky of
 * clusters, after every first-run screen (the page's `eligible`); while it
 * runs the landing's bubble waits, and the zoom hint's lines (#756) are held,
 * and once it is walked to the end they count as learnt.
 *
 * Every drawing is decorative (`aria-hidden`, no pointer events): taps go to
 * the map. A screen reader hears one sentence per step (`aria-live`); a small
 * Skip, always on screen, ends it, as does Escape. Reduced motion: the same
 * gesture drawings, still, faded in; the steps move on as before.
 */
import { ArrowDownRight, ArrowUpLeft, ChevronDown, ChevronUp, Minus, Mouse, MousePointer2, Plus, Pointer } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { MAP_TOUR_STEPS, MAP_TOUR_TIMING, mapTourReducer, startMapTour, type MapTourStep } from '@/features/starmap/onboarding/mapTourSteps'
import { CLUSTER_STARS_SHARE } from '@/features/starmap/onboarding/ClusterHint'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { isWide } from '@/features/starmap/view/layers'
import { TOUCH_QUERY, useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { cn } from '@/lib/utils'

export type ShownMapTourStep = Exclude<MapTourStep, 'done'>

export type MapTour = {
  /** The step on screen, or null when the tour is not running. */
  step: ShownMapTourStep | null
  /** The map's zoom, as of its last frame. */
  view: (wholeView: boolean) => void
  /** The Skip button, or Escape. */
  skip: () => void
}

export type MapTourOptions = {
  /** A newcomer's landing on a sky of clusters is up, on the whole map, with nothing else first. */
  eligible: boolean
  /** Walked to the end (not skipped): what it taught counts as learnt. */
  onFinished?: () => void
}

export function useMapTour(ownerId: string, { eligible, onFinished }: MapTourOptions): MapTour {
  const [seen, setSeen] = useState(() => shownBefore('mapTour', ownerId))
  const [state, dispatch] = useReducer(mapTourReducer, undefined, () => startMapTour())
  const running = !seen && eligible && state.step !== 'done'
  // Once it has run, the landing ending another way (its cluster opened, a star chosen) ends it too.
  const [started, setStarted] = useState(false)
  if (running && !started) setStarted(true)
  const finished = useRef(onFinished)
  useLayoutEffect(() => {
    finished.current = onFinished
  })

  useEffect(() => {
    if (seen) return
    if (state.step === 'done' || (started && !eligible)) {
      markShown('mapTour', ownerId)
      setSeen(true)
      if (state.ended === 'finished') finished.current?.()
    }
  }, [seen, state.step, state.ended, started, eligible, ownerId])

  // The demonstration plays about twice; free exploration counts time spent zoomed in, on a page in view.
  useEffect(() => {
    if (!running) return
    if (state.step === 'cluster') {
      const timer = window.setTimeout(() => dispatch({ type: 'demoPlayed' }), MAP_TOUR_TIMING.demoMs)
      return () => window.clearTimeout(timer)
    }
    if (state.step === 'explore' && !state.wholeView) {
      const timer = window.setInterval(() => {
        if (document.visibilityState !== 'hidden') dispatch({ type: 'tick', ms: MAP_TOUR_TIMING.tickMs })
      }, MAP_TOUR_TIMING.tickMs)
      return () => window.clearInterval(timer)
    }
  }, [running, state.step, state.wholeView])

  const skip = useCallback(() => dispatch({ type: 'skip' }), [])
  useEffect(() => {
    if (!running) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      skip()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [running, skip])

  const view = useCallback((wholeView: boolean) => dispatch({ type: 'view', wholeView }), [])
  return { step: running && state.step !== 'done' ? state.step : null, view, skip }
}

type Point = { x: number; y: number }

type Spots = {
  width: number
  height: number
  /** The landing cluster's centre, while it is on screen. */
  cluster: Point | null
  /** Two stars near the centre, for the explore step's hovers. */
  hover: [Point, Point] | null
  /**
   * The mouse's zoom cue: its right end and middle, just left of the zoom
   * button the step asks for ("+" or "−"), measured from that button; null
   * when there is no button to measure (the cue falls back to the centre).
   */
  wheel: Point | null
  /** The step's caption, its top left; null until it is placed. */
  caption: Point | null
}

export type MapTourProps = {
  step: ShownMapTourStep
  /** The landing cluster, which the demonstration taps. */
  clusterId: string
  /** Stars the explore step may hover (the galaxy in focus). */
  stars: readonly string[]
  /** Where a star or a cluster is drawn now, from the map's engine. */
  locate: (id: string) => StarOnScreen | null
  watch?: (listener: () => void) => () => void
  /** Whether the map is at its whole view, as of its last frame. */
  wholeView: boolean
  onView: (wholeView: boolean) => void
  onSkip: () => void
}

/** Room kept round the stage's edge, CSS px: a hover there would be cut off. */
const EDGE = 48

/**
 * The mouse's zoom cue beside the zoom buttons (`Wheel`), CSS px: the gap to
 * the button, its width (mouse, gap, sign), how far it reaches from the
 * mouse's middle on the side of its chevron and on the other, and the room
 * kept round the Skip pill.
 */
export const WHEEL_CUE = { gap: 14, width: 76, reach: 50, half: 25, clear: 8 } as const

type Box = { left: number; top: number; right: number; bottom: number }

/**
 * Where the mouse's zoom cue goes: its right end `gap` left of the button,
 * level with the button's middle; if that would cover the Skip pill, just
 * above the pill instead. All in the tour's own coordinates.
 */
export function wheelSpot(button: Box, pill: Box | null, up: boolean): Point {
  const x = button.left - WHEEL_CUE.gap
  const middle = (button.top + button.bottom) / 2
  const above = up ? WHEEL_CUE.reach : WHEEL_CUE.half
  const below = up ? WHEEL_CUE.half : WHEEL_CUE.reach
  if (!pill) return { x, y: middle }
  const covers =
    x > pill.left - WHEEL_CUE.clear &&
    x - WHEEL_CUE.width < pill.right + WHEEL_CUE.clear &&
    middle + below > pill.top - WHEEL_CUE.clear &&
    middle - above < pill.bottom + WHEEL_CUE.clear
  return { x, y: covers ? pill.top - WHEEL_CUE.clear - below : middle }
}

/**
 * Where a step's caption may go, CSS px: kept this far from the stage's
 * sides, below the top line (where you are, the subject switcher), and above
 * the bottom band (the help star, Skip, the zoom pair) and the docked Ask bar.
 */
export const CAPTION_ROOM = { side: 8, top: 64, band: 72, gap: 10 } as const

export type CaptionPlace = {
  step: ShownMapTourStep
  touch: boolean
  width: number
  height: number
  /** The docked Ask bar's height, from `--page-bottom-inset`. */
  bottomInset: number
  /** The caption as drawn. */
  size: { w: number; h: number }
  /** The landing cluster: its centre, the radius of its ring, and its name as drawn. */
  cluster: { x: number; y: number; r: number; name?: { y0: number; y1: number } } | null
  /** The mouse's zoom cue beside the zoom buttons (`wheelSpot`), if it is there. */
  wheel: Point | null
  hover: [Point, Point] | null
}

/**
 * Where a step's caption goes, its top left: by the cue it names, inside the
 * stage, clear of the top line, the bottom band and the Ask bar.
 *
 *   - cluster: under the landing cluster's ring (and its name, if that is
 *     drawn below), else above it;
 *   - zoom / overview with a mouse: just above the mouse's cue by the zoom
 *     buttons, its right edge on the cue's;
 *   - zoom / overview on touch: under the pinch, at the centre;
 *   - explore: above the two hovered stars, else under them.
 */
export function captionSpot({ step, touch, width, height, bottomInset, size, cluster, wheel, hover }: CaptionPlace): Point {
  const { side, top, band, gap } = CAPTION_ROOM
  const lowest = height - bottomInset - band - size.h
  const clampX = (left: number) => Math.max(side, Math.min(width - side - size.w, left))
  const clampY = (y: number) => Math.max(top, Math.min(lowest, y))
  const centre = { x: width / 2, y: height / 2 }
  if (step === 'cluster' && cluster) {
    const nameBelow = cluster.name && cluster.name.y0 > cluster.y ? cluster.name.y1 + 6 : -Infinity
    const nameAbove = cluster.name && cluster.name.y1 < cluster.y ? cluster.name.y0 - 6 - size.h : Infinity
    const below = Math.max(cluster.y + cluster.r + gap, nameBelow)
    const above = Math.min(cluster.y - cluster.r - gap - size.h, nameAbove)
    const y = below <= lowest ? below : above >= top ? above : clampY(below)
    return { x: clampX(cluster.x - size.w / 2), y }
  }
  if ((step === 'zoom' || step === 'overview') && !touch && wheel) {
    const reach = step === 'zoom' ? WHEEL_CUE.reach : WHEEL_CUE.half
    return { x: clampX(wheel.x - size.w), y: Math.max(top, wheel.y - reach - gap - size.h) }
  }
  if (step === 'explore' && hover) {
    const mid = (hover[0].x + hover[1].x) / 2
    const over = Math.min(hover[0].y, hover[1].y) - 24 - size.h
    const under = Math.max(hover[0].y, hover[1].y) + 24
    return { x: clampX(mid - size.w / 2), y: over >= top ? over : clampY(under) }
  }
  // The pinch (its arrows reach 66 px from the centre), or the ripples: under them.
  return { x: clampX(centre.x - size.w / 2), y: clampY(centre.y + 76) }
}

export function MapTour({ step, clusterId, stars, locate, watch, wholeView, onView, onSkip }: MapTourProps) {
  const { t } = useTranslation('starmap')
  const touch = useMediaQuery(TOUCH_QUERY)
  const reduced = usePrefersReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const captionRef = useRef<HTMLParagraphElement>(null)
  const [spots, setSpots] = useState<Spots>({ width: 0, height: 0, cluster: null, hover: null, wheel: null, caption: null })

  useEffect(() => onView(wholeView), [wholeView, onView])

  const place = useCallback(() => {
    const element = box.current
    if (!element) return
    const width = element.clientWidth
    const height = element.clientHeight
    const inside = (spot: StarOnScreen | null): spot is StarOnScreen =>
      spot !== null && spot.x >= EDGE && spot.x <= width - EDGE && spot.y >= EDGE && spot.y <= height - EDGE
    const at = locate(clusterId)
    const cluster = at && at.x >= 0 && at.x <= width && at.y >= 0 && at.y <= height ? { x: at.x, y: at.y } : null
    let hover: Spots['hover'] = null
    if (step === 'explore') {
      const centre = { x: width / 2, y: height / 2 }
      const near = stars
        .map(locate)
        .filter(inside)
        .map((spot) => ({ x: spot.x, y: spot.y, d: Math.hypot(spot.x - centre.x, spot.y - centre.y) }))
        .sort((a, b) => a.d - b.d)
      // Two stars apart enough for the pointer to be seen moving between them.
      const first = near[0]
      const second = first ? near.find((spot) => Math.hypot(spot.x - first.x, spot.y - first.y) > 40) : undefined
      if (first && second) hover = [{ x: first.x, y: first.y }, { x: second.x, y: second.y }]
    }
    let wheel: Point | null = null
    if (step === 'zoom' || step === 'overview') {
      // The zoom pair is the map's, beside this layer: measured where it is drawn, as is the Skip pill.
      const stage = element.closest('[data-starmap-stage]') ?? element.parentElement
      const button = stage?.querySelector(`[data-zoom-button="${step === 'zoom' ? 'in' : 'out'}"]`)?.getBoundingClientRect()
      if (button && button.width > 0) {
        const origin = element.getBoundingClientRect()
        const local = (rect: DOMRect): Box => ({ left: rect.left - origin.left, top: rect.top - origin.top, right: rect.right - origin.left, bottom: rect.bottom - origin.top })
        const pill = element.querySelector('[data-map-tour-pill]')?.getBoundingClientRect()
        wheel = wheelSpot(local(button), pill && pill.width > 0 ? local(pill) : null, step === 'zoom')
      }
    }
    const label = captionRef.current
    const caption = captionSpot({
      step,
      touch,
      width,
      height,
      bottomInset: parseFloat(getComputedStyle(element).getPropertyValue('--page-bottom-inset')) || 0,
      size: { w: label?.offsetWidth ?? 0, h: label?.offsetHeight ?? 0 },
      cluster: at && cluster ? { ...cluster, r: (at.size / 2) * CLUSTER_STARS_SHARE, name: at.name } : null,
      wheel,
      hover,
    })
    setSpots((old) =>
      old.width === width &&
      old.height === height &&
      same(old.cluster, cluster) &&
      same(old.hover?.[0], hover?.[0]) &&
      same(old.hover?.[1], hover?.[1]) &&
      same(old.wheel, wheel) &&
      same(old.caption, caption)
        ? old
        : { width, height, cluster, hover, wheel, caption },
    )
  }, [locate, clusterId, stars, step, touch])

  useEffect(() => {
    place()
    return watch?.(place)
  }, [place, watch])
  // The zoom buttons and the pill move with the stage's size: measured again on a resize.
  useEffect(() => {
    const element = box.current
    window.addEventListener('resize', place)
    const observer = element && typeof ResizeObserver === 'function' ? new ResizeObserver(() => place()) : null
    if (element) observer?.observe(element)
    return () => {
      window.removeEventListener('resize', place)
      observer?.disconnect()
    }
  }, [place])

  const wide = isWide({ width: spots.width, height: spots.height })
  const centre = { x: spots.width / 2, y: spots.height / 2 }
  const at = (point: Point): CSSProperties => ({ transform: `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)` })
  const motion = reduced ? undefined : ''

  return (
    <div ref={box} data-map-tour={step} className="pointer-events-none absolute inset-0">
      {/* The drawing for this step, faded in; decorative only. */}
      <div
        key={step}
        aria-hidden="true"
        data-map-tour-cue={step}
        data-map-tour-motion={motion}
        className={cn(
          'absolute inset-0 transition-opacity starting:opacity-0',
          reduced ? 'duration-200 ease-linear' : 'duration-[var(--motion-panel)] ease-[var(--ease-out)]',
        )}
      >
        {/* What to do and what it means, in a few words, beside the drawing. Seen only: the sentence below is what a
            screen reader hears, so the caption is not said twice. */}
        <p
          ref={captionRef}
          data-map-tour-caption={step}
          className={cn(
            'absolute top-0 left-0 m-0 w-max max-w-[min(300px,calc(100%-16px))] rounded-[14px] border border-solid border-[color:var(--sky-glass-border)] px-3 py-1.5 leading-snug text-[color:var(--on-sky-text)]',
            wide ? 'text-[13px]' : 'text-[12px]',
          )}
          style={{ ...GLASS, ...(spots.caption ? at(spots.caption) : { visibility: 'hidden' }) }}
        >
          {t(`mapTour.caption.${step}${touch ? 'Touch' : ''}`)}
        </p>
        {step === 'cluster' && spots.cluster && (
          <div className="absolute top-0 left-0" style={at(spots.cluster)}>
            <span data-map-tour-ripple className="map-tour-ripple" />
            <span data-map-tour-ghost className="map-tour-ghost map-tour-tap">
              <Ghost touch={touch} />
            </span>
          </div>
        )}
        {/* Touch: the pinch over the map's middle. Mouse: the wheel beside the zoom button it means. */}
        {(step === 'zoom' || step === 'overview') && spots.width > 0 && (
          <div
            className="absolute top-0 left-0"
            data-map-tour-anchor={!touch && spots.wheel ? 'zoom-button' : 'centre'}
            style={at(!touch && spots.wheel ? spots.wheel : centre)}
          >
            {touch ? <Pinch out={step === 'zoom'} /> : <Wheel up={step === 'zoom'} beside={spots.wheel !== null} />}
          </div>
        )}
        {step === 'explore' && spots.width > 0 && (
          <>
            <div className="absolute top-0 left-0" style={at(centre)}>
              {[0, 1, 2].map((k) => (
                <span key={k} data-map-tour-wave className="map-tour-wave" style={{ animationDelay: `${k * 0.8}s` }} />
              ))}
            </div>
            {spots.hover && (
              <div
                className="absolute top-0 left-0"
                style={
                  {
                    '--tour-ax': `${Math.round(spots.hover[0].x)}px`,
                    '--tour-ay': `${Math.round(spots.hover[0].y)}px`,
                    '--tour-bx': `${Math.round(spots.hover[1].x)}px`,
                    '--tour-by': `${Math.round(spots.hover[1].y)}px`,
                  } as CSSProperties
                }
              >
                <span data-map-tour-hover="a" className="map-tour-hover-ring map-tour-hover-a" />
                <span data-map-tour-hover="b" className="map-tour-hover-ring map-tour-hover-b" />
                <span data-map-tour-ghost className="map-tour-ghost map-tour-wander">
                  <Ghost touch={touch} />
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Skip, always on screen, along the bottom. Wide: in the middle, clear of the zoom buttons and the
          mouse's cue beside them. Phone: where the zoom hint's line goes (#756, held while the tour runs). */}
      <div
        data-starmap-overlay
        className={cn(
          'pointer-events-none absolute flex justify-center',
          wide
            ? 'inset-x-0 bottom-[calc(1.5rem+4px+var(--page-bottom-inset,0px))]'
            : 'right-[66px] bottom-[calc(1rem+4px+var(--page-bottom-inset,0px))] left-[56px]',
        )}
      >
        <div data-map-tour-pill className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-solid border-[color:var(--sky-glass-border)] py-1 pr-1 pl-3" style={GLASS}>
          <span aria-hidden="true" className="flex gap-1">
            {MAP_TOUR_STEPS.map((name) => (
              <span
                key={name}
                data-map-tour-dot={name}
                className={cn('block size-1.5 rounded-full', name === step ? 'bg-[color:var(--lit)]' : 'bg-white/30')}
              />
            ))}
          </span>
          <button
            type="button"
            data-map-tour-skip
            onClick={onSkip}
            className="inline-flex min-h-8 cursor-pointer items-center rounded-full border-0 bg-transparent px-3 text-[12px] text-[color:var(--on-sky-plain)] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('mapTour.skip')}
          </button>
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {t(`mapTour.say.${step}${touch ? 'Touch' : ''}`)}
      </p>
    </div>
  )
}

const GLASS = {
  background: 'var(--sky-glass)',
  backdropFilter: 'blur(var(--sky-glass-blur))',
  WebkitBackdropFilter: 'blur(var(--sky-glass-blur))',
} as const

function same(a: Point | null | undefined, b: Point | null | undefined): boolean {
  if (!a || !b) return !a && !b
  return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5
}

/** The ghost pointer: a hand on touch, a cursor with a mouse; its tip on the point it stands at. */
function Ghost({ touch }: { touch: boolean }) {
  return touch ? (
    <Pointer size={30} strokeWidth={1.5} className="map-tour-ghost-hand" />
  ) : (
    <MousePointer2 size={26} strokeWidth={1.5} className="map-tour-ghost-cursor" />
  )
}

/**
 * Two fingertips pinching out (zoom in) or in (zoom out), with a "+" or "−",
 * and an arrow beyond each finger saying which way it goes: held still
 * (reduced motion), the drawing still reads as the gesture.
 */
function Pinch({ out }: { out: boolean }) {
  const Sign = out ? Plus : Minus
  const [ArrowA, ArrowB] = out ? [ArrowUpLeft, ArrowDownRight] : [ArrowDownRight, ArrowUpLeft]
  return (
    <span data-map-tour-pinch={out ? 'out' : 'in'} className={cn('map-tour-pinch', out ? 'map-tour-pinch-out' : 'map-tour-pinch-in')}>
      <span className="map-tour-finger map-tour-finger-a" />
      <span className="map-tour-finger map-tour-finger-b" />
      <ArrowA size={16} strokeWidth={2.2} data-map-tour-arrow="a" className="map-tour-pinch-arrow map-tour-pinch-arrow-a" />
      <ArrowB size={16} strokeWidth={2.2} data-map-tour-arrow="b" className="map-tour-pinch-arrow map-tour-pinch-arrow-b" />
      <Sign size={18} strokeWidth={2} className="map-tour-pinch-sign" />
    </span>
  )
}

/**
 * A mouse whose wheel rolls up (zoom in) or down (zoom out), a chevron the way
 * it rolls and a "+" or "−". `beside`: drawn to the left of the point it is
 * given (the zoom button it means), its mouse's middle level with it; else
 * centred on it.
 */
function Wheel({ up, beside = false }: { up: boolean; beside?: boolean }) {
  const Sign = up ? Plus : Minus
  const Way = up ? ChevronUp : ChevronDown
  return (
    <span data-map-tour-wheel={up ? 'up' : 'down'} className={cn('map-tour-wheel', beside ? 'map-tour-wheel-beside' : 'map-tour-wheel-centred')}>
      <span className="map-tour-mouse">
        <Mouse size={46} strokeWidth={1.4} />
        <span className={cn('map-tour-wheel-roll', up ? 'map-tour-wheel-up' : 'map-tour-wheel-down')} />
        <Way size={22} strokeWidth={2.4} data-map-tour-arrow={up ? 'up' : 'down'} className={cn('map-tour-wheel-way', up ? 'map-tour-wheel-way-up' : 'map-tour-wheel-way-down')} />
      </span>
      <Sign size={22} strokeWidth={2.4} className="map-tour-wheel-sign" />
    </span>
  )
}
