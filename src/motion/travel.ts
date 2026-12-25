import { createPaint, reducedMs } from './paint'
import { LONGEST_FRAME, stepTowards } from './progress'
import { TRAVEL_ROLES, type TravelRole } from './roles'
import { clamp, DRIFT, mix, smoothstep, type Rect } from './shape'

/**
 * A surface that stays up and goes from place to place: out of what it came
 * from, on to the next thing it is about, and at the end back into where it
 * lives. What is on springs is the box that is seen of it, so there is nothing
 * to start over: an opening, a move and the way home each only change where
 * the box is going, and it goes on from where it is at the speed it has.
 *
 * The surface is laid out at its full size and carried by a transform. While
 * its box is smaller it is cut, with its top left corner leading; its height,
 * changing from one place to the next, is two halves of its ground
 * (`data-motion-plate`) sliding over each other. Nothing is scaled.
 */

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.1
const SLOW = 0.004
/** Less of it than this is not seen. */
const UNSEEN = 0.02
/** Room for the surface's own shadow around the cut (px), back over the last of the way. */
const BLEED = 40

type Axis = { value: number; velocity: number; goal: number }
const axis = (value = 0): Axis => ({ value, velocity: 0, goal: value })

export type Point = { left: number; top: number }

export type TravelOptions = { role: TravelRole; reducedMotion: boolean }

/** Where an element is, unless there is nothing of it on the screen. */
function boxOnScreen(element: Element | null): Rect | null {
  if (!element?.isConnected) return null
  const { left, top, width, height } = element.getBoundingClientRect()
  const seen = width > 0 && height > 0 && left < window.innerWidth && top < window.innerHeight && left + width > 0 && top + height > 0
  return seen ? { left, top, width, height } : null
}

