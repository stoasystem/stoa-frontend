/*
 * The lines of a picked constellation, while places for its planets are being
 * looked for (`pickLayout.ts`): hundreds of places are weighed for one pick, so
 * a line here is cheap to find, and the same line is what is drawn in the end.
 *
 *   - Straight, or one gentle bend, wherever one is clear.
 *   - Else a string from planet to planet, through the gaps between the names,
 *     pulled taut and pushed off what is in its way.
 *   - It ends at its planet's edge where it can come round the planet's name,
 *     and at the name, straight below, where it cannot.
 *
 * Pure, in the tree's own coordinates. Planets go by their number in the list.
 */
import { ORBIT, sagAt, type OrbitLayout, type OrbitNode, type OrbitStage, type Point } from '@/features/starmap/fold/orbitLayout'

/** What the planets take, whatever place on their orbits they stand at. */
export type Field = {
  count: number
  /** The stage, with the whole height of the drawing. */
  stage: OrbitStage
  r: readonly number[]
  /** Half the name; half of the wider of the two. */
  nameHalf: readonly number[]
  half: readonly number[]
  /** From the middle of a planet down to where its name begins, and ends. */
  foot: readonly number[]
  below: readonly number[]
  /** How high its orbit is in the middle of the stage. */
  crest: readonly number[]
  /** Everyone on the same orbit, from the left. */
  orbitOf: readonly (readonly number[])[]
  yAt: (i: number, x: number) => number
}

export function fieldOf(nodes: readonly OrbitNode[], sky: OrbitLayout, stage: OrbitStage): Field {
  const home = nodes.map((node) => sky.at.get(node.id)!)
  const crest = home.map((p) => p.y - sagAt(p.x, stage.width))
  const r = nodes.map((node) => node.r)
  const nameHalf = nodes.map((node) => node.name.width / 2)
  const foot = r.map((one) => one + ORBIT.nameGap)
  return {
    count: nodes.length,
    stage: { ...stage, height: sky.height },
    r,
    nameHalf,
    half: r.map((one, i) => Math.max(one, nameHalf[i])),
    foot,
    below: foot.map((one, i) => one + nodes[i].name.height),
    crest,
    orbitOf: crest.map((own) => crest.flatMap((other, j) => (Math.abs(other - own) < 1 ? [j] : [])).sort((a, b) => home[a].x - home[b].x)),
    yAt: (i, x) => crest[i] + sagAt(x, stage.width),
  }
}

export type Points = { xs: Float64Array; ys: Float64Array }
type Box = { left: number; right: number; top: number; bottom: number }
/** One way a line may go. */
export type Curve = Points & {
  /** A number of its own: what it does with another line is worked out once. */
  id: number
  cost: number
  /** It runs over a planet, a name or the stage's edge. */
  blocked: boolean
  /** It goes over the name of where it ends. */
  named: boolean
  box: Box
  /** The angles it leaves its one planet and comes in to the other at. */
  out: number
  into: number
}
export type Ends = { from: number; to: number; /** Straight from or to the picked one. */ direct: boolean }

export const LINE = {
  /** So many px of line cost one. */
  long: 450,
  /** What a line costs over a planet or a name; over the name of where it goes, a direct one and another; out of the stage. */
  hit: 10,
  ownName: [7.5, 2.5],
  out: 4,
  /** One that ends at a name sooner than this is only a stub, px; what that costs. */
  stub: 80,
  stubbed: 4,
  /** One that ends at a name so near to another planet, px from its edge, seems to go there; what that costs. */
  astray: 26,
  strayed: 6,
  /** How far two lines keep apart where they run side by side, px. */
  gap: 8,
  /** What a string costs for every radian it turns. */
  turning: 2.1,
  /** What each radian over a gentle double bend costs besides, and its sharpest corner. */
  winding: 10,
  sharp: 5,
  /** How near it passes a planet or a name it does not join, px. */
  beside: 3,
  /** How many ways of a line are kept to choose from. */
  kept: 6,
  /** A bend this dear is not clear: a string may be. */
  dear: 2.6,
} as const

