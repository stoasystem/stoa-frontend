/*
 * The star map's hands-on tour (#787), as a pure state
 * machine: what step it is on, and what moves it on. `MapTour.tsx` draws it, and its
 * `useMapTour` runs it on the page.
 *
 *   1. cluster  -- the cluster's gold ring (a newcomer's landing cluster, or
 *                  the clusters' hint's), and a ghost pointer that
 *                  taps it: "this ring opens its route". A demonstration only;
 *                  it moves on by itself once played (`demoPlayed`), or at
 *                  once if the student zooms in (they are past step 2 too).
 *   2. zoom     -- a pinch-out / wheel cue: moves on when the student zooms
 *                  in past the whole view.
 *   3. explore  -- zoomed in, free exploration: after `exploreMs` spent zoomed
 *                  in it moves on. Back at the whole view before that, the
 *                  time is kept and the zoom cue comes back (step 2), so the
 *                  timer pauses rather than starts over.
 *   4. overview -- a pinch-in / wheel cue: back at the whole view, the tour is
 *                  over (`finished`): a newcomer's landing bubble speaks.
 *
 * Skip (the button, or Escape) ends it from any step (`skipped`).
 */

export type MapTourStep = 'cluster' | 'zoom' | 'explore' | 'overview' | 'done'

export type MapTourState = {
  step: MapTourStep
  /** Whether the map is at its whole view, as last told. */
  wholeView: boolean
  /** Time spent zoomed in on the explore step, ms (kept while the student is back out). */
  exploredMs: number
  /** How it ended: walked to the end, or skipped; null while it runs. */
  ended: 'finished' | 'skipped' | null
}

export type MapTourEvent =
  /** The cluster step's demonstration has played (about twice). */
  | { type: 'demoPlayed' }
  /** The map's zoom, as of its last frame: at the whole view, or zoomed in past it. */
  | { type: 'view'; wholeView: boolean }
  /** Time passing, ms: counted on the explore step while zoomed in. */
  | { type: 'tick'; ms: number }
  /** The Skip button, or Escape. */
  | { type: 'skip' }

/** How long each timed step lasts, ms. */
export const MAP_TOUR_TIMING = {
  /** The cluster step: the ghost pointer's glide and tap, played twice (`starmap.css`, 1.8 s a round). */
  demoMs: 3600,
  /** The explore step: zoomed in this long, the overview cue follows. */
  exploreMs: 5000,
  /** How often the page tells the machine time has passed on the explore step. */
  tickMs: 250,
} as const

/** The steps the student sees, in order: for the progress dots. */
export const MAP_TOUR_STEPS = ['cluster', 'zoom', 'explore', 'overview'] as const

export function startMapTour(wholeView = true): MapTourState {
  // Already zoomed in when it starts: the gesture is done, free exploration it is.
  return { step: wholeView ? 'cluster' : 'explore', wholeView, exploredMs: 0, ended: null }
}

export function mapTourReducer(state: MapTourState, event: MapTourEvent): MapTourState {
  if (state.step === 'done') return state
  switch (event.type) {
    case 'skip':
      return { ...state, step: 'done', ended: 'skipped' }
    case 'demoPlayed':
      return state.step === 'cluster' ? { ...state, step: 'zoom' } : state
    case 'tick': {
      if (state.step !== 'explore' || state.wholeView) return state
      const exploredMs = state.exploredMs + Math.max(0, event.ms)
      return exploredMs >= MAP_TOUR_TIMING.exploreMs ? { ...state, exploredMs, step: 'overview' } : { ...state, exploredMs }
    }
    case 'view': {
      if (event.wholeView === state.wholeView) return state
      const next = { ...state, wholeView: event.wholeView }
      if (!event.wholeView) {
        // Zoomed in: from the demonstration or the zoom cue, straight to free exploration.
        return state.step === 'cluster' || state.step === 'zoom' ? { ...next, step: 'explore' } : next
      }
      // Back at the whole view: the end of the tour from the overview cue; too early from free exploration.
      if (state.step === 'overview') return { ...next, step: 'done', ended: 'finished' }
      if (state.step === 'explore') return { ...next, step: 'zoom' }
      return next
    }
  }
}
