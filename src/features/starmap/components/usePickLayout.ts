/*
 * Where the planets of the tree stand now: at rest, or, with one picked, where
 * `fold/pickLayout.ts` puts them. Working that out takes too long for a click, so
 * a worker does it ahead, while the page has nothing else to do:
 *
 *   - Asked for in the order they are likely to be picked (`ahead`), one at a time,
 *     each once, and only so many; not while the page is hidden. The one under the
 *     pointer, or picked before its turn, goes first.
 *   - Kept for as long as the tree is laid out the same (subject, size, language,
 *     Foundations, the room for the view toggle): laid out anew, everything asked
 *     and known is dropped, and an answer still on its way is not heard.
 *   - Known when it is picked: the tree is drawn there at once, and `useOrbitSlide`
 *     brings it there. Not known yet: it is picked as it stands, card and routes and
 *     all. The planets still go if the answer comes within `LATE` and leaves the card
 *     where it is; later, they stay put for this pick.
 *   - Without workers nothing moves.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flightPaths, stepKey, type Flights } from '@/features/starmap/fold/flightPaths'
import type { OrbitLayout, OrbitStage, Point } from '@/features/starmap/fold/orbitLayout'
import type { PickJob, PickLayout } from '@/features/starmap/fold/pickLayout'
import type { PickAnswer, PickAsk } from '@/features/starmap/fold/pickLayout.worker'

/** How late an answer may come for the planets to go still, ms: after that the student reads. */
const LATE = 350
/** How long the tree stands before anything is worked out ahead, ms: laid out anew, or while the planets go. */
const SETTLED = { drawn: 250, picked: 700 } as const
/** Between one ahead and the next, ms. */
const BREATH = 40
/** How many are worked out ahead at most: for a tree with none picked, and after every pick. */
const MOST = { rest: 30, picked: 8 } as const

type At = ReadonlyMap<string, Point>
/** Everything about a job that does not depend on where the picked one stands. */
export type PickAbout = Omit<PickJob, 'picked' | 'now' | 'sky' | 'stage' | 'nodes'>
type Trip = {
  picked: string
  sky: OrbitLayout
  /** Where everyone stood when it was picked: it stays there itself. */
  from: At
  /** Null as long as it is not known. */
  layout: PickLayout | null
  /** It came after the card was there. */
  late: boolean
  since: number
}
export type Pose = {
  at: At
  /** Where they stood when the card was placed: other than `at` when the answer came late. */
  placed: At
  /** The lines from planet to planet as they stand. */
  flights: Flights
}

export function usePickLayout({ nodes, sky, stage, picked, hover, about, ahead, fits }: {
  nodes: PickJob['nodes']
  sky: OrbitLayout
  stage: OrbitStage
  picked: string | null
  hover: string | null
  about: (id: string) => PickAbout
  /** Who may be picked next, the likeliest first. */
  ahead: () => readonly string[]
  /** Whether what is already there can stay as it is with the planets there. */
  fits: (layout: PickLayout) => boolean
}): Pose & { /** What is seen has changed: others may be picked next. */ look: () => void; /** This one is about to be picked. */ soon: (id: string) => void } {
  const desk = useRef<ReturnType<typeof pickDesk> | null>(null)
  const latest = useRef({ nodes, stage, about, ahead, fits })
  const shown = useRef<{ sky: OrbitLayout; at: At }>({ sky, at: sky.at })

  /** What it takes to work one out, and by what the answer is known: where it stands itself, and the lines that are drawn. */
  const jobOf = useCallback((id: string, from: At, now = latest.current): { key: string; job: PickJob } => {
    const about = now.about(id)
    const moved = Math.abs(from.get(id)!.x - sky.at.get(id)!.x) > 0.5
    const key = JSON.stringify([id, moved && Math.round(from.get(id)!.x), [about.drawing.routes, about.drawing.faint].map((steps) => steps.map(stepKey))])
    return { key, job: { ...about, nodes: now.nodes, sky, stage: now.stage, picked: id, now: moved ? from : null } }
  }, [sky])

  /** Kept by hand: as a state, every pick would draw the whole tree twice. */
  const kept = useRef<Trip | null>(null)
  const [, drawAgain] = useState(0)
  const trip = kept.current
  let current = trip
  if (picked === null || !sky.at.has(picked)) current = null
  else if (trip?.picked !== picked || trip.sky !== sky) {
    const from = shown.current.sky === sky ? shown.current.at : sky.at
    const known = desk.current?.known(sky, jobOf(picked, from, { nodes, stage, about, ahead, fits }).key) ?? null
    current = { picked, sky, from, layout: known, late: false, since: performance.now() }
  }
  const layout = current?.layout ?? null
  const at = layout?.at ?? current?.from ?? sky.at
  const lines = layout?.lines ?? null
  /** Kept while one is picked, for when it is let go. */
  const restFlights = useMemo(() => flightPaths(nodes, sky.at, stage), [sky])
  const flights = useMemo((): Flights => {
    const fly = at === sky.at ? restFlights : flightPaths(nodes, at, stage)
    if (!lines) return fly
    return (steps, beside = new Map()) => {
      const missing = steps.filter((step) => !lines.has(stepKey(step)))
      const flown = missing.length > 0 ? fly(missing, new Map([...beside, ...lines])) : null
      return new Map(steps.flatMap((step) => {
        const d = lines.get(stepKey(step)) ?? flown?.get(stepKey(step))
        return d ? [[stepKey(step), d]] : []
      }))
    }
  }, [restFlights, at, lines])

  useLayoutEffect(() => {
    latest.current = { nodes, stage, about, ahead, fits }
    shown.current = { sky, at }
    kept.current = current
  })
  const ready = stage.width > 0 && nodes.length > 1
  useEffect(() => {
    if (!ready) return
    desk.current ??= pickDesk()
    const own = desk.current
    // Laid out anew: what was asked of the old one is of no use.
    own.clear(sky)
    own.look(SETTLED.drawn)
  }, [sky, ready])
  useEffect(() => {
    const own = desk.current
    if (!own || !ready) return
    let count = 0
    const done = new Set<string>()
    own.ahead = () => {
      if (document.hidden || count >= (picked === null ? MOST.rest : MOST.picked)) return null
      for (const id of latest.current.ahead()) {
        if (id === picked || done.has(id) || !sky.at.has(id)) continue
        done.add(id)
        const one = jobOf(id, shown.current.at)
        if (own.known(sky, one.key)) continue
        count += 1
        return one
      }
      return null
    }
    if (picked !== null) {
      if (!layout) {
        const { key, job } = jobOf(picked, at)
        own.ask(key, job, (answer) => {
          const now = kept.current
          if (now?.picked !== picked || now.sky !== sky || now.layout || performance.now() - now.since > LATE || !latest.current.fits(answer)) return
          kept.current = { ...now, layout: answer, late: true }
          drawAgain((n) => n + 1)
        })
      }
    }
    own.look(picked === null ? 0 : SETTLED.picked)
  }, [sky, picked, ready, layout === null])
  const soon = useCallback((id: string) => {
    if (!desk.current || !shown.current.at.has(id) || shown.current.sky !== sky) return
    const { key, job } = jobOf(id, shown.current.at)
    desk.current.ask(key, job)
  }, [sky, jobOf])
  useEffect(() => {
    if (hover !== null && hover !== picked) soon(hover)
  }, [hover, picked, soon])
  const look = useCallback(() => desk.current?.look(), [])
  useEffect(() => {
    document.addEventListener('visibilitychange', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      desk.current?.close()
      desk.current = null
    }
  }, [look])
  return { at, placed: current?.late ? current.from : at, flights, look, soon }
}

