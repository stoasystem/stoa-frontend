/*
 * Contextual tips on the star map: the first time a student reaches a place,
 * Murmi says in one or two sentences how to read what is there. Each comes
 * once per account (`shownOnce.ts`) and goes on "Got it" or Escape.
 *
 *   - `orderTip`: a constellation close up (level 2), beside the learning
 *     order bar: left comes first (back with card 140's step numbers).
 *   - `prerequisitesTip`: a star's card with stars under "Best learned first"
 *     (`StarCardRelations`), beside those columns; on a phone once the sheet
 *     is pulled up, where they are.
 *   - `reviewTip`: the first time something is due, under the review chip in
 *     the status strip (#593): what a review is for. A tap on the chip counts
 *     as read.
 *
 * Unlike `MurmiBubble`, which stands by a star the camera moves, a tip stands
 * by a control laid over the map: it never covers that control, nor the card
 * or bar the control is in (`around`), and keeps clear of the map's other
 * controls where it can. On a phone it spans the map.
 *
 * Not a modal: it takes no focus and the map behind still works. It is said
 * once as it arrives (`role="status"`), fades in and out (`starmap.css`'s
 * `.starmap-first-landing`; with reduced motion only fades), and never shows
 * with another Murmi bubble or first-run screen up: the page decides that
 * (`StarMapRoute`), as it does for the other bubbles.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { Murmi } from '@/components/brand/Murmi'
import { WAY_FIRST } from '@/features/starmap/components/bubbleWays'
import { BUBBLE_EXIT_MS, DOCK_BELOW_PX, murmiFacing, REDUCED_EXIT_MS } from '@/features/starmap/components/MurmiBubble'
import type { Rect } from '@/features/starmap/lighting/labelPlace'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { markShown, shownBefore, useTipsReset } from '@/features/starmap/onboarding/shownOnce'
import { cn } from '@/lib/utils'
import '@/features/ask/askGuide.css'

export type ContextTipName = 'orderTip' | 'prerequisitesTip' | 'reviewTip'

/**
 * Whether this account still has the tip to see, and the way to remember it seen.
 * `reread` reads the seen-state from storage again: for anything that clears the
 * keys while the map is open ("show the tips again"), so the tip comes back at once.
 */
export function useContextTip(tip: ContextTipName, ownerId: string): { pending: boolean; done: () => void; reread: () => void } {
  const [seen, setSeen] = useState(() => ({ ownerId, done: shownBefore(tip, ownerId) }))
  if (seen.ownerId !== ownerId) setSeen({ ownerId, done: shownBefore(tip, ownerId) })
  const reread = useCallback(() => setSeen({ ownerId, done: shownBefore(tip, ownerId) }), [tip, ownerId])
  // "Show the tips again" in the help (`resetTips`): read again, and the tip comes back at once.
  useTipsReset(ownerId, reread)
  const done = useCallback(() => {
    markShown(tip, ownerId)
    setSeen({ ownerId, done: true })
  }, [tip, ownerId])
  return { pending: !seen.done, done, reread }
}

/** Which side of what it points at a tip stands. */
export type TipSide = 'above' | 'below' | 'left'

/** From the map's edges and between the tip and what it points at, CSS px. */
const EDGE = 12
const GAP = 12
/** Frames the anchor must stay put after it arrives before the tip stops following it frame by frame. */
const STILL_FRAMES = 12
/** How often a tip whose anchor is not on screen yet looks for it again, ms. */
const LOOK_AGAIN_MS = 250

function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
}

/**
 * Where a `size` tip stands in a `layer`, pointing at `anchor`: on the first
 * of `sides` of `around` (the card or bar the anchor is in) that is inside the
 * layer and clear of `around`, every `hard` (the chosen star) and every `keep`
 * -- slid along that side, or further out from it, past what is in the way, if
 * need be; else the first clear of `around` and `hard` alone; else (`clear`
 * false) the first side, pulled into the layer.
 */
