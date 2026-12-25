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
 *   - The routes between them are `flightPaths.ts`'s.
 */
import type { PlacedNode } from '@/features/starmap/fold/foldTree'

export type Point = { x: number; y: number }

export type OrbitNode = Pick<PlacedNode, 'id' | 'x' | 'y' | 'from' | 'band'> & {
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
  /** A route stops this far from a planet. */
  clear: 5,
} as const

const f = (v: number) => Math.round(v * 10) / 10
const lineOf = (points: readonly Point[]) => `M${points.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}`

/**
 * What each node stands over: what it hangs from, and everything else it builds on.
 *
 * Left out: one in the fog under one in view (its school year places it, and its route is drawn dash-dotted),
 * and one that itself builds on this node (no course holds such a loop since stoa-backend#811): what a node hangs from wins,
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
function levelsOf(nodes: readonly OrbitNode[], lower: ReadonlyMap<string, readonly string[]>): Map<string, number> {
  const byId = new Map(nodes.map((node) => [node.id, node]))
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
  const lower = lowerOf(nodes)
  const level = levelsOf(nodes, lower)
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
            // An orbit falls toward the sides: what it builds on stays lower all the same.
            if (lower.get(node.id)!.includes(other.id)) up = Math.max(up, ups[below] - sag(at) + sag(own) + other.r)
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
  // A stage a little too low: the horizon chapters join the highest orbit of the fog where they fit, unless one builds on what is there (#870).
  if (stacked.need > stage.height && orbits.length > 1 && orbits[orbits.length - 1].every((node) => node.band === 'horizon')) {
    const joined = [...orbits[orbits.length - 2], ...orbits[orbits.length - 1]].sort((a, b) => share.get(a.id)! - share.get(b.id)!)
    const beside = new Set(orbits[orbits.length - 2].map((node) => node.id))
    if (widthOf(joined) <= hi - lo && !orbits[orbits.length - 1].some((node) => lower.get(node.id)!.some((id) => beside.has(id)))) {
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
