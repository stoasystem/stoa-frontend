import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'

/** Drawn at first: the latest entries, the question and its answer. */
const FIRST = 2
/** Enough of the latest to fill the thread this many times over before the first frame. */
const FILL = 1.5
/** How long the student does nothing (no key, touch, click or wheel) before an earlier entry comes back. */
export const LATEST_FIRST_IDLE_MS = 600
/** However busy the student is, an earlier entry comes back at least this often. */
export const LATEST_FIRST_LONGEST_WAIT_MS = 4000
/** Scrolled up to within this many of the thread's heights of the top: the earlier entries come back at once. */
const NEAR_TOP = 1

/**
 * Where a conversation's thread starts drawing: its latest entries first, the
 * earlier ones after Ask has opened, when the student is not busy.
 *
 * A long conversation opened again (Ask closed and reopened on it) drew the
 * whole of it in the frame Ask opened in: every formula typeset, and the
 * style, layout and paint of thousands of boxes, most of them above what the
 * thread shows. With the CPU slowed four times, as a slow phone, that held
 * the first frame for about a second.
 *
 * So the thread first draws its latest entries, and as many before them as it
 * takes to fill it and half as much again, all before the first paint: what
 * the student sees from the first frame is all there, and the thread stands
 * at its end as before.
 *
 * An earlier entry is a long frame of its own, so they do not come back while
 * the student is typing -- the way Ask is opened, and often still going on.
 * Once the surface has stopped moving (`src/motion` marks it
 * `data-motion-moving` until then) and the student has done nothing for a
 * moment, they come back one a frame, asking again before each one: a key,
 * a touch, a click or the wheel and they wait for the next quiet moment.
 * However busy the student stays, one comes back at least every few
 * seconds, so in the end the whole conversation is there.
 *
 * Reading up does not wait: scrolled up to within a screen of the top of
 * what is drawn, one comes back with each scroll, before the top is reached;
 * Home or Page Up in the thread brings them all at once, before the key
 * moves it. A screen reader reading up presses no key the page hears, so for
 * it the thread is quiet and they come back one after another. Either way the
 * distance from the thread's end is kept, so nothing in view moves.
 *
 * Where nothing is laid out (jsdom), everything is drawn at once.
 */
export function useLatestFirst(scroller: RefObject<HTMLElement | null>, count: number): number {
  const [start, setStart] = useState(() => Math.max(0, count - FIRST))
  const grown = useRef(FIRST)
  // How far from its end the thread was before earlier entries came in above.
  const fromEnd = useRef<number | null>(null)
  // Where the thread last stood, to tell a scroll up from the thread keeping its place.
  const top = useRef(0)
  // The student's last key, touch, click or wheel: opening Ask was one.
  const busy = useRef(0)
  useLayoutEffect(() => {
    busy.current = performance.now()
  }, [])

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    if (fromEnd.current !== null) {
      node.scrollTop = node.scrollHeight - node.clientHeight - fromEnd.current
      fromEnd.current = null
    }
    top.current = node.scrollTop
    if (start === 0) return
    if (!node.clientHeight) {
      setStart(0)
      return
    }
    if (node.scrollHeight >= node.clientHeight * FILL) return
    // Not filled yet: twice as many, again before paint.
    fromEnd.current = node.scrollHeight - node.scrollTop - node.clientHeight
    grown.current *= 2
    setStart((now) => Math.max(0, now - grown.current))
  }, [scroller, start])

  const waiting = start > 0
  useEffect(() => {
    if (!waiting) return
    const node = scroller.current
    if (!node) return
    const keep = () => {
      fromEnd.current = node.scrollHeight - node.scrollTop - node.clientHeight
    }
    const nearTop = () => node.scrollTop < node.clientHeight * NEAR_TOP

    const noted = () => {
      busy.current = performance.now()
    }
    const events = ['keydown', 'pointerdown', 'touchstart', 'wheel'] as const
    for (const name of events) document.addEventListener(name, noted, { capture: true, passive: true })

    // Home or Page Up in the thread: everything, before the key moves it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Home' && event.key !== 'PageUp') return
      keep()
      flushSync(() => setStart(0))
    }
    node.addEventListener('keydown', onKeyDown)

    // One step: an earlier entry, the next frame, then wait again.
    let frame = 0
    let timer = 0
    let since = performance.now()
    const step = () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      frame = 0
      timer = window.setTimeout(() => {
        timer = 0
        since = performance.now()
        keep()
        setStart((now) => Math.max(0, now - 1))
        frame = requestAnimationFrame(watch)
      })
    }
    const watch = () => {
      frame = 0
      const now = performance.now()
      const moving = node.closest('[data-motion-moving]') !== null
      if (moving) since = now
      else if (now - busy.current >= LATEST_FIRST_IDLE_MS || now - since >= LATEST_FIRST_LONGEST_WAIT_MS) return step()
      frame = requestAnimationFrame(watch)
    }
    frame = requestAnimationFrame(watch)

    // Scrolled up near the top: the next frame, not after a quiet moment.
    // Up only: the thread keeping its place as entries come in above moves it down.
    const onScroll = () => {
      const up = node.scrollTop < top.current
      top.current = node.scrollTop
      if (up && nearTop() && !timer && !node.closest('[data-motion-moving]')) step()
    }
    node.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      for (const name of events) document.removeEventListener(name, noted, { capture: true })
      node.removeEventListener('keydown', onKeyDown)
      node.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [scroller, waiting])

  return start
}
