/*
 * The one camera of a landing: from the home, where the pressed planet stands
 * in space, down onto it, and up to its sky. Everything that is drawn asks it
 * where it is (`camera`); what moves the clocks is below (`…Plan`). Pure.
 */
import { clamp, LANDING_TURNS, mix, smoothstep, type FilmPlan, type LandingTimes } from '@/motion'

/** In ms on the landing's own times: the flight, the view going up, and the sky to come; `skySince`, `homeSince`: for how long that page has been in the picture. */
export type Clocks = { fly: number; tilt: number; sky: number; skySince: number; homeSince: number }

/** In px of the window; `height`: down to the foot of the page. `horizon`: the subject page's own planet, as it lies there at rest. */
export type Place = {
  width: number
  height: number
  phone: boolean
  /** The planet on the home. */
  start: { x: number; y: number; r: number }
  horizon: { cx: number; cy: number; r: number; rise: number }
  /** How far everything turns on the way down (degrees): until the planet's stripes lie level. */
  roll: number
}

export type Pose = Clocks & {
  times: LandingTimes
  /** 0 in space, 1 on the ground. */
  down: number
  /** The planet's radius, against what it is on the ground, and against what it is on the home. */
  size: number
  grown: number
  cx: number
  cy: number
  /** Its topmost point: on the ground, the horizon. */
  top: number
  /** 0 looking ahead, 1 as the subject page looks; and how far the horizon has gone down for it. */
  up: number
  fallen: number
  roll: number
  /** Where the pressed planet is for everything round it on the home. */
  ax: number
  ay: number
}

/** How high the horizon stands while the view is straight ahead, as a share of the window. */
const STAND = { wide: 0.58, phone: 0.6 }
const LOOM = { wide: 0.13, phone: 0.1 }

export const ramp = (value: number, from: number, to: number) => clamp((value - from) / (to - from))
export const soft = (value: number, from: number, to: number) => smoothstep(from, to, value)

export const standOf = ({ height, phone }: Place) => height * (phone ? STAND.phone : STAND.wide)
export const restOf = ({ horizon }: Place) => horizon.cy - horizon.r

/** As `cubic-bezier` in a stylesheet. */
function curve([x1, y1, x2, y2]: LandingTimes['ease'], x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  let [low, high] = [0, 1]
  for (let i = 0; i < 24; i += 1) {
    const middle = (low + high) / 2
    if (at(x1, x2, middle) < x) low = middle
    else high = middle
  }
  return at(y1, y2, low)
}

function sprung(ms: number, { pace, damping }: LandingTimes['spring']): number {
  if (ms <= 0) return 0
  const t = ms / 1000
  const d = pace * Math.sqrt(1 - damping * damping)
  return 1 - Math.exp(-damping * pace * t) * (Math.cos(d * t) + ((damping * pace) / d) * Math.sin(d * t))
}

export function camera(place: Place, times: LandingTimes, clocks: Clocks): Pose {
  const { start, horizon, height, phone } = place
  const down = curve(times.ease, clocks.fly / times.fly)
  // It grows by the same share each moment, so that it comes nearer evenly.
  const r = start.r * Math.exp(Math.log(horizon.r / start.r) * down)
  const stand = standOf(place)
  const rest = restOf(place)
  const cx = mix(start.x, horizon.cx, soft(down, 0, 0.62))
  const loom = Math.sin(Math.PI * clamp(down / 0.92)) ** 2 * height * (phone ? LOOM.phone : LOOM.wide)
  let top = mix(start.y - start.r, stand, smoothstep(0, 1, down)) - loom
  const stood = (clocks.fly - times.fly * 0.86) / 1000
  if (times.bump && stood > 0) top -= times.bump * Math.exp(-9 * stood) * Math.sin(13 * stood) * 2.1
  const up = clocks.tilt >= times.end ? 1 : sprung(clocks.tilt - times.tilt, times.spring)
  const fallen = (rest - stand) * up
  top += fallen
  return {
    ...clocks, times, down, cx, top, up, fallen,
    cy: top + r,
    size: r / horizon.r,
    grown: r / start.r,
    roll: place.roll * soft(down, 0.02, 0.84),
    ax: cx,
    ay: mix(start.y, stand - height * 0.06, smoothstep(0, 1, down)),
  }
}