/** How far to the side a bend goes, shares of the way across, and where along the way. */
const BULGES = [0, 0.05, -0.05, 0.1, -0.1, 0.16, -0.16, 0.23, -0.23, 0.31, -0.31, 0.4, -0.4]
const SKEWS = [0.5, 0.28, 0.72]
/** Every bend, by how much it turns: that is the same wherever its planets are. */
const BENDS = BULGES.flatMap((bulge) => (bulge === 0 ? [0.5] : SKEWS).map((skew) => {
  const turn = Math.atan2(2 * Math.abs(bulge), skew) + Math.atan2(2 * Math.abs(bulge), 1 - skew)
  return { bulge, skew, cost: turn * 2 + Math.max(0, turn - 0.9) * 5 + Math.max(0, 2.7 * bulge * bulge - 0.2) * 8 }
})).sort((a, b) => a.cost - b.cost)

export const apart = (a: number, b: number) => {
  const turn = Math.abs(a - b) % (2 * Math.PI)
  return turn > Math.PI ? 2 * Math.PI - turn : turn
}

function boxOf(xs: Float64Array, ys: Float64Array): Box {
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (let i = 0; i < xs.length; i += 1) {
    if (xs[i] < left) left = xs[i]
    if (xs[i] > right) right = xs[i]
    if (ys[i] < top) top = ys[i]
    if (ys[i] > bottom) bottom = ys[i]
  }
  return { left, right, top, bottom }
}

/** The same line with a point every so many px along it, its ends kept. */
export function evenly({ xs, ys }: Points, count: number): Points {
  const along = new Float64Array(xs.length)
  for (let i = 1; i < xs.length; i += 1) along[i] = along[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
  const whole = along[along.length - 1]
  const out = { xs: new Float64Array(count), ys: new Float64Array(count) }
  let i = 1
  for (let n = 0; n < count; n += 1) {
    const at = (whole * n) / (count - 1)
    while (i < xs.length - 1 && along[i] < at) i += 1
    const t = Math.max(0, Math.min(1, (at - along[i - 1]) / (along[i] - along[i - 1] || 1)))
    out.xs[n] = xs[i - 1] + (xs[i] - xs[i - 1]) * t
    out.ys[n] = ys[i - 1] + (ys[i] - ys[i - 1]) * t
  }
  return out
}
export function lengthOf({ xs, ys }: Points): number {
  let length = 0
  for (let i = 1; i < xs.length; i += 1) length += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
  return length
}

/** Everything in the way of a string: planets, names, and the points of lines it keeps off. */
type InWay = { balls: { x: number; y: number; r: number }[]; names: Box[] }

/**
 * A string between two fixed ends, pulled taut and pushed `pad` off what is in
 * its way. `stiff`: then it bends as little as that lets it, not only as short as it can.
 */
function pull({ xs, ys }: Points, { balls, names }: InWay, stage: OrbitStage, pad: number, rounds: number, stiff: number) {
  const last = xs.length - 1
  const [lo, hi] = [Math.max(8, stage.left - 10), Math.min(stage.width - 8, stage.width - stage.right + 4)]
  for (let round = 0; round < rounds + stiff; round += 1) {
    for (let i = 1; i < last; i += 1) {
      let x: number
      let y: number
      if (round < rounds || i === 1 || i === last - 1) {
        x = xs[i] + 0.85 * ((xs[i - 1] + xs[i + 1]) / 2 - xs[i])
        y = ys[i] + 0.85 * ((ys[i - 1] + ys[i + 1]) / 2 - ys[i])
      } else {
        x = xs[i] + 0.8 * ((4 * (xs[i - 1] + xs[i + 1]) - xs[i - 2] - xs[i + 2]) / 6 - xs[i])
        y = ys[i] + 0.8 * ((4 * (ys[i - 1] + ys[i + 1]) - ys[i - 2] - ys[i + 2]) / 6 - ys[i])
      }
      const along = Math.abs(xs[i + 1] - xs[i - 1]) + 0.01
      const up = Math.abs(ys[i + 1] - ys[i - 1]) + 0.01
      for (let k = 0; k < balls.length; k += 1) {
        const ball = balls[k]
        const reach = ball.r + pad
        const dx = x - ball.x
        const dy = y - ball.y
        if (dx >= reach || dx <= -reach || dy >= reach || dy <= -reach) continue
        const d = Math.sqrt(dx * dx + dy * dy) || 1
        if (d >= reach) continue
        x += (dx / d) * (reach - d)
        y += (dy / d) * (reach - d)
      }
      for (let k = 0; k < names.length; k += 1) {
        const name = names[k]
        const l = x - name.left + pad
        const r = name.right + pad - x
        const t = y - name.top + pad
        const b = name.bottom + pad - y
        if (l <= 0 || r <= 0 || t <= 0 || b <= 0) continue
        const dx = l < pad ? l - pad : r < pad ? pad - r : 0
        const dy = t < pad ? t - pad : b < pad ? pad - b : 0
        if (dx !== 0 && dy !== 0) {
          // Round the corner of a name, not on a point.
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d >= pad) continue
          x += (dx / d) * (pad - d)
          y += (dy / d) * (pad - d)
          continue
        }
        // Out to the side it runs along, not back the way it came.
        if (Math.min(l, r) * along < Math.min(t, b) * up) x += l < r ? -l : r
        else y += t < b ? -t : b
      }
      xs[i] = x < lo ? lo : x > hi ? hi : x
      ys[i] = y
    }
  }
}

