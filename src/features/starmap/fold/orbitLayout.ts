/*
 * The subject's constellations as planets over the subject's own planet (the
 * user, 2026-12-22: the tree looked like a big brace; knowledge is planets,
 * and what joins them is space routes). Pure; `ConstellationTree.tsx` draws it.
 *
 *   - The ground is the subject's planet at the foot of the stage. The route
 *     climbs from it in the order it is learnt (#859): of any two, the later
 *     one stands on a higher orbit, or further right on the same one. What
 *     builds on another is always on a higher orbit; the horizon chapters are
 *     above everything. The school year moves nothing.
 *   - Across, an orbit knows only itself: spread evenly about the middle, so
 *     the climb never becomes one slope from corner to corner (the user,
 *     2026-12-29). One or two alone stand a little off the middle, now left, now
 *     right, so a chain of them is no pole; the horizon is across from what it
 *     builds on.
 *   - A planet's name stands under it. An orbit takes only as many as fit side
 *     by side, so nothing runs sideways out of the stage; a stage too low for
 *     its orbits scrolls up.
 *   - The routes between them are `flightPaths.ts`'s.
 */
import type { PlacedNode } from '@/features/starmap/fold/foldTree'

export type Point = { x: number; y: number }

export type OrbitNode = Pick<PlacedNode, 'id' | 'from' | 'band'> & {
  /** The planet's radius with its progress ring. */
  r: number
  /** The box its name takes under it. */
  name: { width: number; height: number }
  /** Everything it builds on, not only what it hangs from (for a horizon chapter, its constellations): each stands on a lower orbit. */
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
  /** Scrolled all the way up, no planet stands under these. */
  corners?: TopCorners | null
}

/** The map's own title and way back, in the tree's top corners: how far each reaches in from its side, and down. */
export type TopCorners = { left: number; right: number; depth: number }

/** How far down a corner comes over what stands between `from` and `to` across; 0 in the free middle. */
export function cornerOver(corners: TopCorners | null | undefined, width: number, from: number, to: number): number {
  return corners && (from < corners.left || to > width - corners.right) ? corners.depth : 0
}

export type OrbitLayout = {
  /** The drawing's height; more than the stage's when it scrolls. */
  height: number
  at: Map<string, Point>
  /** One line per orbit, lowest first. */
  orbits: string[]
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
  /** How far across from one to the next at most: a few on an orbit stand together in the middle. */
  step: 190,
  /** How far off the middle an orbit of one or two stands at most, and as a share of the room; what each such orbit in turn has of it. */
  swing: 110,
  swingShare: 0.14,
  sway: [-1, 0.7, -0.85, 1, -0.7, 0.85],
  /** A route stops this far from a planet. */
  clear: 5,
} as const

const f = (v: number) => Math.round(v * 10) / 10
const lineOf = (points: readonly Point[]) => `M${points.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}`

/** What each node stands over: what it hangs from, and everything else it builds on, of those that come before it. */
function lowerOf(nodes: readonly OrbitNode[]): Map<string, Set<string>> {
  const before = new Set<string>()
  const lower = new Map<string, Set<string>>()
  for (const node of nodes) {
    lower.set(node.id, new Set([node.from, ...(node.needs ?? [])].filter((id): id is string => id !== null && before.has(id))))
    before.add(node.id)
  }
  return lower
}

const roomOf = (node: OrbitNode) => Math.max(node.name.width, node.r * 2) + ORBIT.aside
const widthOf = (nodes: readonly OrbitNode[]) => nodes.reduce((sum, node) => sum + roomOf(node), 0)

/** The orbits of nodes in order: each goes on beside the one before it until it builds on one there, or there is no room. */
function orbitsOf(nodes: readonly OrbitNode[], lower: ReadonlyMap<string, ReadonlySet<string>>, room: number): OrbitNode[][] {
  const orbits: OrbitNode[][] = []
  for (const node of nodes) {
    const on = orbits[orbits.length - 1]
    if (on && !on.some((other) => lower.get(node.id)!.has(other.id)) && widthOf([...on, node]) <= room) on.push(node)
    else orbits.push([node])
  }
  return orbits
}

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