type Asked = { key: string; job: PickJob }

/** Asks the worker, one ahead at a time, and keeps what it answers for the tree as it is laid out. */
function pickDesk() {
  let sky: OrbitLayout | null = null
  let answers = new Map<string, PickLayout>()
  /** What the worker has in hand, and who waits for it. */
  let asked = new Map<number, Asked & { tell?: (layout: PickLayout) => void }>()
  let last = 0
  let worker: Worker | null = null
  const send = (ask: PickAsk) => worker?.postMessage(ask)
  let timer = 0
  let quietUntil = 0
  const stop = () => {
    window.clearTimeout(timer)
    worker?.terminate()
    worker = null
    asked = new Map()
  }
  try {
    worker = new Worker(new URL('../fold/pickLayout.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<PickAnswer>) => {
      const one = asked.get(data.id)
      if (!one) return
      asked.delete(data.id)
      // Nothing moves: then it is the very place it has.
      const layout = data.layout.lines ? data.layout : { at: one.job.now ?? one.job.sky.at, lines: null }
      answers.set(one.key, layout)
      one.tell?.(layout)
      own.look()
    }
    // It cannot be loaded or has broken down: the tree stands still, as without one.
    worker.onerror = stop
  } catch {
    worker = null
  }
  const own = {
    /** What to work out next while there is nothing else to do. */
    ahead: null as (() => Asked | null) | null,
    known: (of: OrbitLayout, key: string): PickLayout | null => (of === sky && answers.get(key)) || null,
    clear(next: OrbitLayout) {
      sky = next
      answers = new Map()
      if (asked.size > 0) send('drop')
      asked = new Map()
    },
    /** Before anything else; `tell` is told once it is known. */
    ask(key: string, job: PickJob, tell?: (layout: PickLayout) => void) {
      if (!worker || answers.has(key)) return
      const before = [...asked].find(([, one]) => one.key === key)
      if (before) {
        // In hand already, ahead of time: it goes on from where it is.
        asked.set(before[0], { key, job, tell: tell ?? before[1].tell })
        send({ id: before[0], first: true, waited: tell !== undefined })
        return
      }
      last += 1
      asked.set(last, { key, job, tell })
      send({ id: last, job, waited: tell !== undefined })
    },
    /** Looks for something to work out ahead, once the page has had `quiet` ms to itself. */
    look(quiet = 0) {
      quietUntil = Math.max(quietUntil, performance.now() + quiet)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!worker || asked.size > 0) return
        const next = own.ahead?.()
        if (next) own.ask(next.key, next.job)
      }, Math.max(BREATH, quietUntil - performance.now()))
    },
    close: stop,
  }
  return own
}
