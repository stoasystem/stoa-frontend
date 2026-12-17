/*
 * The learning network's layout (#828, ADR 0008), over real data: the
 * knowledge map with zones (stoasystem/stoa-backend#758) and each star's
 * school year (stoasystem/stoa-backend#760), see the fixture's `_about`.
 * Three students stand for the three school levels: HarmoS 5 (3rd primary
 * class), HarmoS 9 (lower secondary) and HarmoS 12 (upper secondary).
 */
import { describe, expect, it } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import { breakCycles, findCycleGroups } from '@/features/learningNetwork/layout/breakCycles'
import {
  COLUMN_WIDTH,
  DEPENDENCY_STEP,
  INVERTED_YEARS,
  NAME_BUDGET,
  ROW_HEIGHT,
  foldIdOf,
  layoutNetwork,
  type NetworkInput,
  type NetworkLayout,
} from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone, ZoneDependency } from '@/features/learningNetwork/layout/networkInput'

const zones = fixture.zones as NetworkZone[]
const zoneDependencies = fixture.zoneDependencies as ZoneDependency[]
const starSchoolYears = fixture.starSchoolYears as Record<string, number | null>

const PRIMARY = 5
const LOWER_SECONDARY = 9
const UPPER_SECONDARY = 12

function input(overrides: Partial<NetworkInput> = {}): NetworkInput {
  return { zones, zoneDependencies, starSchoolYears, horizonChapters: [], studentYear: null, litUnitIds: [], ...overrides }
}

function nodeOf(layout: NetworkLayout, id: string) {
  const node = layout.nodes.find((candidate) => candidate.id === id)
  if (!node) throw new Error(`no node ${id}`)
  return node
}

/** Deterministic shuffle (mulberry32), so a failure can be replayed. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  let state = seed
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out = [...items]
  for (let index = out.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1))
    ;[out[index], out[other]] = [out[other], out[index]]
  }
  return out
}

/** Zones with no line in the skeleton, of the bands a line is promised to. */
function viewZonesWithoutLine(layout: NetworkLayout): string[] {
  const touched = new Set(layout.skeleton.flatMap((edge) => [edge.from, edge.to]))
  return layout.nodes
    .filter((node) => node.kind === 'zone' && node.band === 'view' && !touched.has(node.id))
    .map((node) => node.id)
}

describe('the fixture is the real data the ticket names', () => {
  it('has 41 zones: 33 in math, english and physics with stars, 8 german ones without', () => {
    expect(zones).toHaveLength(41)
    const withStars = zones.filter((zone) => zone.unitIds.length > 0)
    expect(withStars).toHaveLength(33)
    expect(new Set(withStars.map((zone) => zone.subjectId))).toEqual(new Set(['math', 'english', 'physics']))
    expect(zones.filter((zone) => zone.subjectId === 'german').every((zone) => zone.unitIds.length === 0)).toBe(true)
  })
})

describe('loops are broken from the data alone', () => {
  it('finds the four loops listed on stoasystem/stoa-backend#753', () => {
    const groups = findCycleGroups(
      zones.map((zone) => zone.zoneId),
      zoneDependencies,
    )
    expect(groups.map((group) => [...group].sort())).toEqual(
      [
        ['english-daily-school', 'english-food', 'english-me-health', 'english-nature-science', 'english-sentences', 'english-verbs', 'english-word-classes'],
        ['math-equations', 'math-fractions', 'math-integers', 'math-measures', 'math-number-systems', 'math-plane-geometry', 'math-shapes'],
        ['math-probability', 'math-statistics'],
        ['physics-forces', 'physics-heat', 'physics-motion-energy'],
      ].map((group) => [...group].sort()),
    )
  })

  it('leaves no loop among the kept edges, and keeps every broken edge as a relation', () => {
    const layout = layoutNetwork(input())
    const kept = layout.relations.filter((relation) => !relation.broken)
    expect(findCycleGroups(layout.nodes.map((node) => node.id), kept)).toEqual([])
    expect(layout.relations).toHaveLength(zoneDependencies.length)
    const broken = layout.relations.filter((relation) => relation.broken)
    expect(broken.length).toBeGreaterThan(0)
    // Pinned: the same data breaks the same edges. The earlier school year comes first.
    expect(broken.map((edge) => `${edge.from} -> ${edge.to}`)).toMatchInlineSnapshot(`
      [
        "english-me-health -> english-word-classes",
        "english-nature-science -> english-sentences",
        "english-verbs -> english-daily-school",
        "english-verbs -> english-food",
        "english-verbs -> english-me-health",
        "english-verbs -> english-nature-science",
        "english-verbs -> english-sentences",
        "math-equations -> math-fractions",
        "math-equations -> math-integers",
        "math-fractions -> math-integers",
        "math-fractions -> math-measures",
        "math-number-systems -> math-equations",
        "math-plane-geometry -> math-shapes",
        "math-probability -> math-statistics",
        "physics-heat -> physics-motion-energy",
        "physics-motion-energy -> physics-forces",
      ]
    `)
  })

  it('a broken or inverted edge does not count for depth', () => {
    const layout = layoutNetwork(input())
    for (const relation of layout.relations) {
      const from = nodeOf(layout, relation.from)
      const to = nodeOf(layout, relation.to)
      if (relation.broken || relation.inverted) continue
      expect(to.row, `${relation.from} -> ${relation.to}`).toBeGreaterThan(from.row)
    }
  })

  it('breaks by a key, not by the order the edges came in', () => {
    const nodes = ['a', 'b', 'c']
    const loop = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'a' },
    ]
    const key = (id: string) => [{ a: 2, b: 0, c: 1 }[id] ?? 0]
    const once = breakCycles(nodes, loop, key)
    const again = breakCycles([...nodes].reverse(), [...loop].reverse(), key)
    expect(once.broken).toEqual([{ from: 'a', to: 'b' }])
    expect(again.broken).toEqual(once.broken)
    expect(once.groups).toEqual([['b', 'c', 'a']])
  })
})

