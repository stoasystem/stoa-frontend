import { useLayoutEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { LONGEST_FRAME, stepTowards } from './progress'
import { MARK_ROLES, type MarkRole } from './roles'
import { whenCopied } from './settle'

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.25
const SLOW = 0.004

type Sides = [left: number, top: number, width: number, height: number]
const NONE: Sides = [0, 0, 0, 0]

function createMark(element: () => HTMLElement | null, role: MarkRole) {
  let place: Sides | null = null
  let off: Sides = [...NONE]
  let speed: Sides = [...NONE]
  let frame = 0
  let last: number | null = null

  function paint() {
    const mark = element()
    if (!mark) return
    mark.style.visibility = place ? '' : 'hidden'
    if (!place) return
    // Moved by its transform, laid out only as its size changes: this is every frame.
    const [x, y, width, height] = place.map((side, i) => side + off[i])
    Object.assign(mark.style, { transform: `translate(${x}px, ${y}px)`, width: `${width}px`, height: `${height}px` })
  }
  function arrive() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    off = [...NONE]
    speed = [...NONE]
    document.removeEventListener('visibilitychange', onVisibility)
    paint()
  }
  function onVisibility() {
    if (document.hidden) arrive()
  }
  function tick(now: number) {
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    off.forEach((value, i) => {
      const next = stepTowards(value, speed[i], 0, MARK_ROLES[role].pace, dt)
      off[i] = next.value
      speed[i] = next.velocity
    })
    if (off.every((value) => Math.abs(value) < NEAR) && speed.every((value) => Math.abs(value) < SLOW)) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    paint()
  }

  return {
    /** Where it belongs now. `go`: it goes there from where it is drawn, at the speed it has; else it is there, or on its way there as before. */
    to(next: Sides | null, go: boolean) {
      if (!next || !place || document.hidden || (!go && !frame)) {
        place = next
        arrive()
        return
      }
      const before = place
      off = off.map((value, i) => value + before[i] - next[i]) as Sides
      place = next
      paint()
      if (frame || off.every((value) => Math.abs(value) < 0.5)) return
      document.addEventListener('visibilitychange', onVisibility)
      frame = requestAnimationFrame(tick)
    },
    arrive,
  }
}

/**
 * The ground under what is chosen of several: chosen `at` another one, it goes
 * there from the last, as wide and as high as that, over rows too. `find` says
 * which element it lies under, in the positioned parent the two share; it
 * comes first in it, so that the words stand over it. Laid out elsewhere for
 * any other reason, and with reduced motion, it is simply there.
 */
export function MotionMark({ at, find, role = 'choice', className }: { at: string | null; find: (parent: HTMLElement) => HTMLElement | null; role?: MarkRole; className?: string }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLSpanElement>(null)
  const was = useRef(at)
  const latest = useRef(find)
  const [mark] = useState(() => createMark(() => element.current, role))
  const [place] = useState(() => (go: boolean) => {
    const parent = element.current?.parentElement
    const box = parent && latest.current(parent)?.getBoundingClientRect()
    if (!box || !(box.width > 0)) {
      mark.to(null, false)
      return
    }
    const { left, top } = parent.getBoundingClientRect()
    mark.to([box.left - left - parent.clientLeft, box.top - top - parent.clientTop, box.width, box.height], go)
  })
  // With every render: what it lies under may be laid out anew.
  useLayoutEffect(() => {
    latest.current = find
    place(was.current !== at && !reducedMotion)
    was.current = at
  })
  useLayoutEffect(() => {
    const parent = element.current?.parentElement
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => place(false))
    if (parent) sizes?.observe(parent)
    const forget = whenCopied(() => element.current, mark.arrive)
    return () => {
      sizes?.disconnect()
      forget()
      mark.arrive()
    }
  }, [mark, place])
  return <span ref={element} aria-hidden="true" data-motion-mark className={className} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} />
}
