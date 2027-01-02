import { useEffect } from 'react'
import { StarMapRouteChunk } from '@/pages/map/starMapRouteChunk'

/** Addresses that draw the star map, and so need its engine. */
function leadsToMap(target: EventTarget | null): boolean {
  const link = target instanceof Element ? target.closest('a[href]') : null
  if (!(link instanceof HTMLAnchorElement) || link.origin !== window.location.origin) return false
  const { pathname } = link
  return pathname.startsWith('/map/') || pathname === '/ask' || pathname.startsWith('/ask/')
}

const REACHES = ['pointerover', 'pointerdown', 'focusin'] as const

/**
 * The home asks for the map's engine ahead of the step onto a planet (#984,
 * #1007). The home does not draw the map, so the engine waits for it: it is
 * asked for once the home has been painted, not when the browser is next idle,
 * which on a busy phone came seconds later. A reader who reaches for a way onto
 * the map before then (a pointer over it, a press, focus) has it asked for at
 * once. Asking twice loads it once (lazyPage).
 */
export function useMapEngineAhead(loading: boolean) {
  useEffect(() => {
    if (loading) return
    const reach = (event: Event) => {
      if (leadsToMap(event.target)) StarMapRouteChunk.preload()
    }
    for (const type of REACHES) document.addEventListener(type, reach, { capture: true, passive: true })
    // The frame after the one that paints the home: its own first paint is not held up.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => StarMapRouteChunk.preload())
    })
    return () => {
      cancelAnimationFrame(frame)
      for (const type of REACHES) document.removeEventListener(type, reach, { capture: true })
    }
  }, [loading])
}
