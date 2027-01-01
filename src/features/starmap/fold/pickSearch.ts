/*
 * The search behind `pickLayout.ts`: where the planets of a picked constellation
 * go along their orbits. Places are tried at random, first freely and then ever
 * more closely (simulated annealing), always from the same seeds, so the same
 * pick is always drawn the same way. What is weighed is what is drawn
 * (`pickLines.ts`). Pure.
 */
import { stepKey } from '@/features/starmap/fold/flightPaths'
import { ORBIT, type OrbitLayout, type OrbitNode, type Point } from '@/features/starmap/fold/orbitLayout'
import type { PickJob } from '@/features/starmap/fold/pickLayout'
import { apart, crossing, fieldOf, lineFinder, type Curve, type Ends, type Field } from '@/features/starmap/fold/pickLines'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'

export const SEARCH = {
  /** How far one on the routes goes at most, and a faded one that makes way, px. */
  reach: { wide: { route: 230, aside: 200 }, phone: { route: 110, aside: 90 } },
  /** How finely places are told apart, px. */
  grid: 4,
  /** Places tried from one seed, and after how many of them whoever runs it may take a breath. */
  rounds: 350,
  breath: 8,
  /** How much worse a place it goes on from, at first and at last. */
  warm: [2, 0.05],
  /** Lines that cross, by how many of the two are not direct. */
  crossed: [10, 3, 2],
  /** What a line further back counts for. */
  back: 0.4,
  /** Two lines leave a planet this far apart, radians, or pay for what is missing, by how many of the two are not direct. */
  fork: 0.75,
  forked: [7, 2.2, 1],
  /** Two lines that run side by side nearer than this, px; what each stretch of it costs. */
  along: 10,
  bundled: 0.5,
  /** All that comes before it, or all it leads to, on one side of it, on a phone: there it has no room to spread. */
  oneSided: 2,
} as const

type Places = readonly number[]
type Edge = Ends & { step: RouteStep }

/** A row of numbers between 0 and 1 that is the same for the same seed. */
function randomFrom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const seedOf = (text: string, time: number) => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7 + time * 977)

/** Where on their orbits they may stand. */
function orbitRules(field: Field, nodes: readonly OrbitNode[], sky: OrbitLayout, me: number, pin: number, reachOf: (i: number) => number) {
  const { count, stage, half, below, r, orbitOf, yAt } = field
  const home = nodes.map((node) => sky.at.get(node.id)!)
  const homeX = home.map((p) => Math.round(p.x))
  const index = new Map(nodes.map((node, i) => [node.id, i]))
  const needs = nodes.map((node) => (node.needs ?? []).flatMap((id) => index.get(id) ?? []))
  const room = (a: number, b: number) => Math.min(half[a] + half[b] + ORBIT.aside, Math.abs(home[a].x - home[b].x))
  const allowed = (i: number, x: number) =>
    (i === me ? x === pin : Math.abs(x - home[i].x) <= reachOf(i) + 1) &&
    x - half[i] >= Math.min(stage.left, home[i].x - half[i]) &&
    x + half[i] <= Math.max(stage.width - stage.right, home[i].x + half[i])

  /** `i` at `x`, its neighbours on the orbit pushed along as far as they must; null where they may not go. */
  const put = (at: Places, i: number, x: number): number[] | null => {
    const next = [...at]
    // In steps: the lines of a place looked at before are known.
    next[i] = i === me ? pin : homeX[i] + SEARCH.grid * Math.round((x - homeX[i]) / SEARCH.grid)
    const orbit = orbitOf[i]
    const k = orbit.indexOf(i)
    for (let j = k + 1; j < orbit.length; j += 1) next[orbit[j]] = Math.max(next[orbit[j]], Math.ceil(next[orbit[j - 1]] + room(orbit[j - 1], orbit[j])))
    for (let j = k - 1; j >= 0; j -= 1) next[orbit[j]] = Math.min(next[orbit[j]], Math.floor(next[orbit[j + 1]] - room(orbit[j + 1], orbit[j])))
    return orbit.every((j) => next[j] === at[j] || allowed(j, next[j])) ? next : null
  }

  const overOther = (at: Places, i: number): boolean => {
    const y = yAt(i, at[i])
    for (let j = 0; j < count; j += 1) {
      if (i === j || Math.abs(at[i] - at[j]) >= half[i] + half[j] || orbitOf[i].includes(j)) continue
      const other = yAt(j, at[j])
      const [upper, lower, gap] = y < other ? [i, j, other - y] : [j, i, y - other]
      if (gap < below[upper] + r[lower] + ORBIT.above / 2) return true
    }
    const { station } = stage
    return station !== null && at[i] + half[i] > stage.width / 2 - station.left && at[i] - half[i] < stage.width / 2 + station.right && y + below[i] > stage.height - station.up
  }
  /** Whether nothing lies on anything of another orbit, and what comes before still stands lower; what stands as in `than` held then. */
  const holds = (at: Places, than: Places): boolean => {
    for (let i = 0; i < count; i += 1) if (at[i] !== than[i] && overOther(at, i)) return false
    for (let i = 0; i < count; i += 1) {
      for (const j of needs[i]) {
        if (at[i] === than[i] && at[j] === than[j]) continue
        if (yAt(j, at[j]) - yAt(i, at[i]) < Math.min(r[j], home[j].y - home[i].y)) return false
      }
    }
    return true
  }
  return { home, put, holds }
}