export type LineFinder = ReturnType<typeof lineFinder>

export function lineFinder(field: Field, edges: readonly Ends[]) {
  const { r, nameHalf, half, foot, below, crest, orbitOf, stage, yAt } = field
  let made = 0
  /** The planets a line can meet: on the orbits from its one end to the other, and one more each way. */
  const near = edges.map(({ from, to }) => {
    const [top, low] = [Math.min(crest[from], crest[to]) - 115, Math.max(crest[from], crest[to]) + 90]
    return crest.flatMap((at, i) => (at > top && at < low ? [i] : []))
  })
  /** The orbits a line goes up through, the lowest first, that it ends on last. */
  const rows = edges.map(({ from, to }, k) => {
    const [low, high] = crest[from] > crest[to] ? [from, to] : [to, from]
    const between = near[k].filter((i) => crest[i] < crest[low] - 1 && crest[i] > crest[high] + 1).map((i) => orbitOf[i])
    return [...new Set(between)].sort((a, b) => crest[b[0]] - crest[a[0]])
  })

  /** What a line of so many points runs into, and its curve with that counted. */
  const weighed = (k: number, at: readonly number[], xs: Float64Array, ys: Float64Array, plain: number, enough: number, beside: number = LINE.beside, ownName = 3.5): Curve | null => {
    const { from, to, direct } = edges[k]
    const around = near[k]
    let [cost, blocked, named, tip] = [plain, false, false, 0]
    const box = boxOf(xs, ys)
    if (box.left < 5 || box.right > stage.width - 5 || box.top < 5 || box.bottom > stage.height) [cost, blocked] = [cost + 2 * LINE.hit, true]
    else if (box.left < stage.left - 14 || box.right > stage.width - stage.right + 6) cost += LINE.out
    for (let n = 0; n < around.length && cost < enough; n += 1) {
      const i = around[n]
      if (i === from) continue
      const x = at[i]
      const y = yAt(i, x)
      const wide = Math.max(2 * r[i], nameHalf[i] + 9)
      if (box.right < x - wide || box.left > x + wide || box.bottom < y - 2 * r[i] || box.top > y + below[i] + 8) continue
      const keep = i === to ? ownName : beside
      let hit = 0
      for (let p = 0; p < xs.length; p += 1) {
        const ox = Math.abs(xs[p] - x)
        const oy = ys[p] - y
        if (ox > wide || oy > below[i] + 8 || oy < -2 * r[i]) continue
        if (ox < nameHalf[i] + keep && oy > foot[i] - keep && oy < below[i] + keep) {
          hit = LINE.hit
          tip = p
          break
        }
        if (i === to) continue
        const d = Math.sqrt(ox * ox + oy * oy)
        if (d < r[i] + beside + 1) {
          hit = LINE.hit
          break
        }
        if (d < 2 * r[i] - 5) hit = Math.max(hit, 0.8 * (1 - (d - r[i]) / r[i]))
        else if (oy > foot[i] - 8 && ox < nameHalf[i] + 9) hit = Math.max(hit, 0.35)
      }
      if (i === to) {
        named = hit > 0
        // Next to nothing of it to be seen is worse still.
        if (named) cost += LINE.ownName[direct ? 0 : 1] + (Math.hypot(xs[0] - xs[xs.length - 1], ys[0] - ys[ys.length - 1]) - below[i] + r[i] < LINE.stub ? LINE.stubbed : 0)
      } else {
        cost += hit
        blocked ||= hit === LINE.hit
      }
    }
    if (named && around.some((i) => i !== to && i !== from && Math.hypot(xs[tip] - at[i], ys[tip] - yAt(i, at[i])) < r[i] + LINE.astray)) cost += LINE.strayed
    if (cost >= enough) return null
    // Which way it leaves and comes in: some way out, so that a turn right at the planet counts.
    const heading = (i: number, first: number, by: 1 | -1) => {
      const [x, y] = [at[i], yAt(i, at[i])]
      let p = first
      while (p + by >= 0 && p + by < xs.length && Math.hypot(xs[p] - x, ys[p] - y) < r[i] + ORBIT.clear + 22) p += by
      return Math.atan2(ys[p] - y, xs[p] - x)
    }
    made += 1
    return { id: made, cost, blocked, named, xs, ys, box, out: heading(from, 0, 1), into: heading(to, xs.length - 1, -1) }
  }

  /** The part of a line between the edges of its two planets; null when they all but touch. */
  const between = (k: number, at: readonly number[], { xs, ys }: Points): Points | null => {
    const { from, to } = edges[k]
    let first = 0
    let last = xs.length - 1
    const inside = (p: number, x: number, y: number, reach: number) => (xs[p] - x) * (xs[p] - x) + (ys[p] - y) * (ys[p] - y) < reach * reach
    const [startY, endY] = [yAt(from, at[from]), yAt(to, at[to])]
    while (first < last && inside(first, at[from], startY, r[from] + ORBIT.clear)) first += 1
    while (last > first && inside(last, at[to], endY, r[to] + ORBIT.clear)) last -= 1
    if (last - first < 2) return null
    // From the edge itself, not from the first point past it.
    const cut = (i: number, inner: number, outer: number) => {
      const [x, y] = [at[i], yAt(i, at[i])]
      const [d0, d1] = [Math.hypot(xs[inner] - x, ys[inner] - y), Math.hypot(xs[outer] - x, ys[outer] - y)]
      const t = Math.max(0, Math.min(1, (r[i] + ORBIT.clear - d0) / (d1 - d0 || 1)))
      return [xs[inner] + (xs[outer] - xs[inner]) * t, ys[inner] + (ys[outer] - ys[inner]) * t]
    }
    const count = last - first + 1
    const out = { xs: new Float64Array(count + 2), ys: new Float64Array(count + 2) }
    out.xs.set(xs.subarray(first, last + 1), 1)
    out.ys.set(ys.subarray(first, last + 1), 1)
    ;[out.xs[0], out.ys[0]] = first > 0 ? cut(from, first - 1, first) : [xs[0], ys[0]]
    ;[out.xs[count + 1], out.ys[count + 1]] = last < xs.length - 1 ? cut(to, last + 1, last) : [xs[last], ys[last]]
    return out
  }

  const bendAt = (k: number, at: readonly number[], bulge: number, skew: number, count: number): Points => {
    const { from, to } = edges[k]
    const [ax, ay, bx, by] = [at[from], yAt(from, at[from]), at[to], yAt(to, at[to])]
    const [dx, dy] = [bx - ax, by - ay]
    const [cx, cy] = [ax + dx * skew - dy * 2 * bulge, ay + dy * skew + dx * 2 * bulge]
    const out = { xs: new Float64Array(count + 1), ys: new Float64Array(count + 1) }
    for (let i = 0; i <= count; i += 1) {
      const v = i / count
      const k0 = (1 - v) * (1 - v)
      const k1 = 2 * v * (1 - v)
      const k2 = v * v
      out.xs[i] = k0 * ax + k1 * cx + k2 * bx
      out.ys[i] = k0 * ay + k1 * cy + k2 * by
    }
    return out
  }

  /** Ways up through the gaps between the names, orbit by orbit, the shortest few: a point in each. */
  const gapWays = (k: number, at: readonly number[], ownName: boolean): Points[] => {
    const { from, to } = edges[k]
    const upward = crest[from] >= crest[to]
    const [low, high] = upward ? [from, to] : [to, from]
    const [ax, ay, bx, by] = [at[low], yAt(low, at[low]), at[high], yAt(high, at[high])]
    const [edgeLeft, edgeRight] = [Math.max(9, stage.left - 8), Math.min(stage.width - 9, stage.width - stage.right + 2)]
    type Way = { cost: number; xs: number[]; ys: number[] }
    let ways: Way[] = [{ cost: 0, xs: [ax], ys: [ay] }]
    // The name of the higher one hangs in the way of what comes up to it: past its one side or the other.
    const passes = ownName && crest[low] - crest[high] > 1 ? [...rows[k], [high]] : rows[k]
    for (const orbit of passes) {
      const y = yAt(orbit[0], (ax + bx) / 2) + below[orbit[0]] / 2 + 4
      const straight = ax + ((bx - ax) * (ay - y)) / (ay - by || 1)
      const gaps: number[] = []
      for (let g = 0; g <= orbit.length; g += 1) {
        const lo = g === 0 ? edgeLeft : at[orbit[g - 1]] + half[orbit[g - 1]] + 7
        const hi = g === orbit.length ? edgeRight : at[orbit[g]] - half[orbit[g]] - 7
        if (hi >= lo - 7) gaps.push(hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, straight)))
      }
      ways = ways
        .flatMap(({ cost, xs, ys }) => gaps.map((x) => ({ cost: cost + Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]), xs: [...xs, x], ys: [...ys, y] })))
        .sort((a, b) => a.cost - b.cost)
        .slice(0, 6)
    }
    return ways.slice(0, 2).map(({ xs, ys }) => {
      const [wholeX, wholeY] = [[...xs, bx], [...ys, by]]
      return upward ? { xs: Float64Array.from(wholeX), ys: Float64Array.from(wholeY) } : { xs: Float64Array.from(wholeX.reverse()), ys: Float64Array.from(wholeY.reverse()) }
    })
  }

  const inWayOf = (k: number, at: readonly number[], ownName: boolean, box: Box): InWay => {
    const { from, to } = edges[k]
    const all: InWay = { balls: [], names: [] }
    for (const i of near[k]) {
      const [x, y] = [at[i], yAt(i, at[i])]
      if (x + half[i] < box.left - 60 || x - half[i] > box.right + 60 || y + below[i] < box.top - 60 || y - r[i] > box.bottom + 60) continue
      if (i !== from && i !== to) all.balls.push({ x, y, r: r[i] + 2 })
      if (i !== to || ownName) all.names.push({ left: x - nameHalf[i], right: x + nameHalf[i], top: y + foot[i], bottom: y + below[i] })
    }
    return all
  }

  /** What a string costs by its shape: how much it turns, how sharply, and how far round it goes. */
  const shapeCost = ({ xs, ys }: Points, across: number): number => {
    let [length, turning, tight] = [0, 0, 0]
    let before = NaN
    for (let i = 1; i < xs.length; i += 1) {
      const dx = xs[i] - xs[i - 1]
      const dy = ys[i] - ys[i - 1]
      const step = Math.sqrt(dx * dx + dy * dy)
      length += step
      if (step < 1.5) continue
      const heading = Math.atan2(dy, dx)
      if (!Number.isNaN(before)) {
        const turn = apart(heading, before)
        turning += turn
        if (turn > tight) tight = turn
      }
      before = heading
    }
    return 1 + turning * LINE.turning + Math.max(0, turning - 1.3) * LINE.winding + tight * LINE.sharp + Math.max(0, length / across - 1) * 6
  }

  const acrossOf = (k: number, at: readonly number[]) => {
    const { from, to } = edges[k]
    return Math.hypot(at[to] - at[from], yAt(to, at[to]) - yAt(from, at[from])) || 1
  }

  const strings = (k: number, at: readonly number[], bends: readonly Points[], enough: number): Curve[] => {
    const across = acrossOf(k, at)
    const count = Math.max(10, Math.min(44, Math.round(across / 11)))
    const out: Curve[] = []
    for (const ownName of [true, false]) {
      for (const seed of [...gapWays(k, at, ownName), ...(ownName ? bends : [])]) {
        const line = evenly(seed, count)
        pull(line, inWayOf(k, at, ownName, boxOf(line.xs, line.ys)), stage, 5, 16, 24)
        const shown = between(k, at, line)
        const curve = shown && weighed(k, at, shown.xs, shown.ys, shapeCost(shown, across) + across / LINE.long, enough)
        if (curve) out.push(curve)
      }
    }
    return out
  }

  /** The ways a line may go with everyone standing at `at`, the best first; there is always one. */
  const waysOf = (k: number, at: readonly number[]): Curve[] => {
    const across = acrossOf(k, at)
    const count = Math.max(10, Math.min(48, Math.round(across / 11)))
    const found: Curve[] = []
    const worst = () => (found.length >= LINE.kept ? found[found.length - 1].cost : Infinity)
    const add = (curve: Curve | null) => {
      if (!curve || curve.cost >= worst()) return
      found.push(curve)
      found.sort((a, b) => a.cost - b.cost)
      if (found.length > LINE.kept) found.pop()
    }
    for (const { bulge, skew, cost } of BENDS) {
      const plain = cost + across / LINE.long
      if (plain >= worst()) break
      const shown = between(k, at, bendAt(k, at, bulge, skew, count))
      add(shown && weighed(k, at, shown.xs, shown.ys, plain, worst()))
    }
    if (found.length === 0 || found[0].cost > LINE.dear) {
      const straight = bendAt(k, at, 0, 0.5, count)
      const least = found[0]?.cost ?? Infinity
      strings(k, at, [straight], Math.max(least + 4, 12)).forEach(add)
    }
    if (found.length === 0) {
      // Two that all but touch: the way straight from the one to the other.
      const { xs, ys } = bendAt(k, at, 0, 0.5, 4)
      found.push(weighed(k, at, xs, ys, 0, Infinity)!)
    }
    return found
  }

  /** `line` moved to its own side of another that starts at the same planet: the side that has the end of the shorter one, so the two never cross. */
  const partedFrom = (line: Points, hub: Point, other: Points) => {
    const startsAt = ({ xs, ys }: Points) => Math.hypot(xs[0] - hub.x, ys[0] - hub.y) < Math.hypot(xs[xs.length - 1] - hub.x, ys[ys.length - 1] - hub.y)
    const outward = (points: Points): Points => (startsAt(points) ? points : { xs: points.xs.slice().reverse(), ys: points.ys.slice().reverse() })
    const [mine, its] = [outward(line), outward(other)]
    /** The point of `to` nearest to x, y, and how far to the right of `to` it is there. */
    const beside = (to: Points, x: number, y: number) => {
      let [near, least] = [0, Infinity]
      for (let i = 0; i < to.xs.length; i += 1) {
        const d = Math.hypot(to.xs[i] - x, to.ys[i] - y)
        if (d < least) [near, least] = [i, d]
      }
      const [i, j] = [Math.max(0, near - 1), Math.min(to.xs.length - 1, near + 1)]
      const [dx, dy] = [to.xs[j] - to.xs[i], to.ys[j] - to.ys[i]]
      const long = Math.hypot(dx, dy) || 1
      return { near, normal: [-dy / long, dx / long], off: ((y - to.ys[near]) * dx - (x - to.xs[near]) * dy) / long, distance: least }
    }
    const last = (points: Points) => points.xs.length - 1
    const side = lengthOf(its) < lengthOf(mine) ? -Math.sign(beside(mine, its.xs[last(its)], its.ys[last(its)]).off) : Math.sign(beside(its, mine.xs[last(mine)], mine.ys[last(mine)]).off)
    if (side === 0) return
    for (let i = 1; i < last(line); i += 1) {
      if (Math.hypot(line.xs[i] - hub.x, line.ys[i] - hub.y) < 34) continue
      const { near, normal, off, distance } = beside(its, line.xs[i], line.ys[i])
      if (distance > 3 * LINE.gap || off * side >= LINE.gap || near === last(its)) continue
      line.xs[i] += normal[0] * (side * LINE.gap - off)
      line.ys[i] += normal[1] * (side * LINE.gap - off)
    }
  }

  /** The same way drawn out for the eye: finely, as smooth as what is about it lets it be, and off the lines drawn before it. Null where it cannot be clear. */
  const drawn = (k: number, at: readonly number[], curve: Curve, beside: readonly Curve[]): Curve | null => {
    const { from, to } = edges[k]
    const across = acrossOf(k, at)
    const ends = [from, to].map((i) => [at[i], yAt(i, at[i])])
    const whole = {
      xs: Float64Array.from([ends[0][0], ...curve.xs, ends[1][0]]),
      ys: Float64Array.from([ends[0][1], ...curve.ys, ends[1][1]]),
    }
    const long = lengthOf(whole)
    const count = Math.max(16, Math.min(180, Math.round(long / 5)))
    const box = boxOf(whole.xs, whole.ys)
    const others = beside.flatMap(({ xs, ys }) => {
      const balls: InWay['balls'] = []
      for (let i = 0; i < xs.length; i += 2) {
        // By a planet they share they come together, whatever is done.
        if (xs[i] < box.left - 12 || xs[i] > box.right + 12 || ys[i] < box.top - 12 || ys[i] > box.bottom + 12) continue
        if (ends.some(([x, y]) => Math.hypot(xs[i] - x, ys[i] - y) < 46)) continue
        balls.push({ x: xs[i], y: ys[i], r: LINE.gap })
      }
      return balls
    })
    const tidy = (points: Points) => {
      const shown = between(k, at, points)
      return shown && weighed(k, at, shown.xs, shown.ys, shapeCost(shown, across), Infinity, 1.5, -1)
    }
    const asIs = tidy(evenly(whole, count))
    const crowded = asIs !== null && others.some((ball) => asIs.xs.some((x, i) => Math.hypot(x - ball.x, asIs.ys[i] - ball.y) < LINE.gap - 1))
    const crossed = asIs ? beside.filter((other) => crossing(asIs, other)) : []
    if (asIs && !asIs.blocked && !crowded && crossed.length === 0 && curve.cost < LINE.dear) return asIs
    let best: Curve | null = asIs && !asIs.blocked ? asIs : null
    /** Those that start or end at the same planet as this one: they part, and never cross. */
    const kin = beside.flatMap((other) => {
      const hub = ends.find(([x, y]) => [0, other.xs.length - 1].some((i) => Math.hypot(other.xs[i] - x, other.ys[i] - y) < 60))
      return hub ? [{ other, hub: { x: hub[0], y: hub[1] } }] : []
    })
    for (const [pad, off] of [[9, true], [9, false], [5, true], [5, false], [2.6, false]] as const) {
      const inWay = inWayOf(k, at, !curve.named, box)
      if (off) inWay.balls.push(...others.map((ball) => ({ ...ball, r: LINE.gap - pad })))
      // Pulled taut with room to spare, then as stiff as less room lets it be; in long steps first, or it only smooths what is near.
      const coarse = evenly(whole, Math.max(9, Math.min(64, Math.round(long / 13))))
      if (off) for (const { other, hub } of kin) partedFrom(coarse, hub, other)
      pull(coarse, inWay, stage, pad, 40, 0)
      pull(coarse, inWay, stage, Math.min(pad, 4), 0, 300)
      const line = evenly(coarse, count)
      pull(line, inWay, stage, 2.6, 0, 50)
      const one = tidy(line)
      if (one && !one.blocked && (one.named === curve.named || !one.named) && !kin.some(({ other }) => crossing(one, other))) return one
      if (one && !one.blocked && (!best || one.cost < best.cost)) best = one
    }
    return best
  }

  /** Whether `i` stands anywhere near where the line can go: what is further off changes nothing about it. */
  const matters = (k: number, at: readonly number[], i: number): boolean => {
    const { from, to } = edges[k]
    if (i === from || i === to) return true
    const reach = half[i] + 40 + 0.45 * acrossOf(k, at)
    return at[i] > Math.min(at[from], at[to]) - reach && at[i] < Math.max(at[from], at[to]) + reach
  }

  return { near, matters, waysOf, drawn }
}

