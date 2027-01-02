/*
 * A planet's learning route, and the stretches it is cut into (#747; moved here from the cluster code, #835). Only what
 * the map still reads: which stretch of its planet's route each star is on (`Star.routeChapterId`). The canvas draws a
 * line between two stretches only once a star of it is in focus (`render/links.ts`).
 *
 *   - Main line: the longest chain of the planet's prerequisites; ties go to the lower `order`, then the lower unit id.
 *     The planet's own star order from the region table is the main line instead, where it goes with the
 *     prerequisites.
 *   - Every other star goes in the first column right of all its prerequisites on the planet, in its anchor's lane
 *     where that is free, else the nearest free lane on the anchor's side of the main line, and only then further
 *     right; never more than `MAX_BRANCH_LANES` side paths in a column.
 *   - The route is cut into stretches of `STRETCH_MAIN_STARS` main-line stars each, a last stretch of one main-line
 *     star joining the one before it; every star in a stretch's columns is on it.
 *
 * Pure: the same stars and prerequisites always give the same route, whatever the student has lit.
 */
import type { Prerequisite } from '@/features/starmap/model/starMap'

/** Side paths beside the main line in one column. */
const MAX_BRANCH_LANES = 3

/** Where a lane is drawn, in lane steps from the main line (negative above): lane 1 above it, lanes 2 and 3 below. */
const LANE_ROW = [0, -1, 1, 2] as const
const laneRow = (lane: number) => LANE_ROW[lane] ?? 0

/** How many main-line stars a stretch of the route takes. */
export const STRETCH_MAIN_STARS = 4

export type RouteStar = { unitId: string; col: number; lane: number }

