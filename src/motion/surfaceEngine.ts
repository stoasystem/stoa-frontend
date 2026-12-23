import { flushSync } from 'react-dom'
import type { PointerEvent, RefObject } from 'react'
import { dismisses, DRAG_SLOP, offsetFor, pullFor, releaseSpeed, trackSample, type DragSample } from './drag'
import { createProgress } from './progress'
import { MOTION_ROLES, type MotionRole, type MotionRoleSpec, type Spring } from './roles'
import { clamp, DRIFT, growthAt, growthFrom, partsAt, presence, type Growth } from './shape'

/** An element, by ref or looked up when it is needed. */
export type MotionTarget = RefObject<HTMLElement | null> | (() => HTMLElement | null)

/** Why it closes: it is home, or its component went while it was on the way. */
export type CloseReason = 'arrived' | 'unmounted'

export type EngineOptions = {
  role: MotionRole
  open: boolean
  surface: MotionTarget
  origin?: MotionTarget
  anchor?: string
  lead?: 'corner'
  backdrop?: MotionTarget | readonly MotionTarget[]
  behind?: MotionTarget
  entrance: boolean
  detent?: { fraction: number; onReach: () => void }
  reducedMotion: boolean
  onClose: (reason: CloseReason) => void
}

const find = (target: MotionTarget | undefined) => (!target ? null : typeof target === 'function' ? target() : target.current)

/** `--motion-reduced`: the linear crossfade that stands in for all of it. */
function reducedMs() {
  const said = getComputedStyle(document.documentElement).getPropertyValue('--motion-reduced').trim()
  const value = Number.parseFloat(said)
  // The build writes `200ms` as `.2s`.
  return Number.isFinite(value) ? value * (/[\d.]s$/.test(said) ? 1000 : 1) : 200
}

/** Inline styles painted over the component's own, and put back as they were. */
function createPaint() {
  const kept = new Map<HTMLElement, Map<string, string>>()
  return {
    set(element: HTMLElement | null | undefined, name: string, value: string) {
      if (!element) return
      const before = kept.get(element) ?? new Map<string, string>()
      kept.set(element, before)
      if (!before.has(name)) before.set(name, element.style.getPropertyValue(name))
      element.style.setProperty(name, value)
    },
    clear() {
      for (const [element, before] of kept) for (const [name, value] of before) element.style.setProperty(name, value)
      kept.clear()
    },
  }
}

/** The surface as measured when it sets out. */
type Scene = {
  root: HTMLElement
  width: number
  height: number
  growth: Growth | null
  /** The surface's own transform, which the motion's goes in front of. */
  base: string
  ground: string
  hairline: string
  anchor: HTMLElement | null
  anchorBy: { x: number; y: number }
  /** Parts of the origin's twin: how far from their own places they start, or null for those the origin has not. */
  twins: { element: HTMLElement; by: number | null }[]
  edges: HTMLElement[]
  ends: HTMLElement[]
  starts: HTMLElement[]
  lid: number
}

