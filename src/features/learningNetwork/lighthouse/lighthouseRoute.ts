/*
 * A lighthouse's default route (#834, ADR 0008 decision 6), in world terms:
 * no screen, no camera. Pure.
 *
 * The route is the chain of zones still to learn, from where the student
 * stands to the lighthouse, walked backwards from it over the network's
 * relations (the ones the layout kept for depth: a relation set aside to undo
 * a loop is left out, so the walk always ends). At each zone not yet lit, the
 * step goes to one of its unlit prerequisites; where none is left, the route
 * starts at the lit prerequisite it builds on (the anchor), so the first
 * segment begins at something the student already has.
 *
 *   shortest  the fewest zones still to learn;
 *   cross     the fewest that still crosses between subjects once (math <->
 *             physics: trigonometry -> waves -> Fourier analysis).
 * The cross-subject chain is the default unless it is more than one zone
 * longer than the shortest; then the shortest is (#834).
 *
 * A zone counts as lit when every one of its stars is, or when the root fold
 * presumes it mastered. Ties go to a cross-subject step, then the higher row,
 * then the smaller id, so the same network always gives the same route.
 */
import type { NetworkLayout, NetworkNode } from '@/features/learningNetwork/layout/layoutNetwork'

export function isNodeLit(node: NetworkNode): boolean {
  return node.folded || (node.starCount > 0 && node.litCount === node.starCount)
}

export function lighthouseRoute(layout: NetworkLayout, targetId: string): string[] | null {
  const byId = new Map(layout.nodes.map((node) => [node.id, node]))
  const target = byId.get(targetId)
  if (!target) return null
  if (isNodeLit(target)) return [targetId]

  const before = new Map<string, string[]>()
  for (const relation of layout.relations) {
    if (relation.broken || !byId.has(relation.from) || !byId.has(relation.to)) continue
    const list = before.get(relation.to) ?? []
    if (!list.includes(relation.from)) list.push(relation.from)
    before.set(relation.to, list)
  }
  const lit = (id: string) => isNodeLit(byId.get(id)!)
  const unlitBefore = (id: string) => (before.get(id) ?? []).filter((prior) => !lit(prior))
  const litBefore = (id: string) => (before.get(id) ?? []).filter(lit)
  const crosses = (a: string, b: string) => byId.get(a)!.subjectId !== byId.get(b)!.subjectId

  // Zones still to learn on the shortest chain ending at `id` (itself included).
  const shortMemo = new Map<string, number>()
  const short = (id: string): number => {
    const known = shortMemo.get(id)
    if (known !== undefined) return known
    shortMemo.set(id, Infinity) // a guard; relations kept for depth have no loop
    const priors = unlitBefore(id)
    const value = 1 + (priors.length === 0 ? 0 : Math.min(...priors.map(short)))
    shortMemo.set(id, value)
    return value
  }
  // The same, for a chain that crosses between subjects at least once (Infinity: none does).
  const crossMemo = new Map<string, number>()
  const cross = (id: string): number => {
    const known = crossMemo.get(id)
    if (known !== undefined) return known
    crossMemo.set(id, Infinity)
    const priors = unlitBefore(id)
    const value =
      priors.length === 0
        ? litBefore(id).some((anchor) => crosses(anchor, id))
          ? 1
          : Infinity
        : 1 + Math.min(...priors.map((prior) => (crosses(prior, id) ? short(prior) : cross(prior))))
    crossMemo.set(id, value)
    return value
  }

  const rank = (here: string) => (a: string, b: string) =>
    Number(crosses(b, here)) - Number(crosses(a, here)) || byId.get(b)!.row - byId.get(a)!.row || (a < b ? -1 : a > b ? 1 : 0)

  const walk = (wantCross: boolean): string[] => {
    const out: string[] = []
    let id = targetId
    let needCross = wantCross
    for (let guard = 0; guard <= layout.nodes.length; guard += 1) {
      out.unshift(id)
      const priors = unlitBefore(id)
      if (priors.length === 0) {
        const anchors = litBefore(id).filter((anchor) => !needCross || crosses(anchor, id))
        const anchor = anchors.sort(rank(id))[0]
        if (anchor) out.unshift(anchor)
        break
      }
      const here = id
      const cost = (prior: string) => (needCross ? (crosses(prior, here) ? short(prior) : cross(prior)) : short(prior))
      const best = Math.min(...priors.map(cost))
      const next = priors.filter((prior) => cost(prior) === best).sort(rank(here))[0]
      if (needCross && crosses(next, here)) needCross = false
      id = next
    }
    return out
  }

  const shortest = walk(false)
  if (cross(targetId) === Infinity) return shortest
  const crossing = walk(true)
  return crossing.length - shortest.length > 1 ? shortest : crossing
}

/** Whether `route` still fits the network: every id placed, consecutive ids related, ending at `targetId`. */
export function routeFits(layout: NetworkLayout, targetId: string, route: readonly string[]): boolean {
  if (route.length === 0 || route[route.length - 1] !== targetId) return false
  const ids = new Set(layout.nodes.map((node) => node.id))
  if (!route.every((id) => ids.has(id))) return false
  const related = new Set(layout.relations.map((relation) => `${relation.from}->${relation.to}`))
  return route.every((id, index) => index === 0 || related.has(`${route[index - 1]}->${id}`))
}
