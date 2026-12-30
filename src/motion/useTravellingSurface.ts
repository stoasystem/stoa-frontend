import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import type { TravelRole } from './roles'
import { createTraveller, type Origin, type TravelOptions } from './travel'
import './motion.css'

/**
 * One surface that stays up and goes with what it is about, from place to
 * place: it comes out of what started it, travels, and goes back into where it
 * lives, and can be sent elsewhere at any point of any of these.
 * docs/agents/motion.md says how it is put together.
 *
 * Where it stands is the caller's to work out, once for each move: `to(place,
 * { origin })`, with `size` its full size. `home(into, done)`
 * takes it off the page. Until the first `to` and after `home` it is laid out
 * but not seen. Its transform is the motion's; a place is counted from where it
 * is laid out: put it at the top left of its layer, or, put in its place by
 * CSS, send it to 0, 0.
 *
 * `from`: it stands where CSS puts it, and comes out of this as soon as it is on
 * the page (null: it fades in); no `to` is needed.
 *
 * `linger: 'copy'`: taken off the page while it is up, by a parent that waits
 * for nothing, a still copy goes back into what it came out of, or fades if
 * that is gone too. With the whole page it is simply gone.
 */
export function useTravellingSurface({ role, linger, from }: { role: TravelRole; linger?: 'copy'; from?: () => Origin }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const latest = useRef<TravelOptions>({ role, reducedMotion, linger })
  const [traveller] = useState(() => createTraveller(() => latest.current))
  // Before paint, whatever this render changed in it.
  useLayoutEffect(() => {
    latest.current = { role, reducedMotion, linger }
    traveller.refresh()
  })
  const start = useRef(from)
  useLayoutEffect(() => {
    if (start.current) traveller.to({ left: 0, top: 0 }, { origin: start.current() })
  }, [traveller])
  const surfaceRef = useCallback((element: HTMLElement | null) => traveller.attach(element), [traveller])
  return { surfaceRef, traveller }
}
