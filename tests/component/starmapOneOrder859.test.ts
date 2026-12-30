/*
 * One order everywhere (stoa-frontend#859): the constellation list, the bar to
 * other constellations, the carousel's sky, the search, the collection and the
 * next step go in the order of the numbers on the tree.
 */
import { describe, expect, it } from 'vitest'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { collectionOf, nextToCollect } from '@/features/collection/collection'
import { carouselConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { membersOf, nextStepOf, progressInOrder, regionsInOrder, SUBJECT_CYCLE, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { buildSearchIndex } from '@/features/starmap/search/searchIndex'

const mapOf = (subjectId: string) => projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9, {}), { subjectId, language: 'en' })

const numbers = (subjectId: string) => regionsInOrder(subjectId).map((region) => region.regionId)

describe('the constellations in the order of their numbers', () => {
  it.each(SUBJECT_CYCLE)('%s: every constellation that has stars', (subjectId) => {
    const map = mapOf(subjectId)
    const withStars = subjectRegionProgress(map, subjectId).filter((row) => row.total > 0).map((row) => row.region.regionId)
    expect(progressInOrder(map, subjectId).map((row) => row.region.regionId)).toEqual(numbers(subjectId).filter((id) => withStars.includes(id)))
  })

  it.each(SUBJECT_CYCLE)('%s: the carousel’s constellations stand side by side in it', (subjectId) => {
    const map = mapOf(subjectId)
    const sky = carouselConstellationSky(map)
    const numbered = numbers(subjectId)
    const own = sky.figures!.filter((figure) => numbered.includes(figure.nebulaId))
    const across = [...own].sort((a, b) => a.box.x0 + a.box.x1 - b.box.x0 - b.box.x1).map((figure) => figure.nebulaId)
    expect(across.length).toBeGreaterThan(3)
    expect(across).toEqual(numbered.filter((id) => across.includes(id)))
  })

  it.each(SUBJECT_CYCLE)('%s: with nothing recommended, the next step goes by the numbers, to the end', (subjectId) => {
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
    expect(walked).toEqual(progressInOrder(map, subjectId).map((row) => row.region.regionId))
  })

  it.each(SUBJECT_CYCLE)('%s: the search and the collection list them in it', (subjectId) => {
    const map = mapOf(subjectId)
    const numbered = progressInOrder(map, subjectId).map((row) => row.region.regionId)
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
})
