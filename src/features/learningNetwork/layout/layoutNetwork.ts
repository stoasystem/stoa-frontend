/*
 * The learning network's layout (#828, ADR 0008): where each constellation
 * zone sits, which band it is in, and which lines are drawn when nothing is
 * selected. Pure: no canvas, no screen, no viewport. Everything is in the
 * network's own world coordinates, so zooming is a projection of a fixed
 * picture and no line can jump (ADR 0008 lesson 2).
 *
 * World coordinates: `x` grows to the right, `y` grows **upwards** from the
 * tip, so the tip (zones with nothing before them) is at the bottom, y = 0;
 * a renderer flips `y` when it projects. One row is `ROW_HEIGHT` units.
 *
 * Vertical (ADR 0008 amendment, 2026-12-17): a zone's main school year
 * (`mainSchoolYear`, the median of its stars' years), row 0 being HarmoS 3,
 * the first primary class -- under the dependency order: a zone is pushed up
 * just enough to sit above every zone it depends on (loops broken by
 * `breakCycles`). A zone with no year at all is placed by dependency depth.
 * So every lane reads by school year, roots at the bottom, fog at the top.
 *
 * The year wins over a clearly inverted dependency (the user, 2026-12-17): a
 * prerequisite whose main year is `INVERTED_YEARS` or more above its
 * dependent's does not push it up; that relation is `inverted`, drawn dashed
 * and still on a selected zone's route. A gap with evidence (#832) sits beside
 * its lane's root fold, not at its own year: the one place that depends on the
 * student.
 *
 * Horizontal: one lane per subject, in `LANE_ORDER`; math sits in the middle
 * with physics beside it, because the only lines across lanes are between
 * those two. Zones sharing a row in a lane are spread side by side, ordered by
 * where their prerequisites sit (then by id).
 *
 * Bands, by the student's school year Y:
 * all by the zone's main year M (`yearBand`):
 *   root   M is below Y: presumed mastered and folded
 *          into the lane's root fold -- unless the root-fold rule (#832)
 *          names it as a gap with evidence, then it stays out, unfolded;
 *   view   around Y: every zone has a visible line (pinned in tests);
 *   cloud  M is more than `VIEW_YEARS_AHEAD` past Y, or the zone has no
 *          year (the german zones today): under the fog;
 *   horizon  horizon chapters (#754), a strip above everything.
 * With no Y, nothing is folded and nothing is clouded but the year-less.
 *
 * The positions do not depend on the student: a zone is in the same place
 * for everyone, only its band changes.
 */
import { breakCycles, type CycleOrderKey } from '@/features/learningNetwork/layout/breakCycles'
import { mainSchoolYear, yearBand } from '@/features/learningNetwork/layout/mainYear'
import type {
  HorizonChapter,
  NetworkZone,
  StarSchoolYears,
  ZoneDependency,
  ZoneNames,
} from '@/features/learningNetwork/layout/networkInput'

/** Lanes left to right; a subject not listed goes after these, by id. */
export const LANE_ORDER: readonly string[] = ['english', 'math', 'physics', 'german']
/** The only subjects a line may cross lanes between (ADR 0008 decision 2). */
export const CROSS_LANE_SUBJECTS: ReadonlySet<string> = new Set(['math', 'physics'])
export { VIEW_YEARS_AHEAD } from '@/features/learningNetwork/layout/mainYear'
/** HarmoS year of row 0 in a language lane: the first primary class. */
export const FIRST_SCHOOL_YEAR = 3
/** Names shown at once when nothing is selected (ADR 0008 decision 9). */
export const NAME_BUDGET = { wide: 30, phone: 15 } as const

export const ROW_HEIGHT = 100
/**
 * How far, in rows (school years), a zone is pushed above a prerequisite that
 * sits at or above its own year: a step, not a whole year, so a long chain of
 * dependencies inside one year does not climb the lane past later years.
 */
export const DEPENDENCY_STEP = 0.25
/** Zones less than this many rows apart share one tier: spread side by side, never stacked on one spot. */
const TIER_GAP = 0.75
/** A prerequisite this many school years or more above its dependent places nothing: the relation is inverted. */
export const INVERTED_YEARS = 2
export const COLUMN_WIDTH = 140
export const LANE_GAP = 80

export type Point = { x: number; y: number }
export type Band = 'root' | 'view' | 'cloud' | 'horizon'