export type PlanetRoute = {
  /** The planet's stars, by column, then lane. */
  stars: RouteStar[]
  /** Unit ids of the main line, left to right. */
  mainline: string[]
  columns: number
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** A planet's route; a star order that goes against a prerequisite is left for the computed main line. */
export function planetRoute(stars: readonly { unitId: string; order: number }[], prerequisites: readonly Prerequisite[], mainline?: readonly string[]): PlanetRoute {
  if (!mainline) return layoutRoute(stars, prerequisites)
  try {
    return layoutRoute(stars, prerequisites, mainline)
  } catch (error) {
    if (import.meta.env.DEV) console.warn(`Star order kept off the route: ${(error as Error).message}`)
    return layoutRoute(stars, prerequisites)
  }
}

/** Which stretch each star is on: `<regionId>-<n>`, counted from 1 along the route. */
export function stretchesOf(route: PlanetRoute, regionId: string): Map<string, string> {
  const colOf = new Map(route.stars.map((star) => [star.unitId, star.col]))
  const starts: number[] = []
  for (let i = 0; i < route.mainline.length; i += STRETCH_MAIN_STARS) {
    // A last stretch of one main-line star joins the one before it.
    if (i > 0 && route.mainline.length - i < 2) break
    starts.push(starts.length === 0 ? 0 : colOf.get(route.mainline[i])!)
  }
  if (starts.length === 0) starts.push(0)
  const out = new Map<string, string>()
  for (const star of route.stars) {
    let n = 0
    while (n + 1 < starts.length && star.col >= starts[n + 1]) n += 1
    out.set(star.unitId, `${regionId}-${n + 1}`)
  }
  return out
}

function layoutRoute(stars: readonly { unitId: string; order: number }[], prerequisites: readonly Prerequisite[], override?: readonly string[]): PlanetRoute {
  const order = new Map(stars.map((star) => [star.unitId, star.order]))
  const onPlanet = (unitId: string) => order.has(unitId)
  const cmp = (a: string, b: string) => (order.get(a) ?? 0) - (order.get(b) ?? 0) || byId(a, b)

  const preds = new Map<string, string[]>(stars.map((s) => [s.unitId, []]))
  const succs = new Map<string, string[]>(stars.map((s) => [s.unitId, []]))
  const seen = new Set<string>()
  for (const { from, to } of prerequisites) {
    if (!onPlanet(to) || !onPlanet(from) || from === to || seen.has(`${from}\n${to}`)) continue
    seen.add(`${from}\n${to}`)
    preds.get(to)!.push(from)
    succs.get(from)!.push(to)
  }

  const ids = stars.map((s) => s.unitId)
  const { topo: prerequisiteOrder, cycleBreaks } = topologicalOrder(ids, preds, succs, cmp)
  for (const { from, to } of cycleBreaks) {
    preds.set(to, preds.get(to)!.filter((p) => p !== from))
    succs.set(from, succs.get(from)!.filter((s) => s !== to))
  }
  const ancestors = ancestorSets(prerequisiteOrder, preds)

  const mainline = override ? checkedMainline(override, onPlanet, ancestors) : longestChain(prerequisiteOrder, succs, cmp)
  const onMain = new Set(mainline)
  // Stars are placed in this order. A given main line need not follow `order`: placed in its own order (it never puts
  // a star before one of its prerequisites), its columns run left to right.
  const topo = override ? topologicalOrder(ids, withChain(preds, mainline), withChain(succs, mainline, true), cmp).topo : prerequisiteOrder

  const col = new Map<string, number>()
  const lane = new Map<string, number>()
  const laneTaken = new Map<number, (string | null)[]>()
  const lanesAt = (c: number) => {
    if (!laneTaken.has(c)) laneTaken.set(c, Array.from({ length: MAX_BRANCH_LANES + 1 }, () => null))
    return laneTaken.get(c)!
  }
  /** The anchor among placed prerequisites: furthest right, then a main-line star, then the lower lane, then the unit id. */
  const anchorOf = (unitId: string) => {
    const ps = preds.get(unitId)!
    if (ps.length === 0) return undefined
    const far = Math.max(...ps.map((p) => col.get(p)!))
    return ps.filter((p) => col.get(p) === far).sort((a, b) => Number(onMain.has(b)) - Number(onMain.has(a)) || lane.get(a)! - lane.get(b)! || byId(a, b))[0]
  }
  /** Lanes to try, best first: the anchor's own, then the nearest on its side; off the main line, nearest it first. */
  const lanesFor = (anchor: string | undefined) => {
    const all = Array.from({ length: MAX_BRANCH_LANES }, (_, i) => i + 1)
    const own = anchor === undefined ? 0 : lane.get(anchor)!
    if (own === 0) return all.sort((a, b) => Math.abs(laneRow(a)) - Math.abs(laneRow(b)) || a - b)
    const side = Math.sign(laneRow(own))
    return all.filter((l) => Math.sign(laneRow(l)) === side).sort((a, b) => Math.abs(laneRow(a) - laneRow(own)) - Math.abs(laneRow(b) - laneRow(own)) || a - b)
  }
  let lastMainCol = -1
  for (const unitId of topo) {
    const min = Math.max(0, ...preds.get(unitId)!.map((p) => col.get(p)! + 1))
    if (onMain.has(unitId)) {
      const c = Math.max(min, lastMainCol + 1)
      lastMainCol = c
      col.set(unitId, c)
      lane.set(unitId, 0)
      continue
    }
    const tryLanes = lanesFor(anchorOf(unitId))
    let c = min
    let l = tryLanes.find((candidate) => lanesAt(c)[candidate] === null)
    while (l === undefined) {
      c += 1
      l = tryLanes.find((candidate) => lanesAt(c)[candidate] === null)
    }
    lanesAt(c)[l] = unitId
    col.set(unitId, c)
    lane.set(unitId, l)
  }

  return {
    stars: topo.map((unitId) => ({ unitId, col: col.get(unitId)!, lane: lane.get(unitId)! })).sort((a, b) => a.col - b.col || a.lane - b.lane),
    mainline,
    columns: topo.reduce((max, unitId) => Math.max(max, col.get(unitId)! + 1), 0),
  }
}

/** Kahn's order, lowest `(order, id)` first among the stars free to go; a cycle is broken at its lowest star. */
function topologicalOrder(ids: string[], preds: ReadonlyMap<string, string[]>, succs: ReadonlyMap<string, string[]>, cmp: (a: string, b: string) => number) {
  const waiting = new Map(ids.map((id) => [id, new Set(preds.get(id))]))
  const topo: string[] = []
  const cycleBreaks: Prerequisite[] = []
  const done = new Set<string>()
  while (topo.length < ids.length) {
    const free = ids.filter((id) => !done.has(id) && waiting.get(id)!.size === 0).sort(cmp)
    let next = free[0]
    if (next === undefined) {
      next = ids.filter((id) => !done.has(id)).sort(cmp)[0]
      for (const from of waiting.get(next)!) cycleBreaks.push({ from, to: next })
      waiting.get(next)!.clear()
    }
    done.add(next)
    topo.push(next)
    for (const s of succs.get(next) ?? []) waiting.get(s)?.delete(next)
  }
  return { topo, cycleBreaks }
}

/** `links` with each star of `chain` also linked to the one after it (`forward`) or before it. */
function withChain(links: ReadonlyMap<string, string[]>, chain: readonly string[], forward = false) {
  const out = new Map([...links].map(([id, list]) => [id, [...list]]))
  for (let i = 1; i < chain.length; i += 1) {
    const [at, other] = forward ? [chain[i - 1], chain[i]] : [chain[i], chain[i - 1]]
    if (!out.get(at)!.includes(other)) out.get(at)!.push(other)
  }
  return out
}

function ancestorSets(topo: readonly string[], preds: ReadonlyMap<string, string[]>) {
  const ancestors = new Map<string, Set<string>>()
  for (const id of topo) {
    const set = new Set<string>()
    for (const p of preds.get(id)!) {
      set.add(p)
      for (const a of ancestors.get(p)!) set.add(a)
    }
    ancestors.set(id, set)
  }
  return ancestors
}

/** The longest chain, starting from the longest-reaching star; ties to the lower `(order, id)`. */
function longestChain(topo: readonly string[], succs: ReadonlyMap<string, string[]>, cmp: (a: string, b: string) => number) {
  const reach = new Map<string, number>()
  for (const id of [...topo].reverse()) reach.set(id, 1 + Math.max(0, ...succs.get(id)!.map((s) => reach.get(s)!)))
  const best = (ids: readonly string[]) => [...ids].sort((a, b) => reach.get(b)! - reach.get(a)! || cmp(a, b))[0] as string | undefined
  const chain: string[] = []
  let at = best(topo)
  while (at !== undefined) {
    chain.push(at)
    const want = reach.get(at)! - 1
    at = best(succs.get(at)!.filter((s) => reach.get(s) === want))
  }
  return chain
}

function checkedMainline(mainline: readonly string[], onPlanet: (unitId: string) => boolean, ancestors: ReadonlyMap<string, Set<string>>) {
  const seen = new Set<string>()
  mainline.forEach((unitId, i) => {
    if (!onPlanet(unitId)) throw new Error(`${unitId} is not on this planet`)
    if (seen.has(unitId)) throw new Error(`${unitId} is listed twice`)
    seen.add(unitId)
    for (const later of mainline.slice(i + 1)) if (ancestors.get(unitId)!.has(later)) throw new Error(`${later} is a prerequisite of ${unitId}, so it cannot come after it`)
  })
  return [...mainline]
}
