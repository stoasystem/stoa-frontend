/*
 * The star map's hands-on tour (#787; the steps and what moves them on are
 * `mapTourSteps.ts`), for every student on their first sky of clusters. Animation leads and Murmi names it in a few
 * words: the student does each gesture once themselves.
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
 *                  resize.
 *
 * Shown once per account (`shownOnce.ts`, `mapTour`): remembered when it is
 * walked to the end, skipped, or left (the guide it stands before over
 * another way: the cluster opened, a star chosen). Every student is new to
 * the sky of clusters, so it is for every one of them, on its whole view,
 * after every first-run screen (the page's `eligible`): a newcomer's tour
 * taps their landing cluster, and the landing's bubble waits for it; a
 * returning student's taps the clusters' hint's cluster and stands in for
 * that hint, which is remembered as shown however the tour ends (the page's
 * `onEnded`). While it runs the zoom hint's lines (#756) are held, and once
 * it is walked to the end they count as learnt.
 *
 * Murmi says each step beside its cue (`MurmiBubble`, as the landing does): a
 * title of a few words and one short line, the mouse's or the finger's, and
 * Skip as the bubble's way on; Escape skips too. The bubble stands clear of
 * the cue (`tourSpot`), the map's controls and Ask's bar, docks across the map
 * on a phone, and says the step's longer sentence once to a screen reader.
 * Every drawing is decorative (`aria-hidden`, no pointer events): taps go to
 * the map. Reduced motion: the same gesture drawings, still, faded in; the
 * steps move on as before.
 */
import { ArrowDownRight, ArrowUpLeft, ChevronDown, ChevronUp, Minus, Mouse, MousePointer2, Plus, Pointer } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { DOCK_BELOW_PX, MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { MAP_TOUR_STEPS, MAP_TOUR_TIMING, mapTourReducer, startMapTour, type MapTourStep } from '@/features/starmap/onboarding/mapTourSteps'
import { CLUSTER_STARS_SHARE } from '@/features/starmap/onboarding/ClusterHint'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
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
  /** Remembered as shown for this account: it will not run again. */
  seen: boolean
}

export type MapTourOptions = {
  /** A guide on the whole view of a sky of clusters is due (a newcomer's landing, or the clusters' hint), with nothing else first. */
  eligible: boolean
  /** Walked to the end (not skipped): what it taught counts as learnt. */
  onFinished?: () => void
  /** Over, however: walked to the end, skipped, or left (no longer eligible once it ran). */
  onEnded?: () => void
}