/** Long in the picture: nothing of it still comes in. */
export const LONG = 1e4
/** How far a clock may have run on past the landing without the picture changing any more. */
const STOOD = 600

export const atHome: Clocks = { fly: 0, tilt: 0, sky: 0, skySince: 0, homeSince: LONG }
export const atSubject = ({ end }: LandingTimes): Clocks => ({ fly: end, tilt: end, sky: end, skySince: LONG, homeSince: 0 })

const CLOCKS = ['fly', 'tilt', 'sky'] as const
type Limits = Record<(typeof CLOCKS)[number], number>

/** How far each clock may go while the subject page is not there (`sky`), and once it is. */
const limitsIn = ({ end, hold, stands }: LandingTimes, sky: boolean): Limits => ({ fly: end + STOOD, tilt: sky || !stands ? end : hold, sky: sky ? end : hold })
/** The way back stays on the ground until the home is there. */
const limitsOut = ({ fly }: LandingTimes, home: boolean): Limits => ({ fly: home ? 0 : fly, tilt: 0, sky: 0 })

/** What a clock has gone by after `ms`, turning from one speed to another on the way; then at that speed. */
function gone(ms: number, from: number, to: number): number {
  const { bend } = LANDING_TURNS
  const t = Math.min(1, ms / bend)
  return bend * (from * t + (to - from) * (t ** 3 - t ** 4 / 2)) + Math.max(0, ms - bend) * to
}

/** From `now` on, each clock as far as its limit, at `speed` (below 0: back); `from`: the speed it had. */
function runTo(now: Clocks, limits: Limits, speed: number, from: number): FilmPlan<Clocks> {
  // Stood on the ground for long: that is not waited for on the way back.
  const start = speed < 0 ? { ...now, fly: Math.min(now.fly, Math.max(limits.fly, Math.min(now.fly, now.tilt + STOOD))) } : now
  const at = (ms: number): Clocks => {
    const by = from === speed ? ms * speed : gone(ms, from, speed)
    const clocks = { ...start, skySince: now.skySince ? now.skySince + ms : 0, homeSince: now.homeSince ? now.homeSince + ms : 0 }
    for (const clock of CLOCKS) {
      const limit = limits[clock]
      // Already past its limit, it stays.
      clocks[clock] = speed > 0 ? Math.max(start[clock], Math.min(limit, start[clock] + by)) : Math.min(start[clock], Math.max(limit, start[clock] + by))
    }
    return clocks
  }
  // The flight only settles after the landing: nobody waits for that.
  const ways = CLOCKS.map((clock) => (clock === 'fly' && speed > 0 ? 0 : Math.max(0, (limits[clock] - start[clock]) * Math.sign(speed))))
  const settles = speed > 0 && limits.sky < limits.fly ? Math.max(0, limits.fly - start.fly) : 0
  const way = Math.max(...ways, settles)
  let length = way / Math.abs(speed)
  if (from !== speed) {
    length = 0
    while (gone(length, from, speed) * Math.sign(speed) < way) length += 4
  }
  return { clocks: at, length }
}

export const planIn = (times: LandingTimes, now: Clocks, sky: boolean, from = 1) => runTo(now, limitsIn(times, sky), 1, from)
export const planOut = (times: LandingTimes, now: Clocks, home: boolean, { speed = 1, from = -speed }: { speed?: number; from?: number } = {}) => runTo(now, limitsOut(times, home), -speed, from)

/** Pressed: what is left runs out at once, one clock with the other. */
export function planHurry(times: LandingTimes, now: Clocks, goal: 0 | 1, there: boolean): FilmPlan<Clocks> {
  const { hurry } = LANDING_TURNS
  const limits = goal === 1 ? limitsIn(times, there) : limitsOut(times, there)
  return {
    length: hurry,
    clocks: (ms) => {
      const share = Math.min(1, ms / hurry)
      const clocks = { ...now, skySince: now.skySince && now.skySince + ms, homeSince: now.homeSince && now.homeSince + ms }
      for (const clock of CLOCKS) {
        const to = goal === 1 ? Math.max(now[clock], limits[clock]) : Math.min(now[clock], limits[clock])
        clocks[clock] = mix(now[clock], to, share)
      }
      return clocks
    },
  }
}