export function placeTip(
  anchor: Rect,
  around: Rect,
  size: { width: number; height: number },
  layer: { width: number; height: number },
  sides: readonly TipSide[],
  keep: readonly Rect[] = [],
  hard: readonly Rect[] = [],
): { x: number; y: number; side: TipSide; clear: boolean } {
  const { width: w, height: h } = size
  const clampX = (x: number) => Math.max(EDGE, Math.min(layer.width - EDGE - w, x))
  const clampY = (y: number) => Math.max(EDGE, Math.min(layer.height - EDGE - h, y))
  const middleX = (anchor.x0 + anchor.x1) / 2
  const middleY = (anchor.y0 + anchor.y1) / 2
  const at = (side: TipSide) =>
    side === 'above'
      ? { side, x: clampX(middleX - w / 2), y: around.y0 - GAP - h }
      : side === 'below'
        ? { side, x: clampX(middleX - w / 2), y: around.y1 + GAP }
        : { side, x: around.x0 - GAP - w, y: clampY(middleY - h / 2) }
  const box = (place: { x: number; y: number }): Rect => ({ x0: place.x, y0: place.y, x1: place.x + w, y1: place.y + h })
  const inside = (place: { x: number; y: number }) => place.x >= EDGE - 0.5 && place.y >= EDGE - 0.5 && place.x + w <= layer.width - EDGE + 0.5 && place.y + h <= layer.height - EDGE + 0.5
  const blocked = [around, ...hard]
  const inWay = [...keep, ...hard]
  // Each side as it comes, then slid just past each thing in the way, nearest first: along the side
  // (still beside `around`, so Murmi still points at it), or further out from it (above or below).
  const slid = (place: { side: TipSide; x: number; y: number }) => {
    const along =
      place.side === 'left'
        ? inWay.flatMap((rect) => [rect.y0 - GAP - h, rect.y1 + GAP]).map((y) => ({ ...place, y })).filter((p) => p.y < around.y1 && p.y + h > around.y0)
        : [
            ...inWay.flatMap((rect) => [rect.x0 - GAP - w, rect.x1 + GAP]).map((x) => ({ ...place, x })).filter((p) => p.x < around.x1 && p.x + w > around.x0),
            ...inWay
              .map((rect) => (place.side === 'below' ? rect.y1 + GAP : rect.y0 - GAP - h))
              .filter((y) => (place.side === 'below' ? y > place.y : y < place.y))
              .map((y) => ({ ...place, y })),
          ]
    return [place, ...along.sort((a, b) => Math.abs(a.x - place.x) + Math.abs(a.y - place.y) - (Math.abs(b.x - place.x) + Math.abs(b.y - place.y)))]
  }
  const candidates = sides.map(at).flatMap(slid)
  const clearOf = (place: { x: number; y: number }, rects: readonly Rect[]) => inside(place) && !rects.some((rect) => overlaps(box(place), rect))
  const best = candidates.find((place) => clearOf(place, [...blocked, ...keep])) ?? candidates.find((place) => clearOf(place, blocked))
  if (best) return { ...best, x: Math.round(best.x), y: Math.round(best.y), clear: true }
  const first = at(sides[0] ?? 'above')
  return { side: first.side, x: Math.round(clampX(first.x)), y: Math.round(clampY(first.y)), clear: false }
}

function relative(element: Element, origin: DOMRect): Rect {
  const box = element.getBoundingClientRect()
  return { x0: box.left - origin.left, y0: box.top - origin.top, x1: box.right - origin.left, y1: box.bottom - origin.top }
}

/** What a tip keeps clear of where it can: the map's other controls and Ask's docked row, as `MurmiBubble` does. */
function controlsBeside(stage: HTMLElement, own: HTMLElement, anchor: Element, around: Element, origin: DOMRect): Rect[] {
  const controls = [...stage.querySelectorAll<HTMLElement>('[data-starmap-overlay]'), ...document.querySelectorAll<HTMLElement>('[data-ask-docked]')]
  const rects: Rect[] = []
  for (const control of controls) {
    if (own.contains(control) || control.contains(own) || control.contains(anchor) || control.contains(around) || around.contains(control)) continue
    if (control.closest('[aria-hidden="true"], [data-tip-cleared]')) continue
    const box = control.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) continue
    rects.push(relative(control, origin))
  }
  return rects
}

export type ContextTipBubbleProps = {
  tip: ContextTipName
  /** What Murmi points at, in the stage. */
  anchor: string
  /** The card or bar the anchor is in, the first of these the anchor is inside; the anchor itself when none. */
  around?: readonly string[]
  /** The sides of `around` the tip may stand on, in order. */
  sides: readonly TipSide[]
  /** What Murmi says, read from the stage as it is (a part of it may not be on screen). */
  say: (stage: HTMLElement) => string
  /** Brought into its scrolling card's view once, as it arrives. */
  reveal?: boolean
  /** What it never covers besides `around`, in the stage's px, read as it is now: the chosen star. */
  avoid?: () => Rect | null
  /**
   * On a phone (docked), a slot inside the card to stand in instead of over the map: above
   * the opened sheet the only room is where the chosen star is framed.
   */
  inline?: string
  /**
   * On a phone (docked), controls that step aside while the tip is up, where the only room
   * for it is over them (`starmap.css`'s `[data-tip-cleared]`): they fade out and take no taps.
   */
  clears?: string
  /** Calls `listener` when the map comes to rest; returns the way to stop. */
  watch?: (listener: () => void) => () => void
  /** "Got it" or Escape, once the tip has faded. */
  onDismiss: () => void
}

