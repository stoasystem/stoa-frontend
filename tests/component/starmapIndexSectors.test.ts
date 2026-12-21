/*
 * The constellation list's areas (card 138 D): one heading per area, even
 * when the table orders an area's constellations apart (the same area twice
 * gave React duplicate keys on /map/math, 2026-12-20).
 */
import { describe, expect, it } from 'vitest'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { indexSectors } from '@/features/starmap/components/ConstellationIndex'
import { subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'

describe('the constellation list by area', () => {
  it('lists each area once, with every constellation that has stars, in table order within an area', () => {
    const map = projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9, {}), { subjectId: 'math', language: 'en' })
    const rows = subjectRegionProgress(map, 'math').filter((row) => row.total > 0)
    // The table does put an area's constellations apart here: what used to repeat the heading.
    const runs = rows.filter((row, i) => i === 0 || rows[i - 1].region.sector !== row.region.sector).length
    expect(runs).toBeGreaterThan(new Set(rows.map((row) => row.region.sector)).size)

    const sectors = indexSectors(map, 'math')
    const ids = sectors.map((s) => s.sector)
    expect(new Set(ids).size).toBe(ids.length)
    expect(sectors.flatMap((s) => s.rows.map((row) => row.region.regionId)).sort()).toEqual(rows.map((row) => row.region.regionId).sort())
    for (const s of sectors) {
      const order = rows.filter((row) => row.region.sector === s.sector).map((row) => row.region.regionId)
      expect(s.rows.map((row) => row.region.regionId)).toEqual(order)
    }
  })
})
