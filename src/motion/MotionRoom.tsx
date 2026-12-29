import { createContext, use, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { takeCopy, type Copy } from './copy'
import { LONGEST_FRAME, stepTowards } from './progress'
import { PLACE_ROLES } from './roles'
import { carriedTo, carry } from './settledBox'
import { clamp, smoothstep } from './shape'

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.25
const SLOW = 0.004

/** As wide as an edge is at the most (px) that fades out where there is nothing beyond it. */
const SOFT = 240

type Point = { x: number; y: number }

/**
 * What the eye is on in a room that draws itself (a canvas): said by what is
 * in it, with `useRoomMark`. In px of `over`, as last drawn.
 */
export type RoomMark = {
  over: () => HTMLElement | null
  /** Everything it may come to be on, by name. */
  all: () => ReadonlyMap<string, Point>
  /** What it is on now. */
  chosen: () => string | null
  at: (name: string) => Point | null
  /** Told after each drawing, before it is seen. */
  watch: (drawn: () => void) => () => void
}

const Marks = createContext<Set<RoomMark> | null>(null)

/** In a `MotionRoom`: its picture and itself go so that this one thing is seen once, whatever the drawing's own camera does. */
export function useRoomMark(mark: RoomMark) {
  const marks = use(Marks)
  useEffect(() => {
    marks?.add(mark)
    return () => void marks?.delete(mark)
  }, [marks, mark])
}

type Taken = { copy: Copy; middle: number; view: string; /** Where the left edge of each part was seen, by its selector. */ parts: Map<string, number>; /** Where each thing the eye may be on was seen. */ points: Map<string, Point> }

const NONE: readonly string[] = []
const viewNow = () => `${window.innerWidth} ${window.innerHeight}`
const middleOf = (box: DOMRect) => box.left + box.width / 2
/** Turned round, what comes and what goes change parts, and nothing jumps. */
const seen = (share: number) => smoothstep(0, 1, clamp(share))

/**
 * What makes room for a surface beside it, and has it back: with another `id`
 * it is laid out in its new width at once, and only once, however heavy it is.
 * What is seen of it goes from where its middle was to where that is now, in
 * step with the surface, over a picture of how it was, canvases and all, that
 * goes the same way. It has to have a box and a ground of its own.
 *
 * `parts`: what in it keeps to an edge instead of the middle (where one is, a
 * card on the right). Those that were there before go from their place to their
 * place, and are seen once, not twice. A drawing in it may name the one thing
 * they are to meet on instead of the middle (`useRoomMark`).
 */
export function MotionRoom({ id, back = false, parts = NONE, ref, children, ...rest }: { id: string; /** The surface goes home, not elsewhere. */ back?: boolean; /** Selectors, each of one thing. */ parts?: readonly string[]; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, 'id'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => element.current!, [])
  const was = useRef(id)
  const taken = useRef<Taken | null>(null)
  const [marks] = useState(() => new Set<RoomMark>())
  const [glide] = useState(() => createRoom(() => element.current, () => marks.values().next().value ?? null))
  useLayoutEffect(() => {
    if (was.current === id) return
    was.current = id
    const before = taken.current
    taken.current = null
    if (before) glide.from(before, PLACE_ROLES.window[back ? 'back' : 'travel'].pace)
  }, [id, back, glide])
  useLayoutEffect(() => () => glide.arrive(), [glide])
  return (
    <>
      <BeforeChange
        take={() => {
          const own = element.current
          if (was.current === id || !own) return
          taken.current = null
          const points = glide.points()
          const carried = glide.lift()
          const box = own.getBoundingClientRect()
          const places = new Map(parts.flatMap((part) => {
            const element = own.querySelector(part)
            const at = element?.getBoundingClientRect()
            return element && at && at.width > 0 ? [[part, at.left + carried(element)] as const] : []
          }))
          const copy = reducedMotion || document.hidden || !(box.width > 0) ? null : takeCopy(own, [], { pictures: true })
          if (copy) taken.current = { copy, middle: middleOf(box) + carried(own), view: viewNow(), parts: places, points }
          else glide.arrive()
        }}
      />
      <div {...rest} ref={element}>
        <Marks value={marks}>{children}</Marks>
      </div>
    </>
  )
}

/** On whole pixels of the screen, as at rest: a drawing stays sharp, and is not drawn in between two. */
const whole = (px: number) => {
  const dense = window.devicePixelRatio || 1
  return Math.round(px * dense) / dense
}

/** Later than this on the way (its share) the two are not brought together any more: it would be seen. */
const EARLY = 0.2

function createRoom(element: () => HTMLElement | null, mark: () => RoomMark | null) {
  let copy: Copy | null = null
  let x = 0
  let speed = 0
  /** What the picture is further off than the thing itself. */
  let apart = 0
  let share = 1
  let shareSpeed = 0
  let pace = 0
  let frame = 0
  let last: number | null = null
  /** How far it had to go. */
  let way = 0
  /** Up and down the same, for the drawing alone: it has nothing beside it to keep to. */
  let y = 0
  let rise = 0
  /** Where they meet: seen there before; `at`: where that is drawn now, in the room as laid out. */
  let points = new Map<string, Point>()
  let meet: { name: string; was: Point; at: Point } | null = null
  let unwatch: (() => void) | null = null

  /** Where the mark's things are drawn, in px of the screen, as they are laid out. */
  function pointOf(name: string): Point | null {
    const [now, over] = [mark(), mark()?.over()]
    const at = now?.at(name)
    const own = element()
    if (!at || !over || !own) return null
    const [box, room] = [over.getBoundingClientRect(), own.getBoundingClientRect()]
    return { x: base + box.left - room.left + at.x, y: box.top + at.y }
  }
  /** Its left edge as laid out. */
  let base = 0

  /** Drawn anew: the picture goes where the thing the eye is on is now. */
  function drawn() {
    if (!copy) return
    const name = mark()?.chosen()
    if (!meet && name && share < EARLY) {
      const was = points.get(name)
      const at = was && pointOf(name)
      if (was && at) {
        // Seen where the picture has it, and on from there.
        const seenAt = was.x + pictured
        for (const part of parts) part.by = way === 0 ? 0 : (part.by * x) / way + x - (seenAt - at.x)
        x = seenAt - at.x
        way = x
        y = was.y - at.y
        meet = { name, was, at }
      }
    }
    if (meet) meet.at = pointOf(meet.name) ?? meet.at
    paint()
  }
  /** How far the picture is from where it was taken. */
  let pictured = 0
  /** `by`: from where it was carried to at the start to its place; `off`: what its picture is further off than itself. */
  let parts: { element: HTMLElement; picture: HTMLElement | null; by: number; off: number }[] = []

  /** An edge that has left its place fades out instead of being cut off: how wide it does, left and right. */
  function soften(elements: Iterable<HTMLElement>, left: number, right: number) {
    const [from, to] = [left, right].map((moved) => Math.min(SOFT, Math.max(0, moved) * 2))
    for (const { style } of elements) {
      if (from < 1 && to < 1) style.removeProperty('mask-image')
      else style.setProperty('mask-image', `linear-gradient(to right, transparent, #000 ${from}px, #000 calc(100% - ${to}px), transparent)`)
    }
  }

  function clean(own: HTMLElement | null) {
    carry(own, 0, 0)
    own?.style.removeProperty('opacity')
    if (own) {
      const drawings = own.querySelectorAll('canvas')
      soften([own, ...drawings], 0, 0)
      for (const { style } of drawings) style.removeProperty('translate')
    }
    for (const { element } of parts) {
      element.style.removeProperty('translate')
      carriedTo(element, 0, 0)
    }
    parts = []
  }

  function arrive() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    x = speed = shareSpeed = 0
    share = 1
    way = y = rise = pictured = 0
    meet = null
    points = new Map()
    unwatch?.()
    unwatch = null
    copy?.remove()
    copy = null
    clean(element())
    window.removeEventListener('resize', arrive)
    document.removeEventListener('visibilitychange', onVisibility)
  }
  function onVisibility() {
    if (document.hidden) arrive()
  }
  function paint() {
    const own = element()
    if (!own) return
    const at = whole(x)
    carry(own, at, 0)
    own.style.setProperty('opacity', String(seen(share)))
    // On the left its ground lies over the picture; on the right there is nothing under it but the page's.
    soften([own], x, 0)
    const drawings = own.querySelectorAll('canvas')
    soften(drawings, 0, -x)
    for (const { style } of drawings) if (meet) style.setProperty('translate', `0 ${whole(y)}px`)
    pictured = whole(meet ? meet.at.x + at - meet.was.x : at + apart)
    if (copy) {
      copy.surface.style.setProperty('transform', `translateX(${pictured}px)`)
      const moved = Math.abs(pictured)
      const pictures = copy.surface.querySelectorAll('canvas')
      soften(pictures, moved, moved)
      if (meet) for (const { style } of pictures) style.setProperty('translate', `0 ${whole(meet.at.y + whole(y) - meet.was.y)}px`)
    }
    const left = way === 0 ? 0 : x / way
    for (const { element, picture, by, off } of parts) {
      const extra = whole(by * left)
      element.style.setProperty('translate', `${extra}px`)
      carriedTo(element, extra, 0)
      // The picture may have gone another way than what it is of.
      picture?.style.setProperty('translate', `${whole(extra - off + at + apart - pictured)}px`)
    }
  }
  function tick(now: number) {
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    ;({ value: x, velocity: speed } = stepTowards(x, speed, 0, pace, dt))
    ;({ value: y, velocity: rise } = stepTowards(y, rise, 0, pace, dt))
    ;({ value: share, velocity: shareSpeed } = stepTowards(share, shareSpeed, 1, pace, dt))
    if (Math.abs(x) < NEAR && Math.abs(speed) < SLOW && share > 0.99) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    paint()
  }

  return {
    arrive,
    /** Where each thing the eye may be on is seen now. */
    points(): Map<string, Point> {
      const now = mark()
      const over = now?.over()?.getBoundingClientRect()
      return new Map(now && over ? Array.from(now.all(), ([name, at]) => [name, { x: over.left + at.x, y: over.top + at.y + y }]) : [])
    },
    /** Off it for a moment, to be copied as it is laid out. Tells how far what is in it was from there. */
    lift() {
      const left = way === 0 ? 0 : x / way
      const [by, was] = [new Map<Element, number>(parts.map((part) => [part.element, part.by * left])), x]
      clean(element())
      return (part: Element) => was + (by.get(part) ?? 0)
    },
    from({ copy: picture, middle, view, parts: places, points: seenAt }: Taken, by: number) {
      const own = element()
      const [cameTo, came, much, muchSpeed] = [copy !== null, speed, share, shareSpeed]
      if (frame) cancelAnimationFrame(frame)
      copy?.remove()
      copy = null
      meet = null
      points = seenAt
      if (!own?.parentElement || view !== viewNow() || !picture.place(own.parentElement, undefined, own)) {
        arrive()
        return
      }
      copy = picture
      copy.surface.style.willChange = 'transform'
      const now = own.getBoundingClientRect()
      const old = copy.surface.getBoundingClientRect()
      base = now.left
      x = middle - middleOf(now)
      y = 0
      apart = middleOf(now) - middleOf(old)
      way = x
      parts = [...places].flatMap(([part, was]) => {
        const element = own.querySelector<HTMLElement>(part)
        const is = element?.getBoundingClientRect()
        if (!element || !is || !(is.width > 0)) return []
        const image = picture.surface.querySelector<HTMLElement>(part)
        // Its picture, moved along with the rest, is this far from the thing itself.
        const off = image ? image.getBoundingClientRect().left + apart - is.left : 0
        // It may go beyond what it was in.
        for (let around = image?.parentElement; around && around !== picture.surface.parentElement; around = around.parentElement) around.style.overflow = 'visible'
        return [{ element, picture: image, by: was - is.left - x, off }]
      })
      speed = cameTo ? came : 0
      share = cameTo ? 1 - much : 0
      shareSpeed = cameTo ? -muchSpeed : 0
      pace = by
      last = null
      unwatch ??= mark()?.watch(drawn) ?? null
      window.addEventListener('resize', arrive)
      document.addEventListener('visibilitychange', onVisibility)
      frame = requestAnimationFrame(tick)
      paint()
    },
  }
}
