/*
 * Murmi beside a star on the map: the one bubble the first landing
 * (`onboarding/FirstLandingBubble.tsx`) and finding a star
 * (`findStar/FindStarBubble.tsx`, #489) both say their line in. What it says,
 * its ways on and the star it stands by are the caller's; how it stands
 * there is this file's.
 *
 * Not a modal: focus stays where it is, the map behind still moves, and the
 * star stays the Tab stop it always is. The bubble follows its star while the
 * map moves and draws nothing while the map is still: it follows frame by
 * frame from an input on the map until the star has stopped moving, then
 * waits for the next one (#330 M4). It arrives once the star is on screen and
 * the camera has come to rest there -- never mid-flight, where it would chase
 * its star across the sky. How it comes, goes and changes sides is
 * `src/motion`'s, as the guide's bubble (role `companion`): out of its star, or
 * what the caller says it is about (`from`), and back into it when waved away;
 * under a moving map one to one with its star; quickly off where it is while
 * the star is out of sight. Narrower than `DOCK_BELOW_PX` it does not fit
 * beside its star and docks across the map.
 *
 * Waved away by its own "later" (the caller's, through `leave`), by Escape
 * wherever focus is on the map, and -- where the caller asks -- by a ✕ and by
 * a tap on the map that is not a drag.
 */