export function useMapTour(ownerId: string, { eligible, onFinished, onEnded }: MapTourOptions): MapTour {
  const [seen, setSeen] = useState(() => shownBefore('mapTour', ownerId))
  const [state, dispatch] = useReducer(mapTourReducer, undefined, () => startMapTour())
  const running = !seen && eligible && state.step !== 'done'
  // Once it has run, the landing ending another way (its cluster opened, a star chosen) ends it too.
  const [started, setStarted] = useState(false)
  if (running && !started) setStarted(true)
  const finished = useRef(onFinished)
  const ended = useRef(onEnded)
  useLayoutEffect(() => {
    finished.current = onFinished
    ended.current = onEnded
  })

  useEffect(() => {
    if (seen) return
    if (state.step === 'done' || (started && !eligible)) {
      markShown('mapTour', ownerId)
      setSeen(true)
      if (state.ended === 'finished') finished.current?.()
      ended.current?.()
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
  return { step: running && state.step !== 'done' ? state.step : null, view, skip, seen }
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
  /** The top of Murmi's bubble as placed, while it is shown: on a phone the pinch stays above it. */
  bubbleTop: number | null
}

export type MapTourProps = {
  step: ShownMapTourStep
  /** The cluster the demonstration taps: the newcomer's landing cluster, or the clusters' hint's. */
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
 * the button, its width (mouse, gap, sign), and how far it reaches from the
 * mouse's middle on the side of its chevron and on the other.
 */
export const WHEEL_CUE = { gap: 14, width: 76, reach: 50, half: 25 } as const

type Box = { left: number; top: number; right: number; bottom: number }

/** Where the mouse's zoom cue goes: its right end `gap` left of the button, level with the button's middle. */
export function wheelSpot(button: Box): Point {
  return { x: button.left - WHEEL_CUE.gap, y: (button.top + button.bottom) / 2 }
}

/** How far the pinch reaches from its middle, up and down (its arrows and its sign), CSS px; and the switcher row's room on a phone. */
export const PINCH_REACH = { half: 76, top: 64, gap: 12 } as const

/**
 * Where the pinch goes: the map's middle; docked on a phone, wholly between
 * the switcher row and the top of Murmi's bubble (`bubbleTop`), as low as the
 * middle at most -- squeezed, halfway between the two.
 */
export function pinchSpot(spots: Pick<Spots, 'width' | 'height' | 'bubbleTop'>): Point {
  const centre = { x: spots.width / 2, y: spots.height / 2 }
  if (spots.width >= DOCK_BELOW_PX || spots.bubbleTop === null) return centre
  const lowest = spots.bubbleTop - PINCH_REACH.gap - PINCH_REACH.half
  const highest = PINCH_REACH.top + PINCH_REACH.half
  const y = lowest >= highest ? Math.min(centre.y, lowest) : (PINCH_REACH.top + spots.bubbleTop) / 2
  return { x: centre.x, y }
}

/** The spot Murmi's bubble stands by on each step, by this id (`MurmiBubble`'s `unitId`). */
export const TOUR_SPOT = 'map-tour'

/**
 * What Murmi's bubble stands beside on a step, as a spot on screen with the
 * size it keeps clear (`MurmiBubble` sets itself `size / 2 + 30` from the
 * middle): the cue the step draws, so the bubble never covers it.
 *
 *   - cluster: the landing cluster (resolved by the caller, its own name and stars kept clear);
 *   - zoom / overview with a mouse: the wheel cue beside the zoom buttons;
 *   - zoom / overview on touch: the pinch at the centre, its arrows included;
 *     docked on a phone, a point at the top, so Murmi keeps the bottom slot;
 *   - explore: the two hovered stars, else the ripples' middle.
 */
export function tourSpot(step: Exclude<ShownMapTourStep, 'cluster'>, touch: boolean, spots: Pick<Spots, 'width' | 'height' | 'wheel' | 'hover'>): StarOnScreen | null {
  if (spots.width <= 0 || spots.height <= 0) return null
  const centre = { x: spots.width / 2, y: spots.height / 2 }
  if (step === 'zoom' || step === 'overview') {
    // Docked on a phone, Murmi keeps the bottom slot as on the other steps, and the pinch moves up out of
    // its way (`pinchSpot`): a point at the top, which the bottom slot never covers.
    if (touch && spots.width < DOCK_BELOW_PX) return { x: centre.x, y: 0, size: 0 }
    if (!touch && spots.wheel) {
      // The cue's box: the mouse, its chevron above (zoom in) or below (zoom out), the sign.
      const shift = (WHEEL_CUE.reach - WHEEL_CUE.half) / 2
      return { x: spots.wheel.x - WHEEL_CUE.width / 2, y: spots.wheel.y + (step === 'zoom' ? -shift : shift), size: WHEEL_CUE.width + 24 }
    }
    // The pinch's arrows reach 66 px from the middle.
    return { ...centre, size: 150 }
  }
  if (spots.hover) {
    const [a, b] = spots.hover
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.hypot(a.x - b.x, a.y - b.y) + 60 }
  }
  return { ...centre, size: 120 }
}

export function MapTour({ step, clusterId, stars, locate, watch, wholeView, onView, onSkip }: MapTourProps) {
  const { t } = useTranslation('starmap')
  const touch = useMediaQuery(TOUCH_QUERY)
  const reduced = usePrefersReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const [spots, setSpots] = useState<Spots>({ width: 0, height: 0, cluster: null, hover: null, wheel: null, bubbleTop: null })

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
      // The zoom pair is the map's, beside this layer: measured where it is drawn.
      const stage = element.closest('[data-starmap-stage]') ?? element.parentElement
      const button = stage?.querySelector(`[data-zoom-button="${step === 'zoom' ? 'in' : 'out'}"]`)?.getBoundingClientRect()
      if (button && button.width > 0) {
        const origin = element.getBoundingClientRect()
        wheel = wheelSpot({ left: button.left - origin.left, top: button.top - origin.top, right: button.right - origin.left, bottom: button.bottom - origin.top })
      }
    }
    // Murmi's bubble, beside this layer, as placed: its top, while it shows.
    const aside = element.parentElement?.querySelector<HTMLElement>('[data-map-tour-bubble] aside')
    const bubbleTop = aside && aside.style.visibility === 'visible' ? Math.round(aside.getBoundingClientRect().top - element.getBoundingClientRect().top) : null
    setSpots((old) =>
      old.width === width &&
      old.height === height &&
      same(old.cluster, cluster) &&
      same(old.hover?.[0], hover?.[0]) &&
      same(old.hover?.[1], hover?.[1]) &&
      same(old.wheel, wheel) &&
      old.bubbleTop === bubbleTop
        ? old
        : { width, height, cluster, hover, wheel, bubbleTop },
    )
  }, [locate, clusterId, stars, step])

  useEffect(() => {
    place()
    return watch?.(place)
  }, [place, watch])
  // Murmi's bubble places itself frame by frame: where it lands, the pinch makes room (a phone).
  useEffect(() => {
    const bubble = box.current?.parentElement?.querySelector('[data-map-tour-bubble]')
    if (!bubble || typeof MutationObserver !== 'function') return
    const observer = new MutationObserver(() => place())
    observer.observe(bubble, { attributes: true, subtree: true, attributeFilter: ['style'] })
    return () => observer.disconnect()
  }, [place, step])
  // The zoom buttons move with the stage's size: measured again on a resize.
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

  // Murmi's bubble stands by the step's cue: one stable way to ask where, read from the latest spots,
  // and a nudge to look again whenever they change.
  const spot = step === 'cluster' ? null : tourSpot(step, touch, spots)
  const latest = useRef({ step, spot })
  latest.current = { step, spot }
  const bubbleLocate = useCallback(
    (id: string): StarOnScreen | null => {
      if (id !== TOUR_SPOT) return locate(id)
      const now = latest.current
      if (now.step !== 'cluster') return now.spot
      // The landing cluster by the part its stars fill, its name kept: Murmi stands close, as on the landing.
      const at = locate(clusterId)
      return at ? { ...at, size: at.size * CLUSTER_STARS_SHARE } : null
    },
    [locate, clusterId],
  )
  const nudges = useRef(new Set<() => void>())
  const bubbleWatch = useCallback(
    (listener: () => void) => {
      nudges.current.add(listener)
      const stop = watch?.(listener)
      return () => {
        nudges.current.delete(listener)
        stop?.()
      }
    },
    [watch],
  )
  useEffect(() => {
    for (const nudge of [...nudges.current]) nudge()
  }, [spot?.x, spot?.y, spot?.size])

  const centre = { x: spots.width / 2, y: spots.height / 2 }
  const at = (point: Point): CSSProperties => ({ transform: `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)` })
  const motion = reduced ? undefined : ''
  const how = touch ? 'bodyTouch' : 'body'

  return (
    <>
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
              style={at(!touch && spots.wheel ? spots.wheel : touch ? pinchSpot(spots) : centre)}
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
      </div>

      {/* Murmi says the step in a few words, beside its cue, with Skip as the bubble's own way on. A new bubble
          per step, which comes in as Murmi does (a fade, and a short rise without reduced motion), and says
          the step's longer sentence once to a screen reader. Never stepped aside: the tour runs zoomed in too. */}
      <MurmiBubble
        key={step}
        unitId={TOUR_SPOT}
        marker="data-map-tour-bubble"
        title={t(`mapTour.bubble.${step}.title`)}
        body={t(`mapTour.bubble.${step}.${how}`)}
        announce={t(`mapTour.say.${step}${touch ? 'Touch' : ''}`)}
        locate={bubbleLocate}
        watch={bubbleWatch}
        onDismiss={onSkip}
        ways={({ leave }) => (
          <>
            <Button variant="onSkyPlain" size="small" data-map-tour-skip onClick={leave}>
              {t('mapTour.skip')}
            </Button>
            <span aria-hidden="true" className="ml-auto flex gap-1">
              {MAP_TOUR_STEPS.map((name) => (
                <span
                  key={name}
                  data-map-tour-dot={name}
                  className={cn('block size-1.5 rounded-full', name === step ? 'bg-[color:var(--lit)]' : 'bg-white/30')}
                />
              ))}
            </span>
          </>
        )}
      />
    </>
  )
}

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
