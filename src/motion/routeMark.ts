/**
 * The one mark that says "this one" among the stops of a drawn route, and goes
 * with the choice: along the line that is drawn between the two stops, so it
 * says where the new one is on the way. Between stops no line joins it fades
 * out at one and in at the other; it never makes a way up.
 *
 *   const mark = createRouteMark<string>('choice')
 *   each frame:
 *     mark.to(chosen, geometry)       // null: nothing is chosen
 *     mark.step(dt)                   // whether it wants another frame
 *     mark.marks(geometry)            // where it is now
 *
 * It remembers how far it has come and between which stops, not where that is:
 * the route may move and grow under it. Sent elsewhere on its way it goes on
 * from where it is, at the speed it has. What a stop's own mark looks like is
 * the caller's: `looks` says how much of which stops' look it has now.
 */
import { measurePath, pathAt, type MeasuredPath, type PathPoint } from './path'
import { LONGEST_FRAME, stepSpring } from './progress'
import { ROUTE_MARK_ROLES, type RouteMarkRole } from './roles'
import { clamp } from './shape'

export type RouteGeometry<T> = {
  /** The stops from one to another along the drawn lines, both included; null where nothing joins them. */
  way: (from: T, to: T) => readonly T[] | null
  /** The line drawn between two neighbours, from the middle of one to the middle of the other; null when it is not on the page. */
  leg: (from: T, to: T) => readonly PathPoint[] | null
}

export type RouteMark<T> = {
  /** Its middle; null at rest, where it is its stop's own mark. */
  at: PathPoint | null
  /** The stop it is at, or on its way to. */
  goal: T
  /** 0 to 1: how much of it is seen. */
  seen: number
  /** How much of each stop's look it has; together 1. */
  looks: ReadonlyMap<T, number>
  /** The stops it has come from or is going to, whose own mark takes over near them. */
  homes: ReadonlySet<T>
}

type Moving<T> = {
  way: readonly T[]
  /** It set out this far along the first leg (a share of it). */
  start: number
  x: number
  v: number
  seen: number
  seenV: number
  leaving: boolean
  looks: Map<T, number>
  homes: Set<T>
}

