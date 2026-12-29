import { flushSync } from 'react-dom'
import type { PointerEvent, RefObject, SyntheticEvent } from 'react'
import { createPaint, reducedMs } from './paint'
import { takeCopy, type Copy } from './copy'
import { dismisses, DRAG_SLOP, offsetFor, pullFor, releaseSpeed, settleLevel, trackSample, type DragSample } from './drag'
import { lastInputWasKey } from './input'
import { carriedBy } from './settledBox'
import { createPlaces } from './places'
import { createProgress } from './progress'
import { MOTION_ROLES, type MotionRole, type MotionRoleSpec, type Spring } from './roles'
import { clamp, HEAD, DRIFT, growthAt, growthFrom, mix, partsAt, presence, smoothstep, type Growth } from './shape'

/** An element, by ref or looked up when it is needed. */
export type MotionTarget = RefObject<HTMLElement | null> | (() => HTMLElement | null)

/** Why it closes: it is home, or its component went while it was on the way. */
export type CloseReason = 'arrived' | 'unmounted'

/**
 * The two heights a sheet rests at. Its parent lays it out at the one it is
 * `at`, the bottom staying put; in between, its height is the motion's.
 */
export type Levels = {
  /** px. */
  low: number
  high: number
  at: 'low' | 'high'
  /** A drag let go settles there: `at` is to say so now. */
  onSettle: (level: 'low' | 'high') => void
}

export type EngineOptions = {
  role: MotionRole
  open: boolean
  surface: MotionTarget
  origin?: MotionTarget | 'bottom' | 'top'
  anchor?: string
  lead?: 'corner'
  backdrop?: MotionTarget | readonly MotionTarget[]
  behind?: MotionTarget
  entrance: boolean
  linger: boolean | 'copy'
  detent?: { fraction: number; onReach: () => void }
  levels?: Levels
  place?: string
  passes?: string
  reducedMotion: boolean
  onClose: (reason: CloseReason) => void
}

const find = (target: MotionTarget | undefined) => (!target ? null : typeof target === 'function' ? target() : target.current)

const dimsOf = (backdrop: EngineOptions['backdrop']) =>
  (!backdrop ? [] : Array.isArray(backdrop) ? (backdrop as readonly MotionTarget[]) : [backdrop as MotionTarget])
    .map(find)
    .filter((dim) => dim !== null)

/** The surface as measured when it sets out. */
type Scene = {
  root: HTMLElement
  width: number
  height: number
  growth: Growth | null
  /** From its top to the bottom of the screen: what a drag of a low sheet is judged by. */
  fall: number
  /** The surface's own transform, which the motion's goes in front of. */
  base: string
  ground: string
  hairline: string
  anchor: HTMLElement | null
  anchorBy: { x: number; y: number }
  /** The matched part is as wide as the origin there and as itself here; none, they are as wide. */
  widens: { element: HTMLElement; from: number; to: number } | null
  /** The origin, where that may still be on its way to its own place. */
  late: HTMLElement | null
  /** The origin, not seen while a copy of its twin is on its way to it. */
  hidden: HTMLElement | null
  /** Parts of the origin's twin: how far from their own places they start, or null for those the origin has not. */
  twins: { element: HTMLElement; by: number | null }[]
  edges: HTMLElement[]
  ends: HTMLElement[]
  starts: HTMLElement[]
  lid: number
}

/** How long a parent asked to close may take before the surface comes back. */
const PARENT_MS = 600

/** How far a surface led by its corner has come when it is off what opened it, and takes the pointer. */
const CLEAR_OF_ORIGIN = 0.9

/** The hairline can be carried this far above the surface's own top (px): more than any role gives. */
const HAIRLINE_ABOVE = 100

/**
 * The line along the moving top edge is a pseudo-element, which only an
 * animation can move without restyling all that is in the surface: a held one,
 * a millisecond to the pixel.
 */
function carryHairline(root: HTMLElement, travel: number): Animation | null {
  if (!root.animate) return null
  const line = root.animate(
    [{ transform: `translateY(${-HAIRLINE_ABOVE}px)` }, { transform: `translateY(${travel}px)` }],
    { pseudoElement: '::after', duration: travel + HAIRLINE_ABOVE, fill: 'both' },
  )
  line.pause()
  return line
}

