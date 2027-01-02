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
  /** What it stands by goes out of sight, or is there again: so does it, where it is. */
  away: Pick<Spring, 'pace'>
  /** What it says, changing where it stands: the old goes quickly, the new comes as it does. */
  words: { come: Spring; go: Spring }
}

export const TRAVEL_ROLES = {
  /** Murmi's bubble on a walk through the page: one bubble, from the first thing it shows to the last. */
  companion: {
    open: { pace: 0.0168 },
    travel: { pace: 0.0135 },
    close: { pace: 0.0168 },
    away: { pace: 0.034 },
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
  /** The new shows only from this share of its way on, not as soon as the old words would be gone: what it comes back after takes longer. Under a half, the two are seen at once for a moment. */
  after?: number
  /** All there from this share of its way on, not only at the end of it: for what is to be read while it goes. */
  whole?: number
  /** Instead of `shift`, a share of the picture's own width, all the way from one to the other: they go as one thing, both on the same way at the same pace. Along a curve if there is a `pivot`. */
  sweep?: number
  /** With a `sweep`, never further apart than this (px): enough for the two to be clear of each other. */
  most?: number
  /** The new is simply there, underneath, and the old fades off it: for two that are all but the same, so that nothing behind them shows through. */
  under?: true
  /** As big as the view: it has a layer of its own while it moves, and moving it paints nothing again. */
  big?: true
  /** Changed again sooner than this (ms), and it is one run: the next takes the place of the last as far as that had come, not from nothing. Shorter than it takes to be seen, and none would be. */
  run?: number
}

const STEP: Spring = { pace: 0.0135, tail: 0.0105 }
const PAGE: Spring = { pace: 0.018, tail: 0.02 }
const WALK = { words: { come: STEP, go: STEP }, height: { pace: 0.0185 }, shift: 0, run: 240, big: true } as const

export const SWAP_ROLES = {
  /** In the bubble that travels: its own words and pace. */
  companion: { words: TRAVEL_ROLES.companion.words, height: TRAVEL_ROLES.companion.travel, shift: 0 },
  /** What moves aside for the travelling bubble and back as it goes: with it, on its own way out and home. */
  room: { words: TRAVEL_ROLES.companion.words, height: TRAVEL_ROLES.companion.open, shift: 0 },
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
  /**
   * The next of several to work through, on a page of its own: the one done
   * goes off, and the next comes right after it, a column's width behind. So
   * each can be read all the while it is there, and neither ever lies on the other.
   */
  step: {
    words: { come: PAGE, go: PAGE },
    height: { pace: 0.018 },
    shift: 0,
    sweep: 1,
    most: 760,
    after: 0.15,
    whole: 0.45,
    run: 240,
    big: true,
  },
  /** What makes way for a `surface` that opens in its place (`MotionAside`): gone before that can be read, back once it is all but gone. */
  aside: {
    words: { come: { pace: 0.019, tail: 0.012 }, go: { pace: 0.042, tail: 0.05 } },
    height: { pace: 0.0185 },
    shift: 0,
    after: 0.7,
  },
  /** A whole picture that makes way for another, or lies down over it (`MotionAside`): it fills the view, so it goes a little slower than words, and the next shows as soon as this one is going. */
  scene: {
    words: { come: { pace: 0.019, tail: 0.012 }, go: { pace: 0.028, tail: 0.05 } },
    height: { pace: 0.0185 },
    shift: 0,
    after: 0.15,
  },
  /**
   * A walk over one ground, from one part of it to the next, in three that keep
   * step. What stands on it goes by, both parts on it seen for a moment; what
   * is to be read there never two at once; the ground itself stays.
   */
  terrain: { ...WALK, sweep: 0.14, after: 0.05 },
  signs: { ...WALK, sweep: 0.14, after: 0.42 },
  ground: { ...WALK, under: true, after: 0 },
  /** Laid over what is not to be seen between two pictures: there as fast as the first can go, off only once the other is gone. */
  cover: { words: { come: { pace: 0.05, tail: 0.05 }, go: { pace: 0.017, tail: 0.012 } }, height: { pace: 0.0185 }, shift: 0, after: 0 },
} as const satisfies Record<string, SwapRoleSpec>

export type SwapRole = keyof typeof SWAP_ROLES

export const swapRole = (role: SwapRole): SwapRoleSpec => SWAP_ROLES[role]

/** Something more in the middle of a page, for which room is made (`MotionUnfold`). */
export type UnfoldRoleSpec = {
  open: Spring
  close: Spring
  /** How far it comes down (px) from behind the top edge of its room. */
  slide: number
  /** Seen only as it comes, not merely uncovered. */
  fade: boolean
}

export const UNFOLD_ROLES = {
  /** What is said to what was just done: a verdict, a hint. */
  reply: { open: { pace: 0.0185, tail: 0.012 }, close: { pace: 0.0262, tail: 0.034 }, slide: 20, fade: true },
  /** A text folded away and opened again. */
  text: { open: { pace: 0.0185, tail: 0.012 }, close: { pace: 0.021, tail: 0.012 }, slide: 0, fade: false },
  /** A control that comes and goes among others. */
  control: { open: { pace: 0.0185, tail: 0.012 }, close: { pace: 0.0262, tail: 0.034 }, slide: 0, fade: true },
} as const satisfies Record<string, UnfoldRoleSpec>

export type UnfoldRole = keyof typeof UNFOLD_ROLES

/** A measure of something done, gone up since it was last seen (`useRising`): slow enough to be watched. */
export const RISE: Spring = { pace: 0.0085, tail: 0.012 }

/**
 * One surface laid out in another place (`place` of `useMotionSurface`), and what
 * makes room for it there (`MotionRoom`): one pace, so they go as one.
 */
export type PlaceRoleSpec = {
  travel: Pick<Spring, 'pace'>
  /** What made room has it back: the surface goes home, which is quicker. */
  back: Pick<Spring, 'pace'>
}

export const PLACE_ROLES = {
  /** A large surface over the page, over the whole window, or beside the page: as quick as a `surface` opens. */
  window: { travel: { pace: 0.0168 }, back: { pace: 0.0262 } },
} as const satisfies Record<string, PlaceRoleSpec>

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

/** What scrolls, dragged with the mouse (`useDragScroll.ts`). */
export type ScrollRoleSpec = {
  /** How fast a glide dies down, in 1/ms: thrown at `v` px/ms it goes `v / pace` px further. */
  pace: number
  /** Slower than this (px/ms) it stands. */
  rest: number
} & Pick<DragRules, 'restMs' | 'tapSlop'>

export const SCROLL_ROLES = {
  /** The ground the things to pick stand on; a throw is a little further, never a journey. */
  ground: { pace: 0.0045, rest: 0.02, restMs: MOTION_ROLES.sheet.drag.restMs, tapSlop: MOTION_ROLES.sheet.drag.tapSlop },
} as const satisfies Record<string, ScrollRoleSpec>

export type ScrollRole = keyof typeof SCROLL_ROLES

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
 * From the home's planet down onto it, then up to its sky (`film.ts`). One
 * camera path with other times, all in ms from the press; the way back is the
 * same path from its end. The pace of the tilt is a spring's (1/s, and how far
 * it is damped).
 */
