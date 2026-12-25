import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { createPaint } from './paint'
import { LONGEST_FRAME, stepTowards } from './progress'
import { SWAP_ROLES, type SwapRole } from './roles'
import { whenCopied } from './settle'
import './motion.css'

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.25
const SLOW = 0.004
/** Room for a focus ring round the box (px). */
const RIM = 40
/** What its ground is made of. */
const LOOK = ['background', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'box-shadow', 'box-sizing', 'z-index'] as const

function createFollower() {
  const painted = createPaint()
  let box: HTMLElement | null = null
  /** The ground as drawn, while it is not as high as the box: the box itself is at its new height at once. */
  let ground: HTMLElement | null = null
  let height = 0
  let value = 0
  let velocity = 0
  let pace = 0
  /** What goes was read further down: it reaches over the box, and is cut there. */
  let over = false
  let frame = 0
  let last: number | null = null

  function arrive() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    velocity = 0
    value = height
    over = false
    ground?.remove()
    ground = null
    painted.clear()
    document.removeEventListener('visibilitychange', onVisibility)
  }
  function onVisibility() {
    if (document.hidden) arrive()
  }

  function paint() {
    if (!box || !ground) return
    ground.style.height = `${value}px`
    painted.set(box, 'clip-path', `inset(${over ? 0 : -RIM}px -${RIM}px ${height - value}px)`)
  }

  function tick(now: number) {
    frame = 0
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    ;({ value, velocity } = stepTowards(value, velocity, height, pace, dt))
    if (Math.abs(height - value) < NEAR && Math.abs(velocity) < SLOW) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    paint()
  }

  function lay() {
    if (!box?.parentElement) return
    if (!ground) {
      const look = getComputedStyle(box)
      ground = document.createElement('div')
      ground.setAttribute('aria-hidden', 'true')
      ground.setAttribute('data-motion-ground', '')
      for (const name of LOOK) ground.style.setProperty(name, look.getPropertyValue(name))
      Object.assign(ground.style, { position: 'absolute', pointerEvents: 'none' })
      box.before(ground)
      painted.set(box, 'background', 'none')
      painted.set(box, 'border-color', 'transparent')
      painted.set(box, 'box-shadow', 'none')
    }
    Object.assign(ground.style, { left: `${box.offsetLeft}px`, top: `${box.offsetTop}px`, width: `${box.offsetWidth}px` })
    // What is on its way out may be longer than the box now: seen as far as the ground reaches, unless the box has to scroll.
    const live = box.querySelector<HTMLElement>('[data-motion-swap="in"]')
    const { paddingTop, paddingBottom } = getComputedStyle(box)
    const room = box.clientHeight - (Number.parseFloat(paddingTop) || 0) - (Number.parseFloat(paddingBottom) || 0)
    painted.set(box, 'overflow', live && live.offsetHeight > room + 1 ? 'hidden auto' : 'visible')
  }

  return {
    attach(element: HTMLElement | null) {
      if (box === element) return
      arrive()
      box = element
      height = value = element?.getBoundingClientRect().height ?? 0
    },
    get element() {
      return box
    },
    /** Its content has changed. `other`: for something else, so its height goes after it; else it is simply that high. */
    changed(other: boolean, role: SwapRole, reducedMotion: boolean) {
      if (!box) return
      if (other) {
        // Something else is read from its top; what goes stays where it was read.
        const read = box.scrollTop
        if (read > 0) {
          for (const old of box.querySelectorAll<HTMLElement>('[data-motion-swap="out"]')) old.style.top = `${(Number.parseFloat(old.style.top) || 0) - read}px`
          box.scrollTop = 0
          over = true
        }
      }
      const next = box.getBoundingClientRect().height
      const running = ground !== null
      const same = Math.abs(next - height) < 0.5
      height = next
      if (same && running) {
        if (other) lay()
        return
      }
      if (same || !(next > 0) || !(value > 0) || reducedMotion || document.hidden || (!other && !running)) {
        arrive()
        return
      }
      pace = SWAP_ROLES[role].height.pace
      lay()
      paint()
      if (!running) {
        document.addEventListener('visibilitychange', onVisibility)
        frame = requestAnimationFrame(tick)
      }
    },
    arrive,
  }
}

/**
 * The height of a box that stays where it is while its content is changed for
 * other content (`MotionSwap`): with another `id` its ground goes from the old
 * height to the new on a spring, and what is written on it is uncovered or
 * covered by that edge; nothing is stretched. The box itself has its new height
 * at once, for whoever measures it. Changed again on the way it goes on from
 * where it is; the same `id` with more or less in it is that high at once.
 */
export function useFollowingHeight<E extends HTMLElement>({ id, role }: { id: string; role: SwapRole }): RefObject<E | null> {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const ref = useRef<E>(null)
  const [follower] = useState(createFollower)
  const was = useRef(id)
  useLayoutEffect(() => {
    follower.attach(ref.current)
    const other = was.current !== id
    was.current = id
    follower.changed(other, role, reducedMotion)
  })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => follower.changed(false, role, reducedMotion))
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [follower, role, reducedMotion])
  useLayoutEffect(() => {
    const forget = whenCopied(() => follower.element, follower.arrive)
    return () => {
      forget()
      follower.attach(null)
    }
  }, [follower])
  return ref
}
