/*
 * The design preview's student has learnt what they should have (#879): foundations below their year lit,
 * each constellation lit along its route from the front, the next step the first star not lit yet.
 */
import { describe, expect, it } from 'vitest'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { membersOf, nextStepOf, regionById, regionsOf } from '@/features/starmap/constellation/regions'
import { foldConstellation } from '@/features/starmap/fold/constellationFold'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import type { KnowledgeMapResponse } from '@/types/practice'

const SUBJECTS = ['math', 'physics', 'english'] as const
const mapOf = (sky: KnowledgeMapResponse): StarMap => projectStarMap(sky, { subjectId: 'math', language: 'en' })
const sky = () => demoKnowledgeMap(1000)

/** The next step's star comes right after the lit ones of its constellation. */
function expectNextAfterLit(map: StarMap, subjectId: string) {
  const { region, star } = nextStepOf(map, subjectId)!
  const members = membersOf(map, region!)
  const at = members.findIndex((member) => member.unitId === star.unitId)
  expect(members.slice(0, at).filter((member) => member.state !== 'lit').map((member) => member.unitId), `${subjectId}: ${region!.regionId}`).toEqual([])
}

describe('the demo student', () => {
  it('has the stars before the recommended one in Circles & trig lit', () => {
    const map = mapOf(sky())
    const circles = membersOf(map, regionById('math-circles-similarity-trig')!)
    expect(circles.map((star) => star.state)).toEqual(['lit', 'lit', 'lit', 'lit', 'in_progress'])
    expect(nextStepOf(map, 'math')!.star.unitId).toBe(circles[4].unitId)
  })

  it.each([9, 10, 11, 12])('in year %i has every constellation below that year lit, and goes on at that year or later', (year) => {
    const map = mapOf(withDemoYears(sky(), year))
    for (const subjectId of SUBJECTS) {
      const next = nextStepOf(map, subjectId)!
      expectNextAfterLit(map, subjectId)
      for (const region of regionsOf(subjectId)) {
        const members = membersOf(map, region)
        const { mainYear, band } = foldConstellation(region.regionId, members, year)
        if (mainYear === null || mainYear >= year) continue
        // The demo knowledge point and Refraction have no school year and are not part of the foundations.
        const own = members.filter((star) => region.units.includes(star.unitId))
        expect(own.filter((star) => star.state !== 'lit').map((star) => star.unitId), region.regionId).toEqual([])
        expect(band, region.regionId).toBe(next.region === region ? 'view' : 'folded')
      }
      expect(map.subjects.find((subject) => subject.subjectId === subjectId)!.lit).toBe(
        map.stars.filter((star) => star.state === 'lit' && regionsOf(subjectId).some((region) => region.regionId === star.nebulaId)).length,
      )
    }
  })

  it('still shows gaps in the foundations when asked for them', () => {
    const map = mapOf(withDemoYears(sky(), 9, { gaps: true }))
    const fractions = regionById('math-fractions-decimals')!
    expect(foldConstellation(fractions.regionId, membersOf(map, fractions), 9).band).toBe('gap')
  })

  it('goes where `mapNext` says, that constellation half learnt, the other foundations lit', () => {
    const map = mapOf(withDemoYears(sky(), 11, { next: 'math-fractions-decimals' }))
    const fractions = regionById('math-fractions-decimals')!
    expect(nextStepOf(map, 'math')!.region).toBe(fractions)
    expect(membersOf(map, fractions).some((star) => star.state !== 'lit' && star.progress === 1)).toBe(false)
    expect(membersOf(map, regionById('math-times-divide')!).every((star) => star.state === 'lit')).toBe(true)
    expect(map.stars.filter((star) => star.recommendation && star.nebulaId.startsWith('math-'))).toHaveLength(1)
  })

  it('has nothing lit with `mapFresh`', () => {
    const fresh = withDemoYears(sky(), 11, { fresh: true })
    expect(fresh.stars.filter((star) => star.state !== 'ready')).toEqual([])
    expect(fresh.galaxies.every((galaxy) => galaxy.lit === 0)).toBe(true)
  })
})
