/**
 * One thing out of a row, filling the view, dragged or swiped sideways: it goes
 * with the hand, and let go it is either home again or the one beside it is,
 * never somewhere between. Offsets are how far it is drawn from home (px);
 * `zoom` is anything else that is to be back at 0 with it.
 *
 *   pull.aim(x, y, zoom)            // home is there: from here, at the speed it has
 *   pull.grab()                     // held where it is, wherever that is
 *   pull.move(dx, dy, sides)        // with the hand; towards a side with nothing beside it, less and less
 *   pull.release(vx, vy, room, sides)  // -1 or 1: on to that side, so `aim` for its home; 0: back
 *   pull.step(dt)                   // whether it wants another frame
 */
import { offsetFor, pullFor } from './drag'
import { LONGEST_FRAME, stepTowards } from './progress'
import { PULL_ROLES, type PullRole } from './roles'

/** Whether there is one to go on to: before it (it is dragged to the right) and after it. */
export type PullSides = { before: boolean; after: boolean }

/** Nearer than this (px) and slower than this (px/ms) it is home. */
const NEAR = 0.3
const SLOW = 0.004

export function createPull(role: PullRole) {
  const spec = PULL_ROLES[role]
  const at = { x: 0, y: 0, zoom: 0 }
  const speed = { x: 0, y: 0, zoom: 0 }
  let held = false
  let on = false
  /** The hand's own way, before any resistance. */
  let hand = { x: 0, y: 0 }
  /** Caught this far from home. */
  let caught = 0

  /** Followed one to one towards a side there is something on, resisted towards any other. */
  const across = (way: number, { before, after }: PullSides) => ((way > 0 ? before : after) ? way : -Math.sign(way) * offsetFor(-Math.abs(way), 0, spec.give.x))
  const down = (way: number) => -Math.sign(way) * offsetFor(-Math.abs(way), 0, spec.give.y)

  return {
    get x() {
      return at.x
    },
    get y() {
      return at.y
    },
    get zoom() {
      return at.zoom
    },
    get held() {
      return held
    },
    /** `on`: on its way to another one, further than back home. */
    aim(x: number, y: number, zoom: number, goesOn = false) {
      Object.assign(at, { x, y, zoom })
      hand = { x, y }
      on = goesOn
    },
    /** From standing still. */
    reset() {
      Object.assign(speed, { x: 0, y: 0, zoom: 0 })
      held = false
      on = false
    },
    grab(sides: PullSides) {
      if (held) return
      held = true
      Object.assign(speed, { x: 0, y: 0, zoom: 0 })
      caught = Math.abs(at.x)
      const free = at.x > 0 ? sides.before : sides.after
      hand = {
        x: free ? at.x : -Math.sign(at.x) * pullFor(-Math.abs(at.x), spec.give.x),
        y: -Math.sign(at.y) * pullFor(-Math.abs(at.y), spec.give.y),
      }
    },
    move(dx: number, dy: number, sides: PullSides) {
      const before = { x: across(hand.x, sides), y: down(hand.y) }
      hand = { x: hand.x + dx, y: hand.y + dy }
      // By as much as the hand's place says, from where it is: caught far out it does not jump into the resistance.
      at.x += across(hand.x, sides) - before.x
      at.y += down(hand.y) - before.y
    },
    /** Let go without having been moved: on its way again. */
    letGo() {
      held = false
    },
    /** Let go at `vx`, `vy` px/ms in a view `room` px wide. */
    release(vx: number, vy: number, room: number, sides: PullSides): -1 | 0 | 1 {
      held = false
      Object.assign(speed, { x: vx, y: vy, zoom: 0 })
      const reach = at.x + vx * spec.turn.throwMs
      // One caught on its way from its neighbour is nearer to that one only past half way.
      const least = Math.max(spec.turn.leastPx, room * spec.turn.share, caught / 2)
      caught = 0
      if (Math.abs(reach) < least || Math.sign(reach) !== Math.sign(at.x)) return 0
      if (reach > 0) return sides.before ? -1 : 0
      return sides.after ? 1 : 0
    },
    step(ms: number): boolean {
      if (held) return true
      const dt = Math.min(LONGEST_FRAME, Math.max(0, ms))
      const { pace } = on ? spec.on : spec.back
      for (const axis of ['x', 'y', 'zoom'] as const) {
        const next = stepTowards(at[axis], speed[axis], 0, pace, dt)
        at[axis] = next.value
        speed[axis] = next.velocity
      }
      // The zoom counts by what it does to something a screen wide.
      const off = Math.hypot(at.x, at.y, at.zoom * 700)
      const pacePx = Math.hypot(speed.x, speed.y, speed.zoom * 700)
      if (off >= NEAR || pacePx >= SLOW) return true
      Object.assign(at, { x: 0, y: 0, zoom: 0 })
      this.reset()
      return false
    },
  }
}

export type Pull = ReturnType<typeof createPull>