describe('the same input always gives the same output', () => {
  it.each([null, PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY])('studentYear %s, whatever order zones and edges arrive in', (studentYear) => {
    const lit = ['zahlen-zahlenraum-bis-20', 'englisch-ich-familie']
    const gaps = ['math-integers']
    const expected = layoutNetwork(input({ studentYear, litUnitIds: lit, rootGapZoneIds: gaps }))
    expect(layoutNetwork(input({ studentYear, litUnitIds: lit, rootGapZoneIds: gaps }))).toEqual(expected)
    for (const seed of [1, 2, 3]) {
      const reordered = layoutNetwork(
        input({
          zones: shuffled(zones, seed).map((zone) => ({ ...zone, unitIds: shuffled(zone.unitIds, seed) })),
          zoneDependencies: shuffled(zoneDependencies, seed + 10),
          studentYear,
          litUnitIds: shuffled(lit, seed),
          rootGapZoneIds: gaps,
        }),
      )
      expect(reordered).toEqual(expected)
    }
  })

  it('positions do not depend on the student or what they lit', () => {
    const positions = (layout: NetworkLayout) => layout.nodes.map((node) => [node.id, node.position])
    const reference = positions(layoutNetwork(input()))
    for (const studentYear of [PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY]) {
      expect(positions(layoutNetwork(input({ studentYear, litUnitIds: Object.keys(starSchoolYears) })))).toEqual(reference)
    }
  })
})