/** How long a parent asked to close may take before the surface comes back. */
const PARENT_MS = 600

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
  let hairline: Animation | null = null
  /** Watches the surface's size while it moves. */
  let size: ResizeObserver | null = null
  let goal: Goal = 'open'
  let closing = false
  /** With no origin: px it was dragged down before it set out, and whether it follows a finger rather than fades. */
  let dragged = 0
  let held = false
  /** Waiting for the parent to act on `onClose`. */
  let waiting: ReturnType<typeof setTimeout> | undefined
  let drag: { id: number; from: number; pull: number; moved: number; samples: DragSample[]; height: number } | null = null

  const spec = (): MotionRoleSpec => MOTION_ROLES[options().role]
  const travel = () => (scene?.growth && !options().reducedMotion ? scene.growth.inset.top : (scene?.height ?? 0))
  const give = () => (options().detent ? 0 : (spec().drag?.give ?? 0))

  function measure(): Scene | null {
    const { surface, origin, anchor: match, behind } = options()
    const root = find(surface)
    if (!root) return null
    // As laid out, not as painted.
    receded.clear()
    const box = root.getBoundingClientRect()
    if (!(box.width > 0) || !(box.height > 0)) return null
    const from = find(origin)
    const home = from?.isConnected ? from.getBoundingClientRect() : null
    const look = getComputedStyle(root)
    const growth = growthFrom({
      surface: box,
      origin: home,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      grows: spec().grows,
      radius: Number.parseFloat(look.borderTopLeftRadius) || 0,
      originRadius: from ? Number.parseFloat(getComputedStyle(from).borderTopLeftRadius) || 0 : 0,
      corner: options().lead === 'corner',
    })
    const parts = (name: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-motion-part="${name}"]`))
    const matched = match ? root.querySelector<HTMLElement>(match) : null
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
      return { element, by: other.getBoundingClientRect().left - element.getBoundingClientRect().left - anchorBy.x - growth.carry.x }
    })
    recede(spec(), find(behind))
    return {
      root,
      width: box.width,
      height: box.height,
      growth,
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
      const now = find(options().surface)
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
    root.setAttribute('data-motion-moving', options().lead ?? spec().grows)
    if (scene.growth && !options().lead) hairline = carryHairline(root, scene.growth.inset.top)
    return true
  }

  /** Its size changed under way (a keyboard, a rotation): the same progress, of the new way. */
  function remeasure() {
    const root = scene?.root
    if (!scene || !root) return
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
    if (next.growth && !options().lead) hairline = carryHairline(root, next.growth.inset.top)
    paint()
  }

  /** Px below open. */
  function offset() {
    if (!held && options().reducedMotion) return dragged
    if (!held && !scene?.growth) return dragged + (1 - progress.value) * DRIFT
    return (1 - progress.value) * travel()
  }

  function recede(role: MotionRoleSpec, page: HTMLElement | null, openness = clamp(progress.value), moves = true) {
    if (role.recede === 0 || options().reducedMotion) return
    receded.set(page, 'transform-origin', '50% 0')
    receded.set(page, 'transform', `scale(${1 - role.recede * openness})`)
    receded.set(page, 'will-change', moves ? 'transform' : '')
  }

  function paint() {
    if (!scene) return
    const { root, growth, base } = scene
    const { reducedMotion, anchor, backdrop, behind } = options()
    const role = spec()
    const p = progress.value
    const down = offset()
    const move = (element: HTMLElement | null, x: number, y: number, after = '') => {
      moving.set(element, 'will-change', 'transform')
      moving.set(element, 'transform', `translate(${x}px, ${y}px) ${after}`)
    }
    let openness = clamp(p)
    if (reducedMotion || !growth) {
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
      moving.set(root, 'opacity', String(presence(p, { anchored, homeward: closing })))
      if (growth.carry.x !== 0 || growth.carry.y !== 0) {
        moving.set(root, 'transform', `translate(${at.carry.x}px, ${at.carry.y}px) ${base}`)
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
    for (const target of !backdrop ? [] : Array.isArray(backdrop) ? (backdrop as readonly MotionTarget[]) : [backdrop as MotionTarget]) {
      const dim = find(target)
      for (const animation of dim?.getAnimations?.() ?? []) animation.cancel()
      moving.set(dim, 'opacity', String(openness))
    }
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
    if (!was) return
    recede(spec(), find(options().behind), 1, false)
    // Where it is now, before its transitions are given back.
    void was.root.offsetHeight
    was.root.removeAttribute('data-motion-moving')
    // What placed itself by a part that was moving looks again.
    for (const part of [...was.ends, ...was.starts]) part.dispatchEvent(new Event('scroll'))
  }

  /** Nothing left anywhere: the surface is closed, or another. */
  function reset() {
    clearTimeout(waiting)
    progress.hold(1)
    scene?.root.removeAttribute('data-motion-moving')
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
    scene = null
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
      flushSync(() => options().detent?.onReach())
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
    if (scene && held && (!scene.growth || options().reducedMotion)) {
      // Dragged with nowhere to go home to: it fades from there.
      dragged = offset()
      held = false
      progress.hold(1)
      speed = 0
    }
    go('home', by, speed)
  }

  function release(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const rules = spec().drag
    if (!drag || drag.id !== event.pointerId || !rules) return
    const { samples, moved, height } = drag
    drag = null
    if (cancelled || moved < DRAG_SLOP) {
      // A press, not a drag: on to where it was going.
      if (goal !== 'open' || progress.value !== 1) go(goal, spec().settle, 0)
      return
    }
    const down = scene ? offset() : dragged
    const speed = releaseSpeed(samples, event.timeStamp, rules.restMs)
    const way = Math.max(1, travel())
    if (!dismisses({ offset: down, speed, moved, height }, rules)) {
      // With the finger's speed, but not past open.
      go('open', spec().settle, Math.min(-speed / way, Math.max(0, 1 - progress.value) * spec().settle.pace))
    } else if (options().detent) {
      go('detent', spec().settle, -speed / way)
    } else {
      goHome(spec().settle, -speed / way)
    }
  }

  return {
    /** Open: from its origin, or, `at rest`, simply there. Turned round if it was on its way out. */
    enter(animated: boolean) {
      drag = null
      clearTimeout(waiting)
      setClosing(false)
      const under = scene !== null
      if (!begin()) {
        if (under) reset()
        return
      }
      if (under) {
        go('open', spec().open)
        return
      }
      if (!animated || !options().entrance) {
        rest()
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
    reset,
    isClosing: () => closing,
    pointerDown(event: PointerEvent<HTMLElement>) {
      // A button in the header is pressed, not dragged.
      if (!spec().drag || drag || event.button > 0) return
      if ((event.target as HTMLElement).closest('button, a, textarea, input, select')) return
      const at = scene ? offset() : 0
      if (scene) progress.hold(progress.value)
      drag = {
        id: event.pointerId,
        from: event.clientY,
        pull: pullFor(at, give()),
        moved: 0,
        samples: [{ at: event.timeStamp, offset: at }],
        height: find(options().surface)?.getBoundingClientRect().height ?? 0,
      }
      event.currentTarget.setPointerCapture?.(event.pointerId)
    },
    pointerMove(event: PointerEvent<HTMLElement>) {
      const rules = spec().drag
      if (!drag || drag.id !== event.pointerId || !rules) return
      const distance = event.clientY - drag.from
      if (distance === 0 && drag.moved === 0) return
      drag.moved = Math.max(drag.moved, Math.abs(distance))
      // On its way out, only a real drag catches it; a press lets it go on.
      if (closing && drag.moved < DRAG_SLOP) return
      const measured = begin()
      goal = 'open'
      setClosing(false)
      held = true
      const down = offsetFor(drag.pull + distance, measured && scene?.growth ? travel() : Number.POSITIVE_INFINITY, give())
      drag.samples = trackSample(drag.samples, { at: event.timeStamp, offset: down }, rules.restMs)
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
  }
}
