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

/**
 * A small surface that stays up and goes from place to place with what it talks
 * about (`travel.ts`). Its box itself is on springs, so `tail` has no part here:
 * a move caught, turned or sent elsewhere goes on at the speed it has.
 */
export type TravelRoleSpec = {
  /** Out of what it came from. */
  open: Pick<Spring, 'pace'>
  /** From one place to the next, its height changing on the way. */
  travel: Pick<Spring, 'pace'>
  /** Back into where it lives. */
  close: Pick<Spring, 'pace'>
  /** What it says, changing where it stands: the old goes quickly, the new comes as it does. */
  words: { come: Spring; go: Spring }
}

export const TRAVEL_ROLES = {
  /** Murmi's bubble on a walk through the page: one bubble, from the first thing it shows to the last. */
  companion: {
    open: { pace: 0.0168 },
    travel: { pace: 0.0135 },
    close: { pace: 0.0168 },
    words: { come: { pace: 0.0168, tail: 0.012 }, go: { pace: 0.034, tail: 0.05 } },
  },
} as const satisfies Record<string, TravelRoleSpec>

export type TravelRole = keyof typeof TRAVEL_ROLES

/**
 * Content changed for other content in the same place (`MotionSwap`), and what
 * goes after it: the height of the box it stands in (`useFollowingHeight`), the
 * place of what stands beside it (`MotionGlide`).
 */
export type SwapRoleSpec = {
  words: TravelRoleSpec['words']
  height: Pick<Spring, 'pace'>
  /** How far the old goes and the new comes (px), where one follows the other in some order. */
  shift: number
  /** The new shows only from this share of its way on, not as soon as the old words would be gone: what it comes back after takes longer. */
  after?: number
  /** Changed again sooner than this (ms), and it is one run: the next takes the place of the last as far as that had come, not from nothing. Shorter than it takes to be seen, and none would be. */
  run?: number
}

export const SWAP_ROLES = {
  /** In the bubble that travels: its own words and pace. */
  companion: { words: TRAVEL_ROLES.companion.words, height: TRAVEL_ROLES.companion.travel, shift: 0 },
  /** A card that stays where it is and is about something else now: a little quicker, for the reader asked for it. */
  card: {
    words: { come: { pace: 0.021, tail: 0.012 }, go: { pace: 0.042, tail: 0.05 } },
    height: { pace: 0.0185 },
    shift: 14,
    run: 240,
  },
  /** A heading or a label, a line or three, that says where the reader is: quick, and there with what it names. */
  heading: {
    words: { come: { pace: 0.019, tail: 0.012 }, go: { pace: 0.042, tail: 0.05 } },
    // Out of the way before the new words can be read: a much longer line comes where it stood.
    height: { pace: 0.042 },
    shift: 12,
    run: 240,
  },
  /** What makes way for a `surface` that opens in its place (`MotionAside`): gone before that can be read, back once it is all but gone. */
  aside: {
    words: { come: { pace: 0.019, tail: 0.012 }, go: { pace: 0.042, tail: 0.05 } },
    height: { pace: 0.0185 },
    shift: 0,
    after: 0.7,
  },
} as const satisfies Record<string, SwapRoleSpec>

export type SwapRole = keyof typeof SWAP_ROLES

export const swapRole = (role: SwapRole): SwapRoleSpec => SWAP_ROLES[role]

/**
 * How light runs along a route from stop to stop, to say what comes first
 * (`lightFlow.ts`). On springs too: on each leg it sets off, gathers speed and
 * slows into the next stop, which takes it in and lets it go again.
 */
export type LightRoleSpec = {
  /** One leg of ordinary length. */
  travel: Spring
  /** A stop taking the light in, round its rim. */
  catch: Spring
  /** The first stop gathering its light. */
  gather: Spring
  /** Stopped before halfway it turns back, unless it is faster than this (1/ms). */
  pastTurning: number
  /** Before the first run, once the page is still (ms). */
  settle: number
  /** Between two runs (ms). */
  rest: number
  /** Not wanted for longer than this (ms), it runs the whole route again. */
  away: number
  /** How long a stop and a line stay lit behind it (time constants, ms). */
  after: { stop: number; line: number }
  /** The light itself, px. The tail is the way of the last `ms`, at most this `share` of the leg. */
  drop: { head: number; halo: number; tail: { width: number; ms: number; share: number } }
}

