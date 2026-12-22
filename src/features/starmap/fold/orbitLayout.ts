/*
 * The subject's constellations as planets over the subject's own planet (the
 * user, 2026-12-22: the tree looked like a big brace; knowledge is planets,
 * and what joins them is space routes). Pure; `ConstellationTree.tsx` draws it.
 *
 *   - The ground is the subject's planet at the foot of the stage. The further
 *     a constellation builds on others, the higher its orbit; those in the fog
 *     are above all the others, the horizon chapters above everything.
 *   - A planet's name stands under it. An orbit whose names do not fit side by
 *     side becomes two or more, taken in turns, so nothing runs sideways out of
 *     the stage; a stage too low for its orbits scrolls up.
 *   - A route lifts off (from the ground, the Foundations station, or the planet it builds on) and
 *     comes in along the orbit. Of a few ways to fly it takes the one that
 *     passes over the fewest names and planets. Only a few are ever shown at once,
 *     so routes do not keep clear of each other.
 */
import { FOUNDATIONS, type PlacedNode } from '@/features/starmap/fold/foldTree'

export type Point = { x: number; y: number }

export type OrbitNode = Pick<PlacedNode, 'id' | 'x' | 'y' | 'from' | 'band'> & {
  /** The planet's radius with its progress ring. */
  r: number
  /** The box its name takes under it. */
  name: { width: number; height: number }
  /** Everything it builds on, not only what it hangs from: each stands on a lower orbit. */
  needs?: readonly string[]
}

export type OrbitStage = {
  width: number
  height: number
  /** Kept free at the sides for the map's own buttons. */
  left: number
  right: number
  /** The Foundations station over the middle of the ground, with its name: how high it reaches, its radius, how far it goes to each side. */
  station: { up: number; r: number; left: number; right: number } | null
}

export type OrbitLayout = {
  /** The drawing's height; more than the stage's when it scrolls. */
  height: number
  at: Map<string, Point>
  /** One line per orbit, lowest first. */
  orbits: string[]
  /** The route to each planet from what it hangs from. */
  routes: Map<string, string>
  /** A route between any two: null is the ground, `FOUNDATIONS` the station. */
  fly: (from: string | null, to: string) => string
  /** The way out from a planet to one it leads to (#867): also in one plain bow, whichever passes over the least. */
  flyOut: (from: string, to: string) => string
}

export const ORBIT = {
  /** Under a planet, before its name. */
  nameGap: 5,
  /** Between two names side by side, and between a planet and the name above it. */
  aside: 14,
  above: 8,
  /** The least two orbits stand apart, and how much further in a high stage. */
  least: 58,
  spare: 90,
  /** How far an orbit falls from the middle to the sides, share of the width. */
  fall: 0.08,
  fallMax: 84,
  /** Over the highest planet: room for a way out to pass above it. */
  top: 34,
  /** A route stops this far from a planet. */
  clear: 5,
} as const

const STEPS = 44
/** Narrower than this a way out only bows a little. */
const NARROW = 600
const STRAY = 56
const f = (v: number) => Math.round(v * 10) / 10
const lineOf = (points: readonly Point[]) => `M${points.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}`

/**
 * What each node stands over: what it hangs from, and everything else it builds on.
 *
 * Left out: one in the fog under one in view (its school year places it, and its route is drawn dash-dotted),
 * and one that itself builds on this node (the courses hold a few such loops): what a node hangs from wins,
 * then the order given.
 */
function lowerOf(nodes: readonly OrbitNode[]): Map<string, string[]> {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const far = (id: string) => ['fog', 'horizon'].includes(byId.get(id)!.band)
  const lower = new Map(nodes.map((node) => [node.id, node.from && byId.has(node.from) ? [node.from] : []]))
  const standsOver = (id: string, other: string): boolean => {
    const seen = new Set<string>()
    const open = [id]
    while (open.length > 0) {
      const at = open.pop()!
      if (at === other) return true
      if (seen.has(at)) continue
      seen.add(at)
      open.push(...lower.get(at)!)
    }
    return false
  }
  for (const node of nodes) {
    for (const need of node.needs ?? []) {
      if (!byId.has(need) || lower.get(node.id)!.includes(need)) continue
      if (far(need) && !far(node.id)) continue
      if (!standsOver(need, node.id)) lower.get(node.id)!.push(need)
    }
  }
  return lower
}

