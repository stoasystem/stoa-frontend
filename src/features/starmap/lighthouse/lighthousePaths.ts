/*
 * How the lighthouses' routes are flown between the planets of the subject's
 * tree (stoa-frontend#869). They are always there, so they are drawn with more
 * care than those that show while one is pointed at (`fold/orbitLayout.ts`):
 *
 *   - From the edge of one planet to the edge of the next in one bend, or, where
 *     that runs into something, that bend drawn taut round what is in its way. The
 *     least turning wins, so it comes in without swinging past and back.
 *   - At least a planet's radius clear of every other planet, and over no name; on
 *     a phone too narrow to come round it, straight up to the name of the one it
 *     goes to (the tree breaks lines at names).
 *   - A step two lighthouses share is one line; where they part, the lines leave
 *     the planet apart and keep apart.
 *
 * Pure, in the tree's own coordinates. Where a crowded stage has no such way,
 * the one that gives up the least.
 */
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import type { OrbitNode, OrbitStage, Point } from '@/features/starmap/fold/orbitLayout'
import { ORBIT } from '@/features/starmap/fold/orbitLayout'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'

const ANGLES = 18
const SAMPLES = 40
/** How far each end holds its direction, shares of the way across. */
const HOLDS = [0.25, 0.6]
/** A node's `r` is its planet's with the progress ring, this much wider. */
const RING = 6
/** Kept between two lines, and between a line and a name's box (which has room round the name already), px. */
const LINE_GAP = 12
const NAME_GAP = 0
/** Two lines from one planet leave it at least this far apart, radians. */
const FORK = 0.45

/** How much dearer than the plainest bend one is still tried. */
const WINDING = 10
/** Where none of them is clear: how many are pulled taut, and for how many rounds. */
const SEEDS = 12
const ROUNDS = 60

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

const far = (a: Point, b: Point) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
/** Whether two boxes keep `gap` apart. */
const outside = (one: Box, other: Box, gap: number) =>
  one.right <= other.left - gap || one.left >= other.right + gap || one.bottom <= other.top - gap || one.top >= other.bottom + gap
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** A bend from `a`, leaving at angle `out`, to `b`, met at angle `into` of its edge. */
function bend(a: End, b: End, out: number, into: number, hold: number, holdIn: number): Way {
  const [p0, p3] = [
    { x: a.x + Math.cos(out) * a.r, y: a.y + Math.sin(out) * a.r },
    { x: b.x + Math.cos(into) * b.r, y: b.y + Math.sin(into) * b.r },
  ]
  const across = Math.hypot(p3.x - p0.x, p3.y - p0.y) || 1
  const p1 = { x: p0.x + Math.cos(out) * across * hold, y: p0.y + Math.sin(out) * across * hold }
  const p2 = { x: p3.x + Math.cos(into) * across * holdIn, y: p3.y + Math.sin(into) * across * holdIn }
  const points: Point[] = []
  for (let i = 0; i <= SAMPLES; i += 1) {
    const t = i / SAMPLES
    const u = 1 - t
    const [k0, k1, k2, k3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    points.push({ x: k0 * p0.x + k1 * p1.x + k2 * p2.x + k3 * p3.x, y: k0 * p0.y + k1 * p1.y + k2 * p2.y + k3 * p3.y })
  }
  return wayOf(points, out, into)
}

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
  return { points, out, into, room, cost: turning * 3 + (length / across - 1) * 6 + tight * 100 }
}

