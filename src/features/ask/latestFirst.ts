import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** Drawn at first: the latest entries, the question and its answer. */
const FIRST = 2
/** Enough of the latest to fill the thread this many times over before the first frame. */
const FILL = 1.5

/**
 * Where a conversation's thread starts drawing: its latest entries first, the
 * earlier ones after Ask has opened.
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
 * at its end as before. Once the surface has stopped moving (`src/motion`
 * marks it `data-motion-moving` until then), the earlier entries come back,
 * one a frame, above what is in view; the distance from the end is kept, so
 * nothing in view moves, whether the student is at the end or has scrolled up.
 *
 * Where nothing is laid out (jsdom), everything is drawn at once.
 */
export function useLatestFirst(scroller: RefObject<HTMLElement | null>, count: number): number {
  const [start, setStart] = useState(() => Math.max(0, count - FIRST))
  const grown = useRef(FIRST)
  // How far from its end the thread was before earlier entries came in above.
  const fromEnd = useRef<number | null>(null)

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    if (fromEnd.current !== null) {
      node.scrollTop = node.scrollHeight - node.clientHeight - fromEnd.current
      fromEnd.current = null
    }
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

  useEffect(() => {
    if (start === 0) return
    let frame = 0
    let timer = 0
    const next = () => {
      frame = requestAnimationFrame(() => {
        const node = scroller.current
        if (!node) return
        if (node.closest('[data-motion-moving]')) return next()
        // After the frame, so each entry has a frame of its own.
        timer = window.setTimeout(() => {
          fromEnd.current = node.scrollHeight - node.scrollTop - node.clientHeight
          setStart((now) => Math.max(0, now - 1))
        })
      })
    }
    next()
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [scroller, start])

  return start
}
