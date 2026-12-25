/*
 * One order everywhere (stoa-frontend#859): the constellation list, the bar to
 * other constellations and the carousel's sky go route by route, in the order
 * of the numbers on the tree.
 */
import { describe, expect, it } from 'vitest'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { carouselConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { nextStepOf, numberedRegions, SUBJECT_CYCLE, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { routeProgress, routesOf } from '@/features/starmap/routes/subjectRoutes'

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

  it.each(SUBJECT_CYCLE)('%s: with nothing recommended, the next step is the first number not learnt', (subjectId) => {
    const map = mapOf(subjectId)
    const numbered = routeProgress(map, subjectId).flatMap(({ rows }) => rows.map((row) => row.region.regionId))
    expect(numberedRegions(subjectId).map((region) => region.regionId).filter((id) => numbered.includes(id))).toEqual(numbered)
    for (const learnt of [0, 1, 2, 3]) {
      const done = new Set(numbered.slice(0, learnt))
      const stars = map.stars.map((star) => ({ ...star, recommendation: null, state: done.has(star.nebulaId) ? ('lit' as const) : ('ready' as const) }))
      expect(nextStepOf({ ...map, stars }, subjectId)?.region?.regionId).toBe(numbered[learnt])
    }
  })
})