export function createTraveller(options: () => TravelOptions) {
  const painted = createPaint()
  let surface: HTMLElement | null = null
  let sizes: ResizeObserver | null = null
  /** As laid out now. */
  let layout = { width: 0, height: 0 }
  /** The box that is seen, and `full`, the height the surface has reached on its way to the one it is laid out at. */
  const [x, y, width, height, full] = [axis(), axis(), axis(), axis(), axis()]
  const box = [x, y, width, height, full]
  /** 0 gone, 1 there. */
  const shown = axis()
  let phase: 'gone' | 'open' | 'home' = 'gone'
  let pace: number = TRAVEL_ROLES.companion.open.pace
  /** With nothing to come from or go into, or with reduced motion: it fades. */
  let fades = false
  /** Which way it makes room for longer words where it stands. */
  let grows: 'up' | 'down' = 'down'
  let linear = 0
  let endRadius = 0
  let ownRadius = 0
  let frame = 0
  let last: number | null = null
  let onHome: (() => void) | null = null

  const spec = () => TRAVEL_ROLES[options().role]
  const parts = (selector: string) => Array.from(surface?.querySelectorAll<HTMLElement>(selector) ?? [])
  const opacity = () => (fades ? clamp(shown.value) : smoothstep(0, 0.35, shown.value))
  const jump = (to: Axis, value: number) => Object.assign(to, axis(value))

  function halt() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    document.removeEventListener('visibilitychange', onVisibility)
  }

  function onVisibility() {
    if (document.hidden) arrive()
  }

  function arrive() {
    halt()
    for (const each of [...box, shown]) jump(each, each.goal)
    if (phase === 'home') {
      phase = 'gone'
      if (surface) surface.style.visibility = 'hidden'
      rest()
      const told = onHome
      onHome = null
      told?.()
      return
    }
    fades = false
    // Shorter words than its place was made for: it is still that high until it sets out.
    if (Math.abs(full.value - layout.height) > 0.5) paint()
    else rest()
  }

  /** Still: it stands where it stands, and nothing else of the motion is left on it. */
  function rest() {
    painted.clear()
    surface?.removeAttribute('data-motion-travelling')
    if (surface) surface.style.transform = `translate(${x.value}px, ${y.value}px)`
  }

  function paint() {
    if (!surface) return
    surface.setAttribute('data-motion-travelling', '')
    surface.style.transform = `translate(${x.value}px, ${y.value}px)`
    painted.set(surface, 'will-change', 'transform, opacity, clip-path')
    painted.set(surface, 'opacity', String(opacity()))
    const short = layout.height - full.value
    // Cut while its box is smaller than it is; its own edges and shadow come back over the last few px.
    const [right, below] = [Math.max(0, layout.width - width.value), Math.max(0, full.value - height.value)]
    const cut = right > 0.5 || below > 0.5
    if (cut) {
      const bleed = BLEED * clamp(1 - Math.max(right, below) / 8)
      const round = mix(endRadius, ownRadius, clamp(shown.value)) + bleed
      painted.set(surface, 'clip-path', `inset(${-bleed}px ${right - bleed}px ${short + below - bleed}px ${-bleed}px round ${round}px)`)
    } else painted.set(surface, 'clip-path', 'none')
    // Its ground, as high as it is now: the upper half stays, the lower one slides.
    const tall = Math.max(layout.height, full.value, full.goal)
    for (const plate of parts('[data-motion-plate]')) {
      const lower = plate.dataset.motionPlate === 'end'
      painted.set(plate, 'bottom', 'auto')
      painted.set(plate, 'height', `${tall}px`)
      painted.set(plate, 'visibility', 'inherit')
      const seam = full.value - tall / 2
      painted.set(plate, 'clip-path', lower ? `inset(${tall / 2}px -${BLEED}px -${BLEED}px)` : `inset(-${BLEED}px -${BLEED}px ${tall - seam}px)`)
      if (lower) painted.set(plate, 'transform', `translateY(${full.value - tall}px)`)
    }
    // What stands at its foot rides on that edge, and uncovers the words as it goes.
    for (const end of parts('[data-motion-part="end"]')) painted.set(end, 'transform', `translateY(${-short}px)`)
    for (const words of parts('[data-motion-part="words"]')) painted.set(words, 'clip-path', `inset(-${BLEED}px -${BLEED}px ${short}px)`)
  }

  function tick(now: number) {
    frame = 0
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    let there = true
    for (const each of box) {
      Object.assign(each, stepTowards(each.value, each.velocity, each.goal, pace, dt))
      if (Math.abs(each.goal - each.value) > NEAR || Math.abs(each.velocity) > SLOW) there = false
    }
    if (linear) {
      const step = dt / linear
      shown.value = shown.goal > shown.value ? Math.min(shown.goal, shown.value + step) : Math.max(shown.goal, shown.value - step)
      if (shown.value !== shown.goal) there = false
    } else {
      Object.assign(shown, stepTowards(shown.value, shown.velocity, shown.goal, pace, dt))
      if (Math.abs(shown.goal - shown.value) > 0.01) there = false
    }
    // Home once nothing of it is seen any more, not after the last of the spring.
    if (there || (phase === 'home' && opacity() < UNSEEN)) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    paint()
  }

  function run(by: number) {
    pace = by
    if (document.hidden || typeof requestAnimationFrame === 'undefined' || !(layout.width > 0)) {
      arrive()
      return
    }
    paint()
    if (frame) return
    last = null
    document.addEventListener('visibilitychange', onVisibility)
    frame = requestAnimationFrame(tick)
  }

  function measure() {
    if (!surface) return
    const { width, height } = surface.getBoundingClientRect()
    layout = { width, height }
    ownRadius = Number.parseFloat(getComputedStyle(parts('[data-motion-plate]')[0] ?? surface).borderTopLeftRadius) || 0
  }

  /** What it says may be longer or shorter now. */
  function refresh() {
    if (!surface) return
    const before = layout
    measure()
    if (phase !== 'open') return
    if (layout.width !== before.width) jump(width, layout.width)
    if (layout.height === before.height) return
    if (layout.height > full.goal) {
      // Longer words need the room now, not when it next sets out.
      if (grows === 'up') y.goal -= layout.height - full.goal
      full.goal = height.goal = layout.height
      if (options().reducedMotion) for (const each of box) jump(each, each.goal)
      run(spec().travel.pace)
    } else if (frame) paint()
    else arrive()
  }

  function aim(place: Point) {
    x.goal = place.left
    y.goal = place.top
    width.goal = layout.width
    height.goal = full.goal = layout.height
    shown.goal = 1
  }

  return {
    attach(element: HTMLElement | null) {
      if (element === surface) return
      sizes?.disconnect()
      sizes = null
      if (!element) halt()
      painted.clear()
      surface = element
      if (!element) {
        phase = 'gone'
        return
      }
      element.style.visibility = 'hidden'
      measure()
      if (typeof ResizeObserver !== 'undefined') {
        sizes = new ResizeObserver(refresh)
        sizes.observe(element)
      }
    },
    refresh,
    /** Its full size now, as laid out. */
    get size() {
      return layout
    },
    /** Where it is, or is on its way to; null while it is not up. */
    get place(): Rect | null {
      return phase === 'open' ? { left: x.goal, top: y.goal, width: width.goal, height: full.goal } : null
    },
    /** On to `place`; not up yet, it comes out of `origin`, or fades in where there is none. `up`: there its lower edge is the one that stays. */
    to(place: Point, { origin = null, up = false }: { origin?: Element | null; up?: boolean } = {}) {
      if (!surface) return
      measure()
      const { reducedMotion } = options()
      const was = phase
      const same = Math.abs(x.goal - place.left) < 1 && Math.abs(y.goal - place.top) < 1
      phase = 'open'
      onHome = null
      grows = up ? 'up' : 'down'
      surface.style.visibility = 'visible'
      if (was === 'gone') {
        const from = reducedMotion ? null : boxOnScreen(origin)
        const size = { width: Math.min(from?.width ?? layout.width, layout.width), height: Math.min(from?.height ?? layout.height, layout.height) }
        jump(x, from ? from.left + (from.width - size.width) / 2 : place.left)
        jump(y, from ? from.top + (from.height - size.height) / 2 : place.top + (reducedMotion ? 0 : DRIFT))
        jump(width, size.width)
        jump(height, size.height)
        jump(full, layout.height)
        jump(shown, 0)
        fades = from === null
        endRadius = origin && from ? Math.min(Number.parseFloat(getComputedStyle(origin).borderTopLeftRadius) || 0, size.height / 2) : ownRadius
      }
      aim(place)
      linear = reducedMotion ? reducedMs() : 0
      if (reducedMotion) {
        fades = true
        for (const each of box) jump(each, each.goal)
        // There at once, and seen to be somewhere else by coming up there.
        if (was === 'open' && !same) shown.value = 0
      }
      run(was === 'gone' ? spec().open.pace : spec().travel.pace)
    },
    /** Off the page: into `into`, or fading where there is nothing to go into. */
    home(into: Element | null, done: () => void) {
      if (phase === 'gone') {
        done()
        return
      }
      const { reducedMotion } = options()
      phase = 'home'
      onHome = done
      const at = reducedMotion ? null : boxOnScreen(into)
      shown.goal = 0
      linear = reducedMotion ? reducedMs() : 0
      if (at && into) {
        endRadius = Number.parseFloat(getComputedStyle(into).borderTopLeftRadius) || 0
        const size = { width: Math.min(at.width, layout.width), height: Math.min(at.height, layout.height) }
        x.goal = at.left + (at.width - size.width) / 2
        y.goal = at.top + (at.height - size.height) / 2
        width.goal = size.width
        height.goal = size.height
      } else {
        shown.value = opacity()
        fades = true
        if (!reducedMotion) y.goal += DRIFT
      }
      run(spec().close.pace)
    },
  }
}

export type Traveller = ReturnType<typeof createTraveller>
