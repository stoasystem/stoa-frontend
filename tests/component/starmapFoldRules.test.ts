/*
 * The star map's fold, fog and lighthouse routes as pure rules (2026-12-17,
 * the constellation tree extended in place of the learning-network page).
 */
import { describe, expect, it } from 'vitest'
import { foldConstellation, mainSchoolYear, type ConstellationBand, type FoldStar } from '@/features/starmap/fold/constellationFold'
import { FOUNDATIONS, foldTree } from '@/features/starmap/fold/foldTree'
import { schoolYearOf } from '@/features/starmap/fold/schoolYear'
import { horizonChaptersOf } from '@/features/starmap/lighthouse/horizonChapters'
import { lighthouseSteps, PLANET, routeToRegion } from '@/features/starmap/lighthouse/treeRoute'

const star = (year: number | null, extra: Partial<FoldStar> = {}): FoldStar => ({ unitId: `u${Math.random()}`, state: 'ready', schoolYear: year, ...extra })

describe('a constellation’s band', () => {
  it('takes the median year of its stars', () => {
    expect(mainSchoolYear([star(5), star(6), star(9)])).toBe(6)
    expect(mainSchoolYear([star(5), star(7)])).toBe(6)
    expect(mainSchoolYear([star(null)])).toBeNull()
  })

  it('folds a constellation below the student’s year with no evidence', () => {
    expect(foldConstellation('a', [star(5), star(6)], 9).band).toBe('folded')
  })

  it('keeps a gap out of the fold, for each kind of evidence', () => {
    expect(foldConstellation('a', [star(5, { wrongAnswers: 2 })], 9)).toMatchObject({ band: 'gap', gaps: [{ evidence: ['wrong_answer'] }] })
    expect(foldConstellation('a', [star(5, { starQuizLost: true })], 9).band).toBe('gap')
    expect(foldConstellation('a', [star(5, { starQuizRetryAt: '2026-12-20T00:00:00Z' })], 9).band).toBe('gap')
    expect(foldConstellation('a', [star(5, { state: 'in_progress', unlitPrerequisiteIds: ['x'] })], 9).band).toBe('gap')
  })

  it('never calls a lit star a gap', () => {
    expect(foldConstellation('a', [star(5, { state: 'lit', wrongAnswers: 3 })], 9).band).toBe('folded')
  })

  it('shows two years ahead and puts what lies further in the fog', () => {
    expect(foldConstellation('a', [star(9)], 9).band).toBe('view')
    expect(foldConstellation('a', [star(11)], 9).band).toBe('view')
    expect(foldConstellation('a', [star(12)], 9).band).toBe('fog')
  })

  it('leaves the map as it was without years (a backend before stoa-backend#760) or without the student’s year', () => {
    expect(foldConstellation('a', [star(null)], 9).band).toBe('view')
    expect(foldConstellation('a', [star(3)], null).band).toBe('view')
    expect(foldConstellation('a', [star(14)], null).band).toBe('view')
  })

  it('reads the profile’s grade as a HarmoS year', () => {
    expect(schoolYearOf('grade_9_secondary')).toBe(11)
    expect(schoolYearOf('')).toBeNull()
    expect(schoolYearOf(undefined)).toBeNull()
  })
})

