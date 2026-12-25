/* What decides the ground of a planet (stoa-frontend#859), rule by rule. The scans over every constellation are in `planetSurface859.<language>.test.ts`. */
import { describe, expect, it } from 'vitest'
import { canvasOf, CONSTELLATIONS_859, placesOf } from '@/dev/surfaceData'
import type { SurfacePlace } from '@/features/starmap/surface/geometry/types'
import { labelLines, textWidth } from '@/features/starmap/surface/geometry/label'
import { rowsOf } from '@/features/starmap/surface/geometry/rows'
import { goldShare, UNTOUCHED } from '@/features/starmap/surface/progress'
import { surfaceGeometry } from '@/features/starmap/surface/surfaceGeometry'
import { landformAt, SURFACE_PLANETS, surfacePlanetOf, THEMES } from '@/features/starmap/surface/themes'

/** `needs[i]`: which earlier places the i-th builds on, by index. */
const chain = (...needs: number[][]): SurfacePlace[] => needs.map((list, i) => ({ id: `p${i}`, name: `Place ${i}`, needs: list.map((k) => `p${k}`) }))
const ground = (places: SurfacePlace[], width = 1440, height = 900) => surfaceGeometry({ ...canvasOf(width, height), places, planet: 'earth' })

describe('land or sea', () => {
  it('joins a place to the one before it only where it builds on it directly', () => {
    const { legs, lands, archipelago } = ground(chain([], [0], [1], [0], [3]))
    expect(legs.map((leg) => leg.kind)).toEqual(['land', 'land', 'sea', 'land'])
    expect(lands).toHaveLength(2)
    expect(archipelago).toBe(false)
  })

  it('is an archipelago where no place needs another of its own', () => {
    const places = chain([], [], [], []).map((place) => ({ ...place, needs: ['elsewhere'] }))
    const { archipelago, lands, vehicles, water, sandbars } = ground(places)
    expect(archipelago).toBe(true)
    expect(lands).toHaveLength(4)
    expect(vehicles).toHaveLength(1)
    expect(water.lagoon).toBeTruthy()
    expect(sandbars.length).toBeGreaterThan(0)
  })

  it('is no archipelago where a place needs an earlier one, though not the one just before', () => {
    const { archipelago, legs, vehicles } = ground(chain([], [], [0]))
    expect(archipelago).toBe(false)
    expect(legs.map((leg) => leg.kind)).toEqual(['sea', 'sea'])
    expect(vehicles).toHaveLength(2)
  })

  it('counts what the real constellations hold', () => {
    const all = CONSTELLATIONS_859.map((constellation) => ground(placesOf(constellation, 'en')))
    const legs = all.flatMap((one) => one.legs)
    expect([all.length, legs.length, legs.filter((leg) => leg.kind === 'land').length, all.filter((one) => one.archipelago).length]).toEqual([71, 200, 93, 18])
  })
})

describe('where the places stand', () => {
  it('has rows that leave no place far off on its own', () => {
    expect([2, 3, 4, 5, 6, 7, 8].map((n) => rowsOf(n, 4))).toEqual([[2], [3], [3, 1], [3, 2], [4, 2], [4, 3], [4, 4]])
    expect([2, 3, 5, 8].map((n) => rowsOf(n, 2))).toEqual([[2], [2, 1], [2, 2, 1], [2, 2, 2, 2]])
  })

  it.each([[1440, 900], [1024, 768], [390, 844]])('reads every row from left to right, one row under another, at %i × %i', (width, height) => {
    for (let count = 2; count <= 8; count += 1) {
      const { sites, legs } = ground(chain(...Array.from({ length: count }, (_, i) => (i % 3 ? [i - 1] : []))), width, height)
      sites.slice(1).forEach((site, i) => {
        const before = sites[i]
        if (site.x > before.x) expect(Math.abs(site.y - before.y)).toBeLessThan(60)
        else expect(site.y - before.y).toBeGreaterThan(90)
      })
      // One line: each leg starts where the one before it ended.
      legs.slice(1).forEach((leg, i) => expect(leg.points[0]).toEqual(legs[i].points[legs[i].points.length - 1]))
    }
  })

  it('scrolls on a phone, and only as far as it needs to', () => {
    expect(ground(chain([], [0], [1]), 390, 844).height).toBe(844)
    expect(ground(chain([], [0], [1], [2], [3], [4], [5], [6]), 390, 844).height).toBeGreaterThan(844)
  })

  it('gives the same ground for the same places, whatever has been learned', () => {
    const places = placesOf(CONSTELLATIONS_859[0], 'de')
    expect(ground(places)).toEqual(ground(places))
  })

  it('breaks a long name into two lines and keeps a short one whole', () => {
    expect(labelLines('Verbs', 8)).toEqual(['Verbs'])
    const lines = labelLines('Relativity and quanta', 8)
    expect(lines).toHaveLength(2)
    expect(lines.join(' ')).toBe('Relativity and quanta')
    expect(Math.max(...lines.map(textWidth))).toBeLessThan(textWidth('Relativity and quanta'))
  })
})

describe('the four planets', () => {
  it('gives each subject its own, and any other subject one of them', () => {
    expect(['math', 'english', 'german', 'physics'].map(surfacePlanetOf)).toEqual(['saturn', 'earth', 'mars', 'jupiter'])
    expect(SURFACE_PLANETS).toContain(surfacePlanetOf('chemistry'))
  })

  it('has four landforms on each, never the same one twice running', () => {
    for (const planet of SURFACE_PLANETS) {
      expect(new Set(THEMES[planet].landforms.map(([kind]) => kind)).size).toBe(4)
      for (let seed = 0; seed < 4; seed += 1) {
        const kinds = Array.from({ length: 8 }, (_, i) => landformAt(planet, i, seed)[0])
        kinds.slice(1).forEach((kind, i) => expect(kind).not.toBe(kinds[i]))
      }
    }
  })
})

describe('the gold on the way', () => {
  const lit = { state: 'lit', done: 3, total: 3 } as const
  const half = { state: 'in_progress', done: 2, total: 4 } as const
  it('covers the way into a learned place, whether or not the one before is', () => {
    expect(goldShare(lit, lit)).toBe(1)
    expect(goldShare(UNTOUCHED, lit)).toBe(1)
  })
  it('goes as far into a place in progress as its lessons do, from a learned one only', () => {
    expect(goldShare(lit, half)).toBe(0.5)
    expect(goldShare(UNTOUCHED, half)).toBe(0)
    expect(goldShare(lit, { ...half, total: 0 })).toBe(0)
  })
  it('is not there on the way into an untouched place', () => {
    expect(goldShare(lit, UNTOUCHED)).toBe(0)
  })
})
