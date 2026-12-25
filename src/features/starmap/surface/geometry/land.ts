/*
 * The land under the places: one piece for each run of places that build on
 * one another, with water kept between the pieces and along every sea leg.
 */
import { gridFor, type Grid } from '@/features/starmap/surface/geometry/grid'
import type { Leg, Point } from '@/features/starmap/surface/geometry/types'

/** How far from land the sea stops being measured: more than any strait or rim of it. */
const OPEN = 96

export type Land = { pieces: Grid[]; /** The nearest land, whichever it is. */ any: Grid }

export type LandLook = {
  /** Radius of the ground round a place, and beside a road. */
  site: number
  road: number
  /** Ground a road never loses, whatever lies next to it. */
  verge: number
  /** The least water between two pieces of land. */
  strait: number
  /** How rough the shore is, and the islands' own shapes on top of that. */
  rough: number
  islands: boolean
  cell: number
}

/** Which piece each place stands on: a sea leg starts the next one. */
export function pieceOf(legs: readonly Leg[]): number[] {
  const pieces = [0]
  legs.forEach((leg, i) => pieces.push(pieces[i] + (leg.kind === 'sea' ? 1 : 0)))
  return pieces
}

/** Every `step` px along a line. */
function every(points: readonly Point[], step: number): Point[] {
  const out: Point[] = [points[0]]
  let from = points[0]
  for (const p of points) {
    if (Math.hypot(p[0] - from[0], p[1] - from[1]) < step) continue
    out.push(p)
    from = p
  }
  out.push(points[points.length - 1])
  return out
}

/** An island's radius in each direction, once round. */
function islandShape(index: number): Float32Array {
  const size = 1 + 0.06 * Math.sin(index * 2.4)
  return Float32Array.from({ length: 128 }, (_, i) => {
    const angle = (i / 128) * 2 * Math.PI - Math.PI
    return size + 0.085 * Math.sin(3 * angle + index * 2.1) + 0.05 * Math.sin(5 * angle + index * 1.3)
  })
}

/** The lowest of several fields at each point, whose it is, and the lowest of the others. */
function lowest(fields: readonly Float32Array[], size: number) {
  const first = new Float32Array(size).fill(OPEN)
  const second = new Float32Array(size).fill(OPEN)
  const whose = new Int8Array(size).fill(-1)
  fields.forEach((field, k) => {
    for (let at = 0; at < size; at += 1) {
      const value = field[at]
      if (value < first[at]) {
        second[at] = first[at]
        first[at] = value
        whose[at] = k
      } else if (value < second[at]) second[at] = value
    }
  })
  return { first, second, whose }
}

