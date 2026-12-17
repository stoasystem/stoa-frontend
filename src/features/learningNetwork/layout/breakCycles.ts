/*
 * Breaking the loops in the zone dependencies, from the data alone (#828,
 * ADR 0008 "本地真实数据样品学到的两件事" 1).
 *
 * Summing star prerequisites up to zones makes loops: today four groups of
 * zones depend on each other round a loop (listed on stoasystem/stoa-backend#753).
 * Depth cannot be counted round a loop, so inside each group the zones are put
 * in one fixed order and every edge that runs against it is set aside for
 * depth. It stays a relation: the network still draws it when a star is
 * selected.
 *
 * The order inside a group is by school year, the one thing in the data that
 * says what comes first: the zone whose stars are met earlier comes first
 * (the mean `schoolYear` of its stars, then its earliest year, then its latest
 * year), and the zone id settles a tie. It never reads learning state, and
 * never the order the zones or edges arrive in, so the same data always breaks
 * the same edges. New loops (a cross-subject prerequisite, #752) need no change.
 */
import type { ZoneDependency } from '@/features/learningNetwork/layout/networkInput'

/** A key to order the zones of one loop by; compared element by element, smaller first. */
export type CycleOrderKey = readonly number[]

export type CycleBreak = {
  /** Edges depth is counted along: together they have no loop. */
  kept: ZoneDependency[]
  /** Edges set aside for depth; still relations. */
  broken: ZoneDependency[]
  /** The groups of zones that depend on each other round a loop, each sorted by the order used. */
  groups: string[][]
}

function compareKeys(a: CycleOrderKey, b: CycleOrderKey): number {
  const length = Math.max(a.length, b.length)
  for (let index = 0; index < length; index += 1) {
    const left = a[index] ?? Number.POSITIVE_INFINITY
    const right = b[index] ?? Number.POSITIVE_INFINITY
    if (left !== right) return left < right ? -1 : 1
  }
  return 0
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * The strongly connected components of more than one node (Tarjan), each
 * sorted by id and the list sorted by its first id: the same whatever order
 * `nodes` and `edges` come in.
 */
export function findCycleGroups(nodes: readonly string[], edges: readonly ZoneDependency[]): string[][] {
  const sortedNodes = [...new Set(nodes)].sort(compareIds)
  const following = new Map<string, string[]>()
  for (const edge of edges) {
    const list = following.get(edge.from) ?? []
    list.push(edge.to)
    following.set(edge.from, list)
  }
  for (const list of following.values()) list.sort(compareIds)

  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const onStack = new Set<string>()
  const groups: string[][] = []

  const visit = (node: string): void => {
    index.set(node, index.size)
    low.set(node, index.get(node)!)
    stack.push(node)
    onStack.add(node)
    for (const next of following.get(node) ?? []) {
      if (!index.has(next)) {
        visit(next)
        low.set(node, Math.min(low.get(node)!, low.get(next)!))
      } else if (onStack.has(next)) {
        low.set(node, Math.min(low.get(node)!, index.get(next)!))
      }
    }
    if (low.get(node) === index.get(node)) {
      const group: string[] = []
      for (;;) {
        const member = stack.pop()!
        onStack.delete(member)
        group.push(member)
        if (member === node) break
      }
      if (group.length > 1) groups.push(group.sort(compareIds))
    }
  }

  for (const node of sortedNodes) if (!index.has(node)) visit(node)
  return groups.sort((a, b) => compareIds(a[0], b[0]))
}

/**
 * Split `edges` into the ones depth counts along and the ones set aside.
 * `orderKey(zoneId)` orders the zones inside a loop (see the module comment);
 * the zone id breaks a tie. `edges` must already be without duplicates and
 * self-loops.
 */
export function breakCycles(
  nodes: readonly string[],
  edges: readonly ZoneDependency[],
  orderKey: (zoneId: string) => CycleOrderKey,
): CycleBreak {
  const groups = findCycleGroups(nodes, edges).map((group) =>
    [...group].sort((a, b) => compareKeys(orderKey(a), orderKey(b)) || compareIds(a, b)),
  )
  const place = new Map<string, { group: number; position: number }>()
  groups.forEach((group, groupIndex) =>
    group.forEach((zoneId, position) => place.set(zoneId, { group: groupIndex, position })),
  )

  const kept: ZoneDependency[] = []
  const broken: ZoneDependency[] = []
  for (const edge of edges) {
    const from = place.get(edge.from)
    const to = place.get(edge.to)
    if (from && to && from.group === to.group && from.position > to.position) broken.push(edge)
    else kept.push(edge)
  }
  return { kept, broken, groups }
}