describe('an inverted pyramid: school year up under the dependency order, subject lanes across', () => {
  const layout = layoutNetwork(input())

  it('puts the lanes english | math | physics | german, math and physics side by side', () => {
    expect(layout.lanes.map((lane) => lane.subjectId)).toEqual(['english', 'math', 'physics', 'german'])
    for (const node of layout.nodes) {
      const lane = layout.lanes.find((candidate) => candidate.subjectId === node.subjectId)!
      expect(Math.abs(node.position.x - lane.centerX)).toBeLessThanOrEqual(lane.width / 2)
    }
  })

  it('puts a zone at its main school year (row 0 = HarmoS 3), pushed up just enough to sit above its prerequisites', () => {
    const kept = layout.relations.filter((relation) => !relation.broken && !relation.inverted)
    for (const node of layout.nodes) {
      expect(node.position.y).toBe(node.row * ROW_HEIGHT)
      if (node.kind !== 'zone' || node.mainYear === null) continue
      const own = Math.max(0, Math.round(node.mainYear) - 3)
      const priors = kept.filter((relation) => relation.to === node.id).map((relation) => nodeOf(layout, relation.from).row)
      expect(node.row, node.id).toBe(Math.max(own, ...priors.map((row) => row + DEPENDENCY_STEP)))
      expect(layout.pushedUp.includes(node.id), node.id).toBe(node.row > own)
    }
    // The median, not the ends: "Solids and space" spans HarmoS 3-12, most of its stars are in 8.
    expect(nodeOf(layout, 'math-solids').mainYear).toBe(8)
    expect(nodeOf(layout, 'math-integers')).toMatchObject({ mainYear: 4, row: 1 })
  })

  it('lets the year win over a clearly inverted dependency: no push, a dashed line instead', () => {
    const inverted = layout.relations.filter((relation) => relation.inverted)
    expect(inverted.length).toBeGreaterThan(0)
    for (const relation of inverted) {
      const from = nodeOf(layout, relation.from)
      const to = nodeOf(layout, relation.to)
      expect(relation.broken).toBe(false)
      expect(from.mainYear! - to.mainYear!, `${relation.from} -> ${relation.to}`).toBeGreaterThanOrEqual(INVERTED_YEARS)
    }
    // Statistics (main year 9) builds on Functions (12): it stays at its year, under it.
    expect(inverted).toContainEqual({ from: 'math-functions', to: 'math-statistics', broken: false, inverted: true })
    expect(nodeOf(layout, 'math-statistics').row).toBeLessThan(nodeOf(layout, 'math-functions').row)
    // In view at HarmoS 9; an inverted relation is never drawn as a plain dependency.
    const nine = layoutNetwork(input({ studentYear: LOWER_SECONDARY }))
    expect(nodeOf(nine, 'math-statistics').band).toBe('view')
    expect(nine.skeleton.some((edge) => edge.kind === 'dependency' && inverted.some((r) => r.from === edge.from && r.to === edge.to))).toBe(false)
  })

  it('never puts two zones of a lane on one spot: close in height means a column apart', () => {
    for (const a of layout.nodes) {
      for (const b of layout.nodes) {
        if (a.id >= b.id || a.subjectId !== b.subjectId) continue
        if (Math.abs(a.row - b.row) < 0.75) expect(Math.abs(a.position.x - b.position.x), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(COLUMN_WIDTH)
      }
    }
  })

  it('orders english by school year: a zone met later sits higher', () => {
    const wordClasses = nodeOf(layout, 'english-word-classes') // years 5-6
    const culture = nodeOf(layout, 'english-culture') // years 9-12
    expect(culture.row).toBeGreaterThan(wordClasses.row)
  })
})

describe('bands by the student’s school year', () => {
  it('primary (HarmoS 5): only the earliest math folded, physics under the fog, early math in view', () => {
    const layout = layoutNetwork(input({ studentYear: PRIMARY }))
    expect(layout.folds.map((fold) => fold.zoneIds)).toEqual([['math-integers']])
    expect(nodeOf(layout, 'math-shapes').band).toBe('view')
    expect(nodeOf(layout, 'english-sentences').band).toBe('view')
    expect(nodeOf(layout, 'math-fractions').band).toBe('cloud')
    expect(nodeOf(layout, 'math-number-systems').band).toBe('cloud')
    expect(layout.nodes.filter((node) => node.subjectId === 'physics').every((node) => node.band === 'cloud')).toBe(true)
    expect(viewZonesWithoutLine(layout)).toEqual([])
  })

  it('lower secondary (HarmoS 9): primary math folded into a root, secondary math and physics in view', () => {
    const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY }))
    expect(nodeOf(layout, 'math-integers')).toMatchObject({ band: 'root', folded: true })
    expect(nodeOf(layout, 'math-number-systems').band).toBe('view')
    expect(nodeOf(layout, 'physics-forces').band).toBe('view')
    expect(nodeOf(layout, 'math-functions').band).toBe('cloud')
    const mathFold = layout.folds.find((fold) => fold.subjectId === 'math')!
    expect(mathFold.id).toBe(foldIdOf('math'))
    expect(mathFold.zoneIds).toEqual(['math-counting', 'math-fractions', 'math-integers', 'math-measures', 'math-shapes', 'math-solids'])
    expect(viewZonesWithoutLine(layout)).toEqual([])
  })

  it('upper secondary (HarmoS 12): almost everything up to year 11 folded, nothing under the nebula but german', () => {
    const layout = layoutNetwork(input({ studentYear: UPPER_SECONDARY }))
    expect(nodeOf(layout, 'math-equations')).toMatchObject({ band: 'root', folded: true })
    expect(nodeOf(layout, 'english-word-classes')).toMatchObject({ band: 'root', folded: true })
    expect(nodeOf(layout, 'math-functions').band).toBe('view')
    expect(layout.nodes.filter((node) => node.band === 'cloud').every((node) => node.subjectId === 'german')).toBe(true)
    expect(viewZonesWithoutLine(layout)).toEqual([])
  })

  it('the fog sits above the roots: no zone under the fog is lower than a folded one', () => {
    for (const studentYear of [PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY]) {
      const layout = layoutNetwork(input({ studentYear }))
      for (const lane of layout.lanes) {
        const nodes = layout.nodes.filter((node) => node.subjectId === lane.subjectId && node.mainYear !== null)
        const fog = nodes.filter((node) => node.band === 'cloud').map((node) => node.row)
        const roots = nodes.filter((node) => node.band === 'root').map((node) => node.row)
        if (fog.length > 0 && roots.length > 0) expect(Math.min(...fog), lane.subjectId).toBeGreaterThan(Math.max(...roots))
      }
    }
  })

  it('german zones, with no star to say their year, are under the nebula for everyone', () => {
    for (const studentYear of [null, PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY]) {
      const layout = layoutNetwork(input({ studentYear }))
      expect(layout.nodes.filter((node) => node.subjectId === 'german').map((node) => node.band)).toEqual(Array(8).fill('cloud'))
    }
  })

  it('a gap the root-fold rule names stays out of the fold, with a line', () => {
    const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY, rootGapZoneIds: ['math-fractions'] }))
    expect(nodeOf(layout, 'math-fractions')).toMatchObject({ band: 'root', folded: false })
    expect(layout.folds.find((fold) => fold.subjectId === 'math')!.zoneIds).not.toContain('math-fractions')
    expect(layout.skeleton.some((edge) => edge.from === 'math-fractions' || edge.to === 'math-fractions')).toBe(true)
    // A gap named for a zone that is not a root changes nothing.
    expect(layoutNetwork(input({ studentYear: LOWER_SECONDARY, rootGapZoneIds: ['math-functions'] }))).toEqual(
      layoutNetwork(input({ studentYear: LOWER_SECONDARY })),
    )
  })

  it('a gap sits beside its lane\u2019s root fold, at its height, and the fold under the lowest zone in view', () => {
    const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY, rootGapZoneIds: ['math-fractions'] }))
    const fold = layout.folds.find((candidate) => candidate.subjectId === 'math')!
    const gap = nodeOf(layout, 'math-fractions')
    expect(gap.position).toEqual({ x: fold.position.x - COLUMN_WIDTH, y: fold.position.y })
    const open = layout.nodes.filter((node) => node.subjectId === 'math' && node.band !== 'root')
    expect(fold.position.y).toBe(Math.min(...open.map((node) => node.position.y)) - ROW_HEIGHT)
    // Never reached by a trunk that climbs and comes back down to it.
    expect(layout.skeleton.some((edge) => edge.from === 'math-fractions' || edge.to === 'math-fractions')).toBe(true)
    expect(layout.trunks.flatMap((trunk) => trunk.branches.map((branch) => branch.to))).not.toContain('math-fractions')
  })

  it('counts lit stars per zone', () => {
    const layout = layoutNetwork(input({ litUnitIds: ['zahlen-zahlenraum-bis-20', 'zahlen-u1', 'not-a-star'] }))
    expect(nodeOf(layout, 'math-integers')).toMatchObject({ starCount: 14, litCount: 2 })
  })
})

