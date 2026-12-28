import type { Copy } from './copy'
import { createPaint, reducedMs } from './paint'
import { createProgress } from './progress'
import { UNFOLD_ROLES, type UnfoldRole, type UnfoldRoleSpec } from './roles'
import { clamp, growthAt, growthFrom, presence, smoothstep } from './shape'

/** Room for a focus ring and a hard shadow beside what is uncovered, and under it once it is all but there (px). */
const RIM = 40
const FOOT = 6

/** Told on each step of the way: how much of what was left of it this step took (1: it is there), and the room itself. */
type Step = (share: number, room: HTMLElement) => void
const opening = new Map<HTMLElement, Set<Step>>()

/**
 * For whoever scrolls something new into view: while a `MotionUnfold` at
 * `element` (it, round it or in it) is on its way open, the place it will take
 * is not there yet, so scroll the given share of what is missing with each
 * step. False if nothing is opening there: then where it is, is where it stays.
 * The student scrolling by hand ends it.
 */
export function asItOpens(element: Element, step: Step): boolean {
  for (const [room, steps] of opening) {
    if (!room.contains(element) && !element.contains(room)) continue
    steps.add(step)
    return true
  }
  return false
}

function letGo() {
  for (const steps of opening.values()) steps.clear()
}
function follow(room: HTMLElement) {
  if (opening.size === 0) for (const by of ['wheel', 'touchmove'] as const) window.addEventListener(by, letGo, { passive: true })
  opening.set(room, new Set())
}
function unfollow(room: HTMLElement) {
  if (!opening.delete(room) || opening.size > 0) return
  for (const by of ['wheel', 'touchmove'] as const) window.removeEventListener(by, letGo)
}

export type UnfoldOptions = { role: UnfoldRole; gone: boolean; origin?: (room: HTMLElement) => Element | null; reducedMotion: boolean }

const radiusOf = (element: Element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0

/** One room's motion, outside React (`MotionUnfold`). `content` is what is in it; a copy of that sees itself out. */
export function createUnfold(parts: () => { room: HTMLElement | null; content: HTMLElement | null }, options: () => UnfoldOptions) {
  const painted = createPaint()
  const progress = createProgress({ onFrame: () => paint(), onArrive: () => rest() })
  let open = false
  let copy: Copy | null = null
  /** What it comes out of, and goes back into though it may be asked for no more. */
  let from: { element: Element; radius: number } | null = null
  let gap = 0
  let fading = false
  /** As far as it had come at the last step. */
  let reached = 0

  const spec = (): UnfoldRoleSpec => UNFOLD_ROLES[options().role]
  const heightOf = (element: HTMLElement | null) => element?.getBoundingClientRect().height ?? 0

  /** Shut, it takes no room at all, its parent's gap neither; what is in it can still be read out. */
  function lift(room: HTMLElement) {
    if (!options().gone) return
    if (open) room.style.removeProperty('position')
    else room.style.position = 'absolute'
  }

  function tell(room: HTMLElement) {
    const { value } = progress
    const share = value >= 1 ? 1 : clamp((value - reached) / (1 - reached))
    reached = value
    for (const step of opening.get(room) ?? []) step(share, room)
  }

  /** At its end, whichever: nothing of the motion's is left. */
  function rest() {
    const { room } = parts()
    copy?.remove()
    copy = null
    painted.clear()
    fading = false
    if (!room) return
    lift(room)
    if (open) tell(room)
    unfollow(room)
  }

  function paint() {
    const { room, content } = parts()
    const face = copy?.surface ?? content
    if (!room || !face) return
    const { value } = progress
    if (fading) {
      painted.set(face, 'opacity', String(value))
      return
    }
    // All that is read comes first: the page is laid out once a frame.
    const height = heightOf(face)
    const box = room.getBoundingClientRect()
    const origin = from?.element.isConnected ? from.element.getBoundingClientRect() : null
    const { radius, fade } = spec()
    const growth = growthFrom({
      surface: { left: box.left, top: box.top, width: box.width, height },
      origin,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      grows: 'rect',
      radius,
      originRadius: from?.radius ?? 0,
    })
    painted.set(room, 'height', `${value * height}px`)
    if (options().gone) painted.set(room, 'margin-top', `${-(1 - value) * gap}px`)
    if (growth) {
      const { clipPath, carry } = growthAt(growth, value)
      painted.set(face, 'clip-path', clipPath)
      painted.set(face, 'transform', `translate(${carry.x}px, ${carry.y}px)`)
      painted.set(face, 'opacity', String(presence(value, { anchored: false, homeward: !open })))
    } else {
      painted.set(face, 'clip-path', `inset(-${RIM}px -${RIM}px ${(1 - value) * height - FOOT * smoothstep(0.9, 1, value)}px)`)
      painted.set(face, 'transform', 'none')
      painted.set(face, 'opacity', fade ? String(smoothstep(0.15, 0.9, value)) : '1')
    }
    if (open) tell(room)
  }

  function begin(room: HTMLElement) {
    // What is not uncovered yet, and the copy, take no part in how far the page scrolls.
    painted.set(room, 'contain', 'layout')
    painted.set(room, 'position', 'relative')
    // On its way out of something it passes under what lies between, never over it.
    if (from && room.parentElement) {
      painted.set(room.parentElement, 'isolation', 'isolate')
      painted.set(room, 'z-index', '-1')
    }
    gap = options().gone && room.parentElement ? Number.parseFloat(getComputedStyle(room.parentElement).rowGap) || 0 : 0
  }

  return {
    get open() {
      return open
    },
    /** As it is on arrival. */
    start(now: boolean) {
      open = now
      progress.hold(now ? 1 : 0)
      const { room } = parts()
      if (room) lift(room)
    },
    /** `left`: the copy taken of what was in it, when it shuts. */
    change(now: boolean, left: Copy | null) {
      const { room, content } = parts()
      const { origin, reducedMotion } = options()
      const { value, speed } = progress
      const drawn = value * heightOf(copy?.surface ?? content)
      open = now
      copy?.remove()
      copy = null
      painted.clear()
      if (!room) return
      if (now) {
        room.style.removeProperty('position')
        const height = heightOf(content)
        if (!(height > 0)) {
          progress.hold(1)
          rest()
          return
        }
        if (reducedMotion) {
          fading = true
          progress.hold(0)
          paint()
          progress.to(1, { linear: reducedMs() })
          return
        }
        const source = origin?.(room) ?? null
        from = source && { element: source, radius: radiusOf(source) }
        // Shut only half way: from as high as it still is.
        const at = clamp(drawn / height)
        progress.hold(at)
        reached = at
        begin(room)
        follow(room)
        paint()
        progress.to(1, spec().open, speed)
        return
      }
      unfollow(room)
      if (!left || reducedMotion || fading || !left.place(room, content ?? undefined)) {
        progress.hold(0)
        rest()
        return
      }
      copy = left
      Object.assign(copy.surface.style, { position: 'absolute', inset: '0 0 auto', width: 'auto', height: 'auto' })
      progress.hold(value)
      begin(room)
      paint()
      progress.to(0, spec().close, speed)
    },
    /** There at once. */
    settle() {
      if (!progress.running) return
      progress.hold(open ? 1 : 0)
      rest()
    },
    drop() {
      progress.halt()
      const { room } = parts()
      if (room) unfollow(room)
      copy?.remove()
      copy = null
      painted.clear()
    },
  }
}