export function landOf(sites: readonly Point[], legs: readonly Leg[], width: number, height: number, look: LandLook): Land {
  const frame = gridFor(width, height, look.cell)
  const { cols, rows, x0, y0, cell } = frame
  const size = cols * rows
  const piece = pieceOf(legs)
  const count = piece[piece.length - 1] + 1

  /** Lowers `into` to `distance - radius` round a point; past `radius + OPEN` nothing changes. */
  const stamp = (into: Float32Array, x: number, y: number, radius: number, stretch = 1, shape?: Float32Array) => {
    const reach = radius * 1.2 + OPEN
    const [i0, i1] = [Math.max(0, Math.floor((x - reach * stretch - x0) / cell)), Math.min(cols - 1, Math.ceil((x + reach * stretch - x0) / cell))]
    const [j0, j1] = [Math.max(0, Math.floor((y - reach - y0) / cell)), Math.min(rows - 1, Math.ceil((y + reach - y0) / cell))]
    for (let j = j0; j <= j1; j += 1) {
      const dy = y0 + j * cell - y
      for (let i = i0; i <= i1; i += 1) {
        const dx = (x0 + i * cell - x) / stretch
        const own = shape ? radius * shape[Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 127.99)] : radius
        const value = Math.sqrt(dx * dx + dy * dy) - own
        const k = j * cols + i
        if (value < into[k]) into[k] = value
      }
    }
  }

  const raw = Array.from({ length: count }, () => new Float32Array(size).fill(OPEN))
  sites.forEach(([x, y], i) => stamp(raw[piece[i]], x, y - 4, look.site, 1.12, look.islands ? islandShape(i) : undefined))
  const verges = Array.from({ length: count }, () => new Float32Array(size).fill(OPEN))
  const channel = new Float32Array(size).fill(OPEN)
  const ashore = look.site * (look.islands ? 1.18 : 1) + 6
  const offshore = ([x, y]: Point, [sx, sy]: Point) => Math.hypot((x - sx) / 1.12, y - sy) > ashore
  legs.forEach((leg, i) => {
    const points = every(leg.points, look.road * 0.45)
    // At sea from where the way leaves the first shore until it reaches the other.
    const out = points.findIndex((p) => offshore(p, sites[i]))
    let back = points.length - 1
    while (back > 0 && !offshore(points[back], sites[i + 1])) back -= 1
    points.forEach(([x, y], k) => {
      if (leg.kind === 'land') {
        stamp(raw[piece[i]], x, y, look.road)
        stamp(verges[piece[i]], x, y, look.verge)
      }
      // No land may close over the way across.
      else if (out >= 0 && k >= out && k <= back) stamp(channel, x, y, look.strait * 0.4)
    })
  })

  // The shore's wobble is a sum of waves that each run along one axis or the diagonal: worked out once per line.
  const wave = (n: number, period: number, phase: number, height_: number, from: number) =>
    Float32Array.from({ length: n }, (_, i) => Math.sin((from + i * cell) / period + phase) * height_)
  const near = lowest(raw, size)
  const roads = lowest(verges, size)
  const pieces = raw.map((own, k) => {
    const phase = k * 3 + 1
    const across = wave(cols, 88, phase, 7 * look.rough, x0)
    const down = wave(rows, 64, phase * 2.1, 6 * look.rough, y0)
    const slant = wave(cols + rows, 57, phase * 1.7, 4 * look.rough, x0 + y0)
    const values = new Float32Array(size)
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const at = j * cols + i
        const mine = own[at]
        const other = near.whose[at] === k ? near.second[at] : near.first[at]
        const road = roads.whose[at] === k ? roads.second[at] : roads.first[at]
        // Nearer to another piece than to this one: that side of the strait is not this land's.
        let value = mine + across[i] + down[j] + slant[i + j]
        const past = other < OPEN ? mine - other + look.strait : -OPEN
        if (past > value) value = past
        if (verges[k][at] < value) value = verges[k][at]
        if (look.strait - road > value) value = look.strait - road
        if (-channel[at] > value) value = -channel[at]
        values[at] = value
      }
    }
    return { ...frame, values }
  })
  const any = new Float32Array(size).fill(OPEN)
  for (const { values } of pieces) for (let at = 0; at < size; at += 1) if (values[at] < any[at]) any[at] = values[at]
  return { pieces, any: { ...frame, values: any } }
}

/** The lagoon of an archipelago: one water round all of its islands. */
export function lagoonOf(sites: readonly Point[], frame: Grid, reach: number, blend: number, rough: number): Grid {
  const { cols, rows, x0, y0, cell } = frame
  const sums = new Float32Array(cols * rows)
  for (const [sx, sy] of sites) {
    for (let j = 0; j < rows; j += 1) {
      const dy = y0 + j * cell - sy - 4
      for (let i = 0; i < cols; i += 1) {
        const dx = (x0 + i * cell - sx) / 1.1
        const over = (reach - Math.sqrt(dx * dx + dy * dy)) / blend
        if (over > -9) sums[j * cols + i] += Math.exp(over)
      }
    }
  }
  const values = sums.map((sum, at) => {
    const x = x0 + (at % cols) * cell
    const y = y0 + Math.floor(at / cols) * cell
    const wobble = Math.sin(x / 88 + 5) * 7 + Math.sin(y / 64 + 10.5) * 6 + Math.sin((x + y) / 57 + 8.5) * 4
    return Math.min(60, -blend * Math.log(Math.max(sum, 1e-6)) + wobble * rough)
  })
  return { ...frame, values }
}
