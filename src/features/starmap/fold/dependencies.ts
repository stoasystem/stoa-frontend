/*
 * What a constellation builds on, as the routes the tree draws when it is
 * picked or pointed at (the user, 2026-12-22: "where are the routes and the
 * dependencies?"). Pure; `ConstellationTree.tsx` draws them.
 *
 *   - Every direct prerequisite gets a route to it, not only the one it hangs
 *     from. One that another of its prerequisites already builds on is left
 *     out: the way there passes it anyway.
 *   - A prerequisite not reached yet is followed back along what it hangs from
 *     only, until what is reached, the Foundations glyph, or the planet: all
 *     of theirs at once is a web, and each shows its own when it is picked.
 */
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import { PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'

type Needs = (id: string) => readonly string[]

/** Everything `id` builds on, however far back; itself too when that comes round to it. */
export function allBefore(id: string, needs: Needs): Set<string> {
  const seen = new Set<string>()
  const open = [...needs(id)]
  while (open.length > 0) {
    const at = open.pop()!
    if (seen.has(at)) continue
    seen.add(at)
    open.push(...needs(at))
  }
  return seen
}

/** The prerequisites of `id` that no other of its prerequisites builds on. */
export function directNeeds(id: string, needs: Needs): string[] {
  const own = [...new Set(needs(id))].filter((need) => need !== id)
  const before = new Map(own.map((need) => [need, allBefore(need, needs)]))
  return own.filter((need) => !own.some((other) => other !== need && before.get(other)!.has(need) && !before.get(need)!.has(other)))
}

/** The routes to `id`: from each of its direct prerequisites, then the way back from each. `folded` ones stand together in the Foundations glyph. */
export function dependencyRoutes(
  id: string,
  needs: Needs,
  parentOf: (id: string) => string | null,
  reached: (id: string) => boolean,
  folded: (id: string) => boolean,
): RouteStep[] {
  const direct = directNeeds(id, needs)
  if (direct.length === 0) return [{ from: PLANET, to: id }]
  const steps: RouteStep[] = [...new Set(direct.map((need) => (folded(need) ? FOUNDATIONS : need)))].map((from) => ({ from, to: id }))
  const followed = new Set([id])
  for (const need of direct) {
    let to = need
    while (!folded(to) && !reached(to) && !followed.has(to)) {
      followed.add(to)
      const parent = parentOf(to)
      steps.push({ from: parent === null ? PLANET : folded(parent) ? FOUNDATIONS : parent, to })
      if (parent === null) break
      to = parent
    }
  }
  return steps
}
