/* What the home measures of itself, in either tier (ADR 0009). */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

export function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      setSize((before) => (before.width === width && before.height === height ? before : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, ...size }
}

/** The height of an element that may come and go, kept up to date. */
export function useHeight() {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    if (!element) {
      setHeight(0)
      return
    }
    const measure = () => setHeight(element.getBoundingClientRect().height)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    // The border box, as measured: a padding that changes (Ask's dock growing under the simple map's Murmi, #900) changes it too.
    observer.observe(element, { box: 'border-box' })
    return () => observer.disconnect()
  }, [element])
  return { ref: setElement, height }
}

/**
 * The room the paused notice takes over Ask's dock (#615): the continue card
 * and the planets keep above it. Zero while asking is open.
 */
export function useDockNotice(box: RefObject<HTMLDivElement | null>, paused: boolean) {
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const notice = paused ? box.current?.closest('[data-ask-page]')?.querySelector<HTMLElement>('[data-ask-docked] [data-usage-period-paused]') : null
    if (!notice) {
      setRoom(0)
      return
    }
    const measure = () => setRoom(notice.getBoundingClientRect().height)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(notice)
    return () => observer.disconnect()
  }, [box, paused])
  return room
}