/** Each node's orbit level, from 1: over all it builds on; the fog over all in view, the horizon over all. */
function levelsOf(nodes: readonly OrbitNode[]): Map<string, number> {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const lower = lowerOf(nodes)
  const climb = (fogFloor: number) => {
    const level = new Map<string, number>()
    const of = (id: string): number => {
      const known = level.get(id)
      if (known !== undefined) return known
      const own = Math.max(byId.get(id)!.band === 'fog' ? fogFloor : 1, ...lower.get(id)!.map((below) => of(below) + 1))
      level.set(id, own)
      return own
    }
    for (const node of nodes) of(node.id)
    return level
  }
  // The fog starts over the highest in view that does not itself stand over the fog.
  const overFog = (id: string): boolean => byId.get(id)!.band === 'fog' || lower.get(id)!.some(overFog)
  const flat = climb(1)
  const near = Math.max(0, ...nodes.filter((node) => node.band !== 'horizon' && !overFog(node.id)).map((node) => flat.get(node.id)!))
  const level = climb(near + 1)
  const top = Math.max(0, ...nodes.filter((node) => node.band !== 'horizon').map((node) => level.get(node.id)!))
  for (const node of nodes) if (node.band === 'horizon') level.set(node.id, top + 1)
  return level
}

const roomOf = (node: OrbitNode) => Math.max(node.name.width, node.r * 2) + ORBIT.aside
const widthOf = (nodes: readonly OrbitNode[]) => nodes.reduce((sum, node) => sum + roomOf(node), 0)

/** Neighbours as near to where they want to be as their names allow, inside `lo`..`hi`. */
function spread(nodes: readonly OrbitNode[], want: readonly number[], lo: number, hi: number): number[] {
  const x = [...want]
  const gap = (i: number) => (roomOf(nodes[i - 1]) + roomOf(nodes[i])) / 2
  for (let round = 0; round < 60; round += 1) {
    for (let i = 1; i < x.length; i += 1) {
      const miss = gap(i) - (x[i] - x[i - 1])
      if (miss > 0) {
        x[i - 1] -= miss / 2
        x[i] += miss / 2
      }
    }
  }
  const half = (i: number) => roomOf(nodes[i]) / 2
  for (let i = 0; i < x.length; i += 1) x[i] = Math.max(x[i], i === 0 ? lo + half(0) : x[i - 1] + gap(i))
  for (let i = x.length - 1; i >= 0; i -= 1) x[i] = Math.min(x[i], i === x.length - 1 ? hi - half(i) : x[i + 1] - gap(i + 1))
  return x
}

