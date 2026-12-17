/*
 * What a selected zone's route is (#830, ADR 0008 decision 8), in world
 * terms: no screen, no camera. Pure.
 *
 *   up path    where the zone comes from. It is lit along the skeleton the
 *              network already draws (dependency lines and root trunks), so
 *              no extra straight line appears: walk the skeleton backwards
 *              from the zone. Anchors are not relations and are not walked.
 *              A relation the layout broke to undo a loop (`broken`) is not
 *              on the skeleton; when its target is the selected zone it is
 *              still a prerequisite, so it is drawn as its own line, dashed.
 *              So is an inverted relation (its prerequisite clearly of a
 *              later year), which the skeleton only draws dashed.
 *   down path  where the zone leads: every relation out of it, first hop
 *              only, broken or not. One line per relation: when the skeleton
 *              already draws that very relation the route lights it instead
 *              of drawing it again.
 *   names      the selected zone, every node on the up path (a root fold
 *              included) and every first-hop endpoint always show their
 *              names (`labels.ts` moves them, it never hides them).
 *
 * An endpoint folded into the roots stands as its lane's root fold, unless
 * the student opened that fold (#832, `opened`): then it stands as itself, and
 * a zone of an opened fold can be selected too. An
 * endpoint under the nebula is shown through it (`throughCloud`) until the
 * selection ends. Lines between lanes are only ever math <-> physics (the
 * layout's `CROSS_LANE_SUBJECTS`); a relation into another lane is left out.
 */
import {
  CROSS_LANE_SUBJECTS,
  foldIdOf,
  type NetworkLayout,
  type NetworkNode,
  type Point,
} from '@/features/learningNetwork/layout/layoutNetwork'

/** A straight route line between two placed things (zone or root fold). */
export type RouteLine = {
  from: string
  to: string
  /** Between two subjects (math <-> physics): dashed, with flowing light. */
  crossSubject: boolean
  /** The skeleton already draws it; the route only lights it. */
  onSkeleton: boolean
  /** A relation the layout set aside to undo a loop (#828), or an inverted one: drawn dashed. */
  broken: boolean
}

/** A root trunk lit by the up path: the trunk toward `targetSubjectId`, and the branches to `branchTo`. */
export type LitTrunk = { foldId: string; targetSubjectId: string; branchTo: string[] }

export type SelectionRoute = {
  selected: string
  /** Zones and root folds on the up path, the selected zone not included. */
  up: string[]
  /** Skeleton dependency edges on the up path, as `from->to`. */
  upSkeleton: RouteLine[]
  upTrunks: LitTrunk[]
  /** Up-path relations the skeleton does not draw (broken ones into the selected zone). */
  upExtra: RouteLine[]
  /** First-hop endpoints (zone ids, or a root fold's id). */
  endpoints: string[]
  down: RouteLine[]
  /** Endpoints under the nebula, shown through it while selected. */
  throughCloud: string[]
  /** Every node whose name must show: selected, up, endpoints. */
  named: string[]
}

export function lineKey(from: string, to: string): string {
  return `${from}->${to}`
}

/** Zones a student can select: those drawn with a glyph (in view, root gaps, horizon). */
export function selectableIds(layout: NetworkLayout): string[] {
  return layout.nodes.filter((node) => !node.folded && node.band !== 'cloud').map((node) => node.id)
}

/** Where a node or root fold sits in the world, or null if it is neither. */
export function placeOf(layout: NetworkLayout, id: string): Point | null {
  const node = layout.nodes.find((candidate) => candidate.id === id)
  if (node) return node.position
  return layout.folds.find((fold) => fold.id === id)?.position ?? null
}

function subjectOfId(layout: NetworkLayout, id: string): string | null {
  const node = layout.nodes.find((candidate) => candidate.id === id)
  if (node) return node.subjectId
  return layout.folds.find((fold) => fold.id === id)?.subjectId ?? null
}

function crossAllowed(a: string, b: string): boolean {
  return a === b || (CROSS_LANE_SUBJECTS.has(a) && CROSS_LANE_SUBJECTS.has(b))
}

const NONE: ReadonlySet<string> = new Set()

