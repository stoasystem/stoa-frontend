/*
 * What moves on Saturn's map (stoa-frontend#859), all of it played by
 * `src/motion`: the sea, the storm, the clouds and the rocket while their
 * island is on screen, and the rocket's flight once a place has been learned.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { journeyOf } from '@/features/starmap/planetMap/mapState'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import type { PlaceProgress } from '@/features/starmap/surface/progress'
import { canPlay, keepMoving, playSequence } from '@/motion'

type Idle = 'ripple' | 'storm' | 'drift' | 'hover'

/** `shape`: another one, other elements. */
export function useIdle(root: RefObject<HTMLElement | null>, on: boolean, shape: unknown) {
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    const page = root.current
    if (!page || !on || reduced || typeof IntersectionObserver === 'undefined') return
    const moving = new Map<Element, () => void>()
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) {
          moving.get(target)?.()
          moving.delete(target)
        } else if (!moving.has(target)) {
          moving.set(target, keepMoving((target as SVGElement).dataset.idle as Idle, [target]))
        }
      }
    })
    for (const element of page.querySelectorAll('[data-idle]')) observer.observe(element)
    return () => {
      observer.disconnect()
      for (const stop of moving.values()) stop()
    }
  }, [root, on, reduced, shape])
}

type Told = { currentId: string | null; progress: Readonly<Record<string, PlaceProgress>> }

/** Where the rocket is flying to, and where it brought Murmi last. */
export function useJourney(root: RefObject<HTMLElement | null>, place: string, now: Told) {
  const reduced = usePrefersReducedMotion()
  const [seen, setSeen] = useState({ place, now })
  const [flight, setFlight] = useState<{ from: string | null; to: string; over: boolean } | null>(null)
  if (seen.place !== place || seen.now.currentId !== now.currentId || seen.now.progress !== now.progress) {
    setSeen({ place, now })
    const to = seen.place === place ? journeyOf(seen.now, now) : null
    if (to !== null) setFlight(canPlay() && !reduced ? { from: seen.now.currentId, to, over: false } : null)
    else if (flight && flight.to !== now.currentId) setFlight(null)
  }
  const flying = flight !== null && !flight.over ? flight.to : null
  const land = useRef(() => {})
  useLayoutEffect(() => {
    land.current = () => setFlight((one) => one && { ...one, over: true })
  })
  useLayoutEffect(() => {
    if (flying === null || !root.current) return
    const rocket = root.current.querySelectorAll('.planet-map__rocket')
    // No leg to fly, on an archipelago: Murmi is simply there.
    if (rocket.length === 0) return land.current()
    const ticks = root.current.querySelectorAll('[data-just-learned] .planet-map__tick')
    const playing = playSequence('hop', { rocket, tick: ticks }, () => land.current())
    return () => playing.cancel()
  }, [flying, root])
  return { flying, learned: flight?.from ?? null, arrived: flight?.over ? flight.to : null }
}
