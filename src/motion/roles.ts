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
  /** What it is dragged by is also tapped, where it has `levels`: less than this (px) is that tap. */
  tapSlop: number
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
  /** `instant`: opened or closed with a key, it is simply there or gone. For what is used many times a day. */
  byKey?: 'instant'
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
    drag: { dismissFraction: 0.25, flick: 0.4, restMs: 80, give: 44, tapSlop: 6 },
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
  /** Small, close by and often: a menu under its button. Twice as quick as a `surface`, and the page stays as it is. */
  menu: {
    grows: 'rect',
    open: { pace: 0.034, tail: 0.02 },
    close: { pace: 0.046, tail: 0.05 },
    settle: { pace: 0.034, tail: 0.02 },
    dim: 0,
    recede: 0,
    drag: null,
    byKey: 'instant',
  },
} as const satisfies Record<string, MotionRoleSpec>

export type MotionRole = keyof typeof MOTION_ROLES