export function orbitLayout(nodes: readonly OrbitNode[], stage: OrbitStage): OrbitLayout {
  const lo = stage.left
  const hi = stage.width - stage.right
  const level = levelsOf(nodes)
  // In the order the tree is read, so what builds on a planet stands a little further on, not straight over its
  // name; the horizon chapters across from what they build on.
  const [first, last] = [Math.min(...nodes.map((node) => node.x)), Math.max(...nodes.map((node) => node.x))]
  const near = nodes.filter((node) => node.band !== 'horizon')
  const share = new Map(near.map((node, i) => [node.id, near.length > 1 ? i / (near.length - 1) : 0.5]))
  for (const node of nodes) if (node.band === 'horizon') share.set(node.id, last > first ? (node.x - first) / (last - first) : 0.5)
  let orbits: OrbitNode[][] = []
  for (let l = 1; l <= Math.max(0, ...level.values()); l += 1) {
    const on = nodes.filter((node) => level.get(node.id) === l).sort((a, b) => share.get(a.id)! - share.get(b.id)!)
    if (on.length === 0) continue
    let turns = 1
    const split = () => Array.from({ length: turns }, (_, k) => on.filter((_, i) => i % turns === k))
    while (turns < on.length && split().some((part) => widthOf(part) > hi - lo)) turns += 1
    orbits.push(...split())
  }

  // How high each orbit stands over the ground: enough that no name comes down on a planet below it, more when the
  // stage is high.
  const middle = stage.width / 2
  const fall = Math.min(ORBIT.fallMax, stage.width * ORBIT.fall)
  const sag = (x: number) => fall * ((x - middle) / middle) ** 2
  const under = (node: OrbitNode) => node.r + ORBIT.nameGap + node.name.height + ORBIT.above
  const half = (node: OrbitNode) => Math.max(node.name.width / 2, node.r)
  const stack = (all: readonly OrbitNode[][]) => {
    const x = new Map<string, number>()
    for (const orbit of all) spread(orbit, orbit.map((node) => lo + 40 + (hi - lo - 80) * share.get(node.id)!), lo, hi).forEach((at, k) => x.set(orbit[k].id, at))
    const ups: number[] = []
    all.forEach((orbit, i) => {
      let up = i === 0 ? 0 : ups[i - 1] + ORBIT.least
      for (const node of orbit) {
        const own = x.get(node.id)!
        const { station } = stage
        const overStation = station !== null && own + half(node) > middle - station.left && own - half(node) < middle + station.right
        up = Math.max(up, sag(own) + under(node) + (overStation ? station.up : 0))
        for (let below = 0; below < i; below += 1) {
          for (const other of all[below]) {
            const at = x.get(other.id)!
            if (Math.abs(at - own) < half(node) + half(other)) up = Math.max(up, ups[below] - sag(at) + other.r + sag(own) + under(node))
          }
        }
      }
      ups.push(up)
    })
    const need = Math.max(0, ...all.flatMap((orbit, i) => orbit.map((node) => ups[i] - sag(x.get(node.id)!) + node.r))) + ORBIT.top
    return { x, ups, need }
  }
  let stacked = stack(orbits)
  // A stage a little too low: the horizon chapters join the highest orbit of the fog where they fit.
  if (stacked.need > stage.height && orbits.length > 1 && orbits[orbits.length - 1].every((node) => node.band === 'horizon')) {
    const joined = [...orbits[orbits.length - 2], ...orbits[orbits.length - 1]].sort((a, b) => share.get(a.id)! - share.get(b.id)!)
    if (widthOf(joined) <= hi - lo) {
      orbits = [...orbits.slice(0, -2), joined]
      stacked = stack(orbits)
    }
  }
  const height = Math.max(stage.height, Math.ceil(stacked.need))
  const spare = Math.min(ORBIT.spare, (height - stacked.need) / Math.max(1, orbits.length))
  const at = new Map<string, Point>()
  const lines: string[] = []
  orbits.forEach((orbit, i) => {
    const up = stacked.ups[i] + spare * (i + 0.5)
    for (const node of orbit) at.set(node.id, { x: stacked.x.get(node.id)!, y: height - up + sag(stacked.x.get(node.id)!) })
    lines.push(lineOf(Array.from({ length: 49 }, (_, k) => ({ x: (stage.width * k) / 48, y: height - up + sag((stage.width * k) / 48) }))))
  })

  const byId = new Map(nodes.map((node) => [node.id, node]))
  /** The names and planets a point is over, leaving out the two the route joins (their names still count). */
  const over = (p: Point, ends: readonly (string | null)[]) => {
    const { station } = stage
    let hits = station && p.y > height - station.up - 4 && p.x > stage.width / 2 - station.left - 5 && p.x < stage.width / 2 + station.right + 5 ? 1 : 0
    for (const node of nodes) {
      const c = at.get(node.id)!
      const dy = p.y - c.y
      if (dy > node.r && dy < node.r + ORBIT.nameGap + node.name.height + 2 && Math.abs(p.x - c.x) < node.name.width / 2 + 3) hits += 1
      else if (!ends.includes(node.id) && Math.hypot(p.x - c.x, dy) < node.r + 5) hits += 1
    }
    return hits
  }
  const curve = (a: Point, b: Point, ra: number, rb: number, lift: number, reach: number): Point[] => {
    const c1 = { x: a.x, y: a.y + (b.y - a.y) * lift }
    const c2 = { x: b.x + reach, y: b.y + Math.sign(a.y - b.y) * 6 }
    const points: Point[] = []
    for (let i = 0; i <= STEPS; i += 1) {
      const t = i / STEPS
      const u = 1 - t
      const mix = (k: 'x' | 'y') => u * u * u * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * b[k]
      const p = { x: mix('x'), y: mix('y') }
      if ((ra === 0 || Math.hypot(p.x - a.x, p.y - a.y) > ra) && Math.hypot(p.x - b.x, p.y - b.y) > rb) points.push(p)
    }
    return points
  }
  /** One bow from a to b, `bend` of the distance to its left (or right, below 0). */
  const bow = (a: Point, b: Point, ra: number, rb: number, bend: number): Point[] => {
    const c = { x: (a.x + b.x) / 2 + (b.y - a.y) * bend * 2, y: (a.y + b.y) / 2 - (b.x - a.x) * bend * 2 }
    return Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS
      const mix = (k: 'x' | 'y') => (1 - t) * (1 - t) * a[k] + 2 * (1 - t) * t * c[k] + t * t * b[k]
      return { x: mix('x'), y: mix('y') }
    }).filter((p) => Math.hypot(p.x - a.x, p.y - a.y) > ra && Math.hypot(p.x - b.x, p.y - b.y) > rb)
  }
  const way = (from: string | null, to: string, bows = false): Point[] => {
    const target = byId.get(to)
    const b = at.get(to)
    if (!target || !b) return []
    const { station } = stage
    const source = from === null ? undefined : from === FOUNDATIONS ? (station ?? undefined) : byId.get(from)
    const start = from === null || !source ? undefined : from === FOUNDATIONS && station ? { x: stage.width / 2, y: height - station.up + station.r } : at.get(from)
    let best: { points: Point[]; cost: number } | null = null
    // A way out ends in an arrowhead: its end must not be under a name.
    const arrives = (points: readonly Point[]) => (bows ? points.slice(-4).reduce((sum, p) => sum + over(p, [from, to]), 0) * 12 : 0)
    // Nor may it sweep far out to a side: on a phone it would leave the stage and not be seen to arrive.
    const strays = (points: readonly Point[], a: Point, z: Point) =>
      bows && stage.width < NARROW ? Math.max(0, ...points.map((p) => Math.max(Math.min(a.x, z.x) - p.x, p.x - Math.max(a.x, z.x)) - STRAY)) * 2 : 0
    const weight = bows && stage.width < NARROW ? 9 : 4
    if (bows && start && source) {
      for (const bend of [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2, ...(stage.width < NARROW ? [] : [0.3, -0.3, 0.42, -0.42])]) {
        const points = bow(start, b, source.r + ORBIT.clear, target.r + ORBIT.clear, bend)
        if (points.length < 2) continue
        const hits = points.reduce((sum, p) => sum + over(p, [from, to]) + (p.x < 6 || p.x > stage.width - 6 || p.y < 4 ? 4 : 0), 0)
        const cost = hits * weight + Math.abs(bend) * 12 + arrives(points) + strays(points, start, b)
        if (!best || cost < best.cost) best = { points, cost }
      }
    }
    const starts = start ? [start] : [30, 54, 84, 120, 160].flatMap((d) => [-d, d]).map((d) => ({ x: b.x + d, y: height }))
    for (const a of starts) {
      if (a.x < 4 || a.x > stage.width - 4) continue
      const sides = start ? [-1, 1] : [Math.sign(a.x - b.x)]
      for (const sideways of sides) {
        for (const reach of start ? (bows ? [28, 50, 80, 100, 124] : [28, 50, 80, 124]) : [Math.abs(a.x - b.x) * 0.75]) {
          for (const lift of bows ? [0.1, 0.3, 0.6, 0.9] : [0.3, 0.6, 0.9]) {
            const whole = curve(a, b, source ? source.r + ORBIT.clear : 0, target.r + ORBIT.clear, lift, sideways * reach)
            // A way out stops where it first reaches the planet, not round its far side.
            const gap = bows ? whole.findIndex((p, i) => i > 0 && Math.hypot(p.x - whole[i - 1].x, p.y - whole[i - 1].y) > target.r) : -1
            const points = gap > 0 ? whole.slice(0, gap) : whole
            if (points.length < 2) continue
            const hits = points.reduce((sum, p) => sum + over(p, [from, to]) + (p.x < 6 || p.x > stage.width - 6 ? 4 : p.x < lo - 14 || p.x > hi + 6 ? 0.4 : 0), 0)
            // The way round is dearer than the straight one; toward the middle first, where the ground is.
            const turn = start ? (Math.sign(a.x - b.x) === -sideways ? 3 : 0) + reach / 60 : Math.abs(a.x - b.x) / 40 + ((a.x - b.x) * (stage.width / 2 - b.x) < 0 ? 0.6 : 0)
            const cost = hits * weight + turn + arrives(points) + (start ? strays(points, start, b) : 0)
            if (!best || cost < best.cost) best = { points, cost }
          }
        }
      }
    }
    return best?.points ?? []
  }
  const routes = new Map<string, string>()
  const known = (id: string | null) => (id !== null && (byId.has(id) || (id === FOUNDATIONS && stage.station !== null)) ? id : null)
  for (const node of nodes) {
    if (node.band === 'horizon') continue
    const points = way(known(node.from), node.id)
    if (points.length < 2) continue
    routes.set(node.id, lineOf(points))
  }
  const fly = (from: string | null, to: string) => {
    const target = byId.get(to)
    if (target && target.band !== 'horizon' && known(target.from) === known(from) && routes.has(to)) return routes.get(to)!
    const points = way(known(from), to)
    return points.length < 2 ? '' : lineOf(points)
  }
  const flyOut = (from: string, to: string) => {
    const points = way(known(from), to, true)
    return points.length < 2 ? '' : lineOf(points)
  }
  return { height, at, orbits: lines, routes, fly, flyOut }
}