describe('the folded tree', () => {
  const tree = [
    { id: 'root', parent: null, x: 0, y: 0 },
    { id: 'old', parent: 'root', x: -1, y: 1 },
    { id: 'kid', parent: 'old', x: -1, y: 2 },
    { id: 'far', parent: 'root', x: 1, y: 3 },
  ]
  const band = (id: string): ConstellationBand => (id === 'root' || id === 'old' ? 'folded' : id === 'far' ? 'fog' : 'view')

  it('takes the folded ones out, hangs their children from Foundations and closes the rows they left', () => {
    const folded = foldTree(tree, band, false)
    expect(folded.folded).toBe(2)
    expect(folded.nodes.map((node) => node.id)).toEqual(['kid', 'far'])
    expect(folded.nodes.find((node) => node.id === 'kid')).toMatchObject({ from: FOUNDATIONS, y: 0 })
    expect(folded.nodes.find((node) => node.id === 'far')).toMatchObject({ from: FOUNDATIONS, y: 0, band: 'fog' })
  })

  it('draws the whole tree as it was once opened', () => {
    const open = foldTree(tree, band, true)
    expect(open.nodes.map((node) => [node.id, node.y, node.from])).toEqual([
      ['root', 0, null],
      ['old', 1, 'root'],
      ['kid', 2, 'old'],
      ['far', 1, 'root'],
    ])
  })

  it('gives each leaf a line of its own and a parent the middle of its children', () => {
    const open = foldTree(tree, band, true)
    const x = (id: string) => open.nodes.find((node) => node.id === id)!.x
    expect(x('kid')).not.toBe(x('far'))
    expect(x('old')).toBe(x('kid'))
    expect(x('root')).toBe((x('old') + x('far')) / 2)
    expect(open.nodes.map((node) => node.row)).toEqual([0, 1, 2, 3])
  })

  it('puts horizon chapters on a row past the furthest constellation, a column apart', () => {
    const placed = foldTree(tree, () => 'view', false, [
      { id: 'horizon-a', zoneIds: ['far'] },
      { id: 'horizon-b', zoneIds: ['far', 'missing'] },
      { id: 'horizon-none', zoneIds: ['missing'] },
    ])
    const horizons = placed.nodes.filter((node) => node.band === 'horizon')
    expect(horizons.map((node) => [node.id, node.x, node.y])).toEqual([
      ['horizon-a', 1, 3],
      ['horizon-b', 2, 3],
    ])
  })
})

describe('a lighthouse’s route', () => {
  const parentOf = new Map<string, string | null>([
    ['root', null],
    ['mid', 'root'],
    ['top', 'mid'],
    ['side', 'root'],
  ])

  it('runs from the nearest constellation the student reached', () => {
    expect(routeToRegion('top', parentOf, (id) => id === 'root')).toEqual([
      { from: 'root', to: 'mid' },
      { from: 'mid', to: 'top' },
    ])
  })

  it('starts at the planet when nothing on the way was reached', () => {
    expect(routeToRegion('mid', parentOf, () => false)).toEqual([
      { from: PLANET, to: 'root' },
      { from: 'root', to: 'mid' },
    ])
    expect(routeToRegion('unknown', parentOf, () => false)).toEqual([])
  })

  it('reaches a horizon chapter through each constellation it builds on', () => {
    const steps = lighthouseSteps('horizon-x', parentOf, (id) => id === 'root', new Map([['horizon-x', ['top', 'side']]]))
    expect(steps).toEqual([
      { from: 'root', to: 'mid' },
      { from: 'mid', to: 'top' },
      { from: 'top', to: 'horizon-x' },
      { from: 'root', to: 'side' },
      { from: 'side', to: 'horizon-x' },
    ])
  })
})

describe('the horizon chapters on the sky (stoa-backend#763)', () => {
  it('keeps well-formed chapters and drops the rest', () => {
    const names = { de: 'Fourier', en: 'Fourier', fr: 'Fourier', it: 'Fourier' }
    expect(
      horizonChaptersOf({
        horizonChapters: [
          { chapterId: 'horizon-math-fourier', subjectId: 'math', names, zoneIds: ['math-functions'] },
          { chapterId: 'math-fourier', subjectId: 'math', names, zoneIds: ['math-functions'] },
          { chapterId: 'horizon-empty', subjectId: 'math', names, zoneIds: [] },
          'nonsense',
        ],
      }).map((chapter) => chapter.chapterId),
    ).toEqual(['horizon-math-fourier'])
    expect(horizonChaptersOf({})).toEqual([])
    expect(horizonChaptersOf(null)).toEqual([])
  })
})