describe('the skeleton', () => {
  it.each([null, PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY])('studentYear %s: no zone in view without a line', (studentYear) => {
    expect(viewZonesWithoutLine(layoutNetwork(input({ studentYear })))).toEqual([])
  })

  it('draws no line into the nebula and none from a folded zone but through its fold', () => {
    for (const studentYear of [PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY]) {
      const layout = layoutNetwork(input({ studentYear }))
      const band = new Map(layout.nodes.map((node) => [node.id, node]))
      for (const edge of layout.skeleton) {
        for (const end of [edge.from, edge.to]) {
          const node = band.get(end)
          if (!node) {
            expect(layout.folds.map((fold) => fold.id)).toContain(end)
            continue
          }
          expect(node.band).not.toBe('cloud')
          expect(node.folded).toBe(false)
        }
      }
    }
  })

  it('never uses a broken edge, and crosses lanes only between math and physics', () => {
    const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY }))
    const broken = new Set(layout.relations.filter((relation) => relation.broken).map((r) => `${r.from}>${r.to}`))
    const subject = new Map(layout.nodes.map((node) => [node.id, node.subjectId]))
    for (const fold of layout.folds) subject.set(fold.id, fold.subjectId)
    for (const edge of layout.skeleton) {
      expect(broken.has(`${edge.from}>${edge.to}`)).toBe(false)
      const ends = new Set([subject.get(edge.from), subject.get(edge.to)])
      if (ends.size > 1) expect(ends).toEqual(new Set(['math', 'physics']))
    }
  })

  it('anchors a view zone with no visible relation to its lane’s fold', () => {
    // english-culture has no zone dependency at all.
    const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY }))
    expect(layout.skeleton).toContainEqual({ from: foldIdOf('english'), to: 'english-culture', kind: 'anchor' })
  })

  it('anchors to the nearest zone below in its lane when the lane has no fold', () => {
    const layout = layoutNetwork(input({ studentYear: null }))
    const anchor = layout.skeleton.find((edge) => edge.to === 'english-culture')!
    expect(anchor.kind).toBe('anchor')
    expect(nodeOf(layout, anchor.from).subjectId).toBe('english')
    expect(nodeOf(layout, anchor.from).row).toBeLessThan(nodeOf(layout, 'english-culture').row)
  })
})