export type LandingTimes = {
  /** The planet grows until it is the ground, on this curve; it gives by `bump` px as it is stood on. */
  fly: number
  ease: readonly [number, number, number, number]
  bump: number
  /** From here on the view goes up. */
  tilt: number
  spring: { pace: number; damping: number }
  /** The planets to come, still dark; then the light, on its way from one to the next for `lit`; each lights up in `pop`. */
  dark: Window
  light: number
  lit: number
  pop: number
  /** What the page is used with. */
  controls: number
  /** The next page not there yet, its sky waits here; `stands`: and the view with it, on the ground. */
  hold: number
  stands: boolean
  end: number
}

export const LANDING_ROLES = {
  /** The first time a subject is opened. */
  full: { fly: 1000, ease: [0.36, 0.06, 0.56, 1], bump: 8, tilt: 950, spring: { pace: 6, damping: 0.95 }, dark: [600, 860], light: 1080, lit: 980, pop: 190, controls: 1300, hold: 950, stands: true, end: 2400 },
  /** From then on. */
  short: { fly: 520, ease: [0.4, 0, 0.3, 1], bump: 0, tilt: 170, spring: { pace: 12.5, damping: 0.95 }, dark: [170, 330], light: 330, lit: 280, pop: 120, controls: 370, hold: 330, stands: false, end: 760 },
  back: { fly: 720, ease: [0.36, 0, 0.34, 1], bump: 0, tilt: 450, spring: { pace: 11.5, damping: 0.95 }, dark: [430, 600], light: 640, lit: 230, pop: 100, controls: 690, hold: 0, stands: false, end: 1000 },
} as const satisfies Record<string, LandingTimes>