/** Each of these orbits in its own order, its names evenly apart about the middle of `lo`..`hi`; one or two alone a little to the side. */
function centred(orbits: readonly OrbitNode[][], lo: number, hi: number): Map<string, number> {
  const x = new Map<string, number>()
  let few = 0
  for (const orbit of orbits) {
    const swing = orbit.length < 3 && orbits.length > 1 ? Math.min(ORBIT.swing, (hi - lo) * ORBIT.swingShare) : 0
    const names = widthOf(orbit)
    const between = orbit.length - 1
    const gap = between > 0 ? Math.max(0, Math.min(ORBIT.step - names / orbit.length, (hi - lo - 2 * swing - names) / between)) : 0
    const width = names + gap * between
    const off = swing > 0 ? swing * ORBIT.sway[few++ % ORBIT.sway.length] : 0
    let left = Math.max(lo, Math.min(hi - width, (lo + hi - width) / 2 + off))
    for (const node of orbit) {
      x.set(node.id, left + roomOf(node) / 2)
      left += roomOf(node) + gap
    }
  }
  return x
}

/** What a planet takes with its name, standing at `at`. */
export function boxOfNode(node: OrbitNode, at: Point): { left: number; top: number; width: number; height: number } {
  const half = Math.max(node.r, node.name.width / 2)
  return { left: at.x - half, top: at.y - node.r, width: 2 * half, height: 2 * node.r + ORBIT.nameGap + node.name.height }
}

/** How far an orbit has fallen from its middle at `x`. */
export function sagAt(x: number, width: number): number {
  const middle = width / 2
  // The first drawing comes before the stage is measured: no width, no fall.
  return middle > 0 ? Math.min(ORBIT.fallMax, width * ORBIT.fall) * ((x - middle) / middle) ** 2 : 0
}

export function orbitLayout(nodes: readonly OrbitNode[], stage: OrbitStage): OrbitLayout {
  const lo = stage.left
  const hi = stage.width - stage.right
  const lower = lowerOf(nodes)
  const near = nodes.filter((node) => node.band !== 'horizon')
  const nearOrbits = orbitsOf(near, lower, hi - lo)
  // Where each would like to be across: the horizon chapters across from what they build on.
  const want = centred(nearOrbits, lo, hi)
  const horizons = nodes.filter((node) => node.band === 'horizon')
  for (const node of horizons) {
    const under = [...lower.get(node.id)!].map((id) => want.get(id)!)
    want.set(node.id, under.length > 0 ? under.reduce((sum, at) => sum + at, 0) / under.length : (lo + hi) / 2)
  }
  const across = (a: OrbitNode, b: OrbitNode) => want.get(a.id)! - want.get(b.id)!
  horizons.sort(across)
  let orbits: OrbitNode[][] = [...nearOrbits, ...orbitsOf(horizons, lower, hi - lo)]

  // How high each orbit stands over the ground: enough that no name comes down on a planet below it, more when the
  // stage is high.
  const middle = stage.width / 2
  const sag = (x: number) => sagAt(x, stage.width)
  const under = (node: OrbitNode) => node.r + ORBIT.nameGap + node.name.height + ORBIT.above
  const half = (node: OrbitNode) => Math.max(node.name.width / 2, node.r)
  const stack = (all: readonly OrbitNode[][]) => {
    const x = centred(all.filter((orbit) => orbit.some((node) => node.band !== 'horizon')), lo, hi)
    for (const orbit of all) if (!x.has(orbit[0].id)) spread(orbit, orbit.map((node) => want.get(node.id)!), lo, hi).forEach((at, k) => x.set(orbit[k].id, at))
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
            // An orbit falls toward the sides: what it builds on stays lower all the same.
            if (lower.get(node.id)!.has(other.id)) up = Math.max(up, ups[below] - sag(at) + sag(own) + other.r)
            if (Math.abs(at - own) < half(node) + half(other)) up = Math.max(up, ups[below] - sag(at) + other.r + sag(own) + under(node))
          }
        }
      }
      ups.push(up)
    })
    const over = (node: OrbitNode) => Math.max(ORBIT.top, cornerOver(stage.corners, stage.width, x.get(node.id)! - half(node), x.get(node.id)! + half(node)))
    const need = Math.max(ORBIT.top, ...all.flatMap((orbit, i) => orbit.map((node) => ups[i] - sag(x.get(node.id)!) + node.r + over(node))))
    return { x, ups, need }
  }
  let stacked = stack(orbits)
  // A stage a little too low: the horizon chapters join the highest orbit where they fit, unless one builds on what is there (#870).
  if (stacked.need > stage.height && orbits.length > 1 && orbits[orbits.length - 1].every((node) => node.band === 'horizon')) {
    const joined = [...orbits[orbits.length - 2], ...orbits[orbits.length - 1]].sort(across)
    const beside = new Set(orbits[orbits.length - 2].map((node) => node.id))
    if (widthOf(joined) <= hi - lo && !orbits[orbits.length - 1].some((node) => [...lower.get(node.id)!].some((id) => beside.has(id)))) {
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

  return { height, at, orbits: lines }
}