/** What two lines cost each other: crossing, leaving a planet too close together, running side by side. */
function pairCosts(edges: readonly Edge[]) {
  const known = new Map<number, number>()
  const kinds = edges.map((one, i) => edges.map((other, j) => {
    const hubs = [[one.from, other.from, 0, 0], [one.from, other.to, 0, 1], [one.to, other.from, 1, 0], [one.to, other.to, 1, 1]].filter(([p, q]) => i !== j && p === q)
    const kind = (one.direct ? 0 : 1) + (other.direct ? 0 : 1)
    return { crossed: SEARCH.crossed[kind], forked: SEARCH.forked[kind], bundled: SEARCH.bundled * [1, 0.4, 0.2][kind], hubs }
  }))
  const beside = (p: Curve, q: Curve, hubs: readonly number[][]): number => {
    if (p.box.left > q.box.right + SEARCH.along || q.box.left > p.box.right + SEARCH.along || p.box.top > q.box.bottom + SEARCH.along || q.box.top > p.box.bottom + SEARCH.along) return 0
    let close = 0
    for (let i = 1; i < p.xs.length; i += 2) {
      const [x, y] = [p.xs[i], p.ys[i]]
      if (hubs.some(([, , end]) => Math.hypot(x - (end === 0 ? p.xs[0] : p.xs[p.xs.length - 1]), y - (end === 0 ? p.ys[0] : p.ys[p.ys.length - 1])) < 30)) continue
      for (let j = 0; j < q.xs.length; j += 1) {
        if (Math.abs(q.xs[j] - x) < SEARCH.along && Math.abs(q.ys[j] - y) < SEARCH.along) {
          close += 1
          break
        }
      }
    }
    return close
  }
  return (i: number, p: Curve, j: number, q: Curve): number => {
    const key = p.id < q.id ? p.id * 0x4000000 + q.id : q.id * 0x4000000 + p.id
    const before = known.get(key)
    if (before !== undefined) return before
    const { crossed, forked, bundled, hubs } = kinds[i][j]
    let cost = (crossing(p, q) ? crossed : 0) + beside(p, q, hubs) * bundled
    for (const [, , mine, its] of hubs) {
      const angle = apart(mine === 0 ? p.out : p.into, its === 0 ? q.out : q.into)
      if (angle < SEARCH.fork) cost += (SEARCH.fork - angle) * forked
    }
    known.set(key, cost)
    return cost
  }
}

/** A line as it is drawn: one that comes up to the name of where it goes ends there, its arrow in sight. */
function pathOf({ xs, ys, named }: Curve, { nameHalf, foot, below, yAt }: Field, to: number, at: Places): string | null {
  const y = yAt(to, at[to])
  let last = xs.length
  if (named) {
    const behind = (p: number) => Math.abs(xs[p] - at[to]) < nameHalf[to] + 2 && ys[p] > y + foot[to] - 6 && ys[p] < y + below[to] + 5
    if (behind(last - 1)) last = xs.findIndex((_, p) => behind(p))
  }
  if (last < 2) return null
  return `M${Array.from({ length: last }, (_, p) => `${Math.round(xs[p] * 10) / 10} ${Math.round(ys[p] * 10) / 10}`).join('L')}`
}

type Weighed = { at: Places; ways: Curve[][]; taken: Curve[]; cost: number }

/** What was found from one seed. */
export type Found = {
  at: ReadonlyMap<string, Point>
  /** The lines there, by their steps: of those that found a clear way. */
  lines: ReadonlyMap<string, string>
  /** How many did not. */
  unclear: number
}

