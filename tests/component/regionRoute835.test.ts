/*
 * A planet's route and its stretches, and the sky gathered into planets (#835, moved from the cluster code and its tests:
 * starmapClusterRoute, starmapClusterChapters, starmapClusterSubjects747, starmapClusteredSky). What the map still reads
 * is which planet each star is on and which stretch of its planet's route; the layout's rules are checked on small
 * hand-made graphs, and on the knowledge base of all four subjects.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap, knowledgeBaseOf, type DemoClusterSubject } from '@/dev/demo/clusters/demoClusterMap'
import { KNOWLEDGE_BASE } from '@/dev/demo/clusters/knowledgeBase'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { planetRoute, STRETCH_MAIN_STARS, stretchesOf, type PlanetRoute } from '@/features/starmap/constellation/regionRoute'
import { planetsInRouteOrder, regionOfTopic, regionSky } from '@/features/starmap/constellation/regionSky'
import type { Prerequisite } from '@/features/starmap/model/starMap'

afterEach(() => {
  vi.restoreAllMocks()
})

const stars = (...ids: string[]) => ids.map((unitId, i) => ({ unitId, order: i + 1 }))
const edges = (...pairs: [string, string][]): Prerequisite[] => pairs.map(([from, to]) => ({ from, to }))
const at = (route: PlanetRoute, id: string) => route.stars.find((s) => s.unitId === id)!

function expectInvariants(route: PlanetRoute, unitIds: readonly string[], prerequisites: readonly Prerequisite[]) {
  expect(route.stars.map((s) => s.unitId).sort()).toEqual([...unitIds].sort())
  const col = new Map(route.stars.map((s) => [s.unitId, s.col]))
  for (const { from, to } of prerequisites) if (col.has(from) && col.has(to)) expect(col.get(from)!, `${from} -> ${to}`).toBeLessThan(col.get(to)!)
  // At most three side stars in a column, one a lane; the main line alone on lane 0, strictly left to right.
  const byColumn = new Map<number, number[]>()
  for (const s of route.stars) byColumn.set(s.col, [...(byColumn.get(s.col) ?? []), s.lane])
  for (const lanes of byColumn.values()) {
    expect(new Set(lanes).size).toBe(lanes.length)
    expect(lanes.every((l) => l >= 0 && l <= 3)).toBe(true)
  }
  const mainCols = route.mainline.map((id) => col.get(id)!)
  mainCols.forEach((c, i) => i > 0 && expect(c).toBeGreaterThan(mainCols[i - 1]))
  for (const s of route.stars) expect(s.lane === 0).toBe(route.mainline.includes(s.unitId))
}

describe('a planet’s route', () => {
  it('takes the longest chain as the main line, ties by order then id', () => {
    const prereqs = edges(['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd'], ['d', 'e'])
    const route = planetRoute(stars('a', 'b', 'c', 'd', 'e'), prereqs)
    expect(route.mainline).toEqual(['a', 'b', 'd', 'e'])
    expect(at(route, 'c')).toMatchObject({ col: 1, lane: 1 })
    expectInvariants(route, ['a', 'b', 'c', 'd', 'e'], prereqs)
  })

  it('does not trust order over the prerequisites', () => {
    const route = planetRoute([{ unitId: 'z', order: 1 }, { unitId: 'a', order: 2 }, { unitId: 'b', order: 3 }], edges(['a', 'b'], ['b', 'z']))
    expect(route.mainline).toEqual(['a', 'b', 'z'])
  })

  it('never opens a fourth side path in a column: the fourth and fifth parallel stars move right', () => {
    const ids = ['root', 'm1', 'm2', 's1', 's2', 's3', 's4', 's5']
    const prereqs = edges(['root', 'm1'], ['m1', 'm2'], ...['s1', 's2', 's3', 's4', 's5'].map((s): [string, string] => ['root', s]))
    const route = planetRoute(stars(...ids), prereqs)
    expect(route.mainline).toEqual(['root', 'm1', 'm2'])
    expect(route.stars.filter((s) => s.col > 1 && s.lane > 0)).toHaveLength(2)
    expectInvariants(route, ids, prereqs)
  })

  it('puts a side star in its anchor lane when it is free, else on the same side, and only then further right', () => {
    const ids = ['m0', 'm1', 'm2', 'm3', 's1', 't1', 'u1']
    const prereqs = edges(['m0', 'm1'], ['m1', 'm2'], ['m2', 'm3'], ['m0', 's1'], ['s1', 't1'], ['s1', 'u1'])
    const route = planetRoute(stars(...ids), prereqs)
    expect([at(route, 's1').col, at(route, 's1').lane]).toEqual([1, 1])
    expect([at(route, 't1').col, at(route, 't1').lane]).toEqual([2, 1])
    expect([at(route, 'u1').col, at(route, 'u1').lane]).toEqual([3, 1])
    const below = planetRoute(stars('m0', 'm1', 'm2', 'm3', 'up', 'down', 'd1', 'd2'), edges(['m0', 'm1'], ['m1', 'm2'], ['m2', 'm3'], ['m0', 'up'], ['m0', 'down'], ['down', 'd1'], ['down', 'd2']))
    expect([at(below, 'up').lane, at(below, 'down').lane]).toEqual([1, 2])
    expect([at(below, 'd1').col, at(below, 'd1').lane, at(below, 'd2').col, at(below, 'd2').lane]).toEqual([2, 2, 2, 3])
    expectInvariants(route, ids, prereqs)
  })

  it('takes a given main line, and leaves one against the prerequisites for the computed one, with a warning', () => {
    const prereqs = edges(['a', 'b'], ['b', 'c'], ['a', 'd'])
    expect(planetRoute(stars('a', 'b', 'c', 'd'), prereqs, ['a', 'd']).mainline).toEqual(['a', 'd'])
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(planetRoute(stars('a', 'b', 'c'), prereqs, ['b', 'a']).mainline).toEqual(['a', 'b', 'c'])
    expect(planetRoute(stars('a', 'b', 'c'), prereqs, ['a', 'zz']).mainline).toEqual(['a', 'b', 'c'])
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('places a given main line in its own order, not the stars’ order', () => {
    const ids = ['x1', 'x2', 'x3', 'y1', 'y2']
    const route = planetRoute([...ids.map((unitId) => ({ unitId, order: Number(unitId.slice(1)) })), { unitId: 'x2-side', order: 1 }], edges(['y1', 'y2'], ['x2', 'x2-side']), ids)
    expect(ids.map((id) => at(route, id).col)).toEqual([0, 1, 2, 3, 4])
    expect(at(route, 'x2-side').col).toBe(2)
  })

  it('breaks a cycle instead of hanging', () => {
    expect(planetRoute(stars('a', 'b'), edges(['a', 'b'], ['b', 'a'])).stars).toHaveLength(2)
  })
})

describe('the stretches of a route', () => {
  // A main line of ten, with a side star beside every other one.
  const ids = Array.from({ length: 10 }, (_, i) => `m${i}`)
  const sides = ids.filter((_, i) => i % 2 === 0).map((id) => `${id}-side`)
  const route = planetRoute(
    [...ids, ...sides].map((unitId, i) => ({ unitId, order: i })),
    [...ids.slice(1).map((to, i) => ({ from: ids[i], to })), ...sides.map((to) => ({ from: to.replace('-side', ''), to }))],
  )

  it(`are cut every ${STRETCH_MAIN_STARS} main-line stars, every star on the one whose columns hold it`, () => {
    const of = stretchesOf(route, 'logik')
    expect([...new Set(of.values())]).toEqual(['logik-1', 'logik-2', 'logik-3'])
    for (const s of route.stars) expect(of.get(s.unitId)).toBe(`logik-${s.col < 4 ? 1 : s.col < 8 ? 2 : 3}`)
  })

  it('fold a last stretch of one main-line star into the one before', () => {
    const nine = planetRoute(stars(...ids.slice(0, 9)), ids.slice(1, 9).map((to, i) => ({ from: ids[i], to })))
    const of = stretchesOf(nine, 'logik')
    expect(ids.slice(0, 9).map((id) => of.get(id))).toEqual([...Array(4).fill('logik-1'), ...Array(5).fill('logik-2')])
  })
})

const SUBJECTS: readonly DemoClusterSubject[] = ['math', 'physics', 'german', 'english']
const regionIdsOf = (subject: DemoClusterSubject) => REGIONS_137.filter((r) => r.subjectId === subject).map((r) => r.regionId)

describe('the region table', () => {
  it('puts every knowledge point of the knowledge base in exactly one region, each named in four languages', () => {
    expect(REGIONS_137).toHaveLength(71)
    const listed = REGIONS_137.flatMap((r) => r.units)
    expect(new Set(listed).size).toBe(listed.length)
    expect(listed).toHaveLength(271)
    for (const star of KNOWLEDGE_BASE) expect(REGIONS_137.filter((r) => r.units.includes(star.unitId)), star.unitId).toHaveLength(1)
    for (const r of REGIONS_137) expect(Object.keys(r.names).sort()).toEqual(['de', 'en', 'fr', 'it'])
    expect(SUBJECTS.map((s) => knowledgeBaseOf(s).length)).toEqual([101, 35, 52, 83])
    expect(SUBJECTS.map((s) => regionIdsOf(s).length)).toEqual([30, 10, 11, 20])
  })

  it('has region ids unique across subjects, none of them a topic id', () => {
    const ids = REGIONS_137.map((r) => r.regionId)
    expect(new Set(ids).size).toBe(ids.length)
    const topics = new Set(KNOWLEDGE_BASE.map((star) => star.topicId))
    for (const id of ids) expect(topics.has(id), id).toBe(false)
    for (const r of REGIONS_137) for (const topicId of r.topics) expect(topics.has(topicId), `${r.regionId} ${topicId}`).toBe(true)
  })
})

describe.each(SUBJECTS)('the planets of %s', (subject) => {
  const map = demoClusterMap('en', subject)

  it('come in the table’s order, whatever the order of their topics, every star on one', () => {
    const reversed = { ...map, nebulae: map.nebulae.map((n) => ({ ...n, order: 100 - n.order })) }
    expect(planetsInRouteOrder(reversed, 'en').map((p) => p.regionId)).toEqual(regionIdsOf(subject))
    const planets = planetsInRouteOrder(map, 'en')
    expect(planets.map((p) => p.regionId)).toEqual(regionIdsOf(subject))
    expect(planets.reduce((sum, p) => sum + p.stars.length, 0)).toBe(map.stars.length)
    expect(regionSky(map, 'en').nebulae.map((n) => n.topicId)).toEqual(regionIdsOf(subject))
  })

  it('run in star order, with no fallback, and are cut into at most four stretches, none empty', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const sky = regionSky(map, 'en')
    for (const planet of planetsInRouteOrder(map, 'en')) {
      const region = REGIONS_137.find((r) => r.regionId === planet.regionId)!
      const present = new Set(planet.stars.map((s) => s.unitId))
      expect(planet.stars.map((s) => s.unitId), planet.regionId).toEqual(region.units.filter((unitId) => present.has(unitId)))
      const stretches = new Set(sky.stars.filter((s) => s.nebulaId === planet.regionId).map((s) => s.routeChapterId))
      expect(stretches.size, planet.regionId).toBeGreaterThan(0)
      expect(stretches.size, planet.regionId).toBeLessThanOrEqual(4)
    }
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('a sky the table does not know', () => {
  it('keeps each topic a planet of its own, under its own id and name', () => {
    const map = {
      subject: { subjectId: 'chemistry', name: 'Chemistry' },
      nebulae: [
        { topicId: 'atoms', name: 'Atoms', order: 1, subjectId: 'chemistry' },
        { topicId: 'bonds', name: 'Bonds', order: 2, subjectId: 'chemistry' },
      ],
      stars: [
        { unitId: 'atom-1', nebulaId: 'atoms', order: 1 },
        { unitId: 'atom-2', nebulaId: 'atoms', order: 2 },
        { unitId: 'bond-1', nebulaId: 'bonds', order: 1 },
      ].map((s) => ({ ...demoClusterMap('en', 'math').stars[0], ...s })),
      prerequisites: edges(['atom-1', 'atom-2'], ['atom-2', 'bond-1']),
    }
    const sky = regionSky(map, 'en')
    expect(sky.nebulae.map((n) => [n.topicId, n.name])).toEqual([
      ['atoms', 'Atoms'],
      ['bonds', 'Bonds'],
    ])
    expect(sky.stars.map((s) => [s.unitId, s.nebulaId, s.routeChapterId])).toEqual([
      ['atom-1', 'atoms', 'atoms-1'],
      ['atom-2', 'atoms', 'atoms-1'],
      ['bond-1', 'bonds', 'bonds-1'],
    ])
    expect(regionOfTopic('atoms')).toBe('atoms')
  })
})