export type NetworkNode = {
  /** The zone id, or the horizon chapter id. */
  id: string
  kind: 'zone' | 'horizon'
  subjectId: string
  names: ZoneNames
  row: number
  /** The zone's main school year (`mainSchoolYear`); null for a horizon chapter or a zone without years. */
  mainYear: number | null
  /** Where it sits, in world coordinates; a folded zone keeps its own place here. */
  position: Point
  band: Band
  /** A root zone folded into its lane's root fold (false for a gap left out). */
  folded: boolean
  starCount: number
  litCount: number
}

/** One lane's folded roots, drawn as one cluster under the lane. */
export type RootFold = {
  /** `root:<subjectId>` */
  id: string
  subjectId: string
  zoneIds: string[]
  position: Point
}

/**
 * Every zone dependency (and horizon chapter's), once. `broken`: set aside to
 * undo a loop; `inverted`: its prerequisite is clearly of a later year, so it
 * places nothing and is drawn dashed.
 */
export type NetworkRelation = { from: string; to: string; broken: boolean; inverted: boolean }

/**
 * A line drawn when nothing is selected.
 *   dependency  between two visible nodes, the transitive reduction of them;
 *   trunk       from a root fold up to a visible node it leads to (see `trunks`);
 *   inverted    an inverted relation between two visible nodes, drawn dashed;
 *   anchor      a view zone with no relation to anything visible, tied to its
 *               lane's root fold (or, with none, the nearest visible zone of
 *               its lane) so no star in view floats without a line.
 */
export type SkeletonEdge = { from: string; to: string; kind: 'dependency' | 'trunk' | 'anchor' | 'inverted' }

/**
 * The tree a root fold's lines are bundled into, toward one lane: one trunk
 * from the fold up to a junction just below its lowest target, then a branch
 * to each target. All in world coordinates.
 */
export type RootTrunk = {
  foldId: string
  targetSubjectId: string
  path: Point[]
  branches: { to: string; path: Point[] }[]
}

export type NetworkLane = { subjectId: string; centerX: number; width: number }

export type NetworkLayout = {
  /** Sorted by id. */
  nodes: NetworkNode[]
  folds: RootFold[]
  relations: NetworkRelation[]
  skeleton: SkeletonEdge[]
  trunks: RootTrunk[]
  lanes: NetworkLane[]
  /** Which names show when nothing is selected, most important first, within `NAME_BUDGET`. */
  names: { wide: string[]; phone: string[] }
  /** The loops found, each in the order used to break it. */
  cycleGroups: string[][]
  /** Zones placed above their main year's row to sit above a prerequisite, by id. */
  pushedUp: string[]
}

export type NetworkInput = {
  zones: readonly NetworkZone[]
  zoneDependencies: readonly ZoneDependency[]
  /** Horizon chapters (#754); empty until they land. */
  horizonChapters?: readonly HorizonChapter[]
  /** Each star's `schoolYear` (#751). Without it, a zone's `years` stand in. */
  starSchoolYears?: StarSchoolYears
  /** The student's HarmoS school year, or null when the profile says none. */
  studentYear: number | null
  litUnitIds: Iterable<string>
  /**
   * Root zones the root-fold rule (#832) keeps out of the fold: gaps with
   * evidence. The rule is its own function; the layout only reads its answer.
   */
  rootGapZoneIds?: Iterable<string>
}