describe('root trunks are in world coordinates', () => {
  const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY }))

  it('bundles every fold line into one tree per target lane, starting at the fold', () => {
    expect(layout.trunks.length).toBeGreaterThan(0)
    for (const trunk of layout.trunks) {
      const fold = layout.folds.find((candidate) => candidate.id === trunk.foldId)!
      expect(trunk.path[0]).toEqual(fold.position)
      const junction = trunk.path[trunk.path.length - 1]
      for (const branch of trunk.branches) {
        expect(branch.path[0]).toEqual(junction)
        expect(branch.path[branch.path.length - 1]).toEqual(nodeOf(layout, branch.to).position)
        expect(nodeOf(layout, branch.to).subjectId).toBe(trunk.targetSubjectId)
      }
    }
    const fromFolds = layout.skeleton.filter((edge) => edge.from.startsWith('root:')).map((edge) => `${edge.from}>${edge.to}`)
    const branches = layout.trunks.flatMap((trunk) => trunk.branches.map((branch) => `${trunk.foldId}>${branch.to}`))
    expect(branches.sort()).toEqual(fromFolds.sort())
  })

  it('the grouping is the same at every zoom: projecting the paths changes nothing about which branch is where', () => {
    // A zoom is a projection of world points; the layout has no viewport input
    // at all, so a group cannot change with it. Pin that each trunk's junction
    // sits below all its targets in world units.
    for (const trunk of layout.trunks) {
      const junction = trunk.path[trunk.path.length - 1]
      for (const branch of trunk.branches) expect(junction.y).toBeLessThan(nodeOf(layout, branch.to).position.y)
    }
  })
})

describe('horizon chapters', () => {
  const names = { de: 'Fourieranalyse', en: 'Fourier analysis', fr: 'Analyse de Fourier', it: 'Analisi di Fourier' }

  it('sit in a strip above every zone in their lane, tied to the zones they build on', () => {
    const layout = layoutNetwork(
      input({ studentYear: UPPER_SECONDARY, horizonChapters: [{ chapterId: 'horizon-fourier', subjectId: 'math', names, zoneIds: ['math-functions'] }] }),
    )
    const chapter = nodeOf(layout, 'horizon-fourier')
    expect(chapter).toMatchObject({ kind: 'horizon', band: 'horizon', starCount: 0 })
    expect(chapter.row).toBeGreaterThan(Math.max(...layout.nodes.filter((node) => node.kind === 'zone').map((node) => node.row)))
    expect(layout.relations).toContainEqual({ from: 'math-functions', to: 'horizon-fourier', broken: false, inverted: false })
    expect(layout.names.wide).toContain('horizon-fourier')
  })

  it('an empty list is the normal case', () => {
    expect(layoutNetwork(input({ horizonChapters: [] }))).toEqual(layoutNetwork(input({ horizonChapters: undefined })))
  })
})

describe('the name budget', () => {
  it.each([null, PRIMARY, LOWER_SECONDARY, UPPER_SECONDARY])('studentYear %s: at most 30 names wide, 15 on a phone, none hidden', (studentYear) => {
    const layout = layoutNetwork(input({ studentYear }))
    expect(layout.names.wide.length).toBeLessThanOrEqual(NAME_BUDGET.wide)
    expect(layout.names.phone.length).toBeLessThanOrEqual(NAME_BUDGET.phone)
    expect(layout.names.phone).toEqual(layout.names.wide.slice(0, layout.names.phone.length))
    const cloud = new Set(layout.nodes.filter((node) => node.band === 'cloud' || node.folded).map((node) => node.id))
    expect(layout.names.wide.filter((id) => cloud.has(id))).toEqual([])
  })

  it('names a gap with evidence first', () => {
    const layout = layoutNetwork(input({ studentYear: LOWER_SECONDARY, rootGapZoneIds: ['math-fractions'] }))
    expect(layout.names.phone[0]).toBe('math-fractions')
  })
})