import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Murmi } from '@/components/brand/Murmi'
import { cn } from '@/lib/utils'
import { animationFrameScheduler, type FrameScheduler, type StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { placeBesideStar, type LabelSide, type Rect } from '@/features/starmap/lighting/labelPlace'
import { settledBox, useTravellingSurface, type Spot } from '@/motion'

/** Frames the star must stay put before the bubble stops following it. */
const STILL_FRAMES = 12
/** Frames the star must stay put before the bubble first arrives: the camera has landed. */
const SETTLE_FRAMES = 4
/** Narrower than this, the bubble does not fit beside its star: it docks across the map instead. */
export const DOCK_BELOW_PX = 560
/** The gutter a docked bubble keeps from the map's edges and its controls, CSS px. */
const GUTTER_PX = 16
/** A press that moves less than this, CSS px, is a tap (the engine's own slop). */
const TAP_SLOP_PX = 5
/** Murmi's middle from the bubble's left edge, CSS px: the card's padding (`px-4`) and half its 32px. */
const MURMI_MIDDLE_PX = 32

/**
 * Which way Murmi points from the bubble at `bubbleX` (its left edge) to the
 * star at `starX`: Murmi is drawn pointing right, and stands at the bubble's
 * left end, so a bubble to the right of its star has Murmi turn round.
 */
export function murmiFacing(starX: number, bubbleX: number): 'left' | 'right' {
  return starX < bubbleX + MURMI_MIDDLE_PX ? 'left' : 'right'
}

/** Half the width a star's name takes under it, at least, CSS px: the name is wider than the glyph. */
const NAME_HALF_WIDTH_PX = 56
/** The name's line under a star's glyph, CSS px. */
const NAME_LINE_PX = 24

/** What another star on screen needs kept clear (#586): its glyph and its name underneath. */
export function starBox(spot: StarOnScreen): Rect {
  const half = Math.max(spot.size / 2, NAME_HALF_WIDTH_PX)
  return { x0: spot.x - half, y0: spot.y - spot.size / 2, x1: spot.x + half, y1: spot.y + spot.size / 2 + NAME_LINE_PX }
}

/**
 * What a bubble never covers of the spot it stands by (#769): a cluster's own
 * name (`StarOnScreen.name`) and the stars round its centre (`size`). Empty
 * for a star, whose own glyph the gap keeps clear already.
 */
export function ownBoxes(spot: StarOnScreen): Rect[] {
  if (!spot.name) return []
  const half = spot.size / 2
  return [spot.name, { x0: spot.x - half, y0: spot.y - half, x1: spot.x + half, y1: spot.y + half }]
}

/**
 * Beside its star, clear of `controls` and of other stars (#586): `strict`
 * (the star Murmi names, say) and the `rest`. When no side clears every star,
 * a side that clears `strict` wins over one that covers less in all. A
 * cluster's own name and stars (`ownBoxes`, #769) come before all of it:
 * given up last, after the edges' names and the controls.
 */
export function placeAvoiding(
  spot: StarOnScreen,
  size: { width: number; height: number },
  layer: { width: number; height: number },
  controls: readonly Rect[],
  strict: Rect | null,
  rest: readonly Rect[] = [],
  was?: LabelSide,
) {
  const gap = spot.size / 2 + 30
  const own = ownBoxes(spot)
  const edges = [...(spot.keepClear ?? []), ...controls]
  const place = (keep: readonly Rect[]) => placeBesideStar(spot, size, gap, layer, keep, was)
  const clear = (at: { x: number; y: number }) => !own.some((box) => covers(at, size, box)) && !(strict && covers(at, size, strict))
  const all = place([...edges, ...own, ...(strict ? [strict] : []), ...rest])
  if (clear(all)) return all
  if (strict) {
    const kept = place([...edges, ...own, strict])
    if (clear(kept)) return kept
  }
  if (own.length === 0) return all
  // Nothing clears it all: the cluster's own name and stars come first, then the controls.
  for (const keep of [[...edges, ...own], [...controls, ...own], own]) {
    const at = place(keep)
    if (!own.some((box) => covers(at, size, box))) return at
  }
  return all
}

function covers(place: { x: number; y: number }, size: { width: number; height: number }, box: Rect): boolean {
  return place.x < box.x1 && place.x + size.width > box.x0 && place.y < box.y1 && place.y + size.height > box.y0
}

/**
 * On a phone: across the map, just above the controls along its bottom (zoom,
 * help) -- or, where that would cover the star, or `strict` (the star Murmi
 * names, #586), just under the ones along its top (the switcher,
 * the way back).
 */
export function dockedPlace(
  spot: StarOnScreen,
  box: { height: number },
  layer: { width: number; height: number },
  controls: readonly Rect[],
  strict: Rect | null = null,
  rest: readonly Rect[] = [],
) {
  // Along the bottom: its middle below 60% of the map; along the top: its middle above 40%. A
  // control between them (a carousel's arrows, Ask's button on the edge) is beside the bubble,
  // which stops short of it. By the middle, not the near edge (card 139): the carousel's card is
  // tall and its top reaches above 60% on a phone, yet it stands on the bottom all the same; so does
  // one starting below half and as wide as half the map. A layer-wide overlay (`inset-0`) has its
  // middle at half and stays out of both.
  const middle = (rect: Rect) => (rect.y0 + rect.y1) / 2
  const below = (rect: Rect) => middle(rect) > 0.6 * layer.height || (rect.y0 > 0.5 * layer.height && rect.x1 - rect.x0 > layer.width / 2)
  const floor = Math.min(layer.height, ...controls.filter(below).map((rect) => rect.y0)) - GUTTER_PX
  const ceiling = Math.max(0, ...controls.filter((rect) => middle(rect) < 0.4 * layer.height).map((rect) => rect.y1)) + GUTTER_PX
  const low = floor - box.height
  // No room between them: it docks under the top controls and runs over the bottom ones, never
  // up over the top ones or off the map.
  const fits = low >= ceiling
  let coversStar = spot.y + spot.size / 2 + GUTTER_PX > low || (strict !== null && strict.y1 + GUTTER_PX > low && strict.y0 < floor)
  if (spot.name || rest.length > 0) {
    // A cluster (#769): its own name and stars first -- never docked over while a side keeps
    // clear of them -- then `strict`, then the fewest other names; the bottom on a tie.
    const meets = (y: number, top: number, bottom: number) => top - GUTTER_PX < y + box.height && bottom + GUTTER_PX > y
    // 卡 137：先避开自己的名字，再避开自己的星；两者合成一段时，竖排的两列里两头都会碰上。
    const name = spot.name
    const cost = (y: number) => [
      name && meets(y, name.y0, name.y1) ? 1 : 0,
      meets(y, spot.y - spot.size / 2, spot.y + spot.size / 2) ? 1 : 0,
      strict && meets(y, strict.y0, strict.y1) ? 1 : 0,
      rest.filter((rect) => rect.y0 < y + box.height && rect.y1 > y).length,
    ]
    const [top, bottom] = [cost(ceiling), cost(low)]
    const first = top.findIndex((value, i) => value !== bottom[i])
    coversStar = first >= 0 && top[first] < bottom[first]
  }
  if (!fits) coversStar = true
  // Controls beside the bubble at a height, on either half (a carousel's two arrows): it stops
  // short of them, GUTTER_PX / 2 off each, and never nearer the edge than GUTTER_PX.
  const across = (y: number) => {
    const meets = (rect: Rect) => rect.y0 < y + box.height && rect.y1 > y
    const left = Math.max(GUTTER_PX, ...controls.filter((rect) => meets(rect) && rect.x1 <= layer.width / 2).map((rect) => rect.x1 + GUTTER_PX / 2))
    const right = Math.min(layer.width - GUTTER_PX, ...controls.filter((rect) => meets(rect) && rect.x0 > layer.width / 2).map((rect) => rect.x0 - GUTTER_PX / 2))
    return { x: left, width: right - left }
  }
  let top = coversStar
  let span = across(coversStar ? ceiling : low)
  // Squeezed between both sides' controls under DOCKED_MIN_WIDTH, it takes the other dock when
  // that one is clear of them, star or not: a bubble too narrow to read is no help either way.
  if (span.width < DOCKED_MIN_WIDTH && fits) {
    const other = across(coversStar ? low : ceiling)
    if (other.width >= DOCKED_MIN_WIDTH) {
      top = !coversStar
      span = other
    }
  }
  return { x: span.x, y: top ? ceiling : low, width: span.width, side: top ? ('docked-top' as const) : ('docked-bottom' as const) }
}

/** Narrower than this between controls on both sides, a docked bubble moves to the other dock. */
export const DOCKED_MIN_WIDTH = 260

/**
 * The map's own controls over the canvas (the switcher, the way back, zoom,
 * help) and Ask's docked row (its composer and the button that calls it back,
 * #645), in the layer's CSS px: the bubble keeps clear of them, or on a
 * phone it lands under the switcher.
 */
function controlsOver(root: HTMLElement, own: HTMLElement, skip: string | null = null): Rect[] {
  const stage = root.parentElement
  if (!stage) return []
  const origin = root.getBoundingClientRect()
  const rects: Rect[] = []
  const controls = [...stage.querySelectorAll<HTMLElement>('[data-starmap-overlay]'), ...document.querySelectorAll<HTMLElement>('[data-ask-docked]')]
  for (const control of controls) {
    if (control === own || own.contains(control) || control.contains(own)) continue
    if (skip && control.matches(skip)) continue
    // What only fades any more is in nobody's way (null).
    const box = settledBox(control)
    if (!box || box.width === 0 || box.height === 0) continue
    rects.push({ x0: box.left - origin.left, y0: box.top - origin.top, x1: box.right - origin.left, y1: box.bottom - origin.top })
  }
  return rects
}

/** The star itself, as the bubble comes out of it: its glyph, at least as large as can be seen. */
function starSpot({ x, y, size }: StarOnScreen): Spot {
  const across = Math.max(size, 12)
  return { left: x - across / 2, top: y - across / 2, width: across, height: across, radius: across / 2 }
}

/** What the bubble hands its ways on. */
export type MurmiBubbleWays = {
  /** Wave Murmi away: back into the star, then `onDismiss`. */
  leave: () => void
  /** Docked across the map (a phone): ways on stack. */
  docked: boolean
}

export type MurmiBubbleProps = {
  /** The star Murmi stands beside, and that has the focus once Murmi goes. */
  unitId: string
  /**
   * Other stars the bubble keeps clear of, glyph and name (#586): the stars on
   * a path, say. The first is kept clear before the rest -- the star Murmi names.
   */
  avoid?: readonly string[]
  /** The layer's mark (`data-…`), for the design preview and tests. */
  marker: `data-${string}`
  title: string
  body?: string
  /** A quieter line under the body: an aside, not the point (#643). */
  note?: string
  /** Said once when Murmi arrives; the title when absent. */
  announce?: string
  /** The ways on, under the line. */
  ways: (ways: MurmiBubbleWays) => ReactNode
  /** Docked across the map, the ways on stack instead of sitting in a row. */
  stackDocked?: boolean
  /** A ✕ in the corner, with this label, that waves Murmi away. */
  closeLabel?: string
  /** A tap on the map (not a drag) waves Murmi away. */
  leaveOnTap?: boolean
  /** The bubble's width beside its star (a Tailwind width), docked it spans the map. */
  widthClass?: string
  /** Where a star is drawn now, from the map's engine. */
  locate: (unitId: string) => StarOnScreen | null
  /**
   * Where the bubble goes instead of beside its star or docked across the map: for a bubble that
   * stands by one of the map's own controls rather than a star (the carousel's card). With
   * `width`, the bubble is that wide.
   */
  place?: (spot: StarOnScreen, size: { width: number; height: number }, layer: { width: number; height: number }, docked: boolean) => { x: number; y: number; side: string; width?: number }
  /** What it comes out of and goes back into, where that is not its star: a control of the map's. */
  from?: () => Element | null
  /** Calls `listener` when the map comes to rest; returns the way to stop. */
  watch?: (listener: () => void) => () => void
  onDismiss: () => void
  /** For tests: the frame clock. */
  scheduler?: FrameScheduler
}

export function MurmiBubble({
  unitId,
  avoid,
  marker,
  title,
  body,
  note,
  announce,
  ways,
  stackDocked = false,
  closeLabel,
  leaveOnTap = false,
  widthClass = 'w-[min(320px,calc(100%-32px))]',
  locate,
  place,
  from,
  watch,
  onDismiss,
  scheduler = animationFrameScheduler,
}: MurmiBubbleProps) {
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLElement | null>(null)
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion', linger: 'copy' })
  const attach = useCallback(
    (element: HTMLElement | null) => {
      boxRef.current = element
      surfaceRef(element)
    },
    [surfaceRef],
  )
  const [placed, setPlaced] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [docked, setDocked] = useState(false)
  const [facing, setFacing] = useState<'left' | 'right'>('right')
  const latest = useRef({ locate, from, onDismiss })
  useLayoutEffect(() => {
    latest.current = { locate, from, onDismiss }
  })
  /** On its way back into its star: nothing places it any more. */
  const going = useRef(false)
  // The stars to keep clear, by value: a new array of the same stars does not restart the following.
  const avoidKey = (avoid ?? []).join('\n')

  useEffect(() => {
    const avoiding = avoidKey ? avoidKey.split('\n') : []
    const root = rootRef.current
    const box = boxRef.current
    if (!root || !box) return
    let handle: number | null = null
    let still = 0
    let last: StarOnScreen | null = null
    let side: LabelSide | undefined
    let arrived = false
    let came = false

    const frame = () => {
      handle = null
      const spot = locate(unitId)
      const width = root.clientWidth
      const height = root.clientHeight
      const inside = spot !== null && spot.x >= 0 && spot.x <= width && spot.y >= 0 && spot.y <= height
      still = last && spot && last.x === spot.x && last.y === spot.y ? still + 1 : 0
      const by = last && spot ? { x: spot.x - last.x, y: spot.y - last.y, size: spot.size - last.size } : { x: 0, y: 0, size: 0 }
      last = spot
      const isDocked = width < DOCK_BELOW_PX
      // Before it is seen: its ways stack, and its height is another.
      setDocked(isDocked)
      // The first time, only once the camera has landed: the bubble does not chase a flight.
      arrived ||= inside && still >= SETTLE_FRAMES
      if (!inside || going.current) {
        traveller.shift(by.x, by.y)
        if (!going.current) traveller.vanish()
      } else if (spot && arrived) {
        // 卡 138 补：贴边时不躲转盘的标题：标题跟着贴在上边的气泡往下让（setCarouselBubble），两边互相躲会来回推。
        const controls = controlsOver(root, box, isDocked ? '[data-carousel-title]' : null)
        // Other stars on screen, glyph and name; the first named is kept clear before the rest.
        const boxOf = (other: string) => {
          const at = other === unitId ? null : locate(other)
          return at && at.x >= 0 && at.x <= width && at.y >= 0 && at.y <= height ? starBox(at) : null
        }
        const [strict = null, ...rest] = avoiding.map(boxOf)
        // Other clusters' names, as drawn (#769): kept clear where the bubble can.
        const names = avoiding
          .map((other) => (other === unitId ? undefined : locate(other)?.name))
          .filter((name): name is Rect => name !== undefined && name.x1 >= 0 && name.x0 <= width && name.y1 >= 0 && name.y0 <= height)
        const others = [...rest.filter((other): other is Rect => other !== null), ...names]
        const wide = box.style.width
        if (!isDocked) box.style.width = ''
        const stand = (): { x: number; y: number; side: string; width?: number } => {
          const size = { width: box.offsetWidth, height: box.offsetHeight }
          if (place) return place(spot, size, { width, height }, isDocked)
          if (isDocked) return dockedPlace(spot, size, { width, height }, controls, strict, others)
          const beside = placeAvoiding(spot, size, { width, height }, controls, strict, others, side)
          side = beside.side
          return beside
        }
        let at = stand()
        if (at.width !== undefined && box.style.width !== `${at.width}px`) {
          // Its height follows its width.
          box.style.width = `${at.width}px`
          at = stand()
          box.style.width = `${at.width}px`
        }
        if (box.style.width !== wide) traveller.refresh()
        const spotNow = { left: at.x, top: at.y }
        // Standing over something, it is its lower edge that stays.
        const up = at.side.startsWith('above') || at.side === 'docked-bottom'
        if (!traveller.place) traveller.to(spotNow, came ? { back: true, up } : { origin: latest.current.from?.() ?? starSpot(spot), up })
        // With its star, one to one; round to its other side, or across to the other dock, it goes.
        else if (box.dataset.side === at.side) traveller.follow(spotNow, { by: Math.hypot(by.x, by.y) + Math.abs(by.size) / 2, up })
        else traveller.to(spotNow, { up })
        came = true
        box.dataset.side = at.side
        setFacing(murmiFacing(spot.x, at.x))
        setPlaced(true)
      }
      if (!arrived || still < STILL_FRAMES) handle = scheduler.request(frame)
    }
    const follow = () => {
      still = 0
      if (handle === null) handle = scheduler.request(frame)
    }

    follow()
    const stage = root.parentElement
    const inputs = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const
    for (const type of inputs) stage?.addEventListener(type, follow, { passive: true })
    window.addEventListener('resize', follow)
    const unwatch = watch?.(follow)
    return () => {
      if (handle !== null) scheduler.cancel(handle)
      for (const type of inputs) stage?.removeEventListener(type, follow)
      window.removeEventListener('resize', follow)
      unwatch?.()
    }
  }, [unitId, avoidKey, locate, place, watch, scheduler, traveller])

  // Waved away: back into its star, then gone.
  useLayoutEffect(() => {
    if (!leaving || going.current) return
    going.current = true
    const { locate, from } = latest.current
    const spot = locate(unitId)
    traveller.home((spot && from?.()) ?? (spot && starSpot(spot)), () => {
      // Focus was on the bubble, or nowhere: hand it to the star the bubble pointed at, or the map.
      const root = rootRef.current
      const active = document.activeElement
      const lost = !active || active === document.body || (root !== null && root.contains(active))
      if (lost && root) {
        const stage = root.parentElement
        const link = [...(stage?.querySelectorAll<HTMLElement>('[data-unit]:not([data-motion-copy] *, [data-motion-swap="out"] *)') ?? [])].find((candidate) => candidate.dataset.unit === unitId)
        ;(link ?? stage)?.focus({ preventScroll: true })
      }
      latest.current.onDismiss()
    })
  }, [leaving, traveller, unitId])
  const leave = () => setLeaving(true)

  // Escape sends Murmi away wherever focus is on the map -- the bubble does not take focus -- and
  // only Murmi: the map's own Escape waits for the next press. Not while a dialog (Ask's sheet,
  // the help) is open over the map: that Escape is the dialog's.
  // A layout effect: heard from the moment it shows, or an Escape in between would go to what is under it.
  useLayoutEffect(() => {
    if (!placed || leaving) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.stopPropagation()
      setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [placed, leaving])

  // A tap on the map -- pressed and let go without moving, not on a control -- sends Murmi away.
  useEffect(() => {
    const stage = rootRef.current?.parentElement
    if (!leaveOnTap || !placed || leaving || !stage) return
    const presses = new Map<number, { x: number; y: number }>()
    const onControl = (event: PointerEvent) => event.target instanceof Element && Boolean(event.target.closest('[data-starmap-overlay]'))
    const down = (event: PointerEvent) => {
      if (!onControl(event)) presses.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const up = (event: PointerEvent) => {
      const press = presses.get(event.pointerId)
      presses.delete(event.pointerId)
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < TAP_SLOP_PX) setLeaving(true)
    }
    const cancel = (event: PointerEvent) => presses.delete(event.pointerId)
    stage.addEventListener('pointerdown', down)
    stage.addEventListener('pointerup', up)
    stage.addEventListener('pointercancel', cancel)
    return () => {
      stage.removeEventListener('pointerdown', down)
      stage.removeEventListener('pointerup', up)
      stage.removeEventListener('pointercancel', cancel)
    }
  }, [leaveOnTap, placed, leaving])

  return (
    <div ref={rootRef} {...{ [marker]: unitId }} className="pointer-events-none absolute inset-0">
      {/* Said once when Murmi arrives; the bubble itself is not a live region. */}
      <p role="status" className="sr-only">
        {placed && !leaving ? (announce ?? title) : ''}
      </p>
      <aside
        ref={attach}
        // On its way out it is no control of the map's any more: nobody makes room for it.
        data-starmap-overlay={leaving ? undefined : ''}
        aria-labelledby={titleId}
        className={cn('absolute left-0 top-0', widthClass, leaving ? 'pointer-events-none' : 'pointer-events-auto')}
      >
        {/* Card 136: Murmi and one line, a flat bubble with a hard cast; no glass. */}
        <div data-motion-plate="top" className="starmap-flat-bubble" />
        <div data-motion-plate="end" className="starmap-flat-bubble" />
        <div
          className="relative space-y-2 border border-transparent px-4 py-3 text-on-sky"
          data-shown={placed || undefined}
          data-leaving={leaving || undefined}
        >
          <div className="flex items-center gap-2">
            {/* Pointing at the star it stands beside, whichever side of it the bubble is on. */}
            <Murmi mood="pointing" size={32} facing={facing} animated />
            <h2 id={titleId} className={cn('m-0 min-w-0 text-[15px] font-semibold text-[color:var(--on-sky-text)]', closeLabel && 'flex-1')}>
              {title}
            </h2>
            {closeLabel && (
              <button
                type="button"
                aria-label={closeLabel}
                title={closeLabel}
                onClick={leave}
                className="-mr-2 -my-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
              >
                <X size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
            )}
          </div>
          {body && <p className="m-0 text-[13px] leading-5 text-[color:var(--on-sky-text-body)]">{body}</p>}
          {/* Set apart from the body, a step quieter: the caption ink keeps 4.53:1 on the glass even over white. */}
          {note && <p data-bubble-note className="m-0 pt-1 text-[12px] leading-4 text-[color:var(--on-sky-text-caption)]">{note}</p>}
          <div
            data-bubble-ways={stackDocked && docked ? 'stacked' : 'row'}
            className={cn('flex gap-2 pt-0.5', stackDocked && docked ? 'flex-col items-stretch' : 'flex-wrap items-center')}
          >
            {ways({ leave, docked })}
          </div>
        </div>
      </aside>
    </div>
  )
}
