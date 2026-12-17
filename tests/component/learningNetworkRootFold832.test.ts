/*
 * The root fold (#832, ADR 0008 decision 4): roots are presumed mastered and
 * folded; only zones with an evidenced gap stay outside.
 */
import { describe, expect, it } from 'vitest'
import {
  foldRoots,
  gapEvidence,
  isRootZone,
  type RootFoldStar,
  type RootFoldZone,
} from '@/features/learningNetwork/rootFold'

// HarmoS years: 3-4 counting, 5-6 fractions, 7-8 equations, 9-11 trigonometry.
const zones: RootFoldZone[] = [
  { zoneId: 'counting', unitIds: ['add', 'times'], years: { from: 3, to: 4 } },
  { zoneId: 'fractions', unitIds: ['frac', 'decimals'], years: { from: 5, to: 6 } },
  { zoneId: 'equations', unitIds: ['linear', 'systems'], years: { from: 7, to: 8 } },
  { zoneId: 'trigonometry', unitIds: ['sine'], years: { from: 9, to: 11 } },
]

function star(unitId: string, extra: Partial<RootFoldStar> = {}): RootFoldStar {
  return { unitId, state: 'ready', unlitPrerequisiteIds: [], starQuizRetryAt: null, ...extra }
}

const allIds = zones.flatMap((zone) => zone.unitIds)

describe('a new student in year 9', () => {
  // Nothing lit, nothing answered: every star is ready.
  const fold = foldRoots({ zones, stars: allIds.map((id) => star(id)), studentYear: 9 })

  it('folds every zone below the year although none is lit', () => {
    expect(fold.folded).toEqual(['counting', 'fractions', 'equations'])
    expect(fold.outside).toEqual([])
  })

  it('presumes the root stars mastered, and leaves the year itself unfolded', () => {
    expect(fold.stars.get('add')).toEqual({ unitId: 'add', standing: 'presumed' })
    expect(fold.stars.get('systems')).toEqual({ unitId: 'systems', standing: 'presumed' })
    expect(fold.stars.has('sine')).toBe(false)
  })

  it('does not count starting a year-9 star with unlit prerequisites as a root gap', () => {
    const started = foldRoots({
      zones,
      stars: allIds.map((id) =>
        id === 'sine' ? star(id, { state: 'in_progress', unlitPrerequisiteIds: ['linear'] }) : star(id),
      ),
      studentYear: 9,
    })
    expect(started.folded).toEqual(['counting', 'fractions', 'equations'])
    expect(started.stars.get('linear')?.standing).toBe('presumed')
  })
})

describe('a student in year 9 with gaps', () => {
  const fold = foldRoots({
    zones,
    stars: allIds.map((id) => {
      if (id === 'frac') return star(id, { wrongAnswers: 2 })
      if (id === 'linear') return star(id, { starQuizRetryAt: '2026-12-18T10:00:00Z' })
      if (id === 'add') return star(id, { state: 'lit' })
      return star(id)
    }),
    studentYear: 9,
  })

  it('leaves the zones with evidence outside and folds the rest', () => {
    expect(fold.folded).toEqual(['counting'])
    expect(fold.outside).toEqual(['fractions', 'equations'])
  })

  it('marks the gap stars apart from the presumed ones, with the evidence', () => {
    expect(fold.stars.get('frac')).toEqual({ unitId: 'frac', standing: 'gap', evidence: ['wrong_answer'] })
    expect(fold.stars.get('linear')).toEqual({
      unitId: 'linear',
      standing: 'gap',
      evidence: ['star_quiz_lost'],
    })
    // Their zone-mates outside the fold are still presumed, not gaps.
    expect(fold.stars.get('decimals')?.standing).toBe('presumed')
    expect(fold.stars.get('add')?.standing).toBe('lit')
  })

  it('takes a root star in progress with an unlit prerequisite as a gap', () => {
    const working = foldRoots({
      zones,
      stars: allIds.map((id) =>
        id === 'systems' ? star(id, { state: 'in_progress', unlitPrerequisiteIds: ['linear'] }) : star(id),
      ),
      studentYear: 9,
    })
    expect(working.outside).toEqual(['equations'])
    expect(working.stars.get('systems')).toEqual({
      unitId: 'systems',
      standing: 'gap',
      evidence: ['unlit_prerequisite'],
    })
  })

  it('keeps a lost quiz as evidence after the cooldown when the map says so', () => {
    expect(gapEvidence(star('linear', { starQuizLost: true, starQuizRetryAt: null }))).toEqual([
      'star_quiz_lost',
    ])
  })

  it('lists every kind of evidence on one star in a fixed order', () => {
    expect(
      gapEvidence(
        star('linear', {
          state: 'in_progress',
          wrongAnswers: 1,
          starQuizLost: true,
          unlitPrerequisiteIds: ['frac'],
        }),
      ),
    ).toEqual(['wrong_answer', 'star_quiz_lost', 'unlit_prerequisite'])
  })
})

describe('a student in year 9 with every star lit', () => {
  const fold = foldRoots({
    zones,
    stars: allIds.map((id) => star(id, { state: 'lit' })),
    studentYear: 9,
  })

  it('folds every root and calls its stars lit, not presumed', () => {
    expect(fold.folded).toEqual(['counting', 'fractions', 'equations'])
    expect(fold.outside).toEqual([])
    expect([...fold.stars.values()].every((standing) => standing.standing === 'lit')).toBe(true)
  })

  it('never counts a lit star as a gap, whatever else the map says', () => {
    expect(gapEvidence(star('frac', { state: 'lit', wrongAnswers: 3, starQuizLost: true }))).toEqual([])
  })
})

describe('which zones are roots', () => {
  it('needs the zone\u2019s main year (the median of its stars\u2019 years) below the student\u2019s', () => {
    const years = { a: 3, b: 8, c: 8, d: 12 }
    // Spans 3-12, but most of it is in 8: a root for a student in 9, not in 8.
    expect(isRootZone({ unitIds: ['a', 'b', 'c', 'd'], years: { from: 3, to: 12 } }, 9, years)).toBe(true)
    expect(isRootZone({ unitIds: ['a', 'b', 'c', 'd'], years: { from: 3, to: 12 } }, 8, years)).toBe(false)
    // Without star years, the middle of its years.
    expect(isRootZone({ years: { from: 7, to: 8 } }, 9)).toBe(true)
    expect(isRootZone({ years: { from: 9, to: 11 } }, 9)).toBe(false)
  })

  it('folds nothing without a year on the profile or on the zone', () => {
    expect(isRootZone({ years: { from: 3, to: 4 } }, null)).toBe(false)
    expect(isRootZone({ years: null }, 9)).toBe(false)
    expect(foldRoots({ zones, stars: allIds.map((id) => star(id)), studentYear: null })).toEqual({
      folded: [],
      outside: [],
      stars: new Map(),
    })
  })

  it('skips a zone star the map did not send', () => {
    const fold = foldRoots({ zones: [zones[0]], stars: [star('add')], studentYear: 9 })
    expect(fold.folded).toEqual(['counting'])
    expect([...fold.stars.keys()]).toEqual(['add'])
  })
})