export function ContextTipBubble({ tip, anchor, around = [], sides, say, reveal = false, avoid, inline, clears, watch, onDismiss }: ContextTipBubbleProps) {
  const { t } = useTranslation('starmap')
  const lineId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLElement>(null)
  const lineRef = useRef<HTMLParagraphElement>(null)
  const [line, setLine] = useState<string | null>(null)
  const [placed, setPlaced] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [facing, setFacing] = useState<'left' | 'right'>('right')
  const reducedMotion = usePrefersReducedMotion()
  // On a phone with an `inline` slot: the tip stands in it, not over the map.
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const sayRef = useRef(say)
  const avoidRef = useRef(avoid)
  useLayoutEffect(() => {
    sayRef.current = say
    avoidRef.current = avoid
  })
  const sidesKey = sides.join(' ')
  const aroundKey = around.join('\n')

  useLayoutEffect(() => {
    const root = rootRef.current
    const box = boxRef.current
    const stage = root?.parentElement
    if (!root || !box || !stage) return
    const order = sidesKey.split(' ') as TipSide[]
    const outer = aroundKey ? aroundKey.split('\n') : []
    let handle: number | null = null
    let waiting: number | null = null
    let still = 0
    let last = ''
    let revealed = !reveal
    let observed: Element | null = null
    let ringed: HTMLElement | null = null
    const cleared = new Set<HTMLElement>()
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => follow())
    // What it points at is ringed once as the tip arrives (`askGuide.css`, as Ask's tour does), so "here" is plain.
    const ring = (target: Element) => {
      if (ringed || !(target instanceof HTMLElement)) return
      ringed = target
      target.dataset.tipRing = ''
    }

    const measure = (): boolean => {
      const target = stage.querySelector(anchor)
      if (!target) {
        box.style.visibility = 'hidden'
        return false
      }
      if (!revealed) {
        revealed = true
        target.scrollIntoView?.({ block: 'nearest' })
      }
      const holder = outer.map((selector) => target.closest(selector)).find((found): found is Element => found !== null) ?? target
      if (observed !== holder) {
        size?.disconnect()
        size?.observe(holder)
        size?.observe(box)
        observed = holder
      }
      // Its words first: placed by the size they give it, never shown without them.
      const words = sayRef.current(stage)
      if (lineRef.current?.textContent !== words) {
        setLine(words)
        still = 0
        return true
      }
      const layer = { width: root.clientWidth, height: root.clientHeight }
      const inCard = inline && layer.width < DOCK_BELOW_PX ? stage.querySelector<HTMLElement>(inline) : null
      if (inCard !== slot) {
        setSlot(inCard)
        still = 0
        return true
      }
      if (inCard) {
        // In the card, right above what it points at: nothing to place.
        ring(target)
        setPlaced(true)
        return true
      }
      // On a phone, what steps aside for it does, before it is placed: it is not in the way then.
      if (clears && layer.width < DOCK_BELOW_PX) {
        for (const control of stage.querySelectorAll<HTMLElement>(clears)) {
          control.dataset.tipCleared = ''
          cleared.add(control)
        }
      }
      const origin = root.getBoundingClientRect()
      const outerBox = relative(holder, origin)
      // Pointed at where it shows: a column scrolled half out of its card, by the part in sight.
      const shown = relative(target, origin)
      const anchorBox = {
        x0: Math.max(shown.x0, outerBox.x0),
        y0: Math.max(shown.y0, outerBox.y0),
        x1: Math.min(shown.x1, outerBox.x1),
        y1: Math.min(shown.y1, outerBox.y1),
      }
      const point = anchorBox.x1 > anchorBox.x0 && anchorBox.y1 > anchorBox.y0 ? anchorBox : outerBox
      // Narrower than a bubble beside something fits, it spans the map, as Murmi's bubbles dock.
      box.style.width = layer.width < DOCK_BELOW_PX ? `${Math.max(0, layer.width - 2 * EDGE)}px` : ''
      const hard = avoidRef.current?.()
      const place = placeTip(point, outerBox, { width: box.offsetWidth, height: box.offsetHeight }, layer, order, controlsBeside(stage, box, target, holder, origin), hard ? [hard] : [])
      box.style.transform = `translate(${place.x}px, ${place.y}px)`
      box.style.visibility = 'visible'
      box.dataset.side = place.side
      setFacing(murmiFacing((point.x0 + point.x1) / 2, place.x))
      ring(target)
      setPlaced(true)
      const now = `${place.x},${place.y},${point.x0},${point.y0}`
      still = now === last ? still + 1 : 0
      last = now
      return true
    }
    const frame = () => {
      handle = null
      // Not there yet (a sheet still collapsed): looked for again now and then, not every frame.
      if (!measure()) waiting ??= window.setTimeout(follow, LOOK_AGAIN_MS)
      // Once there, every frame until it has stopped moving (a sheet pulled up, a card sliding in).
      else if (still < STILL_FRAMES) handle = request(frame)
    }
    function follow() {
      if (waiting !== null) window.clearTimeout(waiting)
      waiting = null
      still = 0
      if (handle === null) handle = request(frame)
    }
    follow()
    stage.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    const unwatch = watch?.(follow)
    return () => {
      if (handle !== null) cancel(handle)
      if (waiting !== null) window.clearTimeout(waiting)
      size?.disconnect()
      if (ringed) delete ringed.dataset.tipRing
      for (const control of cleared) delete control.dataset.tipCleared
      stage.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
      unwatch?.()
    }
  }, [anchor, aroundKey, sidesKey, reveal, inline, clears, slot, watch])

  // Waved away: a short fade, then gone; focus that was on the tip goes to what it pointed at.
  const dismissRef = useRef(onDismiss)
  useEffect(() => {
    dismissRef.current = onDismiss
  }, [onDismiss])
  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => {
      const root = rootRef.current
      const active = document.activeElement
      if (root && (!active || active === document.body || root.contains(active))) {
        const stage = root.parentElement
        const target = stage?.querySelector<HTMLElement>(anchor)
        const focusable = target?.matches('button, a[href]') ? target : target?.querySelector<HTMLElement>('button, a[href]')
        ;(focusable ?? stage)?.focus({ preventScroll: true })
      }
      dismissRef.current()
    }, reducedMotion ? REDUCED_EXIT_MS : BUBBLE_EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [leaving, reducedMotion, anchor])

  // Escape sends the tip away wherever focus is -- it takes none -- and only the tip. Not under a dialog.
  // A layout effect: heard from the moment the tip shows, or an Escape in between would go to the map.
  useLayoutEffect(() => {
    if (!placed || leaving) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.stopPropagation()
      setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [placed, leaving])

  const bubble = (
      <aside
        ref={boxRef}
        data-starmap-overlay
        data-context-tip-bubble={slot ? 'inline' : 'floating'}
        data-tip={tip}
        aria-labelledby={lineId}
        className={cn(
          slot ? 'relative w-full' : 'absolute left-0 top-0 z-10 w-[min(320px,calc(100%-32px))]',
          leaving ? 'pointer-events-none' : 'pointer-events-auto',
        )}
        style={slot ? undefined : { visibility: 'hidden' }}
      >
        <div className="starmap-first-landing starmap-flat-bubble space-y-2 px-4 py-3 text-on-sky" data-shown={placed || undefined} data-leaving={leaving || undefined}>
          <div className="flex items-start gap-2">
            {/* Pointing at what it explains, whichever side of it the tip is on; still: a tip is no big moment (#592). */}
            <Murmi mood="pointing" size={32} facing={facing} />
            <p ref={lineRef} id={lineId} className="m-0 min-w-0 flex-1 text-[13px] leading-5 text-[color:var(--on-sky-text)]">
              {line}
            </p>
          </div>
          <div className="flex justify-end">
            <Button {...WAY_FIRST} data-context-tip-got-it onClick={() => setLeaving(true)}>
              {t('contextTips.gotIt')}
            </Button>
          </div>
        </div>
      </aside>
  )
  return (
    <div ref={rootRef} data-context-tip={tip} className="pointer-events-none absolute inset-0">
      <p role="status" className="sr-only">
        {placed && !leaving ? line : ''}
      </p>
      {slot ? createPortal(bubble, slot) : bubble}
    </div>
  )
}

const request = (callback: () => void): number =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(callback) : window.setTimeout(callback, 16)
const cancel = (handle: number) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(handle) : window.clearTimeout(handle))
