import { takeCopy } from './copy'
import { createPaint, reducedMs } from './paint'
import { LONGEST_FRAME, stepTowards } from './progress'
import { TRAVEL_ROLES, type TravelRole } from './roles'
import { settledBox, travels } from './settledBox'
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
 * (`data-motion-plate`) sliding over each other. Nothing is scaled. The ground
 * may begin lower than the surface does (the plates' own `top`): what stands up
 * out of it, as Murmi's head does, has its room there, and that is part of the
 * surface's size and place.
 *
 * Every place is in the surface's own px: from where it is laid out. At the top
 * left of a layer that is the layer's px; put in its place by CSS, that place
 * is 0, 0.
 */

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.1
const SLOW = 0.004
/** Less of it than this is not seen. */
const UNSEEN = 0.02
/** Room for the surface's own shadow around the cut (px), back over the last of the way. */
const BLEED = 40
/** Sizes nearer than this (px) are the same one, measured under another transform. */
const SAME = 0.5
/** Its place is rounded to whole px, and what it stands by is not. */
const ROUNDED = 2

type Axis = { value: number; velocity: number; goal: number }
const axis = (value = 0): Axis => ({ value, velocity: 0, goal: value })

export type Point = { left: number; top: number }
type Phase = 'gone' | 'open' | 'home'
/** How far one was, for its copy to go on from. */
type State = { box: Axis[]; shown: Axis; layout: { width: number; height: number }; head: number; fades: boolean; endRadius: number; ownRadius: number; phase: Phase }

/** What it comes out of or goes back into, where that is no element but drawn on a canvas: in the surface's own px. */
export type Spot = Rect & { radius: number }
export type Origin = Element | Spot | null

export type TravelOptions = { role: TravelRole; reducedMotion: boolean; linger?: 'copy' }

/** Each surface's own number, by which it is known again in a copy of what it stood in. */
let numbers = 0

function radiusOf(element: Element, height: number) {
  const said = getComputedStyle(element).borderTopLeftRadius
  const value = Number.parseFloat(said) || 0
  return said.endsWith('%') ? (value / 100) * height : value
}

/** Where an element is, unless there is nothing of it on the screen. */
function boxOnScreen(element: Element | null, settled = false): Rect | null {
  if (!element?.isConnected) return null
  const { left, top, width, height } = (settled && settledBox(element)) || element.getBoundingClientRect()
  const seen = width > 0 && height > 0 && left < window.innerWidth && top < window.innerHeight && left + width > 0 && top + height > 0
  return seen ? { left, top, width, height } : null
}

export function createTraveller(options: () => TravelOptions) {
  const painted = createPaint()
  let surface: HTMLElement | null = null
  let sizes: ResizeObserver | null = null
  /** As laid out now. */
  let layout = { width: 0, height: 0 }
  /** How far down it its ground begins. */
  let head = 0
  /** The box that is seen, and `full`, the height the surface has reached on its way to the one it is laid out at. */
  const [x, y, width, height, full] = [axis(), axis(), axis(), axis(), axis()]
  /** How much of the room it takes among what stands round it (`data-motion-room`) is open. */
  const space = axis()
  const box = [x, y, width, height, full, space]
  /** 0 gone, 1 there. */
  const shown = axis()
  let phase: Phase = 'gone'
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
  let cameFrom: Origin = null
  /** Puts it where it comes from. */
  let setOut: (() => void) | null = null
  const number = String((numbers += 1))

  const spec = () => TRAVEL_ROLES[options().role]
  const parts = (selector: string) => Array.from(surface?.querySelectorAll<HTMLElement>(selector) ?? [])
  const opacity = () => (fades ? clamp(shown.value) : smoothstep(0, 0.35, shown.value))
  const jump = (to: Axis, value: number) => Object.assign(to, axis(value))
  const room = () => (surface?.parentElement?.hasAttribute('data-motion-room') ? surface.parentElement : null)

  /** Where on the screen its own px begin. */
  function ground(): Point {
    if (!surface) return { left: 0, top: 0 }
    const { offsetLeft, offsetTop, offsetParent } = surface
    if (!offsetParent) return { left: offsetLeft, top: offsetTop }
    const at = offsetParent.getBoundingClientRect()
    return {
      left: at.left + offsetParent.clientLeft - offsetParent.scrollLeft + offsetLeft,
      top: at.top + offsetParent.clientTop - offsetParent.scrollTop + offsetTop,
    }
  }

  /** `settled`: where that is going, if it is on its way itself (`MotionGlide`), not where it is seen. */
  function boxOf(origin: Origin, settled = false): Spot | null {
    if (!(origin instanceof Element)) return origin
    const seen = boxOnScreen(origin, settled)
    if (!seen) return null
    const own = ground()
    return { ...seen, left: seen.left - own.left, top: seen.top - own.top, radius: radiusOf(origin, seen.height) }
  }

  /** The height of its room, with the gap round it that a negative margin of the room's takes back while it is shut. What of it stands over the room (a negative `top`) is not the room's. */
  function roomNeeded() {
    const own = room()
    if (!own) return 0
    const { marginTop, marginBottom } = getComputedStyle(own)
    return layout.height + Math.min(0, surface?.offsetTop ?? 0) + Math.max(0, -(Number.parseFloat(marginTop) || 0) - (Number.parseFloat(marginBottom) || 0))
  }
  function openRoom() {
    const own = room()
    if (own) own.style.height = `${space.value}px`
  }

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
      // Only out of sight, it is not given up.
      if (onHome) jump(space, 0)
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
    openRoom()
  }

  function paint() {
    if (!surface) return
    surface.setAttribute('data-motion-travelling', '')
    surface.style.transform = `translate(${x.value}px, ${y.value}px)`
    openRoom()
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
    const tall = Math.max(layout.height, full.value, full.goal) - head
    const reached = full.value - head
    for (const plate of parts('[data-motion-plate]')) {
      const lower = plate.dataset.motionPlate === 'end'
      painted.set(plate, 'bottom', 'auto')
      painted.set(plate, 'height', `${tall}px`)
      painted.set(plate, 'visibility', 'inherit')
      const seam = reached - tall / 2
      painted.set(plate, 'clip-path', lower ? `inset(${tall / 2}px -${BLEED}px -${BLEED}px)` : `inset(-${BLEED}px -${BLEED}px ${tall - seam}px)`)
      if (lower) painted.set(plate, 'transform', `translateY(${reached - tall}px)`)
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
    const plate = parts('[data-motion-plate]')[0]
    head = plate?.offsetTop ?? 0
    ownRadius = radiusOf(plate ?? surface, height - head)
  }

  /** What it says may be longer or shorter now. */
  function refresh() {
    if (!surface) return
    const before = layout
    measure()
    const wider = Math.abs(layout.width - before.width) > SAME
    const taller = Math.abs(layout.height - before.height) > SAME
    if (!wider && !taller) layout = before
    if (phase !== 'open') return
    if (setOut && last === null && frame) {
      // Laid out once more before its first frame: it sets out from where that has it.
      setOut()
      paint()
      return
    }
    if (wider) jump(width, layout.width)
    if (!taller) return
    if (layout.height > full.goal || room()) {
      // Longer words need the room now, not when it next sets out.
      if (grows === 'up') y.goal -= layout.height - full.goal
      full.goal = height.goal = layout.height
      space.goal = roomNeeded()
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
    space.goal = roomNeeded()
    shown.goal = 1
  }

  /** All of it, and where it is going, this much further. */
  function shift(across: number, down: number) {
    if (phase === 'gone' || (across === 0 && down === 0)) return
    setOut = null
    for (const [each, by] of [[x, across], [y, down]] as const) {
      each.value += by
      each.goal += by
    }
    if (surface?.hasAttribute('data-motion-travelling')) paint()
    else rest()
  }

  /** From here on nothing of it is seen of where it is going, only that it goes. */
  function fade() {
    shown.value = opacity()
    fades = true
  }

  function goHome(into: Origin) {
    const { reducedMotion } = options()
    phase = 'home'
    const at = reducedMotion ? null : boxOf(into, true)
    shown.goal = 0
    linear = reducedMotion ? reducedMs() : 0
    if (at) {
      endRadius = Math.min(at.radius, at.height / 2)
      const size = { width: Math.min(at.width, layout.width), height: Math.min(at.height, layout.height) }
      x.goal = at.left + (at.width - size.width) / 2
      // What stands under its room comes up as that shuts.
      y.goal = at.top + (at.height - size.height) / 2 - (at.top >= space.value - 1 ? space.value : 0)
      width.goal = size.width
      height.goal = size.height
    } else {
      fade()
      if (!reducedMotion) y.goal += DRIFT
    }
    if (!reducedMotion) space.goal = 0
    run(spec().close.pace)
  }

  function vanish() {
    phase = 'home'
    onHome = null
    fade()
    shown.goal = 0
    linear = options().reducedMotion ? reducedMs() : 0
    run(spec().away.pace)
  }

  /** Taken off the page while it is up: a copy goes the rest of the way, from here and at this speed. */
  function leaveCopy(own: HTMLElement) {
    const at = ground()
    const state: State = { box: box.map((each) => ({ ...each })), shown: { ...shown }, layout, head, fades, endRadius, ownRadius, phase }
    const origin = cameFrom
    const above: HTMLElement[] = []
    for (let parent = own.parentElement; parent; parent = parent.parentElement) above.push(parent)
    painted.clear()
    const copy = takeCopy(own, [])
    if (!copy) return
    const settings = { ...options() }
    // After the copy of whatever it stood in, if that left with it: it is in that one already.
    queueMicrotask(() => queueMicrotask(() => {
      const page = above.filter((element) => element.hasAttribute('data-surface')).pop()
      const home = above.find((element) => element.isConnected)
      if (own.isConnected || !home || (page && !page.isConnected)) return
      if (document.querySelector(`[data-motion-copy] [data-motion-own="${number}"]`)) return
      copy.place(home)
      createTraveller(() => settings).carryOn(copy.surface, state, at, origin, copy.remove)
    }))
  }

  return {
    attach(element: HTMLElement | null) {
      if (element === surface) return
      sizes?.disconnect()
      sizes = null
      if (!element && surface && phase !== 'gone' && options().linger === 'copy') leaveCopy(surface)
      if (!element) halt()
      painted.clear()
      surface = element
      if (!element) {
        phase = 'gone'
        return
      }
      element.style.visibility = 'hidden'
      element.setAttribute('data-motion-own', number)
      travels(element, () => (phase === 'open' ? { x: x.value - x.goal, y: y.value - y.goal } : null))
      jump(space, 0)
      openRoom()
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
    /**
     * On to `place`; not up yet, it comes out of `origin`, or fades in where there is none. `up`: there its lower edge is the one that stays.
     * `back`: what it stands by was out of sight (`vanish`) and is there again, and so is it, as quickly.
     */
    to(place: Point, { origin = null, up = false, back = false }: { origin?: Origin; up?: boolean; back?: boolean } = {}) {
      if (!surface) return
      measure()
      const { reducedMotion } = options()
      const was = phase
      // Sent on before it was seen to set out: still on its way out.
      const starting = was === 'gone' || (was === 'open' && setOut !== null && last === null)
      const same = Math.abs(x.goal - place.left) < 1 && Math.abs(y.goal - place.top) < 1
      phase = 'open'
      onHome = null
      grows = up ? 'up' : 'down'
      surface.style.visibility = 'visible'
      setOut = null
      if (was === 'gone') {
        cameFrom = origin ?? cameFrom
        setOut = () => {
          const from = reducedMotion || back ? null : boxOf(origin)
          const size = { width: Math.min(from?.width ?? layout.width, layout.width), height: Math.min(from?.height ?? layout.height, layout.height) }
          jump(x, from ? from.left + (from.width - size.width) / 2 : place.left)
          jump(y, from ? from.top + (from.height - size.height) / 2 : place.top + (reducedMotion || back ? 0 : DRIFT))
          jump(width, size.width)
          jump(height, size.height)
          jump(full, layout.height)
          jump(shown, 0)
          fades = from === null
          endRadius = from ? Math.min(from.radius, size.height / 2) : ownRadius
          aim(place)
        }
        setOut()
      }
      aim(place)
      linear = reducedMotion ? reducedMs() : 0
      if (reducedMotion) {
        fades = true
        for (const each of box) jump(each, each.goal)
        // There at once, and seen to be somewhere else by coming up there.
        if (was === 'open' && !same) shown.value = 0
      }
      run(back ? spec().away.pace : starting ? spec().open.pace : spec().travel.pace)
    },
    /**
     * What it stands by has moved `by` px under a finger, and its place with it: it goes along one to one, whatever else it is
     * doing. A place further off than that is another place (the other side of it), and it travels there.
     */
    follow(place: Point, { by, up = false }: { by: number; up?: boolean }) {
      if (phase !== 'open') return
      const across = place.left - x.goal
      const down = place.top - y.goal
      if (Math.hypot(across, down) > by + ROUNDED) this.to(place, { up })
      else {
        grows = up ? 'up' : 'down'
        shift(across, down)
      }
    },
    /** On its way out, what it goes back into has moved. */
    shift,
    /** What it stands by is out of sight: off at once, where it is, until `to` with `back`. */
    vanish() {
      if (phase === 'open') vanish()
    },
    /** Off the page: into `into`, or fading where there is nothing to go into. */
    home(into: Origin, done: () => void) {
      if (phase === 'gone') {
        done()
        return
      }
      onHome = done
      goHome(into)
    },
    /** For the copy of one that was taken off the page (`linger`): on from `state`, and away. */
    carryOn(element: HTMLElement, state: State, ground: Point, origin: Origin, done: () => void) {
      surface = element
      Object.assign(element.style, { left: '0', top: '0', bottom: 'auto' })
      const base = element.getBoundingClientRect()
      box.forEach((each, index) => Object.assign(each, state.box[index]))
      Object.assign(shown, state.shown)
      ;({ layout, head, fades, endRadius, ownRadius, phase } = state)
      shift(ground.left - base.left, ground.top - base.top)
      onHome = done
      if (phase === 'home') run(spec().close.pace)
      else if (origin instanceof Element && boxOnScreen(origin)) goHome(origin)
      else {
        vanish()
        onHome = done
        if (!frame) done()
      }
    },
  }
}

export type Traveller = ReturnType<typeof createTraveller>
