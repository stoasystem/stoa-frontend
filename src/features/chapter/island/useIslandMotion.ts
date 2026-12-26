/*
 * What moves on an island (stoa-frontend#859): it comes up as it opens, the
 * stone to go on from bobs, and a lesson done since the student last saw the
 * island is played once. The page draws everything finished; when and how is
 * in `src/motion`. Under reduced motion nothing moves.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { IslandGeometry } from '@/features/chapter/island/geometry'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { canPlay, keepMoving, playSequence } from '@/motion'

/** How each island stood when it was last on screen, for as long as the tab is open. */
type Seen = { done: ReadonlySet<string>; at: number | null }
const lastSeen = new Map<string, Seen>()

export type IslandStanding = {
  /** Whose island and which. */
  id: string
  /** The lessons, in order. */
  stops: readonly { id: string; done: boolean }[]
  /** Where Murmi is: a stop, or one past the last for the rocket. */
  at: number | null
  geometry: IslandGeometry
  /** Laid out from real sizes: before that nothing is where it will be. */
  ready: boolean
}

export function useIslandMotion(root: RefObject<HTMLElement | null>, { id, stops, at, geometry, ready }: IslandStanding) {
  const reduced = usePrefersReducedMotion()
  const now = useRef({ stops, geometry })
  useLayoutEffect(() => {
    now.current = { stops, geometry }
  })

  useLayoutEffect(() => {
    if (!ready || reduced || !canPlay() || !root.current) return
    const entering = playSequence('islandEnter', { land: root.current.querySelectorAll('[data-isle-land]') }, () => entering.cancel())
    return () => entering.cancel()
  }, [root, ready, reduced])

  const doneKey = stops.map((stop) => (stop.done ? stop.id : '')).join('|')
  // Before the paint, so the gold is never there ahead of its coming up.
  useLayoutEffect(() => {
    const page = root.current
    if (!ready || !page) return
    const { stops: all, geometry: placed } = now.current
    const before = lastSeen.get(id)
    const fresh = before ? all.flatMap((stop, i) => (stop.done && !before.done.has(stop.id) ? [i] : [])) : []
    let stepping: ReturnType<typeof playSequence> | null = null
    if (before && fresh.length > 0 && !reduced && canPlay()) {
      const each = (name: string) => fresh.flatMap((i) => [...page.querySelectorAll(`[data-isle-${name}="${i}"]`)])
      const murmi = page.querySelector<HTMLElement>('[data-isle-murmi]')
      const placeOf = (stop: number) => (placed.stops[stop] ?? placed.rocket).murmi
      const walks = murmi && at !== null && before.at !== null && before.at !== at
      if (walks) {
        murmi.style.setProperty('--from-x', `${placeOf(before.at!).x - placeOf(at).x}px`)
        murmi.style.setProperty('--from-y', `${placeOf(before.at!).y - placeOf(at).y}px`)
      }
      stepping = playSequence('islandStep', { stone: each('stone'), road: each('road'), murmi: walks ? [murmi] : [] }, () => stepping?.cancel())
    }
    // Once this is really what is on screen: an effect React runs twice must find it as it was.
    const seen = window.setTimeout(() => lastSeen.set(id, { done: new Set(all.filter((stop) => stop.done).map((stop) => stop.id)), at }), 0)
    return () => {
      window.clearTimeout(seen)
      stepping?.cancel()
    }
  }, [root, id, doneKey, at, ready, reduced])

  useEffect(() => {
    if (!ready || reduced || !root.current) return
    const stopBobbing = keepMoving('afoot', root.current.querySelectorAll('[data-isle-bob]'))
    // One pool is enough to say it is water.
    const stopDrifting = keepMoving('ripple', [...root.current.querySelectorAll('[data-isle-drift]')].slice(0, 1))
    return () => {
      stopBobbing()
      stopDrifting()
    }
  }, [root, doneKey, at, ready, reduced, geometry])
}
