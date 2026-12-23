/**
 * How surfaces move, by what they are for. A component picks a role; the
 * numbers live here and nowhere else.
 *
 * These are springs, so they have a pace rather than a duration: a surface
 * caught halfway or thrown by a finger takes the time its distance and speed
 * ask for. The `--motion-*` tokens (brand-tokens.css) stay the timings of
 * everything that is a plain CSS transition; let run undisturbed, `sheet`
 * opens in about `--motion-sheet`. Reduced motion takes `--motion-reduced`
 * from there for every role.
 */

/** Critically damped: `pace` in 1/ms, and `tail`, how far past the goal it aims, so it arrives rather than creeps. */
export type Spring = { pace: number; tail: number }

export type DragRules = {
  /** Let go further down than this share of the surface's height, it closes. */
  dismissFraction: number
  /** Faster than this (px/ms) is a flick, and its direction decides. */
  flick: number
  /** A finger still for this long (ms) before it lifts did not flick. */
  restMs: number
  /** The most it gives when pulled past open (px); less than its header is high. */
  give: number
}

export type MotionRoleSpec = {
  /**
   * `edge`: stands on the bottom of the screen and opens by its top edge, which
   * a finger can hold. `rect`: opens on all sides at once.
   */
  grows: 'edge' | 'rect'
  open: Spring
  close: Spring
  /** On from a drag, with the finger's own speed. */
  settle: Spring
  /** How dark the page behind gets: the share of the dim's colour. The caller paints it, this fades it. */
  dim: number
  /** How far the page behind steps back: a share of its size. */
  recede: number
  drag: DragRules | null
}

export const MOTION_ROLES = {
  /** A sheet from the bottom of a phone, dragged down to close. */
  sheet: {
    grows: 'edge',
    open: { pace: 0.0168, tail: 0.012 },
    close: { pace: 0.0262, tail: 0.034 },
    settle: { pace: 0.02, tail: 0.012 },
    dim: 0.25,
    recede: 0.04,
    drag: { dismissFraction: 0.25, flick: 0.4, restMs: 80, give: 44 },
  },
  /** A floating surface out of what opened it: a dialog, a panel over the page. */
  surface: {
    grows: 'rect',
    open: { pace: 0.0168, tail: 0.012 },
    close: { pace: 0.0262, tail: 0.034 },
    settle: { pace: 0.02, tail: 0.012 },
    dim: 0.35,
    recede: 0,
    drag: null,
  },
} as const satisfies Record<string, MotionRoleSpec>

export type MotionRole = keyof typeof MOTION_ROLES

/**
 * How light runs along a route from stop to stop, to say what comes first
 * (`lightFlow.ts`). A page picks a role, as with a surface; the numbers live
 * here. The light is on springs too: each leg it sets off, gathers speed and
 * slows into the next stop, which takes it in and lets it out again.
 */
export type LightRoleSpec = {
  /** `drop`: a small light that the stops catch. `swell`: the line itself swells as the light passes and never quite stops. */
  shape: 'drop' | 'swell'
  /** One leg of ordinary length. A longer one takes longer, though not in proportion. */
  travel: Spring
  /** A stop taking the light in, round its rim, before it lets it go. */
  catch: Spring
  /** The first stop gathering its light. */
  gather: Spring
  /** Before the first run, once the page is still (ms). */
  settle: number
  /** Between two runs (ms). */
  rest: number
  /** What follows the first whole run: the whole run again, or only the leg that leads to the stop at hand. */
  then: 'again' | 'current'
  /** How bright it gets, 0..1. */
  light: number
}

export const LIGHT_ROLES = {
  /** One light handed from stop to stop to the end, then again after a rest. */
  relay: {
    shape: 'drop',
    travel: { pace: 0.0112, tail: 0.06 },
    catch: { pace: 0.024, tail: 0.08 },
    gather: { pace: 0.0105, tail: 0.06 },
    settle: 350,
    rest: 2200,
    then: 'again',
    light: 0.9,
  },
  /** The route breathes: a swell passes down the line, slower at each stop. */
  swell: {
    shape: 'swell',
    travel: { pace: 0.0062, tail: 0.3 },
    catch: { pace: 0.03, tail: 0.1 },
    gather: { pace: 0.0105, tail: 0.06 },
    settle: 350,
    rest: 1800,
    then: 'again',
    light: 0.8,
  },
  /** The whole route once on arrival; from then on only the hand-over to the stop at hand, now and then. */
  guide: {
    shape: 'drop',
    travel: { pace: 0.0112, tail: 0.06 },
    catch: { pace: 0.024, tail: 0.08 },
    gather: { pace: 0.0105, tail: 0.06 },
    settle: 350,
    rest: 2800,
    then: 'current',
    light: 0.9,
  },
} as const satisfies Record<string, LightRoleSpec>

export type LightRole = keyof typeof LIGHT_ROLES
