import { useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { LONGEST_FRAME, stepTowards } from './progress'
import { SWAP_ROLES, swapRole, type SwapRole } from './roles'
import { carry } from './settledBox'
import { whenCopied } from './settle'

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.25
const SLOW = 0.004

function createGlide(element: () => HTMLElement | null) {
  let x = 0
  let y = 0
  let speed = { x: 0, y: 0 }
  let pace = 0
  let frame = 0
  let last: number | null = null

  function arrive() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    x = y = 0
    speed = { x: 0, y: 0 }
    carry(element(), 0, 0)
    document.removeEventListener('visibilitychange', onVisibility)
  }
  function onVisibility() {
    if (document.hidden) arrive()
  }
  function tick(now: number) {
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    const across = stepTowards(x, speed.x, 0, pace, dt)
    const down = stepTowards(y, speed.y, 0, pace, dt)
    x = across.value
    y = down.value
    speed = { x: across.velocity, y: down.velocity }
    if (Math.hypot(x, y) < NEAR && Math.hypot(speed.x, speed.y) < SLOW) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    carry(element(), x, y)
  }

  return {
    /** It was drawn at `was`, and has been laid out elsewhere: on from there, at the speed it has. */
    from(was: DOMRect, role: SwapRole) {
      const now = element()
      if (!now) return
      carry(now, 0, 0)
      const box = now.getBoundingClientRect()
      if (!(box.width > 0) || !(was.width > 0) || document.hidden) {
        arrive()
        return
      }
      // Wider or narrower too: by the side that stays nearer.
      const left = was.left - box.left
      const right = was.right - box.right
      x = Math.abs(left) <= Math.abs(right) ? left : right
      y = was.top - box.top
      if (Math.hypot(x, y) < 0.5) {
        arrive()
        return
      }
      pace = SWAP_ROLES[role].height.pace
      carry(now, x, y)
      if (frame) return
      document.addEventListener('visibilitychange', onVisibility)
      frame = requestAnimationFrame(tick)
    },
    arrive,
  }
}

/**
 * What stands beside or under content that is changed for another
 * (`MotionSwap`), and is laid out elsewhere for it: with another `id` it goes
 * to its new place instead of jumping there. It is laid out in the new place at
 * once; moved for any other reason, it is simply there.
 *
 * `settle`: what it is in is scrolled by hand for the new `id`; called once it is laid out, before it is measured.
 */
export function MotionGlide({ id, role, as: Tag = 'div', settle, children, ...rest }: { id: string; role: SwapRole; as?: 'div' | 'span'; settle?: () => void; children: ReactNode } & Omit<HTMLAttributes<HTMLElement>, 'id' | 'role'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLElement | null>(null)
  const shown = useRef(id)
  const was = useRef<DOMRect | null>(null)
  const changed = useRef(-Infinity)
  const [glide] = useState(() => createGlide(() => element.current))
  const settling = useRef(settle)
  useLayoutEffect(() => {
    settling.current = settle
  })
  useLayoutEffect(() => {
    const before = was.current
    was.current = null
    if (shown.current === id) return
    shown.current = id
    const now = performance.now()
    // In a run of changes the words are there at once (`MotionSwap`): so is this, and out of their way.
    const hurried = now - changed.current < (swapRole(role).run ?? 0)
    changed.current = now
    settling.current?.()
    if (before && !reducedMotion && !hurried) glide.from(before, role)
    else glide.arrive()
  }, [id, role, glide, reducedMotion])
  useLayoutEffect(() => {
    const forget = whenCopied(() => element.current, glide.arrive)
    return () => {
      forget()
      glide.arrive()
    }
  }, [glide])
  return (
    <>
      <BeforeChange
        take={() => {
          if (shown.current !== id) was.current = element.current?.getBoundingClientRect() ?? null
        }}
      />
      <Tag
        {...rest}
        ref={(node: HTMLElement | null) => {
          element.current = node
        }}
      >
        {children}
      </Tag>
    </>
  )
}