/** For what measures around it once CSS transitions have ended: it has arrived, or a copy has taken its place. */
const tellSettled = (element: HTMLElement | null | undefined) => element?.dispatchEvent(new Event('transitionend', { bubbles: true }))

/** A mouse may be off the handle with its first move, before it has been dragged far enough to be held. */
function holdOnceOutside(handle: HTMLElement, id: number) {
  const press = new AbortController()
  const { signal } = press
  const over = () => press.abort()
  document.addEventListener(
    'pointermove',
    ({ pointerId, target }) => {
      if (pointerId === id && !(target instanceof Node && handle.contains(target))) handle.setPointerCapture?.(id)
    },
    { signal },
  )
  document.addEventListener('pointerup', over, { signal })
  document.addEventListener('pointercancel', over, { signal })
}

type Goal = 'open' | 'home' | 'detent'

/**
 * One surface's motion, outside React: measures, runs the progress, paints.
 * `useMotionSurface` tells it what changed and gets back `closing` and `gone`.
 */
export function createSurfaceEngine(
  options: () => EngineOptions,
  tell: { closing: (closing: boolean) => void; gone: () => void },
) {
  const moving = createPaint()
  /** The page behind stays back for as long as the surface is open. */
  const receded = createPaint()
  const progress = createProgress({ onFrame: paint, onArrive: arrive })
  let scene: Scene | null = null
  /** What sees itself out for a surface that is off the page, and one taken in case it is asked to. */
  let copy: Copy | null = null
  let taken: Copy | null = null
  /** Its dims, whose refs are let go of before the surface's is. */
  let dims: HTMLElement[] = []
  /** The height between its `levels`: 0 the low one, 1 the high one. */
  const level = createProgress({ onFrame: paintHeight, onArrive: levelArrived })
  /** Its height, while that is the motion's. */
  const sized = createPaint()
  let levelGoal: number | null = null
  let levelSpan = 0
  let hairline: Animation | null = null
  /** The origin was used while its copy was on the way to it. */
  let gaveWay = false
  let using: AbortController | null = null
  /** From one place it is laid out in to another, under whatever else it is doing. */
  const places = createPlaces(() => ({ surface: surfaceNow(), dims: primaryDim() ? dimsOf(options().backdrop) : [], reducedMotion: options().reducedMotion }), { frame: placing, arrived: placed })
  /** What is seen of it as it is about to be laid out so. */
  let seenAt: { left: number; top: number; right: number; bottom: number } | null = null
  /** Watches the surface's size while it moves. */
  let size: ResizeObserver | null = null
  let goal: Goal = 'open'
  let closing = false
  /** With no origin: px it was dragged down before it set out, and whether it follows a finger rather than fades. */
  let dragged = 0
  let held = false
  /** Waiting for the parent to act on `onClose`. */
  let waiting: ReturnType<typeof setTimeout> | undefined
  let drag: { id: number; from: number; pull: number; moved: number; samples: DragSample[]; height: number; fromLow: boolean } | null = null
  let draggedLast = false

  const spec = (): MotionRoleSpec => MOTION_ROLES[options().role]
  /** It grows out of its own bottom edge, by its height. */
  const rises = () => options().origin === 'bottom' && !options().reducedMotion
  /** Its own top edge is there from the first: no line to carry along the clip. */
  const topStays = () => options().lead === 'corner' || options().origin === 'top'
  /** As high as it is when open, or on its way between its levels. */
  const fullHeight = () => {
    const { levels } = options()
    return levels && !copy ? levels.low + (levels.high - levels.low) * level.value : (scene?.height ?? 0)
  }
  const travel = () => {
    if (rises()) return fullHeight()
    return scene?.growth && !options().reducedMotion ? scene.growth.inset.top : (scene?.height ?? 0)
  }
  const surfaceNow = () => copy?.surface ?? find(options().surface)
  const slop = () => (options().levels && spec().drag?.tapSlop) || DRAG_SLOP
  const give = () => (options().detent ? 0 : (spec().drag?.give ?? 0))

  /** The first of its dims is the one its place has or has not. */
  const primaryDim = () => {
    const { backdrop } = options()
    return find(Array.isArray(backdrop) ? (backdrop as readonly MotionTarget[])[0] : (backdrop as MotionTarget | undefined))
  }

  /** Says on the element that it moves, and how. */
  function mark(root: HTMLElement | null) {
    if (!root) return
    if (scene?.root === root) root.setAttribute('data-motion-moving', rises() ? 'height' : topStays() ? 'corner' : spec().grows)
    else if (places.running) root.setAttribute('data-motion-moving', 'place')
    else root.removeAttribute('data-motion-moving')
  }

  const paintDims = (openness: number) => {
    for (const dim of [...(copy?.dims ?? dimsOf(options().backdrop)), ...places.leavingDims]) {
      for (const animation of dim.getAnimations?.() ?? []) animation.cancel()
      moving.set(dim, 'opacity', String(openness * places.dim))
    }
  }

  /** A frame of its way to another place. */
  function placing() {
    if (scene) paint()
    else paintDims(1)
  }

  /** There: measured anew if it is still opening or closing. */
  function placed() {
    if (scene) paint()
    else moving.clear()
    const root = surfaceNow()
    mark(root)
    tellSettled(root)
  }

  /** Its place itself moves: what was measured of it holds for one frame. */
  function measureAgain() {
    moving.clear()
    const next = measure()
    if (!next) return
    scene = next
    dropHairline()
    if (next.growth && !topStays()) hairline = carryHairline(next.root, next.growth.inset.top)
  }

  const widen = (element: HTMLElement, width: number) => {
    moving.set(element, 'box-sizing', 'border-box')
    moving.set(element, 'flex', 'none')
    moving.set(element, 'max-width', 'none')
    moving.set(element, 'width', `${width}px`)
  }

  /** The origin is used before the copy has come to it: it is there at once, and the copy goes on without its twin. */
  function giveWay() {
    gaveWay = true
    paint()
  }

  function measure(): Scene | null {
    const { origin, anchor: match, behind } = options()
    const root = surfaceNow()
    if (!root) return null
    // As laid out, not as painted.
    receded.clear()
    const box = root.getBoundingClientRect()
    if (!(box.width > 0) || !(box.height > 0)) return null
    const from = typeof origin === 'string' ? null : find(origin)
    const look = getComputedStyle(root)
    const unfolds = origin === 'top'
    // A copy goes to where that will be: it may be on its way there itself, with a page that has its room back.
    const late = copy && from?.isConnected ? carriedBy(from) : null
    const met = from?.isConnected ? from.getBoundingClientRect() : null
    const home = unfolds ? { left: box.left, right: box.right, top: box.top, bottom: box.top + HEAD, width: box.width, height: HEAD } : met && late ? new DOMRect(met.left - late.x, met.top - late.y, met.width, met.height) : met
    const matched = match ? root.querySelector<HTMLElement>(match) : null
    const growth = growthFrom({
      surface: box,
      origin: home,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      grows: spec().grows,
      radius: Number.parseFloat(look.borderTopLeftRadius) || 0,
      originRadius: unfolds || from ? Number.parseFloat((from ? getComputedStyle(from) : look).borderTopLeftRadius) || 0 : 0,
      corner: options().lead === 'corner',
      whole: matched !== null,
    })
    const parts = (name: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-motion-part="${name}"]`))
    const narrow = matched?.getBoundingClientRect()
    const widens = matched && growth && home && narrow && narrow.width > 0 && home.width - box.width > 1 ? { element: matched, from: home.width, to: narrow.width } : null
    // Matched as it is there, at the origin's width.
    if (widens) widen(widens.element, widens.from)
    const own = matched?.getBoundingClientRect()
    const edges = parts('edge')
    const anchorBy =
      growth && home && own && own.width > 0
        ? {
            x: (home.left + home.right - own.left - own.right) / 2 - growth.carry.x,
            y: (home.top + home.bottom - own.top - own.bottom) / 2 - growth.carry.y,
          }
        : { x: 0, y: 0 }
    const twins = Array.from((growth && matched?.querySelectorAll<HTMLElement>('[data-motion-twin]')) || []).map((element) => {
      const other = from?.querySelector(`[data-motion-twin="${element.dataset.motionTwin}"]`)
      if (!growth || !other) return { element, by: null }
      return { element, by: other.getBoundingClientRect().left - (late?.x ?? 0) - element.getBoundingClientRect().left - anchorBy.x - growth.carry.x }
    })
    if (widens) moving.clear()
    recede(spec(), find(behind))
    return {
      root,
      widens,
      late: late && from ? from : null,
      hidden: copy && matched && growth ? (from ?? null) : null,
      width: box.width,
      height: box.height,
      growth,
      fall: Math.max(box.height, window.innerHeight - box.top),
      base: look.transform === 'none' ? '' : look.transform,
      ground: look.backgroundColor,
      hairline: Number.parseFloat(look.borderTopWidth) > 0 ? look.borderTopColor : 'transparent',
      anchor: growth ? (matched?.closest<HTMLElement>('[data-motion-part="anchor"]') ?? matched) : null,
      anchorBy,
      twins,
      edges,
      ends: parts('end'),
      starts: parts('start'),
      lid: edges.reduce((sum, edge) => sum + edge.offsetHeight, 0),
    }
  }

  /**
   * Ready to move: measured, and no other animation of its own in the way.
   * False with no layout to measure. When another element has become the
   * surface under way, that one goes on from the same progress.
   */
  function begin(): boolean {
    if (scene) {
      const now = surfaceNow()
      if (!now || now === scene.root) return true
      drop()
    }
    moving.clear()
    scene = measure()
    if (!scene) return false
    const { root } = scene
    if (typeof ResizeObserver !== 'undefined') {
      size = new ResizeObserver(remeasure)
      size.observe(root)
    }
    for (const animation of root.getAnimations?.() ?? []) {
      // Leaving during an entrance of its own (CSS): from about as far as that had come.
      const come = options().entrance ? null : animation.effect?.getComputedTiming().progress
      if (come) progress.hold(1 - (1 - come) ** 3)
      animation.cancel()
    }
    mark(root)
    if (scene.growth && !topStays()) hairline = carryHairline(root, scene.growth.inset.top)
    if (scene.hidden) {
      using = new AbortController()
      for (const type of ['input', 'pointerdown']) scene.hidden.addEventListener(type, giveWay, { signal: using.signal, capture: true })
    }
    return true
  }

  /** Its size changed under way (a keyboard, a rotation): the same progress, of the new way. */
  function remeasure() {
    const root = scene?.root
    if (!scene || !root || rises() || places.running) return
    const box = root.getBoundingClientRect()
    const { width, height, growth } = scene
    // A carried or drifting surface keeps its size too, so the size alone tells.
    if (box.width === width && box.height === height) return
    moving.clear()
    const next = measure()
    if (!next || (next.growth === null) !== (growth === null)) {
      // Nowhere to measure, or another way altogether: there at once.
      drag = null
      progress.hold(goal === 'home' ? 0 : 1)
      arrive()
      return
    }
    scene = next
    dropHairline()
    if (next.growth && !topStays()) hairline = carryHairline(root, next.growth.inset.top)
    paint()
  }

  /** Px below open. */
  function offset() {
    if (!held && options().reducedMotion) return dragged
    if (rises()) return (1 - progress.value) * travel()
    if (!held && !scene?.growth) return dragged + (1 - progress.value) * DRIFT
    return (1 - progress.value) * travel()
  }

  function recede(role: MotionRoleSpec, page: HTMLElement | null, openness = clamp(progress.value), moves = true) {
    if (role.recede === 0 || options().reducedMotion) return
    receded.set(page, 'transform-origin', '50% 0')
    receded.set(page, 'transform', `scale(${1 - role.recede * openness})`)
    receded.set(page, 'will-change', moves ? 'transform' : '')
  }

  let placedLast = false
  function paint() {
    if (!scene) return
    if (places.running || placedLast) measureAgain()
    placedLast = places.running
    const { root, growth, base } = scene
    // Carried over what was pressed: letting go there, or a second press, is still for that.
    root.toggleAttribute('data-motion-passing', options().linger === 'copy' && options().lead === 'corner' && progress.value < CLEAR_OF_ORIGIN)
    const { reducedMotion, anchor, behind } = options()
    const role = spec()
    const p = progress.value
    const down = offset()
    const move = (element: HTMLElement | null, x: number, y: number, after = '') => {
      moving.set(element, 'will-change', 'transform')
      moving.set(element, 'transform', `translate(${x}px, ${y}px) ${after}`)
    }
    let openness = clamp(p)
    if (rises()) {
      moving.set(root, 'opacity', String(smoothstep(0, 0.2, p)))
      paintHeight()
    } else if (reducedMotion || !growth) {
      // Fades where it stands; a finger still carries it.
      moving.set(root, 'will-change', 'transform, opacity')
      moving.set(root, 'transform', down === 0 ? base : `translate(0px, ${down}px) ${base}`)
      moving.set(root, 'opacity', String(held ? 1 : openness))
      openness = held ? clamp(1 - down / scene.height) : openness * clamp(1 - dragged / scene.height)
    } else {
      const anchored = Boolean(anchor && scene.anchor)
      const at = growthAt(growth, p, anchored)
      moving.set(root, 'will-change', 'clip-path, opacity, transform')
      moving.set(root, 'clip-path', at.clipPath)
      // Nothing of the origin is seen before its copy is right over it.
      moving.set(root, 'opacity', scene.hidden && !gaveWay ? '1' : String(presence(p, { anchored: anchored && !gaveWay, homeward: closing })))
      if (scene.hidden) moving.set(scene.hidden, 'opacity', gaveWay ? '' : '0')
      if (gaveWay) moving.set(scene.anchor, 'opacity', '0')
      if (scene.widens) {
        const { element, from, to } = scene.widens
        widen(element, mix(from, to, at.wide))
        // Its own ground goes as far as the clip does.
        moving.set(root, 'border-left-color', 'transparent')
        moving.set(root, 'box-shadow', `${Math.min(0, growth.inset.left) * (1 - at.wide)}px 0 0 ${scene.ground}`)
      }
      const late = scene.late ? carriedBy(scene.late) : { x: 0, y: 0 }
      if (growth.carry.x !== 0 || growth.carry.y !== 0 || scene.late) {
        const left = 1 - at.wide
        moving.set(root, 'transform', `translate(${at.carry.x + late.x * left}px, ${at.carry.y + late.y * left}px) ${base}`)
      }
      move(scene.anchor, scene.anchorBy.x * (1 - at.wide), scene.anchorBy.y * (1 - at.wide))
      for (const { element, by } of scene.twins) {
        // One the origin has not comes and goes on the way.
        if (by === null) moving.set(element, 'opacity', String(at.wide))
        else if (Math.abs(by) > 0.5) moving.set(element, 'transform', `translateX(${by * (1 - at.wide)}px)`)
      }
      moving.set(root, '--motion-hairline', scene.hairline)
      if (hairline) hairline.currentTime = at.top + HAIRLINE_ABOVE
      if (growth.grows === 'edge') {
        moving.set(root, '--motion-ground', scene.ground)
        const parts = partsAt(down, growth.inset.top - down, scene.lid)
        for (const edge of scene.edges) {
          move(edge, 0, parts.edge.y)
          moving.set(edge, 'opacity', String(parts.edge.ground))
          for (const words of edge.children) if (words instanceof HTMLElement) moving.set(words, 'opacity', String(parts.edge.words))
        }
        for (const end of scene.ends) move(end, 0, parts.end)
        for (const start of scene.starts) move(start, 0, parts.start)
      }
    }
    paintDims(openness)
    recede(role, find(behind), openness)
  }

  /** Open and at rest: nothing of the motion is left on it, so its fixed children, menus and text are its own again. */
  function rest() {
    clearTimeout(waiting)
    progress.hold(1)
    const was = scene
    drop()
    goal = 'open'
    dragged = 0
    held = false
    moving.clear()
    if (!level.running) sized.clear()
    if (!was) return
    recede(spec(), find(options().behind), 1, false)
    // Where it is now, before its transitions are given back.
    void was.root.offsetHeight
    mark(was.root)
    if (places.running) paintDims(1)
    was.root.removeAttribute('data-motion-passing')
    // What placed itself by a part that was moving looks again.
    for (const part of [...was.ends, ...was.starts]) part.dispatchEvent(new Event('scroll'))
  }

  /** Nothing left anywhere: the surface is closed, or another. */
  function reset() {
    clearTimeout(waiting)
    places.reset()
    progress.hold(1)
    level.hold(level.value)
    sized.clear()
    dropCopy()
    scene?.root.removeAttribute('data-motion-moving')
    scene?.root.removeAttribute('data-motion-passing')
    drop()
    goal = 'open'
    drag = null
    dragged = 0
    held = false
    moving.clear()
    receded.clear()
    setClosing(false)
  }

  function drop() {
    size?.disconnect()
    size = null
    dropHairline()
    using?.abort()
    using = null
    gaveWay = false
    scene = null
  }

  function dropCopy() {
    const home = copy?.surface.parentElement
    copy?.remove()
    copy = null
    tellSettled(home)
  }

  function dropHairline() {
    hairline?.cancel()
    hairline = null
  }

  function setClosing(value: boolean) {
    if (closing === value) return
    closing = value
    tell.closing(value)
  }

  function arrive() {
    if (goal === 'home') {
      // Once: from here on it is closed, whatever the parent does with that.
      goal = 'open'
      if (options().open) flushSync(() => options().onClose('arrived'))
      if (!options().open) {
        if (copy) reset()
        tell.gone()
        return
      }
      if (scene) {
        // Not closed yet: a navigation takes its time. Out of sight meanwhile,
        // and back if the parent keeps it open after all.
        paint()
        waiting = setTimeout(() => {
          setClosing(false)
          rest()
        }, PARENT_MS)
        return
      }
    } else if (goal === 'detent') {
      goal = 'open'
      const box = scene?.root.getBoundingClientRect()
      // Laid out there now: what is seen of it is that already.
      const cut = Boolean(scene?.growth) && !options().reducedMotion
      if (box) seenAt = { left: box.left, right: box.right, top: box.top + (cut ? offset() : 0), bottom: box.bottom - (cut ? 0 : offset()) }
      flushSync(() => options().detent?.onReach())
      seenAt = null
    }
    rest()
  }

  function go(to: Goal, by: Spring, speed?: number) {
    goal = to
    const end = to === 'home' ? 0 : to === 'detent' ? 1 - ((options().detent?.fraction ?? 0) * (scene?.height ?? 0)) / Math.max(1, travel()) : 1
    if (!scene) {
      progress.hold(end)
      arrive()
      return
    }
    if (options().reducedMotion) {
      if (to !== 'home') {
        // Back in its place with no way there; only what had faded comes back.
        if (held) progress.hold(1)
        held = false
        dragged = 0
        if (to === 'detent' || progress.value === 1) {
          progress.hold(1)
          arrive()
          return
        }
      }
      progress.to(end, { linear: reducedMs() })
    } else {
      progress.to(end, by, speed)
    }
    // In a hidden tab it is there already.
    if (progress.running) paint()
  }

  function goHome(by: Spring, speed?: number) {
    if (begin()) setClosing(true)
    if (scene && held && !rises() && (!scene.growth || options().reducedMotion)) {
      // Dragged with nowhere to go home to: it fades from there.
      dragged = offset()
      held = false
      progress.hold(1)
      speed = 0
    }
    go('home', by, speed)
  }

  /** As it lies there without the motion, and what dims the page behind it. */
  function copyOf(element: HTMLElement) {
    moving.clear()
    element.removeAttribute('data-motion-moving')
    element.removeAttribute('data-motion-passing')
    // On its way to another place, it is taken as it is seen.
    const taken = takeCopy(element, dims.filter((dim) => dim.isConnected))
    places.reset()
    return taken
  }

  function release(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const rules = spec().drag
    if (!drag || drag.id !== event.pointerId || !rules) return
    const { samples, moved, height, fromLow } = drag
    const { levels } = options()
    drag = null
    if (cancelled || moved < slop()) {
      // A press, not a drag: on to where it was going.
      if (levels) toLevel(levels.at === 'high' ? 1 : 0)
      if (goal !== 'open' || progress.value !== 1) go(goal, spec().settle, 0)
      return
    }
    const down = scene ? offset() : dragged
    const speed = releaseSpeed(samples, event.timeStamp, rules.restMs)
    const way = Math.max(1, travel())
    if (levels) {
      draggedLast = true
      // Flicked down from the higher one it stops at the lower; dragged well past that, it closes.
      if (down > 0 && dismisses({ offset: down, speed: fromLow ? speed : 0, moved, height: scene?.fall ?? height }, rules)) {
        goHome(spec().settle, -speed / way)
        return
      }
      const span = levels.high - levels.low
      const next = down > 0 ? 'low' : settleLevel(level.value * span, span, speed, rules.flick)
      toLevel(next === 'high' ? 1 : 0, span > 0 ? -speed / span : 0)
      if (scene || dragged) go('open', spec().settle, Math.min(-speed / way, Math.max(0, 1 - progress.value) * spec().settle.pace))
      if (next !== levels.at) flushSync(() => levels.onSettle(next))
      return
    }
    if (!dismisses({ offset: down, speed, moved, height }, rules)) {
      // With the finger's speed, but not past open.
      go('open', spec().settle, Math.min(-speed / way, Math.max(0, 1 - progress.value) * spec().settle.pace))
    } else if (options().detent) {
      go('detent', spec().settle, -speed / way)
    } else {
      goHome(spec().settle, -speed / way)
    }
  }

  function paintHeight() {
    const down = scene && rises() ? Math.max(0, offset()) : 0
    sized.set(surfaceNow(), 'height', `${fullHeight() - down}px`)
  }

  function levelArrived() {
    if (!scene) sized.clear()
    tellSettled(find(options().surface))
  }

  function toLevel(to: number, speed?: number) {
    levelGoal = to
    const box = find(options().surface)?.getBoundingClientRect()
    if (options().reducedMotion || !box || !(box.height > 0) || level.value === to) {
      level.hold(to)
      levelArrived()
      return
    }
    level.to(to, spec().settle, speed)
    if (level.running) paintHeight()
  }

  return {
    /** About to be laid out as `next`, another place. */
    beforePlace(next: string) {
      if (!seenAt) moving.clear()
      places.capture(next, seenAt)
    },
    /** Laid out in `place` now. */
    place(place: string) {
      if (seenAt) progress.hold(1)
      moving.clear()
      if (places.moved(place)) {
        // Somewhere else, with no way there: it comes up there.
        progress.hold(0)
        if (begin()) go('open', spec().open)
        return
      }
      if (places.running) {
        mark(surfaceNow())
        placing()
      } else if (scene) paint()
    },
    stands: (place: string) => places.stands(place),
    get standsIn() {
      return places.at
    },
    /** In the place of one that has just gone with its page. */
    takesOver(place: string): boolean {
      const { passes } = options()
      if (!passes || !places.adopt(passes)) return false
      rest()
      this.place(place)
      return true
    },
    /** Laid out at its other level, or at the same one of another height: on from the height it has. */
    level() {
      const { levels, open } = options()
      if (!levels) return
      const span = levels.high - levels.low
      const to = levels.at === 'high' ? 1 : 0
      if (!open || levelGoal === null) {
        // Nobody has seen it at another.
        levelGoal = to
        level.hold(to)
      } else if (!drag) {
        if (span > 0 && levelSpan > 0 && span !== levelSpan) level.hold((level.value * levelSpan) / span)
        if (!level.running || levelGoal !== to) toLevel(to, level.speed)
      }
      levelSpan = span
    },
    /** Open: from its origin, or, `at rest`, simply there. Turned round if it was on its way out. */
    enter(animated: boolean) {
      drag = null
      dims = dimsOf(options().backdrop)
      clearTimeout(waiting)
      setClosing(false)
      if (spec().byKey === 'instant' && lastInputWasKey()) {
        reset()
        return
      }
      dropCopy()
      const under = scene !== null
      if (!under && (!animated || !options().entrance)) {
        // There already, or coming in by its own CSS: that is not touched.
        rest()
        if (surfaceNow()?.getBoundingClientRect().height) recede(spec(), find(options().behind), 1, false)
        return
      }
      if (!begin()) {
        if (under) reset()
        return
      }
      if (under) {
        go('open', spec().open)
        return
      }
      progress.hold(0)
      go('open', spec().open)
    },
    /** Asked to close: home first, `onClose` there. */
    requestClose() {
      if (!options().open || (goal === 'home' && progress.running)) return
      drag = null
      goHome(spec().close)
    },
    /** Closed by the parent, and kept on the page to see itself out. */
    leave() {
      if (goal === 'home' && progress.running) return
      // Home already: this is the parent acting on `onClose`.
      if (scene && progress.value === 0) {
        tell.gone()
        return
      }
      drag = null
      goHome(spec().close)
    },
    /** Its element, just before it is off the page: for a surface that leaves as a copy. */
    detach(element: HTMLElement) {
      const { passes } = options()
      if (passes && !scene && options().linger !== 'copy') places.hand(passes)
      if (options().linger === 'copy' && !copy) taken = copyOf(element)
    },
    /** Closed by the parent, and off the page with this commit: a copy of it sees itself out. */
    leaveAsCopy() {
      const element = find(options().surface)
      // Home already: this is the parent acting on `onClose`.
      const home = scene !== null && progress.value === 0
      const left = home || (spec().byKey === 'instant' && lastInputWasKey()) ? null : element ? copyOf(element) : taken
      taken = null
      drag = null
      if (!left) {
        reset()
        return
      }
      // A library takes its own off the page a moment after the parent has closed it, still before paint.
      queueMicrotask(() => {
        if (options().open) return
        if (!left.place()) {
          reset()
          return
        }
        copy = left
        sized.clear()
        goHome(spec().close)
        tellSettled(left.surface)
      })
    },
    reset,
    isClosing: () => closing,
    pointerDown(event: PointerEvent<HTMLElement>) {
      // A button in the header is pressed, not dragged.
      if (!spec().drag || drag || event.button > 0) return
      // One with levels may be dragged by a button too: its name, which opens and closes it.
      const { levels } = options()
      if ((event.target as HTMLElement).closest(levels ? 'a, textarea, input, select' : 'button, a, textarea, input, select')) return
      draggedLast = false
      const at = scene ? offset() : 0
      if (scene) progress.hold(progress.value)
      if (levels) level.hold(level.value)
      // With levels, up from the lower one is less than none.
      const from = levels ? at - level.value * (levels.high - levels.low) : at
      drag = {
        id: event.pointerId,
        from: event.clientY,
        pull: levels ? from : pullFor(from, give()),
        moved: 0,
        samples: [{ at: event.timeStamp, offset: from }],
        height: find(options().surface)?.getBoundingClientRect().height ?? 0,
        fromLow: level.value === 0,
      }
      // Held from the start, a press would no longer be a click on what it was on.
      if (!levels) event.currentTarget.setPointerCapture?.(event.pointerId)
      else holdOnceOutside(event.currentTarget, event.pointerId)
    },
    pointerMove(event: PointerEvent<HTMLElement>) {
      const rules = spec().drag
      const { levels } = options()
      if (!drag || drag.id !== event.pointerId || !rules) return
      const distance = event.clientY - drag.from
      if (distance === 0 && drag.moved === 0) return
      drag.moved = Math.max(drag.moved, Math.abs(distance))
      // On its way out, only a real drag catches it; a press lets it go on.
      if ((closing || levels) && drag.moved < slop()) return
      const pull = drag.pull + distance
      if (levels) {
        event.currentTarget.setPointerCapture?.(event.pointerId)
        const span = levels.high - levels.low
        const up = Math.min(span, Math.max(0, -pull))
        level.hold(span > 0 ? up / span : 0)
        paintHeight()
        if (!scene && pull <= 0) {
          drag.samples = trackSample(drag.samples, { at: event.timeStamp, offset: 0 - up }, rules.restMs)
          return
        }
      }
      const measured = begin()
      goal = 'open'
      setClosing(false)
      held = true
      const way = measured && (scene?.growth || rises()) ? travel() : Number.POSITIVE_INFINITY
      const down = offsetFor(levels ? Math.max(0, pull) : pull, way, give())
      const offsetNow = levels && pull < 0 ? Math.max(pull, levels.low - levels.high) : down
      drag.samples = trackSample(drag.samples, { at: event.timeStamp, offset: offsetNow }, rules.restMs)
      if (measured) {
        progress.hold(1 - down / Math.max(1, travel()))
        paint()
      } else {
        // Nothing to measure it against: carried as it is.
        dragged = down
        moving.set(find(options().surface), 'transform', `translateY(${down}px)`)
      }
    },
    pointerUp: (event: PointerEvent<HTMLElement>) => release(event, false),
    pointerCancel: (event: PointerEvent<HTMLElement>) => release(event, true),
    /** The click a browser sends after a drag is none. */
    click(event: SyntheticEvent) {
      if (!draggedLast) return
      draggedLast = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
}