/** Interrupted: pressed or scrolled, the rest runs out in `hurry` ms; turned round, it bends into the other way for `bend` ms and goes `back` times as fast. */
export const LANDING_TURNS = { hurry: 150, bend: 150, back: 1.7 } as const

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

/**
 * A picture that puts itself together once (`sequence.ts`): beats on one
 * clock, each a window (ms) with its own curve from frame to frame. Only `transform`, `opacity` and
 * the draw of a line (or the way along one), so that nearly all of it runs without the main thread.
 */
export type Beat = {
  at: Window
  ease: string
  frames: readonly Keyframe[]
  /**
   * Where several share a beat: how long after one the next sets off, and the longest it may take until the last has.
   * `relay`: each lasts until the next sets off, and the last of them is over `within`.
   */
  apart?: { by: number; within: number; relay?: boolean }
}
export type SequenceRoleSpec = Record<string, Beat>

const HIDDEN_UNTIL_ITS_END = { ease: 'step-end', frames: [{ opacity: 0 }, { opacity: 1 }] } as const

export const SEQUENCE_ROLES = {
  /** Down to a planet (#859): it rushes closer, clouds, the ground comes up, the roads run out and the places come up along them, Murmi drops in. */
  landing: {
    /** Drawn at four times its size at rest, so these are quarters. */
    globe: {
      at: [0, 1250],
      ease: 'cubic-bezier(.5, 0, .75, .4)',
      frames: [
        { opacity: 0, transform: 'translateY(40px) scale(.075) rotate(-16deg)' },
        { offset: 0.26, opacity: 1, transform: 'translateY(0) scale(.265) rotate(3deg)' },
        { offset: 0.36, transform: 'translateY(0) scale(.25) rotate(0deg)' },
        { offset: 0.5, opacity: 1, transform: 'translateY(0) scale(.22, .235) rotate(0deg)' },
        { opacity: 1, transform: 'translateY(0) scale(3) rotate(14deg)' },
      ],
    },
    rays: {
      at: [560, 1200],
      ease: 'ease-in',
      frames: [{ opacity: 0, transform: 'scale(.5)' }, { offset: 0.3, opacity: 1 }, { offset: 0.75, opacity: 1 }, { opacity: 0, transform: 'scale(1.9)' }],
    },
    /** Each cloud flies past on its own side: `--past-x`, `--past-y`. */
    cloud: {
      at: [750, 1700],
      ease: 'cubic-bezier(.4, .1, .3, 1)',
      frames: [
        { opacity: 0, transform: 'translate(0, 0) scale(.1)' },
        { offset: 0.06, opacity: 1 },
        { offset: 0.45, transform: 'translate(0, 0) scale(1.15)' },
        { opacity: 1, transform: 'translate(var(--past-x), var(--past-y)) scale(1.5)' },
      ],
      apart: { by: 25, within: 200 },
    },
    /** The sky over the horizon, once the globe hides that it was not there. */
    sky: { at: [0, 1120], ...HIDDEN_UNTIL_ITS_END },
    /** The globe and the space round it, behind the ground that takes over. */
    space: { at: [1200, 1400], ease: 'linear', frames: [{ opacity: 1 }, { opacity: 0 }] },
    ground: {
      at: [1120, 2070],
      ease: 'cubic-bezier(.2, .7, .3, 1)',
      frames: [
        { opacity: 0, transform: 'translateY(-6%) scale(1.45)' },
        { offset: 0.16, opacity: 1 },
        { offset: 0.62, transform: 'translateY(1%) scale(1.02)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
    },
    /** One line from the first place to the last: each stretch sets off where the one before arrives. */
    road: { at: [1650, 2100], ease: 'linear', frames: [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], apart: { by: 450, within: 900, relay: true } },
    /** The first with the first road, every other as the road into it arrives. */
    place: {
      at: [1600, 2150],
      ease: 'ease-out',
      frames: [
        { opacity: 0, transform: 'scale(0)' },
        { offset: 0.55, opacity: 1, transform: 'scale(1.18, 1.1)' },
        { offset: 0.75, transform: 'scale(.94, .98)' },
        { opacity: 1, transform: 'scale(1)' },
      ],
      apart: { by: 450, within: 900 },
    },
    /** What drifts over it all, and what grows on the land. */
    late: { at: [1900, 2400], ease: 'ease-out', frames: [{ opacity: 0 }, { opacity: 1 }] },
    murmi: {
      at: [2300, 3100],
      ease: 'ease-in',
      frames: [
        { opacity: 0, transform: 'translateY(-190px) scale(.9, 1.12)' },
        { offset: 0.25, opacity: 1 },
        { offset: 0.52, transform: 'translateY(0) scale(1.18, .78)' },
        { offset: 0.7, transform: 'translateY(-16px) scale(.95, 1.06)' },
        { offset: 0.86, transform: 'translateY(0) scale(1.06, .93)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
    },
  },
  /** On to the next stop of a map (#859), once the one before has its light: its tick springs up, then the rocket flies the leg and rests half way, where the page has it. */
  hop: {
    tick: {
      at: [0, 520],
      ease: 'ease-out',
      frames: [{ opacity: 0, transform: 'scale(0)' }, { offset: 0.6, opacity: 1, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)' }],
    },
    rocket: {
      at: [500, 2500],
      ease: 'cubic-bezier(.5, 0, .3, 1)',
      frames: [{ offsetDistance: '0%' }, { offsetDistance: '50%' }],
    },
  },
  /** A planet collected since the student last looked (#871): it turns in, and its gold ring closes round it. */
  collect: {
    planet: {
      at: [0, 600],
      ease: 'ease-out',
      frames: [{ opacity: 0, transform: 'scale(.6) rotate(-40deg)' }, { offset: 0.6, opacity: 1, transform: 'scale(1.06) rotate(4deg)' }, { opacity: 1, transform: 'scale(1) rotate(0deg)' }],
    },
    /** `pathLength` 1; the page draws it whole, without dashes. */
    ring: { at: [250, 1150], ease: 'ease-in-out', frames: [{ strokeDasharray: '0 1' }, { strokeDasharray: '1 1' }] },
  },
  /** Into an island (#859): the land comes up from slightly smaller, where the map's zoom leaves off. */
  islandEnter: {
    land: { at: [0, 520], ease: 'cubic-bezier(.2, .7, .3, 1)', frames: [{ opacity: 0, transform: 'scale(.94)' }, { offset: 0.5, opacity: 1 }, { opacity: 1, transform: 'scale(1)' }] },
  },
  /** A lesson done since the island was last seen: its stone turns gold, the road runs on, Murmi walks to the next (from `--from-x`, `--from-y`). */
  islandStep: {
    stone: { at: [100, 1000], ease: 'ease-out', frames: [{ opacity: 0 }, { opacity: 1 }] },
    road: { at: [400, 1900], ease: 'ease-in-out', frames: [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }] },
    murmi: { at: [400, 1900], ease: 'ease-in-out', frames: [{ transform: 'translate(var(--from-x), var(--from-y))' }, { transform: 'translate(0, 0)' }] },
  },
} as const satisfies Record<string, SequenceRoleSpec>

export type SequenceRole = keyof typeof SEQUENCE_ROLES

/** A small thing that goes on moving where it stands (`keepMoving`): one round, from rest back to rest. */
export const IDLE_ROLES = {
  /** Little waves on a small sea. */
  ripple: { period: 6000, ease: 'ease-in-out', frames: [{ transform: 'translateX(0)' }, { offset: 0.5, transform: 'translateX(9px)' }, { transform: 'translateX(0)' }] },
  /** A bank of cloud. */
  drift: { period: 7000, ease: 'ease-in-out', frames: [{ transform: 'translate(0, 0)' }, { offset: 0.5, transform: 'translate(5px, -5px)' }, { transform: 'translate(0, 0)' }] },
  /** On its way along a line, resting half way. */
  hover: { period: 3600, ease: 'ease-in-out', frames: [{ offsetDistance: '50%' }, { offset: 0.25, offsetDistance: '53%' }, { offset: 0.75, offsetDistance: '47%' }, { offsetDistance: '50%' }] },
  /** The stone to go on from, and Murmi on it (#859). */
  afoot: { period: 1800, ease: 'ease-in-out', frames: [{ transform: 'translateY(0)' }, { offset: 0.5, transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }] },
} as const satisfies Record<string, { period: number; ease: string; frames: readonly Keyframe[] }>

export type IdleRole = keyof typeof IDLE_ROLES
