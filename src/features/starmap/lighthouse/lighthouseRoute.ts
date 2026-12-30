/*
 * A lighthouse's route on the subject's constellation tree (ADR 0008 point 7;
 * stoa-frontend#869: it passes every constellation on the way). One line, from
 * one real prerequisite to the next, never past one:
 *
 *   - Before each constellation comes one it needs and that none of its other
 *     needs already builds on (`directNeeds`), so nothing is jumped over.
 *   - Of several, the one that keeps to the branch: what it hangs from, else
 *     one that hangs further out on the same branch, else one that builds on
 *     what it hangs from. Still several: the one with the most before it, then
 *     by id. The others show when a constellation is picked; all of them at
 *     once is a web.
 *   - Where constellations need each other in a round, only what one hangs
 *     from counts: the others are not followed, so the way always ends.
 *
 * The rule reads the course alone, not what is lit nor the order things came
 * in, so the way stays put while the student moves along it. It starts at the
 * Foundations (the last one folded into them), or at the planet; the steps to
 * what is lit are the walked part, up to where the student is.
 *
 * A horizon chapter has the way to each constellation it builds on, and a last
 * step from there.
 */
import { directNeeds } from '@/features/starmap/fold/dependencies'
import { allBefore } from '@/features/starmap/routes/routeOrder'
import { PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'

export type Course = {
  /** Everything a constellation needs, what it hangs from included; for a horizon chapter, its constellations. */
  needs: (id: string) => readonly string[]
  /** What it hangs from on the tree. */
  parentOf: (id: string) => string | null
}

function hangsFrom(id: string, from: string, parentOf: Course['parentOf']): boolean {
  const seen = new Set<string>()
  for (let at = parentOf(id); at !== null && !seen.has(at); at = parentOf(at)) {
    if (at === from) return true
    seen.add(at)
  }
  return false
}

/** What `id` needs, without those that need it back (other than what it hangs from), and none that another one builds on. */
function comesBefore(id: string, { needs, parentOf }: Course): string[] {
  const parent = parentOf(id)
  const own = needs(id).filter((need) => need !== id && (need === parent || !allBefore(need, needs).has(id)))
  return directNeeds(id, (at) => (at === id ? own : needs(at)))
}

/** The constellation the way to `id` comes from; null when it needs none. */
export function stopBefore(id: string, course: Course): string | null {
  const direct = comesBefore(id, course)
  const parent = course.parentOf(id)
  if (parent !== null && direct.includes(parent)) return parent
  const before = new Map(direct.map((need) => [need, allBefore(need, course.needs)]))
  const further = parent === null ? [] : direct.filter((need) => hangsFrom(need, parent, course.parentOf))
  const over = parent === null ? [] : direct.filter((need) => before.get(need)!.has(parent))
  const among = further.length > 0 ? further : over.length > 0 ? over : direct
  return [...among].sort((a, b) => before.get(b)!.size - before.get(a)!.size || (a < b ? -1 : 1))[0] ?? null
}

function wayTo(id: string, course: Course, folded: (id: string) => boolean): RouteStep[] {
  const chain = [id]
  while (!folded(chain[0])) {
    const before = stopBefore(chain[0], course)
    if (before === null || chain.includes(before)) break
    chain.unshift(before)
  }
  const path = chain.length > 1 && folded(chain[0]) ? chain : [PLANET, ...chain]
  return path.slice(1).map((to, i) => ({ from: path[i], to }))
}

/** The steps to a lighthouse, in the order they are walked. `horizon`: it is a horizon chapter. */
export function lighthouseRoute(id: string, course: Course, folded: (id: string) => boolean, horizon = false): RouteStep[] {
  if (!horizon) return wayTo(id, course, folded)
  const steps: RouteStep[] = []
  for (const zone of comesBefore(id, course)) {
    for (const step of [...wayTo(zone, course, folded), { from: zone, to: id }]) {
      if (!steps.some((kept) => kept.from === step.from && kept.to === step.to)) steps.push(step)
    }
  }
  return steps
}

/** How far to scroll the tree so a lighthouse stands at the top of what is seen, with as much of the way to it below as fits. */
export function lighthouseScroll(top: number, stageHeight: number, treeHeight: number): number {
  return Math.round(Math.max(0, Math.min(treeHeight - stageHeight, top)))
}