export function lighthousePaths(
  steps: readonly RouteStep[],
  nodes: readonly OrbitNode[],
  at: ReadonlyMap<string, Point>,
  { width, height, left, right, station }: OrbitStage,
): Map<string, string> {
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
      if (way.points.some((p) => p.x > box.left - NAME_GAP && p.x < box.right + NAME_GAP && p.y > box.top - NAME_GAP && p.y < box.bottom + NAME_GAP)) cost += box.id === step.to ? 45 : 100
      if (cost >= enough) return cost
    }
    for (const ball of balls) {
      const end = ball.id === step.from || ball.id === step.to
      const clear = end ? ball.r + ORBIT.clear - 1 : clearOf(ball) + 1
      if (outside(way.room, { left: ball.x, right: ball.x, top: ball.y, bottom: ball.y }, clear)) continue
      let near = Infinity
      for (const p of way.points) near = Math.min(near, far(p, ball))
      if (near < clear) cost += 15 + 60 * (1 - near / clear)
      if (cost >= enough) return cost
    }
    for (const other of drawn) {
      const shared = [step.from, step.to].filter((id) => id === other.from || id === other.to)
      for (const id of shared) {
        if (apart(id === step.from ? way.out : way.into, id === other.from ? other.out : other.into) < FORK) cost += 25
      }
      const by = balls.filter((ball) => shared.includes(ball.id))
      const free = way.points.filter((p) => by.every((ball) => far(p, ball) > ball.r + 2 * LINE_GAP))
      const close = free.filter((p) => other.points.some((q) => far(p, q) < LINE_GAP)).length
      if (close > 0) cost += 20 + close
      if (cost >= enough) return cost
    }
    return cost
  }

  /** A way pulled taut like a string, pushed off what it runs into; its ends slide round their planets. */
  const taut = (way: Way, step: RouteStep, a: End, b: End): Way => {
    const points = way.points.map((p) => ({ ...p }))
    const last = points.length - 1
    const about = names.filter((box) => !outside(way.room, box, 60))
    const away = balls
      .filter((ball) => ball.id !== step.from && ball.id !== step.to && !outside(way.room, { left: ball.x, right: ball.x, top: ball.y, bottom: ball.y }, 90))
      .map((ball) => ({ x: ball.x, y: ball.y, r: clearOf(ball) + 2 }))
    away.push(a, b)
    const slide = (end: End, i: number, next: Point) => {
      if (end.r === 0) return
      const d = Math.hypot(next.x - end.x, next.y - end.y) || 1
      points[i] = { x: end.x + ((next.x - end.x) / d) * end.r, y: end.y + ((next.y - end.y) / d) * end.r }
    }
    for (let round = 0; round < ROUNDS; round += 1) {
      for (let i = 1; i < last; i += 1) {
        const p = points[i]
        p.x += ((points[i - 1].x + points[i + 1].x) / 2 - p.x) * 0.5
        p.y += ((points[i - 1].y + points[i + 1].y) / 2 - p.y) * 0.5
        // The last rounds only smooth what the pushing left.
        if (round > ROUNDS - 6) continue
        for (const ball of away) {
          if (Math.abs(p.x - ball.x) >= ball.r || Math.abs(p.y - ball.y) >= ball.r) continue
          const d = far(p, ball) || 1
          if (d >= ball.r) continue
          p.x += ((p.x - ball.x) / d) * (ball.r - d)
          p.y += ((p.y - ball.y) / d) * (ball.r - d)
        }
        for (const box of about) {
          const l = p.x - box.left + NAME_GAP + 2
          const r = box.right + NAME_GAP + 2 - p.x
          const t = p.y - box.top + NAME_GAP + 2
          const u = box.bottom + NAME_GAP + 2 - p.y
          const least = Math.min(l, r, t, u)
          if (least <= 0) continue
          if (least === l) p.x -= l
          else if (least === r) p.x += r
          else if (least === t) p.y -= t
          else p.y += u
        }
      }
      slide(a, 0, points[2])
      slide(b, last, points[last - 2])
    }
    const angle = (end: End, p: Point) => (end.r === 0 ? -Math.PI / 2 : Math.atan2(p.y - end.y, p.x - end.x))
    return wayOf(points, angle(a, points[0]), angle(b, points[last]))
  }

  const bends = new Map<string, (Way & { start: End })[]>()
  const bendsOf = (step: RouteStep, b: End) => {
    const known = bends.get(stepKey(step))
    if (known) return known
    const source = balls.find((ball) => ball.id === step.from)
    // From the ground: lifting off from a few places on it.
    const starts: End[] = source ? [{ ...source, r: source.r + ORBIT.clear }] : [-160, -84, -40, 0, 40, 84, 160].map((d) => ({ x: b.x + d, y: height, r: 0 }))
    const around = Array.from({ length: ANGLES }, (_, i) => (i / ANGLES) * 2 * Math.PI)
    const ways = starts.flatMap((a) =>
      (source ? around : [-Math.PI / 2]).flatMap((out) =>
        around.flatMap((into) => HOLDS.flatMap((hold) => HOLDS.map((holdIn) => ({ ...bend(a, b, out, into, hold, holdIn), start: a })))),
      ),
    )
    ways.sort((one, other) => one.cost - other.cost)
    bends.set(stepKey(step), ways)
    return ways
  }

  const plan = (order: readonly RouteStep[]): number => {
    drawn = []
    let total = 0
    for (const step of order) {
      const target = byId.get(step.to)
      if (!target || drawn.some((other) => stepKey(other) === stepKey(step))) continue
      const b: End = { ...at.get(step.to)!, r: target.r + ORBIT.clear }
      const ways = bendsOf(step, b)
      let best: Way = ways[0]
      let least = Infinity
      const tryOut = (way: Way) => {
        const cost = way.cost + inTheWay(way, step, least - way.cost)
        if (cost < least) [best, least] = [way, cost]
      }
      for (const way of ways) {
        // The dear ones only wind about: the search below does better.
        if (way.cost >= Math.min(least, ways[0].cost + WINDING)) break
        tryOut(way)
      }
      // Not clear, or only by going far round: the cheapest bend through each part of the stage, pulled taut round what is in its way.
      if (least > ways[0].cost + 2) {
        const tried = new Set<string>()
        for (const way of ways) {
          const place = [0.3, 0.6].map((share) => Math.round(way.points[Math.round(SAMPLES * share)].x / 24)).join()
          if (tried.has(place)) continue
          tried.add(place)
          tryOut(taut(way, step, way.start, b))
          if (tried.size >= SEEDS) break
        }
      }
      total += least
      drawn.push({ ...best, ...step })
    }
    return total
  }

  // Which line has first choice matters where they part: the better of both orders.
  const cost = plan(steps)
  const first = drawn
  const forks = steps.some((step, i) => steps.some((other, j) => j > i && other.from === step.from && other.to !== step.to))
  if (forks && plan([...steps].reverse()) >= cost) drawn = first
  const f = (v: number) => Math.round(v * 10) / 10
  // One that comes up to the name of where it goes ends there.
  const shown = (way: Drawn) => {
    const box = names.find((one) => one.id === way.to)!
    const inside = way.points.findIndex((p) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom)
    return inside > 1 ? way.points.slice(0, inside) : way.points
  }
  return new Map(drawn.map((way) => [stepKey(way), `M${shown(way).map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}`]))
}
