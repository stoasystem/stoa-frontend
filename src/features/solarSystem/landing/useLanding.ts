/*
 * Pressing a planet on the home lands on it (`landing.ts`). That is loaded once
 * the home has nothing else to do; until then, and wherever it cannot be
 * played, the link is just a link.
 */
import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom'
import { LANDING } from '@/features/solarSystem/landing/names'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { canFilm, usePassage } from '@/motion'

type Landing = typeof import('@/features/solarSystem/landing/landing')

let landing: Landing | null = null
let loading: Promise<Landing | null> | null = null
const load = () =>
  (loading ??= import('@/features/solarSystem/landing/landing').then(
    (module) => (landing = module),
    // Without it the home works as well; asked for again the next time.
    () => (loading = null),
  ))

/** After the home's own work, and what it reads from the network. */
const IDLE = { after: 600, by: 4000 }

/** A plain press of the main button, or Enter: what the link itself would follow in this tab. */
export const plainPress = (event: MouseEvent) => event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) && !event.defaultPrevented

export type Press = (event: MouseEvent, planet: { subjectId: string; body: PlanetBody | 'sun' }, to: To, options?: NavigateOptions) => void

/** What a planet's link does when it is pressed, and when it may be soon. `ready`: a press now would land. */
export function useLanding(): { press: Press; soon: (body: string) => void; ready: boolean } {
  const passage = usePassage()
  const navigate = useNavigate()
  const [ready, setReady] = useState(landing !== null)
  useEffect(() => {
    if (ready || !passage || !canFilm()) return
    let gone = false
    let idle = 0
    const begin = () => void load().then((module) => module && !gone && setReady(true))
    const later = setTimeout(() => {
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(begin, { timeout: IDLE.by })
      else begin()
    }, IDLE.after)
    return () => {
      gone = true
      clearTimeout(later)
      if (idle) cancelIdleCallback(idle)
    }
  }, [ready, passage])

  const press = useCallback<Press>(
    (event, { subjectId, body }, to, options) => {
      if (!plainPress(event) || !landing?.landsOn(body) || !passage) return
      const { landing: scene } = landing
      if (!passage.start((controls) => scene(controls, { subjectId, body: body as PlanetBody }))) return
      event.preventDefault()
      passage.thenGo(() => void navigate(to, options))
    },
    [passage, navigate],
  )
  const soon = useCallback((body: string) => {
    if (landing?.landsOn(body)) landing.prepare(body)
  }, [])
  return { press, soon, ready }
}

/** The way back to the home from a subject's page: if that was landed on, the same way up again. */
export function useTakeOff(): (event: MouseEvent, to: To) => void {
  const passage = usePassage()
  const navigate = useNavigate()
  return useCallback(
    (event, to) => {
      if (!passage || passage.scene !== LANDING || !plainPress(event)) return
      event.preventDefault()
      passage.turn(0)
      passage.thenGo(() => void navigate(to))
    },
    [passage, navigate],
  )
}