/** Whether two lines cross. */
export function crossing(p: Curve, q: Curve): boolean {
  if (p.box.left > q.box.right || q.box.left > p.box.right || p.box.top > q.box.bottom || q.box.top > p.box.bottom) return false
  for (let i = 1; i < p.xs.length; i += 1) {
    const ax = p.xs[i - 1]
    const ay = p.ys[i - 1]
    const bx = p.xs[i]
    const by = p.ys[i]
    if (Math.max(ax, bx) < q.box.left || Math.min(ax, bx) > q.box.right || Math.max(ay, by) < q.box.top || Math.min(ay, by) > q.box.bottom) continue
    for (let j = 1; j < q.xs.length; j += 1) {
      const cx = q.xs[j - 1]
      const cy = q.ys[j - 1]
      const dx = q.xs[j]
      const dy = q.ys[j]
      if ((ax < cx && ax < dx && bx < cx && bx < dx) || (ax > cx && ax > dx && bx > cx && bx > dx) || (ay < cy && ay < dy && by < cy && by < dy) || (ay > cy && ay > dy && by > cy && by > dy)) continue
      const [s1, s2] = [(bx - ax) * (cy - ay) - (by - ay) * (cx - ax), (bx - ax) * (dy - ay) - (by - ay) * (dx - ax)]
      const [s3, s4] = [(dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), (dx - cx) * (by - cy) - (dy - cy) * (bx - cx)]
      if (s1 * s2 < 0 && s3 * s4 < 0) return true
    }
  }
  return false
}
