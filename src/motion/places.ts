import { takeCopy, type Copy } from './copy'
import { createPaint } from './paint'
import { LONGEST_FRAME, stepTowards } from './progress'
import { PLACE_ROLES } from './roles'
import { carriedTo } from './settledBox'
import { smoothstep } from './shape'

/**
 * One surface that is laid out in one of several places (over the page, over
 * the whole window, beside it) and goes from one to the next. Its parent lays
 * it out in the new place at once; what is on springs is the box that is seen,
 * edge by edge, so a move turned round or sent elsewhere goes on from where it
 * is, at the speed it has.
 *
 * What is in it is laid out for the new place once and stands still on the
 * screen while the box goes over it. Marked parts go from where they were:
 *
 * - `data-motion-live`: a row of a few things (a header, a field with its buttons). Laid out
 *   anew each frame, as wide as it is by then.
 * - `data-motion-fade`: words that break their lines elsewhere in the new
 *   width. A copy of the old goes as the new comes, both on the one way.
 *
 * Without a `data-motion-inner` child only its height is on springs, its lower
 * edge staying put: a sheet from the bottom of a phone.
 */

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.25
const SLOW = 0.004

type Axis = { value: number; velocity: number; goal: number }
const axis = (value = 0, velocity = 0, goal = value): Axis => ({ value, velocity, goal })

const EDGES = ['left', 'top', 'right', 'bottom'] as const
type Edges = Record<(typeof EDGES)[number], Axis>
const CORNERS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'] as const
const LIVE = ['left', 'top', 'width', 'padding-left', 'padding-right'] as const
type Live = Record<(typeof LIVE)[number], Axis>

/** Where the words of a part begin, and the end it is read from: `last` for one that stands at its end. */
type Reading = { x: number; first: number; last: number; atEnd: boolean }
type Words = { x: Axis; y: Axis; atEnd: boolean }

type Before = {
  root: HTMLElement
  id: string
  /** Where it was before this one, if it is on its way from there. */
  cameFrom: string | null
  view: string
  box: Edges
  corners: Axis[]
  line: { width: number; color: string }
  shadow: string
  layer: number
  live: Map<string, Live>
  words: Map<string, Words>
  copies: Map<string, { copy: Copy; reading: Reading; box: DOMRect }>
  share: Axis
  dim: Axis
  dims: Dim[]
  /** The copies are of what was still going, not of what had only begun to come. */
  kept: boolean
}

/** A dim that leaves with the place it belongs to; `under`: it lies right under the surface. */
type Dim = { copy: Copy; home: HTMLElement; under: boolean }

/** From a surface that goes to the one that takes its place in the same commit. */
const handed = new Map<string, Before>()

const px = (value: string) => Number.parseFloat(value) || 0
const viewNow = () => `${window.innerWidth} ${window.innerHeight}`
const named = (root: HTMLElement, attribute: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(`[${attribute}]`)).filter((element) => !element.closest('[data-motion-copy]'))
const layerOf = (look: CSSStyleDeclaration) => Number.parseInt(look.zIndex) || 0

function readingOf(element: HTMLElement): Reading {
  const box = element.getBoundingClientRect()
  const under = element.scrollHeight - element.clientHeight
  return {
    x: box.left + px(getComputedStyle(element).paddingLeft),
    first: box.top,
    last: box.bottom,
    atEnd: under > 1 ? under - element.scrollTop < 2 : element.dataset.motionPart === 'end',
  }
}

function liveOf(element: HTMLElement): Record<(typeof LIVE)[number], number> {
  const { left, top, width } = element.getBoundingClientRect()
  const look = getComputedStyle(element)
  return { left, top, width, 'padding-left': px(look.paddingLeft), 'padding-right': px(look.paddingRight) }
}

/** The new comes as the old goes, and little of both is seen at once: they are words over words. Turned round, the two change parts and nothing jumps. */
const seen = (share: number) => smoothstep(0.3, 0.9, share)

