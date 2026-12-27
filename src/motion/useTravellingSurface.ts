import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import type { TravelRole } from './roles'
import { createTraveller, type TravelOptions } from './travel'
import './motion.css'

/**
 * One surface that stays up and goes with what it is about, from place to
 * place: it comes out of what started it, travels, and goes back into where it
 * lives, and can be sent elsewhere at any point of any of these.
 * docs/agents/motion.md says how it is put together.
 *
 * Where it stands is the caller's to work out, once for each move: `to(place,
 * { origin })`, in the window's px, with `size` its full size. `home(into, done)`
 * takes it off the page. Until the first `to` and after `home` it is laid out
 * but not seen. Its position is the motion's: put it at the window's top left.
 */
export function useTravellingSurface({ role }: { role: TravelRole }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const latest = useRef<TravelOptions>({ role, reducedMotion })
  const [traveller] = useState(() => createTraveller(() => latest.current))
  // Before paint, whatever this render changed in it.
  useLayoutEffect(() => {
    latest.current = { role, reducedMotion }
    traveller.refresh()
  })
  const surfaceRef = useCallback((element: HTMLElement | null) => traveller.attach(element), [traveller])
  return { surfaceRef, traveller }
}