/** Looks for places from one seed, and draws the lines there; it stops for breath on the way. */
export function* search({ nodes, sky, stage, picked, drawing, now, wide }: PickJob, time: number): Generator<void, Found> {
  const field = fieldOf(nodes, sky, stage)
  const index = new Map(nodes.map((node, i) => [node.id, i]))
  const me = index.get(picked)!
  const edgesOf = (steps: readonly RouteStep[]): Edge[] =>
    steps.flatMap((step) => {
      const [from, to] = [index.get(step.from), index.get(step.to)]
      return from === undefined || to === undefined ? [] : [{ step, from, to, direct: from === me || to === me }]
    })
  // The direct ones first: they have the first choice.
  const routes = edgesOf(drawing.routes).sort((a, b) => Number(b.direct) - Number(a.direct))
  const edges = [...routes, ...edgesOf(drawing.faint)]
  const count = routes.length
  const onRoute = new Set(routes.flatMap(({ from, to }) => [from, to]))
  const direct = new Set(routes.filter((edge) => edge.direct).flatMap(({ from, to }) => [from, to]))
  const reach = SEARCH.reach[wide ? 'wide' : 'phone']
  const homeX = nodes.map((node) => Math.round(sky.at.get(node.id)!.x))
  const pin = Math.round(now?.get(picked)?.x ?? homeX[me])
  const { home, put, holds } = orbitRules(field, nodes, sky, me, pin, (i) => (onRoute.has(i) ? reach.route : reach.aside))
  const finder = lineFinder(field, edges)
  const pairCost = pairCosts(edges)

  const known = edges.map(() => new Map<number, Curve[]>())
  const waysOf = (k: number, at: Places): Curve[] => {
    let [one, other] = [0x811c9dc5, 7]
    for (const i of finder.near[k]) {
      const x = finder.matters(k, at, i) ? at[i] : -9999
      one = Math.imul(one ^ x, 0x01000193)
      other = Math.imul(other + x, 0x5bd1e995)
    }
    const key = (one >>> 0) * 0x100000 + (other & 0xfffff)
    let ways = known[k].get(key)
    if (!ways) known[k].set(key, (ways = finder.waysOf(k, at)))
    return ways
  }

  /** Each line takes the way that costs least beside those of the others. */
  const choose = (ways: readonly Curve[][]): { taken: Curve[]; cost: number } => {
    const taken: Curve[] = []
    const costOf = (k: number, way: Curve, upTo: number) => {
      let cost = way.cost * (edges[k].direct ? 1 : SEARCH.back)
      for (let j = 0; j < upTo; j += 1) if (j !== k) cost += pairCost(k, way, j, taken[j])
      return cost
    }
    for (let pass = 0; pass < 2; pass += 1) {
      for (let k = 0; k < count; k += 1) {
        let [best, least] = [ways[k][0], Infinity]
        for (const way of ways[k]) {
          if (way.cost * (edges[k].direct ? 1 : SEARCH.back) >= least) break
          const cost = costOf(k, way, pass === 0 ? k : count)
          if (cost < least) [best, least] = [way, cost]
        }
        taken[k] = best
      }
    }
    let cost = 0
    for (let k = 0; k < count; k += 1) cost += costOf(k, taken[k], k)
    return { taken, cost }
  }
  const sides = [routes.filter((edge) => edge.to === me).map((edge) => edge.from), routes.filter((edge) => edge.from === me).map((edge) => edge.to)]
  /** Nothing moves for nothing, a faded one least of all; and what belongs together spreads to both sides. */
  const costOfPlaces = (at: Places): number => {
    let cost = 0
    if (!wide) for (const side of sides) if (side.length > 1 && (side.every((i) => at[i] < pin) || side.every((i) => at[i] > pin))) cost += SEARCH.oneSided
    for (let i = 0; i < at.length; i += 1) {
      const by = Math.abs(at[i] - home[i].x)
      if (by > 0.6 && i !== me) cost += (direct.has(i) ? 0.1 : onRoute.has(i) ? 0.15 : 0.2) + (by / 100) * (onRoute.has(i) ? 0.2 : 0.3)
    }
    return cost
  }
  const weigh = (at: Places, before: Weighed | null): Weighed => {
    const ways = routes.map((_, k) => (before && finder.near[k].every((i) => at[i] === before.at[i]) ? before.ways[k] : waysOf(k, at)))
    const { taken, cost } = choose(ways)
    return { at, ways, taken, cost: cost + costOfPlaces(at) }
  }

  const random = randomFrom(seedOf(picked, time))
  const any = <T,>(of: readonly T[]): T => of[Math.floor(random() * of.length)]
  const movable = [...onRoute].filter((i) => i !== me)
  const directCount = routes.filter((edge) => edge.direct).length

  /** To where its line comes in beside the name of the upper one. */
  const besideOther = (at: Places, { from, to }: Edge) => {
    const [i, j] = to === me || (from !== me && random() < 0.5) ? [from, to] : [to, from]
    return i === me ? null : put(at, i, at[j] + (random() < 0.5 ? -1 : 1) * Math.abs(field.yAt(i, at[i]) - field.yAt(j, at[j])) * (0.7 + random() * 1.1))
  }
  /** What lies under one of the ways of a line steps aside for it. */
  const makingWay = (at: Places, k: number, ways: readonly Curve[]) => {
    const { from, to } = routes[k]
    const way = any(ways)
    let next: number[] | null = [...at]
    for (const i of finder.near[k]) {
      if (i === from || i === to || !next) continue
      const y = field.yAt(i, next[i])
      let [lo, hi] = [Infinity, -Infinity]
      for (let p = 0; p < way.xs.length; p += 1) {
        if (way.ys[p] < y - field.r[i] - 6 || way.ys[p] > y + field.below[i] + 6) continue
        lo = Math.min(lo, way.xs[p])
        hi = Math.max(hi, way.xs[p])
      }
      const half = field.half[i]
      if (hi < next[i] - half - 8 || lo > next[i] + half + 8) continue
      if (i === me) return null
      const [left, right]: number[] = [lo - half - 10, hi + half + 10]
      next = put(next, i, random() < 0.75 === next[i] - left < right - next[i] ? left : right)
    }
    return next
  }
  /** The next place to look at: something is moved, or null where it cannot go. */
  const step = ({ at, ways }: Weighed): Places | null => {
    const kind = random()
    // The direct ones matter most: every other time it is one of them.
    const k = random() < 0.5 && directCount > 0 ? Math.floor(random() * directCount) : Math.floor(random() * count)
    if (kind < 0.3) {
      const i = any(movable)
      return put(at, i, at[i] + (random() - 0.5) * 2 * reach.route * (random() < 0.5 ? 1 : 0.2))
    }
    if (kind < 0.5) return besideOther(at, routes[k])
    if (kind < 0.68) {
      const i = kind < 0.6 ? any(movable) : Math.floor(random() * at.length)
      return i === me ? null : put(at, i, homeX[i])
    }
    return makingWay(at, k, ways[k])
  }

  const start = (): Places => {
    const first = [...homeX]
    first[me] = pin
    const pushed = put(first, me, pin)
    if (!now || (pushed && holds(pushed, homeX))) return pushed ?? first
    // It stands aside where its neighbours at rest have no room for it: as they stand now, they fit.
    return nodes.map((node) => Math.round(now.get(node.id)!.x))
  }
  let best = weigh(start(), null)
  if (movable.length > 0) {
    let here = best
    for (let round = 0; round < SEARCH.rounds; round += 1) {
      if (round % SEARCH.breath === 0) yield
      const warm = SEARCH.warm[0] * (SEARCH.warm[1] / SEARCH.warm[0]) ** (round / SEARCH.rounds)
      const at = step(here)
      if (!at || !holds(at, here.at)) continue
      const next = weigh(at, here)
      if (next.cost < here.cost || random() < Math.exp((here.cost - next.cost) / warm)) here = next
      if (here.cost < best.cost) best = here
    }
  }

  yield
  const lines = new Map<string, string>()
  const done: Curve[] = []
  const taken = [...best.taken, ...edges.slice(count).map((_, k) => waysOf(count + k, best.at)[0])]
  edges.forEach(({ step, to }, k) => {
    const curve = finder.drawn(k, best.at, taken[k], done)
    if (!curve) return
    const d = pathOf(curve, field, to, best.at)
    if (!d) return
    lines.set(stepKey(step), d)
    done.push(curve)
  })
  const at = new Map(nodes.map((node, i): [string, Point] => {
    const stands = (now ?? sky.at).get(node.id)!
    return [node.id, best.at[i] === Math.round(stands.x) ? stands : { x: best.at[i], y: field.yAt(i, best.at[i]) }]
  }))
  return { at, lines, unclear: edges.length - lines.size }
}
