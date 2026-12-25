/*
 * A star lighting up where only its constellation's planet is drawn: the
 * primary tier's path (#904) and the constellation tree. The light comes up
 * behind that planet, at the pace every star lights up at
 * (`IGNITE_ROLES.star`, src/motion). The planet's ring takes the star in at
 * the brightest moment, with `onReveal`.
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { igniteAt, igniteMs } from '@/motion'
import '@/features/starmap/lighting/planetGlow.css'

/** The light's radius, of the planet's size as `locate` gives it. */
export const GLOW_REACH = 1.9

/** `ignite` for the lighting layer (`LightingOverlay`). `glow` is a `.planet-glow`; `locate` says where the star's planet is in the box `glow` lies in. */
export function usePlanetGlow(glow: RefObject<HTMLElement | null>, locate: (unitId: string) => Pick<StarOnScreen, 'x' | 'y' | 'size'> | null) {
  const handle = useRef<number | null>(null)
  const stop = useCallback(() => {
    if (handle.current !== null) cancelAnimationFrame(handle.current)
    handle.current = null
    if (glow.current) glow.current.style.opacity = '0'
  }, [glow])
  useEffect(() => stop, [stop])
  return useCallback(
    (unitId: string, at: number | null) => {
      stop()
      if (at === null) return
      const frame = (now: number) => {
        const element = glow.current
        if (!element || now - at >= igniteMs('star')) return stop()
        const spot = locate(unitId)
        if (spot) {
          const r = spot.size * GLOW_REACH
          element.style.width = element.style.height = `${2 * r}px`
          element.style.transform = `translate(${spot.x - r}px, ${spot.y - r}px)`
        }
        element.style.opacity = spot ? igniteAt('star', now - at).glow.toFixed(3) : '0'
        handle.current = requestAnimationFrame(frame)
      }
      handle.current = requestAnimationFrame(frame)
    },
    [glow, locate, stop],
  )
}