export function createPlaces(
  options: () => { surface: HTMLElement | null; dims: HTMLElement[]; reducedMotion: boolean },
  tell: { frame: () => void; arrived: () => void },
) {
  const painted = createPaint()
  let root: HTMLElement | null = null
  let inner: HTMLElement | null = null
  let at = ''
  let cameFrom: string | null = null
  /** As laid out now. */
  let laid = { left: 0, top: 0, right: 0, bottom: 0 }
  let size = { width: 0, height: 0 }
  let box: Edges | null = null
  let corners: Axis[] = []
  let line = { width: 0, color: '', comes: false }
  let shadow = ''
  let layer = 0
  let live: { name: string; element: HTMLElement; home: { left: number; top: number }; axes: Live }[] = []
  let words: { name: string; now: { element: HTMLElement; x: number; y: number } | null; old: { copy: Copy; x: number; y: number } | null; at: Words }[] = []
  let share = axis(1)
  let dim = axis(1)
  let dims: Dim[] = []
  let taken: Before | null = null
  let frame = 0
  let last: number | null = null

  const all = () => [...EDGES.map((edge) => box![edge]), ...corners, ...live.flatMap(({ axes }) => LIVE.map((name) => axes[name])), ...words.flatMap(({ at }) => [at.x, at.y])]

  function halt() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    window.removeEventListener('resize', arrive)
    document.removeEventListener('visibilitychange', onVisibility)
  }
  function onVisibility() {
    if (document.hidden) arrive()
  }

  /** Nothing of it left anywhere. */
  function clear() {
    halt()
    painted.clear()
    for (const { element } of live) carriedTo(element, 0, 0)
    for (const { now, old } of words) {
      if (now) carriedTo(now.element, 0, 0)
      old?.copy.remove()
    }
    for (const { copy } of dims) copy.remove()
    root?.removeAttribute('data-motion-placing')
    box = null
    cameFrom = null
    corners = []
    live = []
    words = []
    dims = []
    share = axis(1)
    dim = axis(1)
  }

  function arrive() {
    if (!box) return
    clear()
    tell.arrived()
  }

  function forget() {
    for (const { copy } of taken?.copies.values() ?? []) copy.remove()
    taken = null
  }

  function paint() {
    if (!root || !box) return
    const [left, top, right, bottom] = EDGES.map((edge) => Math.round(box![edge].value))
    CORNERS.forEach((name, index) => painted.set(root, name, `${Math.max(0, corners[index].value)}px`))
    if (!inner) {
      painted.set(root, 'height', `${bottom - top}px`)
      return
    }
    painted.set(root, 'position', 'fixed')
    painted.set(root, 'box-sizing', 'border-box')
    for (const side of ['margin-left', 'margin-right']) painted.set(root, side, '0px')
    for (const side of ['right', 'bottom']) painted.set(root, side, 'auto')
    painted.set(root, 'max-width', 'none')
    painted.set(root, 'overflow', 'clip')
    painted.set(root, 'left', `${left}px`)
    painted.set(root, 'top', `${top}px`)
    painted.set(root, 'width', `${right - left}px`)
    painted.set(root, 'height', `${bottom - top}px`)
    if (layer) painted.set(root, 'z-index', String(layer))
    if (shadow) painted.set(root, 'box-shadow', shadow)
    const { value } = share
    if (line.width > 0) {
      const color = `color-mix(in srgb, ${line.color} ${Math.round((line.comes ? value : 1 - value) * 100)}%, transparent)`
      if (line.comes) painted.set(root, 'border-color', color)
      else {
        painted.set(root, 'outline', `${line.width}px solid ${color}`)
        painted.set(root, 'outline-offset', `${-line.width}px`)
      }
    }
    painted.set(inner, 'width', `${size.width}px`)
    painted.set(inner, 'height', `${size.height}px`)
    painted.set(inner, 'will-change', 'transform')
    painted.set(inner, 'transform', `translate(${laid.left - left}px, ${laid.top - top}px)`)
    for (const { element, home, axes } of live) {
      const by = { x: axes.left.value - home.left, y: axes.top.value - home.top }
      painted.set(element, 'translate', `${by.x}px ${by.y}px`)
      for (const name of ['width', 'padding-left', 'padding-right'] as const) painted.set(element, name, `${axes[name].value}px`)
      carriedTo(element, by.x, by.y)
    }
    for (const { now, old, at } of words) {
      if (now) {
        const by = { x: at.x.value - now.x, y: at.y.value - now.y }
        painted.set(now.element, 'translate', `${by.x}px ${by.y}px`)
        painted.set(now.element, 'opacity', String(seen(value)))
        painted.set(now.element, 'will-change', 'translate, opacity')
        carriedTo(now.element, by.x, by.y)
      }
      if (old) {
        old.copy.surface.style.setProperty('translate', `${at.x.value - old.x}px ${at.y.value - old.y}px`)
        old.copy.surface.style.setProperty('opacity', String(seen(1 - value)))
      }
    }
  }

  function tick(now: number) {
    frame = 0
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    const { pace } = PLACE_ROLES.window.travel
    let there = true
    for (const each of all()) {
      Object.assign(each, stepTowards(each.value, each.velocity, each.goal, pace, dt))
      if (Math.abs(each.goal - each.value) > NEAR || Math.abs(each.velocity) > SLOW) there = false
    }
    for (const each of [share, dim]) {
      Object.assign(each, stepTowards(each.value, each.velocity, each.goal, pace, dt))
      if (Math.abs(each.goal - each.value) > 0.01) there = false
    }
    if (there) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    paint()
    tell.frame()
  }

  /** As it is seen now, just before it is laid out as `next`; nothing is left painted on it. `seenAt`: what is seen of it is another box. */
  function capture(next: string, seenAt?: { left: number; top: number; right: number; bottom: number } | null) {
    forget()
    const element = options().surface
    const own = element?.getBoundingClientRect()
    if (!element || !own || !(own.width > 0) || !(own.height > 0)) {
      clear()
      return
    }
    const look = getComputedStyle(element)
    const edge = seenAt ?? own
    const before: Before = {
      root: element,
      id: at,
      cameFrom,
      view: viewNow(),
      box: box && !seenAt ? box : { left: axis(edge.left), top: axis(edge.top), right: axis(edge.right), bottom: axis(edge.bottom) },
      corners: corners.length > 0 ? corners : CORNERS.map((name) => axis(px(look.getPropertyValue(name)))),
      line: { width: px(look.borderTopWidth), color: look.borderTopColor },
      shadow: look.boxShadow === 'none' ? '' : look.boxShadow,
      layer: layerOf(look),
      live: new Map(live.map(({ name, axes }) => [name, axes])),
      words: new Map(words.map(({ name, at }) => [name, at])),
      copies: new Map(),
      share,
      dim: box ? dim : axis(options().dims.length > 0 ? 1 : 0),
      dims: [],
      // More of the old is seen than of the new, and it goes on to a third: the old goes on going.
      kept: box !== null && share.value < 0.5 && next !== cameFrom,
    }
    if (line.width > 0 && !line.comes) before.line = line
    const still = !options().reducedMotion
    const readings = new Map<string, Reading>()
    if (still) {
      for (const part of named(element, 'data-motion-live')) {
        const name = part.dataset.motionLive!
        const is = liveOf(part)
        if (!before.live.has(name)) before.live.set(name, Object.fromEntries(LIVE.map((key) => [key, axis(is[key])])) as Live)
      }
      for (const part of named(element, 'data-motion-fade')) readings.set(part.dataset.motionFade!, readingOf(part))
    }
    if (before.kept) {
      for (const { name, old, at } of words) {
        if (!old) continue
        before.copies.set(name, { copy: old.copy, reading: { x: at.x.value, first: at.y.value, last: at.y.value, atEnd: at.atEnd }, box: old.copy.surface.getBoundingClientRect() })
        old.copy.surface.remove()
      }
      words = words.map((one) => ({ ...one, old: null }))
    }
    if (dims.length === 0) {
      for (const one of options().dims) {
        const copy = still && one.parentElement ? takeCopy(one, []) : null
        if (copy) before.dims.push({ copy, home: one.parentElement!, under: one.parentElement === element.parentElement })
      }
    } else before.dims = dims
    dims = []
    for (const { copy } of before.dims) copy.surface.remove()
    clear()
    if (still) {
      for (const part of named(element, 'data-motion-fade')) {
        const name = part.dataset.motionFade!
        if (before.copies.has(name)) continue
        const padding = getComputedStyle(part).padding
        const copy = takeCopy(part, [])
        if (!copy) continue
        copy.surface.style.padding = padding
        const reading = readings.get(name)!
        const box = part.getBoundingClientRect()
        before.copies.set(name, { copy, reading, box: new DOMRect(reading.x - px(getComputedStyle(part).paddingLeft), reading.first, box.width, box.height) })
      }
    }
    taken = before
  }

  function layDown(copy: Copy, where: DOMRect, over: DOMRect) {
    if (!inner || !copy.place(inner)) return
    Object.assign(copy.surface.style, {
      position: 'absolute', left: `${where.left - over.left}px`, top: `${where.top - over.top}px`, bottom: 'auto', zIndex: '-1', translate: 'none', willChange: 'translate, opacity',
    })
  }

  /** It is laid out as `id` now, before the paint: from where it was seen to there. True: under reduced motion it is simply there, and that is somewhere else. */
  function moved(id: string): boolean {
    const before = taken
    taken = null
    const same = id === at
    at = id
    const element = options().surface
    const own = element?.getBoundingClientRect()
    const drop = () => {
      for (const { copy } of before?.copies.values() ?? []) copy.remove()
      for (const { copy } of before?.dims ?? []) copy.remove()
      clear()
      tell.arrived()
    }
    if (!before || (same && before.root === element) || !element || !own || !(own.width > 0) || !(own.height > 0) || before.view !== viewNow() || document.hidden) {
      drop()
      return false
    }
    root = element
    inner = Array.from(element.children).find((child): child is HTMLElement => child instanceof HTMLElement && child.hasAttribute('data-motion-inner')) ?? null
    laid = { left: own.left, top: own.top, right: own.right, bottom: own.bottom }
    const look = getComputedStyle(element)
    const inside = laid.left >= before.box.left.value - 1 && laid.top >= before.box.top.value - 1 && laid.right <= before.box.right.value + 1 && laid.bottom <= before.box.bottom.value + 1
    const around = laid.left <= before.box.left.value + 1 && laid.top <= before.box.top.value + 1 && laid.right >= before.box.right.value - 1 && laid.bottom >= before.box.bottom.value - 1
    if (options().reducedMotion) {
      drop()
      return !inside && !around
    }
    const dimmed = options().dims.length > 0
    const to = (from: Axis, goal: number) => axis(from.value, from.velocity, goal)
    box = Object.fromEntries(EDGES.map((edge) => [edge, to(before.box[edge], laid[edge])])) as Edges
    corners = CORNERS.map((name, index) => to(before.corners[index], px(look.getPropertyValue(name))))
    dim = to(before.dim, dimmed ? 1 : 0)
    // Turned round, the two change parts.
    const { value, velocity } = before.share
    share = before.cameFrom === null ? axis(0, 0, 1) : before.kept ? axis(value, velocity, 1) : axis(1 - value, -velocity, 1)
    cameFrom = before.id
    if (all().every((each) => Math.abs(each.goal - each.value) < 0.5) && dim.value === dim.goal) {
      drop()
      return false
    }
    // A border that only one of them has comes or goes on the way.
    const border = { width: px(look.borderTopWidth), color: look.borderTopColor }
    if (border.width > 0 && before.line.width > 0) line = { width: 0, color: '', comes: false }
    else line = border.width > 0 ? { ...border, comes: true } : { ...before.line, comes: false }
    shadow = look.boxShadow === 'none' ? before.shadow : ''
    layer = Math.max(layerOf(look), before.layer)
    if (inner) {
      const over = inner.getBoundingClientRect()
      size = { width: over.width, height: over.height }
      live = named(element, 'data-motion-live').map((part) => {
        const name = part.dataset.motionLive!
        const is = liveOf(part)
        const was = before.live.get(name)
        return { name, element: part, home: { left: is.left, top: is.top }, axes: Object.fromEntries(LIVE.map((key) => [key, was ? to(was[key], is[key]) : axis(is[key])])) as Live }
      })
      const parts = new Map(named(element, 'data-motion-fade').map((part) => [part.dataset.motionFade!, { part, reading: readingOf(part) }]))
      words = [...new Set([...parts.keys(), ...before.copies.keys()])].map((name) => {
        const here = parts.get(name)
        const old = before.copies.get(name)
        const atEnd = old?.reading.atEnd ?? here!.reading.atEnd
        const y = (reading: Reading) => (atEnd ? reading.last : reading.first)
        const [from, goal] = [old?.reading ?? here!.reading, here?.reading ?? old!.reading]
        const was = before.words.get(name)
        if (old) layDown(old.copy, old.box, over)
        return {
          name,
          now: here ? { element: here.part, x: here.reading.x, y: y(here.reading) } : null,
          old: old ? { copy: old.copy, x: old.reading.x, y: y(old.reading) } : null,
          at: { x: axis(from.x, was?.x.velocity, goal.x), y: axis(y(from), was?.y.velocity, y(goal)), atEnd },
        }
      })
    }
    if (dimmed) for (const { copy } of before.dims) copy.remove()
    else {
      dims = before.dims.flatMap((one) => {
        const home = one.under ? element.parentElement! : one.home
        return home.isConnected && one.copy.place(home, (one.under && element.previousElementSibling) || undefined) ? [{ ...one, home }] : []
      })
    }
    painted.set(element, '--motion-ground', look.backgroundColor)
    element.setAttribute('data-motion-placing', '')
    window.addEventListener('resize', arrive)
    document.addEventListener('visibilitychange', onVisibility)
    frame = requestAnimationFrame(tick)
    paint()
    return false
  }

  return {
    capture,
    moved,
    /** It is laid out as `id`, and that is where it is. */
    stands(id: string) {
      at = id
    },
    get at() {
      return at
    },
    get running() {
      return box !== null
    },
    /** How dark the dims are of what they are when it is at rest there. */
    get dim() {
      return box ? Math.min(1, Math.max(0, dim.value)) : 1
    },
    /** Dims that left with the place it came from. */
    get leavingDims() {
      return dims.map(({ copy }) => copy.surface)
    },
    /** Off the page: whoever stands here next under the same name goes on from it. */
    hand(key: string) {
      capture('')
      if (!taken) return
      handed.set(key, taken)
      taken = null
      queueMicrotask(() => handed.delete(key))
    },
    adopt(key: string): boolean {
      taken = handed.get(key) ?? null
      handed.delete(key)
      return taken !== null
    },
    arrive,
    reset() {
      forget()
      clear()
    },
  }
}
