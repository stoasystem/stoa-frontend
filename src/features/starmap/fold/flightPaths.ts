/*
 * How every route is flown between the planets of the subject's tree: the one
 * to the next constellation, the ways in and out of the one picked or pointed
 * at (stoa-frontend#877), and the lighthouses' (stoa-frontend#869).
 *
 *   - From the edge of one planet to the edge of the next in one bend, or, where
 *     that runs into something, that bend drawn taut round what is in its way. The
 *     least turning wins, so it comes in without swinging past and back.
 *   - Never over a planet or a name it does not join, and where there is room at
 *     least a planet's radius clear of the planets. Where no bend does, the way is
 *     looked for on a grid of the stage: there is always one, the names of an
 *     orbit stand apart.
 *   - Over the name of one of its own two ends only where it cannot come round it
 *     (a phone): then straight up to it (the tree breaks lines at names).
 *   - A step two routes share is one line; where they part, the lines leave the
 *     planet apart and keep apart.
 *
 * Pure, in the tree's own coordinates.
 */
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import type { OrbitNode, OrbitStage, Point } from '@/features/starmap/fold/orbitLayout'
import { ORBIT } from '@/features/starmap/fold/orbitLayout'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'

const ANGLES = 18
const SAMPLES = 40
/** What each of a bend's four points has of each sample. */
const SHARES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const t = i / SAMPLES
  const u = 1 - t
  return [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const
})
/** How far each end holds its direction, shares of the way across. */
const HOLDS = [0.25, 0.6]
/** A node's `r` is its planet's with the progress ring, this much wider. */
const RING = 6
/** Kept between two lines, and between a line and a name's box (which has room round the name already), px. */
const LINE_GAP = 12
const NAME_GAP = 0.5
/** Two lines from one planet leave it at least this far apart, radians. */
const FORK = 0.45

/** How much dearer than the plainest bend one is still tried. */
const WINDING = 10
/** Where none of them is clear: how many are pulled taut, and for how many rounds. */
const SEEDS = 12
const ROUNDS = 60
/** What crossing a planet or a name off the route costs: more than anything else a way can run into together. */
const CROSSED = 5000
/** What crossing another line costs. */
const CROSSING = 60
/** One that ends at the name of where it goes, sooner than this, is too short to be seen as a line, px. */
const STUB = 32
/** The grid the last resort is looked for on: its cells, and how much dearer one is by a planet, by another line, under an end's own name, px and times. */
const GRID = { cell: 3, byPlanet: 3, byLine: 3, ownName: 8, room: 2 } as const
/** Its way drawn taut: a point every so many px, for how many rounds. */
const FINE = { step: 8, rounds: 160 } as const

type Box = { left: number; right: number; top: number; bottom: number }
type End = Point & { r: number }
type Way = { points: Point[]; cost: number; out: number; into: number; room: Box }
type Drawn = Way & RouteStep

export const stepKey = (step: RouteStep) => `${step.from}>${step.to}`

/** The box a planet's name takes under it. */
export function nameBoxOf(node: OrbitNode, at: Point): Box {
  const top = at.y + node.r + ORBIT.nameGap
  return { left: at.x - node.name.width / 2, right: at.x + node.name.width / 2, top, bottom: top + node.name.height }
}

/** How near a line may come to the middle of a planet it does not join: its edge, and a planet's radius more. */
export const clearOf = (node: { r: number }) => 2 * node.r - RING

