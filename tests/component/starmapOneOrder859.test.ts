/*
 * One order everywhere (stoa-frontend#859): the constellation list, the bar to
 * other constellations, the carousel's sky, the search and the collection go
 * route by route, in the order of the numbers on the tree.
 */
import { describe, expect, it } from 'vitest'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { collectionOf, nextToCollect } from '@/features/collection/collection'
import { carouselConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { membersOf, nextStepOf, regionById, SUBJECT_CYCLE, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { allBefore, tableNeeds } from '@/features/starmap/routes/routeOrder'
import { routeProgress, routesOf } from '@/features/starmap/routes/subjectRoutes'
import { buildSearchIndex } from '@/features/starmap/search/searchIndex'

const mapOf = (subjectId: string) => projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9, {}), { subjectId, language: 'en' })

describe('the constellations in the order of their numbers', () => {
  it.each(SUBJECT_CYCLE)('%s: each route once, with every constellation that has stars', (subjectId) => {
    const map = mapOf(subjectId)
    const routes = routeProgress(map, subjectId)
    expect(new Set(routes.map(({ route }) => route.id)).size).toBe(routes.length)
    const withStars = subjectRegionProgress(map, subjectId).filter((row) => row.total > 0).map((row) => row.region.regionId)
    expect(routes.flatMap(({ rows }) => rows.map((row) => row.region.regionId)).sort()).toEqual([...withStars].sort())
    for (const { route, rows } of routes) expect(rows.map((row) => row.region.regionId)).toEqual(route.regionIds.filter((id) => withStars.includes(id)))
  })

  it.each(SUBJECT_CYCLE)('%s: the carousel’s constellations stand side by side in it', (subjectId) => {
    const map = mapOf(subjectId)
    const sky = carouselConstellationSky(map)
    const numbered = routesOf(subjectId).flatMap((route) => route.regionIds)
    const own = sky.figures!.filter((figure) => numbered.includes(figure.nebulaId))
    const across = [...own].sort((a, b) => a.box.x0 + a.box.x1 - b.box.x0 - b.box.x1).map((figure) => figure.nebulaId)
    expect(across.length).toBeGreaterThan(3)
    expect(across).toEqual(numbered.filter((id) => across.includes(id)))
  })

  it.each(SUBJECT_CYCLE)('%s: with nothing recommended, the next step skips no number on a route and nothing it needs', (subjectId) => {
    const map = mapOf(subjectId)
    let stars = map.stars.map((star): (typeof map.stars)[number] => ({ ...star, state: 'ready', recommendation: null }))
    const walked: string[] = []
    // Learn whatever is next, constellation by constellation, to the end.
    for (;;) {
      const region = nextStepOf({ ...map, stars }, subjectId)?.region
      if (!region) break
      expect(walked).not.toContain(region.regionId)
      walked.push(region.regionId)
      const own = new Set(membersOf({ stars }, region).map((star) => star.unitId))
      stars = stars.map((star) => (own.has(star.unitId) ? { ...star, state: 'lit' as const } : star))
    }
    const numbered = routeProgress(map, subjectId).map(({ rows }) => rows.map((row) => row.region.regionId))
    expect([...walked].sort()).toEqual([...numbered.flat()].sort())
    for (const ids of numbered) expect(walked.filter((id) => ids.includes(id))).toEqual(ids)
    const needsOf = (id: string) => [...allBefore(id, (one) => tableNeeds(regionById(one)!))].filter((need) => walked.includes(need))
    for (const id of walked) for (const need of needsOf(id)) expect(walked.indexOf(need), `${need} before ${id}`).toBeLessThan(walked.indexOf(id))
  })

  it.each(SUBJECT_CYCLE)('%s: the search and the collection list them in it', (subjectId) => {
    const map = mapOf(subjectId)
    const numbered = routeProgress(map, subjectId).flatMap(({ rows }) => rows.map((row) => row.region.regionId))
    const inOrder = buildSearchIndex(map, (key) => key).filter((entry) => entry.subjectId === subjectId).sort((a, b) => a.order - b.order)
    expect(inOrder.filter((entry) => entry.kind === 'region').map((entry) => entry.regionId)).toEqual(numbered)
    expect([...new Set(inOrder.filter((entry) => entry.kind === 'unit').map((entry) => entry.regionId))]).toEqual(numbered)

    const { subjects, others } = collectionOf(map, map.subjects)
    const own = [...subjects, ...others].find(({ planet }) => planet.subjectId === subjectId)!
    expect(own.regions.map((row) => row.region.regionId)).toEqual(numbered)
  })

  it.each(SUBJECT_CYCLE)('%s: with nothing begun, the next to collect is where the next step is', (subjectId) => {
    const map = mapOf(subjectId)
    const stars = map.stars.map((star): (typeof map.stars)[number] => ({ ...star, state: 'ready', progress: 0, recommendation: null }))
    const { subjects, others } = collectionOf({ stars }, map.subjects)
    const own = [...subjects, ...others].find(({ planet }) => planet.subjectId === subjectId)!
    expect(nextToCollect(own.regions)?.region.regionId).toBe(nextStepOf({ ...map, stars }, subjectId)!.region!.regionId)
    expect(nextToCollect([])).toBeNull()
  })

  it('goes to another route only for what is needed there, and comes right back', () => {
    const map = mapOf('math')
    const next = (learnt: readonly string[]) => {
      const stars = map.stars.map((star) => ({ ...star, recommendation: null, state: learnt.includes(star.nebulaId) ? ('lit' as const) : ('ready' as const) }))
      return nextStepOf({ ...map, stars }, 'math')!.region!.regionId
    }
    const ratio = 'math-ratio-percent'
    const numbers = routesOf('math')[0].regionIds
    const learnt = numbers.slice(0, numbers.indexOf(ratio))
    const detour: string[] = []
    while (next([...learnt, ...detour]) !== ratio) detour.push(next([...learnt, ...detour]))
    expect(detour).toContain('math-linear-equations')
    expect(detour).toContain('math-plane-shapes')
    // Nothing on the way that ratios do not wait for: needed, or before something needed on its own route.
    const needed = [...allBefore(ratio, (one) => tableNeeds(regionById(one)!))]
    for (const id of detour) {
      const route = routesOf('math').find((each) => each.regionIds.includes(id))!.regionIds
      expect(route.slice(route.indexOf(id)).some((later) => needed.includes(later)), id).toBe(true)
    }
  })
})