export function createRouteMark<T>(role: RouteMarkRole) {
  const spec = ROUTE_MARK_ROLES[role]
  let marks: Moving<T>[] = []
  let chosen: T | null = null
  /** How far each stop is picked out from the others, on a spring of its own, so it never jumps whatever is chosen next. */
  const shares = new Map<T, { value: number; velocity: number }>()
  /** With nothing chosen: whether the last one is still picked out. */
  let held = false
  let follow = 1

  const goalOf = (mark: Moving<T>) => mark.way[mark.way.length - 1]
  const standing = (stop: T, seen: number): Moving<T> => ({ way: [stop], start: 0, x: 1, v: 0, seen, seenV: 0, leaving: false, looks: new Map([[stop, 1]]), homes: new Set([stop]) })

  /** Where it is along its way now, or null when that is not on the page. */
  function locate(mark: Moving<T>, geometry: RouteGeometry<T>) {
    const legs: MeasuredPath[] = []
    for (let i = 1; i < mark.way.length; i += 1) {
      const points = geometry.leg(mark.way[i - 1], mark.way[i])
      if (!points || points.length < 2) return null
      legs.push(measurePath(points))
    }
    if (legs.length === 0) return null
    const from = mark.start * legs[0].total
    const length = legs.reduce((sum, leg) => sum + leg.total, 0) - from
    let left = Math.max(0, from + mark.x * length)
    let i = 0
    while (i < legs.length - 1 && left > legs[i].total) left -= legs[i++].total
    const { x, y } = pathAt(legs[i], left)
    return { at: { x, y }, leg: i, share: clamp(left / (legs[i].total || 1)), length }
  }

  function looksNow(mark: Moving<T>): Map<T, number> {
    const share = clamp(mark.x)
    const now = new Map<T, number>()
    for (const [stop, weight] of mark.looks) now.set(stop, weight * (1 - share))
    now.set(goalOf(mark), (now.get(goalOf(mark)) ?? 0) + share)
    return now
  }

  /** Sends it on to `next`, from where it is; false when no line leads there. */
  function send(mark: Moving<T>, next: T, geometry: RouteGeometry<T>): boolean {
    const place = mark.x < 1 ? locate(mark, geometry) : null
    if (!place) {
      const way = geometry.way(goalOf(mark), next)
      if (!way) return false
      Object.assign(mark, standing(goalOf(mark), mark.seen), { seenV: mark.seenV, way, x: way.length > 1 ? 0 : 1 })
      mark.homes.add(next)
      return true
    }
    // Between two stops: on by the one ahead or back by the one behind, whichever way does not double over itself.
    const [behind, ahead] = [mark.way[place.leg], mark.way[place.leg + 1]]
    const [on, back] = [geometry.way(ahead, next), geometry.way(behind, next)]
    if (!on || !back) return false
    const forward = on[1] !== behind && (back[1] === ahead || on.length <= back.length)
    const speed = mark.v * place.length
    const looks = looksNow(mark)
    mark.way = forward ? [behind, ...on] : [ahead, ...back]
    mark.start = forward ? place.share : 1 - place.share
    mark.looks = looks
    mark.homes.add(next)
    mark.x = 0
    const { length } = locate(mark, geometry) ?? { length: 0 }
    // No faster than it can still stop in: it lands, it does not run into the stop.
    mark.v = length > 0 ? Math.min((speed / length) * (forward ? 1 : -1), spec.travel.pace * (1 + spec.travel.tail)) : 0
    return true
  }

  return {
    get chosen() {
      return chosen
    },
    /** Something is still on its way. */
    get moving() {
      return marks.some((mark) => mark.leaving || mark.x < 1 || mark.seen < 1) || (!held && [...shares].some(([stop, { value }]) => value !== (stop === chosen ? 1 : 0)))
    },
    /** The choice, or none: what it picked out stays so until `forget`, for the page to begin its own way back first. */
    to(next: T | null, geometry: RouteGeometry<T>) {
      if (next === chosen) return
      chosen = next
      held = next === null
      const present = marks.find((mark) => !mark.leaving)
      if (next === null) {
        if (present) present.leaving = true
        return
      }
      if (shares.size === 0) shares.set(next, { value: 1, velocity: 0 })
      else if (!shares.has(next)) shares.set(next, { value: 0, velocity: 0 })
      // The one that stood for the last choice, else one still on its way out that can get there.
      for (const mark of present ? [present, ...marks.filter((each) => each !== present)] : marks) {
        if (!send(mark, next, geometry)) continue
        if (present && present !== mark) present.leaving = true
        mark.leaving = false
        return
      }
      if (present) present.leaving = true
      marks.push(standing(next, 0))
    },
    /** There at once. */
    jump(next: T | null) {
      chosen = next
      held = false
      marks = next === null ? [] : [standing(next, 1)]
      shares.clear()
      if (next !== null) shares.set(next, { value: 1, velocity: 0 })
      follow = 1
    },
    /** With nothing chosen: the last one is let go too. */
    forget() {
      held = false
    },
    step(ms: number): boolean {
      const dt = Math.min(LONGEST_FRAME, Math.max(0, ms))
      follow = 1 - Math.exp(-spec.travel.pace * dt)
      for (const mark of marks) {
        if (mark.x < 1) {
          const { value, velocity, arrived } = stepSpring(mark.x, mark.v, 1, spec.travel, dt)
          Object.assign(mark, { x: value, v: velocity })
          if (arrived) Object.assign(mark, standing(goalOf(mark), mark.seen), { seenV: mark.seenV, leaving: mark.leaving })
        }
        const seen = stepSpring(mark.seen, mark.seenV, mark.leaving ? 0 : 1, mark.leaving ? spec.hide : spec.show, dt)
        mark.seen = clamp(seen.value)
        mark.seenV = seen.velocity
      }
      marks = marks.filter((mark) => !(mark.leaving && mark.seen === 0))
      if (!held) {
        for (const [stop, share] of shares) {
          const { value, velocity } = stepSpring(share.value, share.velocity, stop === chosen ? 1 : 0, spec.travel, dt)
          if (value === 0 && stop !== chosen) shares.delete(stop)
          else shares.set(stop, { value: clamp(value), velocity })
        }
      }
      return this.moving
    },
    /** How far `stop` is picked out from the others, 0 to 1. */
    share: (stop: T) => shares.get(stop)?.value ?? 0,
    get shares(): ReadonlyMap<T, number> {
      return new Map([...shares].map(([stop, { value }]) => [stop, value]))
    },
    /** What goes along with it without a way of its own: how much of what is left it does in this frame, 0 to 1. */
    get follow() {
      return follow
    },
    marks(geometry: RouteGeometry<T>): RouteMark<T>[] {
      return marks.map((mark) => ({
        at: mark.x < 1 ? (locate(mark, geometry)?.at ?? null) : null,
        goal: goalOf(mark),
        seen: mark.seen,
        looks: looksNow(mark),
        homes: mark.homes,
      }))
    },
  }
}