export function foldIdOf(subjectId: string): string {
  return `root:${subjectId}`
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function laneIndex(subjectId: string): number {
  const index = LANE_ORDER.indexOf(subjectId)
  return index === -1 ? LANE_ORDER.length : index
}

function compareLanes(a: string, b: string): number {
  return laneIndex(a) - laneIndex(b) || compareIds(a, b)
}

function crossesAllowed(a: string, b: string): boolean {
  return a === b || (CROSS_LANE_SUBJECTS.has(a) && CROSS_LANE_SUBJECTS.has(b))
}

/**
 * The lane's zones in tiers, bottom up: sorted by row, a zone joins the tier
 * below while it is less than `TIER_GAP` above that tier's highest. Zones of
 * two tiers are then at least `TIER_GAP` apart in height, so spreading each
 * tier across never puts two zones on one spot.
 */
function tiers(members: readonly string[], row: ReadonlyMap<string, number>): string[][] {
  const sorted = [...members].sort((a, b) => row.get(a)! - row.get(b)! || compareIds(a, b))
  const out: string[][] = []
  let top = Number.NEGATIVE_INFINITY
  for (const id of sorted) {
    const at = row.get(id)!
    if (out.length === 0 || at - top >= TIER_GAP) out.push([id])
    else out[out.length - 1].push(id)
    top = at
  }
  return out
}

/** Longest chain below each node over `edges` (acyclic), restricted to `nodes`. */
function depths(nodes: readonly string[], edges: readonly ZoneDependency[]): Map<string, number> {
  const inSet = new Set(nodes)
  const before = new Map<string, string[]>()
  for (const edge of edges) {
    if (!inSet.has(edge.from) || !inSet.has(edge.to)) continue
    const list = before.get(edge.to) ?? []
    list.push(edge.from)
    before.set(edge.to, list)
  }
  const depth = new Map<string, number>()
  const visit = (node: string): number => {
    const known = depth.get(node)
    if (known !== undefined) return known
    let deepest = 0
    for (const prior of before.get(node) ?? []) deepest = Math.max(deepest, visit(prior) + 1)
    depth.set(node, deepest)
    return deepest
  }
  for (const node of nodes) visit(node)
  return depth
}

/** Drop every edge implied by a longer path (the graph is acyclic). */
function transitiveReduction(edges: readonly ZoneDependency[]): ZoneDependency[] {
  const following = new Map<string, string[]>()
  for (const edge of edges) {
    const list = following.get(edge.from) ?? []
    list.push(edge.to)
    following.set(edge.from, list)
  }
  const reachesAvoiding = (start: string, goal: string): boolean => {
    // Is `goal` reachable from `start` by a path of length >= 2?
    const seen = new Set<string>()
    const stack = (following.get(start) ?? []).filter((next) => next !== goal)
    while (stack.length > 0) {
      const node = stack.pop()!
      if (node === goal) return true
      if (seen.has(node)) continue
      seen.add(node)
      stack.push(...(following.get(node) ?? []))
    }
    return false
  }
  return edges.filter((edge) => !reachesAvoiding(edge.from, edge.to))
}

function dedupeEdges(edges: Iterable<ZoneDependency>, known: ReadonlySet<string>): ZoneDependency[] {
  const seen = new Set<string>()
  const out: ZoneDependency[] = []
  for (const { from, to } of edges) {
    if (from === to || !known.has(from) || !known.has(to)) continue
    const key = `${from}\u0000${to}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ from, to })
  }
  return out.sort((a, b) => compareIds(a.from, b.from) || compareIds(a.to, b.to))
}

export function layoutNetwork(input: NetworkInput): NetworkLayout {
  const studentYear = input.studentYear
  const lit = new Set(input.litUnitIds)
  const gaps = new Set(input.rootGapZoneIds ?? [])

  // ---- normalise: order never depends on how the input arrived ----
  const zoneById = new Map<string, NetworkZone>()
  for (const zone of [...input.zones].sort((a, b) => compareIds(a.zoneId, b.zoneId))) {
    if (!zoneById.has(zone.zoneId)) zoneById.set(zone.zoneId, zone)
  }
  const zoneIds = [...zoneById.keys()]
  const chapters = [...(input.horizonChapters ?? [])]
    .filter((chapter) => !zoneById.has(chapter.chapterId))
    .sort((a, b) => compareIds(a.chapterId, b.chapterId))
    .filter((chapter, index, all) => index === 0 || all[index - 1].chapterId !== chapter.chapterId)

  const edges = dedupeEdges(input.zoneDependencies, new Set(zoneIds))
  const year = new Map(zoneIds.map((id) => [id, mainSchoolYear(zoneById.get(id)!, input.starSchoolYears)]))

  // ---- loops: broken from the data alone ----
  const orderKey = (id: string): CycleOrderKey => {
    const zone = zoneById.get(id)!
    return [
      year.get(id) ?? Number.POSITIVE_INFINITY,
      zone.years?.from ?? Number.POSITIVE_INFINITY,
      zone.years?.to ?? Number.POSITIVE_INFINITY,
    ]
  }
  const { kept, broken, groups } = breakCycles(zoneIds, edges, orderKey)
  const brokenKeys = new Set(broken.map((edge) => `${edge.from}\u0000${edge.to}`))

  // ---- rows: the main year, pushed up above every prerequisite ----
  const row = new Map<string, number>()
  const yearless = zoneIds.filter((id) => year.get(id) === null)
  const yearlessDepth = depths(yearless, kept)
  const yearRow = new Map<string, number>(
    zoneIds.map((id) => {
      const main = year.get(id)
      return [id, main === null || main === undefined ? yearlessDepth.get(id)! : Math.max(0, Math.round(main) - FIRST_SCHOOL_YEAR)]
    }),
  )
  const invertedKeys = new Set(
    kept
      .filter((edge) => {
        const from = year.get(edge.from)
        const to = year.get(edge.to)
        return typeof from === 'number' && typeof to === 'number' && from - to >= INVERTED_YEARS
      })
      .map((edge) => `${edge.from}\u0000${edge.to}`),
  )
  const isInverted = (edge: ZoneDependency) => invertedKeys.has(`${edge.from}\u0000${edge.to}`)
  const prerequisites = new Map<string, string[]>()
  for (const edge of kept.filter((candidate) => !isInverted(candidate))) prerequisites.set(edge.to, [...(prerequisites.get(edge.to) ?? []), edge.from])
  const depthOf = depths(zoneIds, kept)
  const pushedUp: string[] = []
  for (const id of [...zoneIds].sort((a, b) => depthOf.get(a)! - depthOf.get(b)! || compareIds(a, b))) {
    const floor = Math.max(-DEPENDENCY_STEP, ...(prerequisites.get(id) ?? []).map((prior) => row.get(prior)!)) + DEPENDENCY_STEP
    const own = yearRow.get(id)!
    row.set(id, Math.max(own, floor))
    if (floor > own) pushedUp.push(id)
  }
  const topRow = zoneIds.length === 0 ? 0 : Math.max(...zoneIds.map((id) => row.get(id)!)) + 1
  for (const chapter of chapters) row.set(chapter.chapterId, topRow)

  // ---- bands ----
  const band = new Map<string, Band>()
  const folded = new Set<string>()
  for (const id of zoneIds) {
    const zoneBand: Band = yearBand(year.get(id) ?? null, studentYear)
    band.set(id, zoneBand)
    if (zoneBand === 'root' && !gaps.has(id)) folded.add(id)
  }
  for (const chapter of chapters) band.set(chapter.chapterId, 'horizon')

  // ---- lanes and positions ----
  const subjectOf = new Map<string, string>([
    ...zoneIds.map((id): [string, string] => [id, zoneById.get(id)!.subjectId]),
    ...chapters.map((chapter): [string, string] => [chapter.chapterId, chapter.subjectId]),
  ])
  const allIds = [...subjectOf.keys()].sort(compareIds)
  const subjects = [...new Set(subjectOf.values())].sort(compareLanes)
  const before = new Map<string, string[]>()
  const relationEdges: ZoneDependency[] = [
    ...kept,
    ...chapters.flatMap((chapter) =>
      [...new Set(chapter.zoneIds)].filter((id) => zoneById.has(id)).map((id) => ({ from: id, to: chapter.chapterId })),
    ),
  ]
  for (const edge of relationEdges) {
    const list = before.get(edge.to) ?? []
    list.push(edge.from)
    before.set(edge.to, list)
  }

  const slotX = new Map<string, number>() // offset from the lane's centre
  const laneWidth = new Map<string, number>()
  for (const subject of subjects) {
    const members = allIds.filter((id) => subjectOf.get(id) === subject)
    let widest = 1
    for (const inRow of tiers(members, row)) {
      const barycentre = (id: string): number | null => {
        const placed = (before.get(id) ?? []).filter((prior) => slotX.has(prior) && subjectOf.get(prior) === subject)
        if (placed.length === 0) return null
        return placed.reduce((sum, prior) => sum + slotX.get(prior)!, 0) / placed.length
      }
      const keyed = inRow.map((id) => ({ id, at: barycentre(id) }))
      keyed.sort((a, b) => {
        if (a.at === null && b.at !== null) return 1
        if (a.at !== null && b.at === null) return -1
        if (a.at !== null && b.at !== null && a.at !== b.at) return a.at - b.at
        return compareIds(a.id, b.id)
      })
      keyed.forEach(({ id }, index) => slotX.set(id, (index - (keyed.length - 1) / 2) * COLUMN_WIDTH))
      widest = Math.max(widest, keyed.length)
    }
    laneWidth.set(subject, widest * COLUMN_WIDTH)
  }

  const lanes: NetworkLane[] = []
  let cursor = 0
  for (const subject of subjects) {
    const width = laneWidth.get(subject)!
    lanes.push({ subjectId: subject, centerX: cursor + width / 2, width })
    cursor += width + LANE_GAP
  }
  // Centre the whole network on x = 0.
  const span = cursor - LANE_GAP
  for (const lane of lanes) lane.centerX -= span / 2
  const laneCentre = new Map(lanes.map((lane) => [lane.subjectId, lane.centerX]))

  const position = new Map<string, Point>(
    allIds.map((id) => [
      id,
      { x: laneCentre.get(subjectOf.get(id)!)! + slotX.get(id)!, y: row.get(id)! * ROW_HEIGHT },
    ]),
  )

  // ---- root folds ----
  // One row under the lowest zone of the lane left out of it, so the fold sits
  // under what the student sees, not down at the lane's first school year.
  // A gap with evidence (a root left out of the fold) does not count: it sits
  // beside the fold, to its left (the fold's name is on its right), a column apart.
  const besideFold = (id: string) => band.get(id) === 'root' && !folded.has(id)
  const foldY = (subject: string): number => {
    const open = zoneIds
      .filter((id) => subjectOf.get(id) === subject && !folded.has(id) && !besideFold(id))
      .map((id) => position.get(id)!.y)
    return (open.length > 0 ? Math.min(...open) : 0) - ROW_HEIGHT
  }
  for (const subject of subjects) {
    zoneIds
      .filter((id) => subjectOf.get(id) === subject && besideFold(id))
      .forEach((id, index) => position.set(id, { x: laneCentre.get(subject)! - (index + 1) * COLUMN_WIDTH, y: foldY(subject) }))
  }
  const folds: RootFold[] = subjects
    .map((subject) => ({
      id: foldIdOf(subject),
      subjectId: subject,
      zoneIds: zoneIds.filter((id) => folded.has(id) && subjectOf.get(id) === subject),
      position: { x: laneCentre.get(subject)!, y: foldY(subject) },
    }))
    .filter((fold) => fold.zoneIds.length > 0)
  const foldOfSubject = new Map(folds.map((fold) => [fold.subjectId, fold]))

  // ---- skeleton ----
  const visible = (id: string): boolean => {
    const nodeBand = band.get(id)
    return nodeBand === 'view' || nodeBand === 'horizon' || (nodeBand === 'root' && !folded.has(id))
  }
  const allowed = relationEdges.filter((edge) => crossesAllowed(subjectOf.get(edge.from)!, subjectOf.get(edge.to)!))
  const drawable = allowed.filter((edge) => !isInverted(edge))
  const dependencyEdges = transitiveReduction(drawable.filter((edge) => visible(edge.from) && visible(edge.to)))
  const trunkKeys = new Set<string>()
  const trunkEdges: SkeletonEdge[] = []
  for (const edge of drawable) {
    if (!folded.has(edge.from) || !visible(edge.to) || gaps.has(edge.to)) continue
    const foldId = foldIdOf(subjectOf.get(edge.from)!)
    const key = `${foldId}\u0000${edge.to}`
    if (trunkKeys.has(key)) continue
    trunkKeys.add(key)
    trunkEdges.push({ from: foldId, to: edge.to, kind: 'trunk' })
  }
  const skeleton: SkeletonEdge[] = [
    ...dependencyEdges.map((edge): SkeletonEdge => ({ ...edge, kind: 'dependency' })),
    ...trunkEdges,
    ...allowed
      .filter((edge) => isInverted(edge) && visible(edge.from) && visible(edge.to))
      .map((edge): SkeletonEdge => ({ ...edge, kind: 'inverted' })),
  ]

  const touched = new Set(skeleton.flatMap((edge) => [edge.from, edge.to]))
  for (const id of zoneIds) {
    const needsLine = band.get(id) === 'view' || (band.get(id) === 'root' && !folded.has(id))
    if (!needsLine || touched.has(id)) continue
    const subject = subjectOf.get(id)!
    const fold = foldOfSubject.get(subject)
    let anchor: string | undefined = fold?.id
    if (!anchor) {
      const here = position.get(id)!
      const others = zoneIds.filter((other) => other !== id && visible(other) && subjectOf.get(other) === subject)
      const nearest = (candidates: string[]): string | undefined =>
        candidates.sort((a, b) => {
          const pa = position.get(a)!
          const pb = position.get(b)!
          return (
            Math.abs(pa.y - here.y) - Math.abs(pb.y - here.y) ||
            Math.abs(pa.x - here.x) - Math.abs(pb.x - here.x) ||
            compareIds(a, b)
          )
        })[0]
      anchor =
        nearest(others.filter((other) => position.get(other)!.y < here.y)) ??
        nearest(others.filter((other) => position.get(other)!.y >= here.y))
    }
    if (anchor) {
      skeleton.push({ from: anchor, to: id, kind: 'anchor' })
      touched.add(id)
      touched.add(anchor)
    }
  }
  skeleton.sort((a, b) => compareIds(a.from, b.from) || compareIds(a.to, b.to) || compareIds(a.kind, b.kind))

  // ---- root trunks, in world coordinates ----
  const trunks: RootTrunk[] = []
  for (const fold of folds) {
    const targets = skeleton.filter((edge) => edge.from === fold.id && (edge.kind === 'trunk' || edge.kind === 'anchor') && !gaps.has(edge.to))
      .map((edge) => edge.to)
    const targetSubjects = [...new Set(targets.map((id) => subjectOf.get(id)!))].sort(compareLanes)
    for (const targetSubject of targetSubjects) {
      const group = targets.filter((id) => subjectOf.get(id) === targetSubject).sort(compareIds)
      const lowest = Math.min(...group.map((id) => position.get(id)!.y))
      const junctionY = Math.max(fold.position.y + ROW_HEIGHT / 4, lowest - ROW_HEIGHT / 2)
      const path: Point[] = [{ ...fold.position }, { x: fold.position.x, y: junctionY }]
      if (targetSubject !== fold.subjectId) path.push({ x: laneCentre.get(targetSubject)!, y: junctionY })
      const junction = path[path.length - 1]
      trunks.push({
        foldId: fold.id,
        targetSubjectId: targetSubject,
        path,
        branches: group.map((id) => ({ to: id, path: [{ ...junction }, { ...position.get(id)! }] })),
      })
    }
  }

  // ---- relations ----
  const relations: NetworkRelation[] = [
    ...edges.map((edge) => ({ ...edge, broken: brokenKeys.has(`${edge.from}\u0000${edge.to}`), inverted: isInverted(edge) })),
    ...relationEdges
      .filter((edge) => !zoneById.has(edge.to))
      .map((edge) => ({ ...edge, broken: false, inverted: false })),
  ].sort((a, b) => compareIds(a.from, b.from) || compareIds(a.to, b.to))

  // ---- nodes ----
  const nodes: NetworkNode[] = allIds.map((id) => {
    const zone = zoneById.get(id)
    const chapter = zone ? undefined : chapters.find((candidate) => candidate.chapterId === id)!
    const unitIds = zone?.unitIds ?? []
    return {
      id,
      kind: zone ? 'zone' : 'horizon',
      subjectId: subjectOf.get(id)!,
      names: zone ? zone.names : chapter!.names,
      row: row.get(id)!,
      mainYear: zone ? (year.get(id) ?? null) : null,
      position: position.get(id)!,
      band: band.get(id)!,
      folded: folded.has(id),
      starCount: unitIds.length,
      litCount: unitIds.filter((unitId) => lit.has(unitId)).length,
    }
  })

  // ---- name budget ----
  const distance = (id: string): number => {
    const value = year.get(id)
    return studentYear === null || value === null || value === undefined ? 0 : Math.abs(value - studentYear)
  }
  const gapNames = zoneIds
    .filter((id) => band.get(id) === 'root' && !folded.has(id))
    .sort((a, b) => row.get(a)! - row.get(b)! || compareIds(a, b))
  const viewNames = zoneIds
    .filter((id) => band.get(id) === 'view')
    .sort((a, b) => distance(a) - distance(b) || row.get(a)! - row.get(b)! || compareIds(a, b))
  const ranked = [
    ...gapNames,
    ...folds.map((fold) => fold.id),
    ...viewNames,
    ...chapters.map((chapter) => chapter.chapterId),
  ]

  return {
    nodes,
    folds,
    relations,
    skeleton,
    trunks,
    lanes,
    names: { wide: ranked.slice(0, NAME_BUDGET.wide), phone: ranked.slice(0, NAME_BUDGET.phone) },
    cycleGroups: groups,
    pushedUp: pushedUp.sort(compareIds),
  }
}