export const LIGHT_ROLES = {
  /** The whole route once on arrival; from then on only the hand-over to the stop at hand, now and then. */
  guide: {
    travel: { pace: 0.0112, tail: 0.06 },
    catch: { pace: 0.024, tail: 0.08 },
    gather: { pace: 0.0105, tail: 0.06 },
    pastTurning: 0.0015,
    settle: 350,
    rest: 2800,
    away: 20_000,
    after: { stop: 300, line: 420 },
    drop: { head: 3.4, halo: 11, tail: { width: 5.2, ms: 190, share: 0.7 } },
  },
} as const satisfies Record<string, LightRoleSpec>

export type LightRole = keyof typeof LIGHT_ROLES

/**
 * The mark of what is chosen, going along a drawn route from the last choice to
 * the next (`routeMark.ts`). On a spring over the whole way, so near or far it
 * takes about as long (some 0.4 s), and it stops on the stop.
 */
export type RouteMarkRoleSpec = {
  travel: Spring
  /** Where no line leads: out where it was, in where it is now. */
  show: Spring
  hide: Spring
}

export const ROUTE_MARK_ROLES = {
  choice: {
    travel: { pace: 0.0168, tail: 0.012 },
    show: { pace: 0.0168, tail: 0.012 },
    hide: { pace: 0.0262, tail: 0.034 },
  },
} as const satisfies Record<string, RouteMarkRoleSpec>

export type RouteMarkRole = keyof typeof ROUTE_MARK_ROLES

/**
 * One out of a row filling the view, pulled sideways (`pull.ts`): back to its
 * place, or on to the one beside it.
 */
export type PullRoleSpec = {
  back: Pick<Spring, 'pace'>
  /** A whole view further, so a little slower. */
  on: Pick<Spring, 'pace'>
  /** How far it gives where it cannot go (px). */
  give: { x: number; y: number }
  /** It goes on once let go this far out (a share of the view, at least so many px), with its speed counted for `throwMs` more. */
  turn: { share: number; leastPx: number; throwMs: number }
}

export const PULL_ROLES = {
  /** One seen whole, the next one just past the edge. */
  neighbour: {
    back: { pace: 0.0168 },
    on: { pace: 0.0135 },
    give: { x: 96, y: 40 },
    turn: { share: 0.18, leastPx: 64, throwMs: 180 },
  },
} as const satisfies Record<string, PullRoleSpec>

export type PullRole = keyof typeof PULL_ROLES

/** From one page into another and back (`passage.ts`): the progress between the two, 0 the page left and 1 the page gone to. */
export type PassageRoleSpec = { in: Spring; out: Spring }

export const PASSAGE_ROLES = {
  /** Into one of the things a page shows, until that thing is the page. Back is quicker: the way is known. */
  dive: {
    in: { pace: 0.0098, tail: 0.012 },
    out: { pace: 0.0126, tail: 0.012 },
  },
} as const satisfies Record<string, PassageRoleSpec>

export type PassageRole = keyof typeof PASSAGE_ROLES

/**
 * How a mark drawn as a progress ring becomes the finished mark, in place
 * (`ignite.ts`): the ring runs full, closes into the core, the core grows into
 * the new shape, and then the line that leads to it fills. Played once and
 * never turned round, so these are windows on one clock (ms from its start,
 * `[from, to]`), each eased at both ends; they overlap, so nothing waits for
 * what came before to stop.
 */
export type IgniteRoleSpec = {
  /** The ring, from where the progress really was to full. */
  ring: Window
  /** The full ring drawing in to the core. */
  fold: Window
  /** The core taking the ring in: it swells to `swell` times its size. */
  take: Window
  swell: number
  /** The core becoming the finished shape. */
  shape: Window
  /** The warm light behind it: up, at its fullest at `peak`, and away again. */
  glow: { up: Window; away: Window; strength: number }
  /** The line that leads to it, from the stop before. */
  line: Window
  /** The brightest moment: from here on it is the finished mark, and what counts it may say so. */
  peak: number
  /** What is written beside it: when it comes in, and when it goes. Longer than the rest: it has to be read. */
  words: { in: Window; out: Window }
}
type Window = readonly [from: number, to: number]

export const IGNITE_ROLES = {
  star: {
    ring: [0, 300],
    fold: [260, 540],
    take: [400, 540],
    swell: 1.3,
    shape: [540, 860],
    glow: { up: [120, 540], away: [640, 1400], strength: 0.72 },
    line: [820, 1400],
    peak: 540,
    words: { in: [540, 840], out: [2000, 2600] },
  },
} as const satisfies Record<string, IgniteRoleSpec>

export type IgniteRole = keyof typeof IGNITE_ROLES