const far = (a: Point, b: Point) => {
  const [dx, dy] = [a.x - b.x, a.y - b.y]
  return Math.sqrt(dx * dx + dy * dy)
}
/** How near the stretch from `a` to `b` comes to `c`. */
function nearest(a: Point, b: Point, c: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / long))
  return far({ x: a.x + dx * t, y: a.y + dy * t }, c)
}
/** Whether the stretch from `a` to `b` goes through the box, or by it nearer than `NAME_GAP`. */
function through(a: Point, b: Point, box: Box): boolean {
  if (Math.max(a.x, b.x) <= box.left - NAME_GAP || Math.min(a.x, b.x) >= box.right + NAME_GAP || Math.max(a.y, b.y) <= box.top - NAME_GAP || Math.min(a.y, b.y) >= box.bottom + NAME_GAP) return false
  let [from, to] = [0, 1]
  for (const [at, by, lo, hi] of [[a.x, b.x - a.x, box.left - NAME_GAP, box.right + NAME_GAP], [a.y, b.y - a.y, box.top - NAME_GAP, box.bottom + NAME_GAP]]) {
    if (by === 0) {
      if (at <= lo || at >= hi) return false
      continue
    }
    const [one, other] = [(lo - at) / by, (hi - at) / by]
    from = Math.max(from, Math.min(one, other))
    to = Math.min(to, Math.max(one, other))
  }
  return from < to
}
/** How long a line is until it comes to the box. */
function seen(points: readonly Point[], box: Box): number {
  let length = 0
  for (let i = 1; i < points.length && !through(points[i - 1], points[i], box); i += 1) length += far(points[i - 1], points[i])
  return length
}
/** Whether two lines cross. */
export function cross(one: readonly Point[], other: readonly Point[]): boolean {
  const side = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
  for (let i = 1; i < one.length; i += 1) {
    const [a, b] = [one[i - 1], one[i]]
    for (let j = 1; j < other.length; j += 1) {
      const [p, q] = [other[j - 1], other[j]]
      if (Math.max(a.x, b.x) < Math.min(p.x, q.x) || Math.min(a.x, b.x) > Math.max(p.x, q.x) || Math.max(a.y, b.y) < Math.min(p.y, q.y) || Math.min(a.y, b.y) > Math.max(p.y, q.y)) continue
      if (side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0) return true
    }
  }
  return false
}
const lineOf = (points: readonly Point[]) => `M${points.map((p) => `${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`).join('L')}`
/** Whether two boxes keep `gap` apart. */
const outside = (one: Box, other: Box, gap: number) =>
  one.right <= other.left - gap || one.left >= other.right + gap || one.bottom <= other.top - gap || one.top >= other.bottom + gap
const apart = (a: number, b: number) => {
  const turn = Math.abs(a - b) % (2 * Math.PI)
  return turn > Math.PI ? 2 * Math.PI - turn : turn
}

/** A bend from `a`, leaving at angle `out`, to `b`, met at angle `into` of its edge. Hundreds are weighed for one line and few looked at: its points are made when asked for. */
type Bend = { start: End; cost: number; way: () => Way; /** Pulled taut, once it was: the same whatever else is drawn. */ taut?: Way }
function bend(a: End, b: End, out: number, into: number, hold: number, holdIn: number): Bend {
  const [x0, y0] = [a.x + Math.cos(out) * a.r, a.y + Math.sin(out) * a.r]
  const [x3, y3] = [b.x + Math.cos(into) * b.r, b.y + Math.sin(into) * b.r]
  const across = Math.hypot(x3 - x0, y3 - y0) || 1
  const [x1, y1] = [x0 + Math.cos(out) * across * hold, y0 + Math.sin(out) * across * hold]
  const [x2, y2] = [x3 + Math.cos(into) * across * holdIn, y3 + Math.sin(into) * across * holdIn]
  // As `wayOf` weighs the points.
  let [length, turning, tight, last, x, y] = [0, 0, 0, out, x0, y0]
  for (let i = 1; i <= SAMPLES; i += 1) {
    const [k0, k1, k2, k3] = SHARES[i]
    const nextX = k0 * x0 + k1 * x1 + k2 * x2 + k3 * x3
    const nextY = k0 * y0 + k1 * y1 + k2 * y2 + k3 * y3
    const [dx, dy] = [nextX - x, nextY - y]
    const step = Math.sqrt(dx * dx + dy * dy)
    const heading = Math.atan2(dy, dx)
    const turn = apart(heading, last)
    length += step
    turning += turn
    tight = Math.max(tight, turn / Math.max(step, 4))
    last = heading
    x = nextX
    y = nextY
  }
  let made: Way | null = null
  const way = () =>
    (made ??= wayOf(
      SHARES.map(([k0, k1, k2, k3]): Point => ({ x: k0 * x0 + k1 * x1 + k2 * x2 + k3 * x3, y: k0 * y0 + k1 * y1 + k2 * y2 + k3 * y3 })),
      out,
      into,
    ))
  return { start: a, cost: costOf(turning, length, across, tight), way }
}

const costOf = (turning: number, length: number, across: number, tight: number) => turning * 3 + (length / across - 1) * 6 + tight * 100

/** The way through `points`: dearer the more it turns, the tighter, the longer. */
function wayOf(points: Point[], out: number, into: number): Way {
  let [length, turning, tight, last] = [0, 0, 0, out]
  const room: Box = { left: points[0].x, right: points[0].x, top: points[0].y, bottom: points[0].y }
  for (let i = 1; i < points.length; i += 1) {
    const [before, p] = [points[i - 1], points[i]]
    const step = far(p, before)
    const heading = Math.atan2(p.y - before.y, p.x - before.x)
    const turn = apart(heading, last)
    length += step
    turning += turn
    tight = Math.max(tight, turn / Math.max(step, 4))
    last = heading
    room.left = Math.min(room.left, p.x)
    room.right = Math.max(room.right, p.x)
    room.top = Math.min(room.top, p.y)
    room.bottom = Math.max(room.bottom, p.y)
  }
  const [first, end] = [points[0], points[points.length - 1]]
  const across = Math.hypot(end.x - first.x, end.y - first.y) || 1
  return { points, out, into, room, cost: costOf(turning, length, across, tight) }
}

/** Flies `steps` together, so that they keep apart; and apart from the lines already there, by their steps' keys. */
export type Flights = (steps: readonly RouteStep[], beside?: ReadonlyMap<string, string>) => Map<string, string>

export function flightPaths(nodes: readonly OrbitNode[], at: ReadonlyMap<string, Point>, { width, height, left, right, station }: OrbitStage): Flights {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const stationAt = station && { x: width / 2, y: height - station.up + station.r }
  const names = nodes.map((node) => ({ id: node.id, ...nameBoxOf(node, at.get(node.id)!) }))
  if (station && stationAt) names.push({ id: FOUNDATIONS, left: stationAt.x + station.r, right: stationAt.x + station.right, top: stationAt.y - 10, bottom: stationAt.y + 10 })
  const balls = nodes.map((node) => ({ id: node.id, ...at.get(node.id)!, r: node.r }))
  if (station && stationAt) balls.push({ id: FOUNDATIONS, ...stationAt, r: station.r })
  let drawn: Drawn[] = []

  /** What a way runs into; 0 when it is clear of everything. */
  const inTheWay = (way: Way, step: RouteStep, enough: number): number => {
    let cost = 0
    for (const p of way.points) {
      if (p.x < 6 || p.x > width - 6 || p.y > height) cost += 20
      else if (p.x < left - 14 || p.x > width - right + 6) cost += 0.5
    }
    for (const box of names) {
      if (outside(way.room, box, NAME_GAP)) continue
      if (way.points.some((p, i) => i > 0 && through(way.points[i - 1], p, box))) cost += box.id === step.to ? (seen(way.points, box) < STUB ? 45 + 2 * CROSSING : 45) : box.id === step.from ? 100 : CROSSED
      if (cost >= enough) return cost
    }
    for (const ball of balls) {
      const end = ball.id === step.from || ball.id === step.to
      const clear = end ? ball.r + ORBIT.clear - 1 : clearOf(ball) + 1
      if (outside(way.room, { left: ball.x, right: ball.x, top: ball.y, bottom: ball.y }, clear)) continue
      let near = Infinity
      for (let i = 1; i < way.points.length; i += 1) near = Math.min(near, nearest(way.points[i - 1], way.points[i], ball))
      if (near < clear) cost += 15 + 60 * (1 - near / clear)
      if (!end && near < ball.r + 1) cost += CROSSED
      if (cost >= enough) return cost
    }
    for (const other of drawn) {
      const shared = [step.from, step.to].filter((id) => id === other.from || id === other.to)
      for (const id of shared) {
        if (apart(id === step.from ? way.out : way.into, id === other.from ? other.out : other.into) < FORK) cost += 25
      }
      if (!outside(way.room, other.room, LINE_GAP)) {
        const by = balls.filter((ball) => shared.includes(ball.id))
        const close = way.points.filter((p) => by.every((ball) => far(p, ball) > ball.r + 2 * LINE_GAP) && other.points.some((q) => far(p, q) < LINE_GAP)).length
        if (close > 0) cost += 20 + close
      }
      if (!outside(way.room, other.room, 0) && cross(way.points, other.points)) cost += CROSSING
      if (cost >= enough) return cost
    }
    return cost
  }

  /** A way pulled taut like a string, pushed off what it runs into; its ends slide round their planets. */
  const taut = (way: Way, step: RouteStep, a: End, b: End, rounds = ROUNDS, roomy = true): Way => {
    // Most of what drawing the lines costs is here: plain numbers, not points.
    const last = way.points.length - 1
    const xs = Float64Array.from(way.points, (p) => p.x)
    const ys = Float64Array.from(way.points, (p) => p.y)
    const about = names.filter((box) => !outside(way.room, box, 60))
    const away = balls
      .filter((ball) => ball.id !== step.from && ball.id !== step.to && !outside(way.room, { left: ball.x, right: ball.x, top: ball.y, bottom: ball.y }, 90))
      .map((ball) => ({ x: ball.x, y: ball.y, r: roomy ? clearOf(ball) + 2 : ball.r + 3 }))
    away.push(a, b)
    const slide = (end: End, i: number, next: number) => {
      if (end.r === 0) return
      const [dx, dy] = [xs[next] - end.x, ys[next] - end.y]
      const d = Math.hypot(dx, dy) || 1
      xs[i] = end.x + (dx / d) * end.r
      ys[i] = end.y + (dy / d) * end.r
    }
    for (let round = 0; round < rounds; round += 1) {
      // The last rounds only smooth what the pushing left.
      const push = round <= rounds - 6
      for (let i = 1; i < last; i += 1) {
        let x = xs[i]
        let y = ys[i]
        x += ((xs[i - 1] + xs[i + 1]) / 2 - x) * 0.5
        y += ((ys[i - 1] + ys[i + 1]) / 2 - y) * 0.5
        if (push) {
          for (let k = 0; k < away.length; k += 1) {
            const ball = away[k]
            const dx = x - ball.x
            const dy = y - ball.y
            if (dx >= ball.r || dx <= -ball.r || dy >= ball.r || dy <= -ball.r) continue
            const d = Math.sqrt(dx * dx + dy * dy) || 1
            if (d >= ball.r) continue
            x += (dx / d) * (ball.r - d)
            y += (dy / d) * (ball.r - d)
          }
          for (let k = 0; k < about.length; k += 1) {
            const box = about[k]
            const l = x - box.left + NAME_GAP + 2
            if (l <= 0) continue
            const r = box.right + NAME_GAP + 2 - x
            if (r <= 0) continue
            const t = y - box.top + NAME_GAP + 2
            if (t <= 0) continue
            const u = box.bottom + NAME_GAP + 2 - y
            if (u <= 0) continue
            const least = Math.min(l, r, t, u)
            if (least === l) x -= l
            else if (least === r) x += r
            else if (least === t) y -= t
            else y += u
          }
        }
        xs[i] = x
        ys[i] = y
      }
      slide(a, 0, 2)
      slide(b, last, last - 2)
    }
    const points = way.points.map((_, i): Point => ({ x: xs[i], y: ys[i] }))
    const angle = (end: End, p: Point) => (end.r === 0 ? -Math.PI / 2 : Math.atan2(p.y - end.y, p.x - end.x))
    return wayOf(points, angle(a, points[0]), angle(b, points[last]))
  }

  /** The cheapest way over a grid of the stage, round every planet and name off the route; null when there is none. */
  const search = (step: RouteStep, a: End | null, b: End): Way | null => {
    const { cell } = GRID
    const [cols, rows] = [Math.floor(width / cell) + 1, Math.floor(height / cell) + 1]
    const price = new Float32Array(cols * rows).fill(1)
    const pay = (box: Box, by: number, over: (p: Point) => boolean) => {
      for (let y = Math.max(0, Math.ceil(box.top / cell)); y <= Math.min(rows - 1, Math.floor(box.bottom / cell)); y += 1) {
        for (let x = Math.max(0, Math.ceil(box.left / cell)); x <= Math.min(cols - 1, Math.floor(box.right / cell)); x += 1) {
          if (over({ x: x * cell, y: y * cell })) price[y * cols + x] = Math.max(price[y * cols + x], by)
        }
      }
    }
    const square = (p: Point, r: number): Box => ({ left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r })
    for (const other of drawn) for (const q of other.points) pay(square(q, LINE_GAP), GRID.byLine, (p) => far(p, q) < LINE_GAP)
    for (const ball of balls) {
      const end = ball.id === step.from || ball.id === step.to
      if (!end) pay(square(ball, clearOf(ball)), GRID.byPlanet, (p) => far(p, ball) < clearOf(ball))
      pay(square(ball, ball.r + ORBIT.clear), Infinity, (p) => far(p, ball) < ball.r + (end ? ORBIT.clear - 1 : 1 + GRID.room))
    }
    for (const box of names) {
      const pad = GRID.room
      pay({ left: box.left - pad, right: box.right + pad, top: box.top - pad, bottom: box.bottom + pad }, box.id === step.from || box.id === step.to ? GRID.ownName : Infinity, () => true)
    }
    const spent = new Float64Array(cols * rows).fill(Infinity)
    const back = new Int32Array(cols * rows).fill(-1)
    // In order of cost by whole px: enough to tell ways apart, and no heap.
    const queue: number[][] = []
    const reach = (i: number, cost: number, from: number) => {
      if (cost >= spent[i] || price[i] === Infinity) return
      spent[i] = cost
      back[i] = from
      ;(queue[Math.floor(cost)] ??= []).push(i)
    }
    const pointOf = (i: number): Point => ({ x: (i % cols) * cell, y: Math.floor(i / cols) * cell })
    const edge = (end: End, p: Point): Point => {
      const d = far(p, end) || 1
      return { x: end.x + ((p.x - end.x) / d) * end.r, y: end.y + ((p.y - end.y) / d) * end.r }
    }
    const others = names.filter((box) => box.id !== step.from && box.id !== step.to)
    /** Right by an end's edge, with nothing in between. */
    const rim = (end: End, i: number) => {
      const p = pointOf(i)
      return far(p, end) < end.r + cell * 1.5 && !others.some((box) => through(p, edge(end, p), box))
    }
    const [lo, hi] = [Math.max(1, Math.ceil((left - 14) / cell)), Math.min(cols - 2, Math.floor((width - right + 6) / cell))]
    if (a) {
      for (let i = 0; i < price.length; i += 1) if (rim(a, i)) reach(i, 0, -1)
    } else for (let x = lo; x <= hi; x += 1) reach((rows - 1) * cols + x, Math.abs(x * cell - b.x) / 2, -1)
    let found = -1
    for (let cost = 0; cost < queue.length && found < 0; cost += 1) {
      const here = queue[cost] ?? []
      for (let k = 0; k < here.length; k += 1) {
        const i = here[k]
        if (Math.floor(spent[i]) !== cost) continue
        if (rim(b, i)) {
          found = i
          break
        }
        const [x, y] = [i % cols, Math.floor(i / cols)]
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          if (x + dx < 1 || x + dx > cols - 2 || y + dy < 1 || y + dy >= rows) continue
          const next = i + dy * cols + dx
          reach(next, spent[i] + cell * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1) * price[next] * (x + dx < lo || x + dx > hi ? 2 : 1), i)
        }
      }
    }
    if (found < 0) return null
    const points: Point[] = []
    for (let i = found; i >= 0; i = back[i]) points.unshift(pointOf(i))
    if (a) points.unshift(edge(a, points[0]))
    else points[0] = { x: points[0].x, y: height }
    points.push(edge(b, points[points.length - 1]))
    // A point every so often, for drawing it taut.
    const even: Point[] = []
    for (let i = 0; i < points.length - 1; i += 1) {
      const parts = Math.max(1, Math.round(far(points[i], points[i + 1]) / FINE.step))
      for (let k = 0; k < parts; k += 1) even.push({ x: points[i].x + ((points[i + 1].x - points[i].x) * k) / parts, y: points[i].y + ((points[i + 1].y - points[i].y) * k) / parts })
    }
    even.push(points[points.length - 1])
    return wayOf(even, a ? Math.atan2(even[0].y - a.y, even[0].x - a.x) : -Math.PI / 2, Math.atan2(even[even.length - 1].y - b.y, even[even.length - 1].x - b.x))
  }

  const bends = new Map<string, Bend[]>()
  const bendsOf = (step: RouteStep, b: End) => {
    const known = bends.get(stepKey(step))
    if (known) return known
    const source = balls.find((ball) => ball.id === step.from)
    // From the ground: lifting off from a few places on it.
    const starts: End[] = source ? [{ ...source, r: source.r + ORBIT.clear }] : [-160, -84, -40, 0, 40, 84, 160].map((d) => ({ x: b.x + d, y: height, r: 0 }))
    const around = Array.from({ length: ANGLES }, (_, i) => (i / ANGLES) * 2 * Math.PI)
    const ways = starts.flatMap((a) =>
      (source ? around : [-Math.PI / 2]).flatMap((out) =>
        around.flatMap((into) => HOLDS.flatMap((hold) => HOLDS.map((holdIn) => bend(a, b, out, into, hold, holdIn)))),
      ),
    )
    ways.sort((one, other) => one.cost - other.cost)
    bends.set(stepKey(step), ways)
    return ways
  }

  const plan = (order: readonly RouteStep[], beside: readonly Drawn[]): number => {
    drawn = [...beside]
    let total = 0
    for (const step of order) {
      const target = byId.get(step.to)
      if (!target || drawn.some((other) => stepKey(other) === stepKey(step))) continue
      const b: End = { ...at.get(step.to)!, r: target.r + ORBIT.clear }
      const ways = bendsOf(step, b)
      let best: Way = ways[0].way()
      let least = Infinity
      const tryOut = (way: Way) => {
        const cost = way.cost + inTheWay(way, step, least - way.cost)
        if (cost < least) [best, least] = [way, cost]
      }
      for (const way of ways) {
        // The dear ones only wind about: the search below does better.
        if (way.cost >= Math.min(least, ways[0].cost + WINDING)) break
        tryOut(way.way())
      }
      // Not clear, or only by going far round: the cheapest bend through each part of the stage, pulled taut round what is in its way.
      if (least > ways[0].cost + 2) {
        const tried = new Set<string>()
        for (const bent of ways) {
          const way = bent.way()
          const place = [0.3, 0.6].map((share) => Math.round(way.points[Math.round(SAMPLES * share)].x / 24)).join()
          if (tried.has(place)) continue
          tried.add(place)
          tryOut((bent.taut ??= taut(way, step, bent.start, b)))
          if (tried.size >= SEEDS) break
        }
      }
      if (least >= CROSSED) {
        const source = balls.find((ball) => ball.id === step.from)
        const a = source ? { ...source, r: source.r + ORBIT.clear } : null
        const way = search(step, a, b)
        if (way) {
          tryOut(way)
          for (const roomy of [true, false]) for (const rounds of [FINE.rounds, FINE.rounds / 8]) tryOut(taut(way, step, a ?? { ...way.points[0], r: 0 }, b, rounds, roomy))
        }
      }
      total += least
      drawn.push({ ...best, ...step })
    }
    return total
  }

  // One that comes up to the name of where it goes ends there.
  const shown = (way: Drawn) => {
    const box = names.find((one) => one.id === way.to)!
    const inside = way.points.findIndex((p) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom)
    return inside > 1 ? way.points.slice(0, inside) : way.points
  }
  /** A line drawn before, as the ways are weighed. */
  const drawnBefore = ([key, d]: [string, string]): Drawn[] => {
    const [from, to] = key.split('>')
    const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number)).map(([x, y]) => ({ x, y }))
    const angle = (id: string, p: Point) => {
      const ball = balls.find((one) => one.id === id)
      return ball ? Math.atan2(p.y - ball.y, p.x - ball.x) : -Math.PI / 2
    }
    return points.length < 2 ? [] : [{ ...wayOf(points, angle(from, points[0]), angle(to, points[points.length - 1])), from, to }]
  }

  // Pointed at again, or picked after: the same lines, not flown anew.
  const known = new Map<string, Map<string, string>>()
  return (steps, beside = new Map()) => {
    if (steps.length === 0) return new Map()
    const asked = JSON.stringify([steps.map(stepKey), [...beside]])
    const kept = known.get(asked)
    if (kept) return kept
    const before = [...beside].flatMap(drawnBefore)
    // Which line has first choice matters where they part: the better of both orders.
    const cost = plan(steps, before)
    const first = drawn
    const forks = steps.some((step, i) => steps.some((other, j) => j > i && other.from === step.from && other.to !== step.to))
    if (forks && plan([...steps].reverse(), before) >= cost) drawn = first
    const lines = new Map(drawn.slice(before.length).map((way) => [stepKey(way), lineOf(shown(way))]))
    known.set(asked, lines)
    return lines
  }
}
