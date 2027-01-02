import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { releaseSpeed, trackSample } from './drag'
import { LONGEST_FRAME, stepTowards } from './progress'
import { SCROLL_ROLES, type ScrollRole } from './roles'
import { clamp } from './shape'

/** What ends a glide: the next thing the hand does, wherever it does it. */
const ENDS_GLIDE = ['pointerdown', 'wheel', 'keydown'] as const

/** On from where it was let go at `speed` px/ms, slower and slower, to the end of what scrolls at most. Returns the way to end it. */
function glide(element: HTMLElement, speed: number, role: ScrollRole): () => void {
  const { pace, rest } = SCROLL_ROLES[role]
  let at = element.scrollTop
  let left = at
  // Aimed this far, it only ever slows down.
  const goal = at + speed / pace
  let last = performance.now()
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    for (const type of ENDS_GLIDE) window.removeEventListener(type, stop, true)
  }
  const step = (now: number) => {
    // Put elsewhere since the last frame: it is not ours any more.
    if (Math.abs(element.scrollTop - left) > 1) return stop()
    const next = stepTowards(at, speed, goal, pace, clamp(now - last, 0, LONGEST_FRAME))
    last = now
    speed = next.velocity
    at = clamp(next.value, 0, element.scrollHeight - element.clientHeight)
    element.scrollTop = at
    left = element.scrollTop
    if (at !== next.value || Math.abs(speed) < rest) return stop()
    frame = requestAnimationFrame(step)
  }
  for (const type of ENDS_GLIDE) window.addEventListener(type, stop, { capture: true, passive: true })
  frame = requestAnimationFrame(step)
  return stop
}

/** The click that a browser sends right after a button is let go, if it sends one: not the next one. */
function swallowClick() {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation()
    event.preventDefault()
  }
  window.addEventListener('click', swallow, true)
  window.setTimeout(() => window.removeEventListener('click', swallow, true), 0)
}

/**
 * What scrolls up and down, pressed and dragged with the mouse as well: it goes
 * with the hand, and thrown it glides on a little. The wheel, the keyboard, the
 * scrollbar and a finger scroll it as ever.
 *
 *   const drag = useDragScroll(scroller, { except: 'button', reducedMotion })
 *   <div ref={scroller} onPointerDown={scrolls ? drag.onPointerDown : undefined}>
 *   drag.stop()          // before a smooth `scrollTo`: the glide gives way to it
 *
 * `except`: where a press is not for the drag. Moved less than `tapSlop` it is
 * still a click; after a drag there is none. `data-drag-scrolling` is on the
 * element while it is dragged.
 */
export function useDragScroll(
  scroller: RefObject<HTMLElement | null>,
  { except, reducedMotion, role = 'ground' }: { except: string; reducedMotion: boolean; role?: ScrollRole },
) {
  const gliding = useRef<(() => void) | null>(null)
  const held = useRef<(() => void) | null>(null)
  const stop = useCallback(() => gliding.current?.(), [])
  useEffect(
    () => () => {
      gliding.current?.()
      held.current?.()
    },
    [],
  )

  const onPointerDown = (press: ReactPointerEvent) => {
    const element = scroller.current
    const target = press.target as Element
    if (!element || press.pointerType !== 'mouse' || press.button !== 0 || !element.contains(target) || target.closest(except)) return
    // On its own scrollbar.
    if (target === element && press.clientX >= element.getBoundingClientRect().left + element.clientLeft + element.clientWidth) return
    held.current?.()
    const { tapSlop, restMs, rest } = SCROLL_ROLES[role]
    const { pointerId, clientX, clientY } = press
    /** Where it was scrolled to as the drag began; null as long as it may be a click. */
    let from: number | null = null
    let samples = [{ at: press.nativeEvent.timeStamp, offset: -clientY }]
    const own = new AbortController()
    const end = () => {
      if (own.signal.aborted) return
      own.abort()
      held.current = null
      if (from === null) return
      element.removeAttribute('data-drag-scrolling')
      swallowClick()
    }
    held.current = end
    const on = <K extends keyof WindowEventMap>(type: K, heard: (event: WindowEventMap[K]) => void) => window.addEventListener(type, heard, { capture: true, signal: own.signal })
    on('pointermove', (event) => {
      if (event.pointerId !== pointerId) return
      // Let go where nobody heard it.
      if ((event.buttons & 1) === 0) return end()
      if (from === null) {
        if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < tapSlop) return
        from = element.scrollTop
        element.setAttribute('data-drag-scrolling', '')
        // Only now: captured from the press on, a click would not reach what was pressed.
        element.setPointerCapture?.(pointerId)
      }
      samples = trackSample(samples, { at: event.timeStamp, offset: -event.clientY }, restMs)
      element.scrollTop = from + clientY - event.clientY
    })
    on('pointerup', (event) => {
      if (event.pointerId !== pointerId) return
      const speed = from === null || reducedMotion ? 0 : releaseSpeed(samples, event.timeStamp, restMs)
      end()
      if (Math.abs(speed) > rest) gliding.current = glide(element, speed, role)
    })
    on('pointercancel', end)
    on('lostpointercapture', end)
    on('selectstart', (event) => event.preventDefault())
    on('dragstart', (event) => event.preventDefault())
  }
  return { onPointerDown, stop }
}
