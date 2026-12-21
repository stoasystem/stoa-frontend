/*
 * A lighthouse's route on the subject's constellation tree (2026-12-17: the
 * lighthouses of #834 on the star map). The tree's branches are the main
 * dependencies (card 140): a constellation is best learnt after its parent.
 * So the way to a lighthouse is its line of ancestors, from where the student
 * is -- the nearest ancestor already reached (all its stars lit, or folded
 * into the foundations: presumed mastered) -- out to the lighthouse. With no
 * ancestor reached the route starts at the planet.
 *
 * A horizon chapter (stoa-backend#763) sits past the constellations it builds
 * on: its route is theirs, each ending in a step to the chapter.
 *
 * Nothing is kept: the tree does not move, so the route is the same every
 * time, and as the student lights constellations along it, those steps turn
 * gold instead of the route moving on ahead of them.
 */

/** Where the route starts when no ancestor is reached. */
export const PLANET = '@planet'

export type RouteStep = { from: string; to: string }

/** The steps from the nearest reached ancestor (or the planet) out to `regionId`; empty for an unknown id. */
export function routeToRegion(
  regionId: string,
  parentOf: ReadonlyMap<string, string | null>,
  reached: (regionId: string) => boolean,
): RouteStep[] {
  if (!parentOf.has(regionId)) return []
  const chain = [regionId]
  const seen = new Set(chain)
  let at = parentOf.get(regionId) ?? null
  while (at !== null && parentOf.has(at) && !seen.has(at)) {
    chain.push(at)
    seen.add(at)
    if (reached(at)) break
    at = parentOf.get(at) ?? null
  }
  const top = chain[chain.length - 1]
  const path = top !== regionId && reached(top) ? chain.reverse() : [PLANET, ...chain.reverse()]
  return path.slice(1).map((to, index) => ({ from: path[index], to }))
}

/** A lighthouse's steps: a constellation's own, or for a horizon chapter, each of its constellations' and a last step to it. */
export function lighthouseSteps(
  id: string,
  parentOf: ReadonlyMap<string, string | null>,
  reached: (regionId: string) => boolean,
  horizonZones: ReadonlyMap<string, readonly string[]>,
): RouteStep[] {
  const zones = horizonZones.get(id)
  if (!zones) return routeToRegion(id, parentOf, reached)
  const steps: RouteStep[] = []
  for (const zone of zones) {
    if (!parentOf.has(zone)) continue
    for (const step of routeToRegion(zone, parentOf, reached)) {
      if (!steps.some((kept) => kept.from === step.from && kept.to === step.to)) steps.push(step)
    }
    steps.push({ from: zone, to: id })
  }
  return steps
}
