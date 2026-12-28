import { useImperativeHandle, useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref } from 'react'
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

type Taken = { copy: Copy; middle: number; view: string; /** Where the left edge of each part was seen, by its selector. */ parts: Map<string, number> }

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
 * place, and are seen once, not twice.
 */
export function MotionRoom({ id, back = false, parts = NONE, ref, children, ...rest }: { id: string; /** The surface goes home, not elsewhere. */ back?: boolean; /** Selectors, each of one thing. */ parts?: readonly string[]; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, 'id'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => element.current!, [])
  const was = useRef(id)
  const taken = useRef<Taken | null>(null)
  const [glide] = useState(() => createRoom(() => element.current))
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
          const carried = glide.lift()
          const box = own.getBoundingClientRect()
          const places = new Map(parts.flatMap((part) => {
            const element = own.querySelector(part)
            const at = element?.getBoundingClientRect()
            return element && at && at.width > 0 ? [[part, at.left + carried(element)] as const] : []
          }))
          const copy = reducedMotion || document.hidden || !(box.width > 0) ? null : takeCopy(own, [], { pictures: true })
          if (copy) taken.current = { copy, middle: middleOf(box) + carried(own), view: viewNow(), parts: places }
          else glide.arrive()
        }}
      />
      <div {...rest} ref={element}>
        {children}
      </div>
    </>
  )
}

function createRoom(element: () => HTMLElement | null) {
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
    if (own) soften([own, ...own.querySelectorAll('canvas')], 0, 0)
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
    way = 0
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
    carry(own, x, 0)
    own.style.setProperty('opacity', String(seen(share)))
    // On the left its ground lies over the picture; on the right there is nothing under it but the page's.
    soften([own], x, 0)
    soften(own.querySelectorAll('canvas'), 0, -x)
    if (copy) {
      copy.surface.style.setProperty('transform', `translateX(${x + apart}px)`)
      const moved = Math.abs(x + apart)
      soften(copy.surface.querySelectorAll('canvas'), moved, moved)
    }
    const left = way === 0 ? 0 : x / way
    for (const { element, picture, by, off } of parts) {
      const extra = by * left
      element.style.setProperty('translate', `${extra}px`)
      carriedTo(element, extra, 0)
      picture?.style.setProperty('translate', `${extra - off}px`)
    }
  }
  function tick(now: number) {
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    ;({ value: x, velocity: speed } = stepTowards(x, speed, 0, pace, dt))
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
    /** Off it for a moment, to be copied as it is laid out. Tells how far what is in it was from there. */
    lift() {
      const left = way === 0 ? 0 : x / way
      const [by, was] = [new Map<Element, number>(parts.map((part) => [part.element, part.by * left])), x]
      clean(element())
      return (part: Element) => was + (by.get(part) ?? 0)
    },
    from({ copy: picture, middle, view, parts: places }: Taken, by: number) {
      const own = element()
      const [cameTo, came, much, muchSpeed] = [copy !== null, speed, share, shareSpeed]
      if (frame) cancelAnimationFrame(frame)
      copy?.remove()
      copy = null
      if (!own?.parentElement || view !== viewNow() || !picture.place(own.parentElement, undefined, own)) {
        arrive()
        return
      }
      copy = picture
      copy.surface.style.willChange = 'transform'
      const now = own.getBoundingClientRect()
      const old = copy.surface.getBoundingClientRect()
      x = middle - middleOf(now)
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
      window.addEventListener('resize', arrive)
      document.addEventListener('visibilitychange', onVisibility)
      frame = requestAnimationFrame(tick)
      paint()
    },
  }
}