/** `opened`: folded zones shown in place because the student opened their root fold (#832). */
export function routeOf(layout: NetworkLayout, selected: string, opened: ReadonlySet<string> = NONE): SelectionRoute | null {
  const nodeById = new Map<string, NetworkNode>(layout.nodes.map((node) => [node.id, node]))
  const start = nodeById.get(selected)
  if (!start || (start.folded && !opened.has(selected))) return null

  /** What stands for a node on screen: itself, or its lane's fold when folded (and not opened). */
  const standIn = (id: string): string | null => {
    const node = nodeById.get(id)
    if (!node) return null
    if (!node.folded || opened.has(id)) return id
    const fold = foldIdOf(node.subjectId)
    return layout.folds.some((candidate) => candidate.id === fold) ? fold : null
  }
  const lineOf = (from: string, to: string, onSkeleton: boolean, broken: boolean): RouteLine => ({
    from,
    to,
    crossSubject: subjectOfId(layout, from) !== subjectOfId(layout, to),
    onSkeleton,
    broken,
  })

  // ---- up: the skeleton, walked backwards ----
  const relations = layout.skeleton.filter((edge) => edge.kind === 'dependency' || edge.kind === 'trunk')
  const into = new Map<string, typeof relations>()
  for (const edge of relations) {
    const list = into.get(edge.to) ?? []
    list.push(edge)
    into.set(edge.to, list)
  }
  const up = new Set<string>()
  const upSkeleton: RouteLine[] = []
  const trunkBranches = new Map<string, Set<string>>() // foldId -> targets
  const queue = [selected]
  const seen = new Set(queue)
  while (queue.length > 0) {
    const id = queue.shift()!
    for (const edge of into.get(id) ?? []) {
      if (edge.kind === 'trunk') {
        const targets = trunkBranches.get(edge.from) ?? new Set<string>()
        targets.add(edge.to)
        trunkBranches.set(edge.from, targets)
      } else {
        upSkeleton.push(lineOf(edge.from, edge.to, true, false))
      }
      up.add(edge.from)
      if (!seen.has(edge.from)) {
        seen.add(edge.from)
        queue.push(edge.from)
      }
    }
  }
  const upTrunks: LitTrunk[] = []
  for (const trunk of layout.trunks) {
    const targets = trunkBranches.get(trunk.foldId)
    if (!targets) continue
    const branchTo = trunk.branches.map((branch) => branch.to).filter((to) => targets.has(to))
    if (branchTo.length > 0) upTrunks.push({ foldId: trunk.foldId, targetSubjectId: trunk.targetSubjectId, branchTo })
  }

  // ---- broken relations into the selected zone: still prerequisites ----
  const upExtra: RouteLine[] = []
  for (const relation of layout.relations) {
    if (relation.to !== selected || !(relation.broken || relation.inverted)) continue
    const from = standIn(relation.from)
    if (!from || from === selected || !crossAllowed(subjectOfId(layout, from)!, start.subjectId)) continue
    if (upExtra.some((line) => line.from === from)) continue
    upExtra.push(lineOf(from, selected, false, true))
    up.add(from)
  }
  up.delete(selected)

  // ---- down: every first hop ----
  const skeletonKeys = new Set(relations.map((edge) => lineKey(edge.from, edge.to)))
  const down: RouteLine[] = []
  const endpoints: string[] = []
  for (const relation of layout.relations) {
    if (relation.from !== selected) continue
    const to = standIn(relation.to)
    if (!to || to === selected || endpoints.includes(to)) continue
    if (!crossAllowed(start.subjectId, subjectOfId(layout, to)!)) continue
    endpoints.push(to)
    down.push(lineOf(selected, to, skeletonKeys.has(lineKey(selected, to)), relation.broken || relation.inverted))
  }
  const throughCloud = endpoints.filter((id) => nodeById.get(id)?.band === 'cloud')

  const upList = [...up].sort()
  return {
    selected,
    up: upList,
    upSkeleton,
    upTrunks,
    upExtra,
    endpoints,
    down,
    throughCloud,
    named: [...new Set([selected, ...upList, ...endpoints])],
  }
}
