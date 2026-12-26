/*
 * The landing played once over the finished ground (stoa-frontend#859). When
 * and how each part moves is the `landing` of `src/motion`; this finds the
 * parts, and ends it: at its end, at any press, key or turn of the wheel, or
 * when nobody is looking. Under reduced motion there is none.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { onPageVisibility } from '@/lib/attention'
import { canPlay, keepMoving, playSequence } from '@/motion'

const PLACE = '.planet-surface__place'

/** Each part of the sequence, by what it moves; the order on the page is the order they come in. */
const PARTS = {
  globe: '[data-landing-part="globe"]',
  rays: '[data-landing-part="rays"]',
  cloud: '[data-landing-part="cloud"]',
  sky: '[data-part="rings"]',
  space: '[data-landing-part="space"]',
  ground: '[data-landing-part="ground"]',
  land: '[data-landing-part="land"]',
  road: '[data-landing-part="road"]',
  place: PLACE,
  late: '[data-landing-part="late"]',
  finished: '.planet-surface__ground',
  murmi: '.planet-surface__murmi',
} as const

const CONTROL = 'a, button, input, textarea, select, [role="button"]'
/** Turns of the wheel closer together than this are one gesture, a trackpad's run-out too. */
const WHEEL_REST_MS = 200

const controlAt = (target: EventTarget | null) => (target instanceof Element ? target.closest(CONTROL) : null)

/**
 * The click that ends a press which skipped, let through only to what was
 * there to be pressed (`pressed`): under a finger lifting again may by then be
 * a place that has only just come up, or the page's card. With a key or a
 * screen reader (`detail` 0) every click counts. Returns what stops it watching.
 */
function onlyWhatWasPressed(pressed: Element | null): () => void {
  const stop = () => {
    window.removeEventListener('click', onClick, true)
    window.removeEventListener('pointerdown', stop, true)
  }
  const onClick = (event: MouseEvent) => {
    if (event.detail === 0) return
    stop()
    const control = controlAt(event.target)
    if (!control || control === pressed) return
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', onClick, true)
  window.addEventListener('pointerdown', stop, true)
  return stop
}

export function useLanding(root: RefObject<HTMLElement | null>, landing: boolean, onLanded: (() => void) | undefined) {
  const reduced = usePrefersReducedMotion()
  const [flying, setFlying] = useState(() => landing && canPlay() && !reduced)
  if (flying && reduced) setFlying(false)
  const told = useRef(false)
  const tell = useRef(onLanded)
  const watching = useRef(() => {})

  useLayoutEffect(() => {
    tell.current = onLanded
  })

  // Before the first paint, so that the finished picture never shows ahead of it.
  useLayoutEffect(() => {
    const page = root.current
    if (!flying || !page) return
    const cast = Object.fromEntries(Object.entries(PARTS).map(([part, selector]) => [part, page.querySelectorAll(selector)]))
    const land = () => setFlying(false)
    const playing = playSequence('landing', cast, land)
    const onPress = (event: PointerEvent) => {
      const control = controlAt(event.target)
      watching.current = onlyWhatWasPressed(control && playing.begun(control) ? control : null)
      land()
    }
    const onKey = (event: KeyboardEvent) => {
      // The key that opened the page, still held down, is not a wish to skip.
      if (event.repeat) return
      land()
      // Here it only skips: it would go on to close the page that is just opening.
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
    }
    // Nor is the rest of the turn that came closer and so opened it.
    let turned = performance.now()
    const onWheel = () => {
      const rested = performance.now() - turned > WHEEL_REST_MS
      turned = performance.now()
      if (rested) land()
    }
    window.addEventListener('pointerdown', onPress, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('wheel', onWheel, { passive: true })
    const unwatch = onPageVisibility(land)
    return () => {
      window.removeEventListener('pointerdown', onPress, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('wheel', onWheel)
      unwatch()
      playing.cancel()
    }
  }, [flying, root])

  useEffect(() => () => watching.current(), [])

  useEffect(() => {
    if (!landing || flying || told.current) return
    told.current = true
    tell.current?.()
  }, [landing, flying])

  // Landed: the vehicles go on bobbing where they are.
  useEffect(() => {
    if (!landing || flying || reduced || !root.current) return
    return keepMoving('bob', root.current.querySelectorAll('[data-landing-part="craft"]'))
  }, [landing, flying, reduced, root])

  return flying
}
