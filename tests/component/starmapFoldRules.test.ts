/*
 * The star map's fold, fog and lighthouse routes as pure rules (2026-12-17,
 * the constellation tree extended in place of the learning-network page).
 */
import { describe, expect, it } from 'vitest'
import { foldConstellation, mainSchoolYear, type ConstellationBand, type FoldStar } from '@/features/starmap/fold/constellationFold'
import { FOUNDATIONS, foldTree } from '@/features/starmap/fold/foldTree'
import { schoolYearOf } from '@/features/starmap/fold/schoolYear'
import { horizonChaptersOf } from '@/features/starmap/lighthouse/horizonChapters'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { lighthouseRoute, lighthouseScroll, type Course } from '@/features/starmap/lighthouse/lighthouseRoute'
import { PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import network from '../fixtures/learningNetwork828.json'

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

  it('keeps the constellation holding the recommendation in view, whatever its year; a gap stays a gap (#908)', () => {
    const recommendation = { source: 'system' }
    expect(foldConstellation('a', [star(5), star(5, { recommendation })], 9).band).toBe('view')
    expect(foldConstellation('a', [star(12, { recommendation })], 9).band).toBe('view')
    expect(foldConstellation('a', [star(5, { recommendation, wrongAnswers: 1 })], 9).band).toBe('gap')
    // On a lit star it says nothing.
    expect(foldConstellation('a', [star(5, { recommendation, state: 'lit' })], 9).band).toBe('folded')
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
  const none = () => false
  const stops = (steps: readonly RouteStep[]) => [...steps.map((step) => step.from), ...steps.slice(-1).map((step) => step.to)]
  const courseOf = (needs: Record<string, string[]>, parents: Record<string, string | null>): Course => ({
    needs: (id) => needs[id] ?? [],
    parentOf: (id) => parents[id] ?? null,
  })
  // The real course: the prerequisites of the knowledge map's own response, the tree of the region table.
  const parents = new Map(REGIONS_137.map((region) => [region.regionId, region.parent]))
  const realCourse = (dependencies: readonly { from: string; to: string }[]): Course => ({
    needs: (id) => dependencies.filter((one) => one.to === id).map((one) => one.from),
    parentOf: (id) => parents.get(id) ?? null,
  })
  const real = realCourse(network.zoneDependencies)

  it('passes every constellation on the way to the sine and cosine one, circles and trigonometry last', () => {
    expect(stops(lighthouseRoute('math-trig-functions', real, none))).toEqual([
      PLANET,
      'math-counting-to-1000',
      'math-plane-shapes',
      'math-angles-area',
      'math-symmetry',
      'math-triangles-proof',
      'math-circles-similarity-trig',
      'math-trig-functions',
    ])
  })

  it('goes only from one real prerequisite to the next, once through each, whatever order the data comes in', () => {
    const pairs = new Set(network.zoneDependencies.map((one) => `${one.from}>${one.to}`))
    const turned = realCourse([...network.zoneDependencies].reverse())
    for (const { zoneId } of network.zones) {
      const steps = lighthouseRoute(zoneId, real, none)
      expect(steps[0].from).toBe(PLANET)
      expect(steps[steps.length - 1].to).toBe(zoneId)
      for (const step of steps.slice(1)) expect(pairs, `${step.from}>${step.to}`).toContain(`${step.from}>${step.to}`)
      expect(new Set(stops(steps)).size).toBe(steps.length + 1)
      expect(lighthouseRoute(zoneId, turned, none)).toEqual(steps)
    }
  })

  it('starts at the last one folded into the Foundations', () => {
    const folded = new Set(['math-counting-to-1000', 'math-plane-shapes', 'math-angles-area', 'math-symmetry'])
    expect(stops(lighthouseRoute('math-trig-functions', real, (id) => folded.has(id)))).toEqual([
      'math-symmetry',
      'math-triangles-proof',
      'math-circles-similarity-trig',
      'math-trig-functions',
    ])
  })

  it('ends where constellations need each other in a round: only what one hangs from is followed', () => {
    // a and b need each other; b hangs from a. c, d and e need each other, and hang from nothing.
    const course = courseOf({ a: ['b'], b: ['a'], c: ['e'], d: ['c'], e: ['d'], top: ['b', 'c'] }, { b: 'a', top: 'b' })
    expect(stops(lighthouseRoute('a', course, none))).toEqual([PLANET, 'a'])
    expect(stops(lighthouseRoute('b', course, none))).toEqual([PLANET, 'a', 'b'])
    expect(stops(lighthouseRoute('c', course, none))).toEqual([PLANET, 'c'])
    expect(stops(lighthouseRoute('top', course, none))).toEqual([PLANET, 'a', 'b', 'top'])
    // Even a tree that hangs in a round ends.
    expect(stops(lighthouseRoute('a', courseOf({ a: ['b'], b: ['a'] }, { a: 'b', b: 'a' }), none))).toEqual([PLANET, 'b', 'a'])
  })

  it('reaches a horizon chapter through each constellation it builds on, what they share drawn once', () => {
    const course = courseOf({ mid: ['root'], top: ['mid'], side: ['root'], 'horizon-x': ['top', 'side', 'mid'] }, { mid: 'root', top: 'mid', side: 'root' })
    expect(lighthouseRoute('horizon-x', course, (id) => id === 'root', true)).toEqual([
      { from: 'root', to: 'mid' },
      { from: 'mid', to: 'top' },
      { from: 'top', to: 'horizon-x' },
      { from: 'root', to: 'side' },
      { from: 'side', to: 'horizon-x' },
    ])
  })

  it('scrolls a lighthouse to the top of what is seen, and never past the ends of the tree', () => {
    expect(lighthouseScroll(200, 480, 850)).toBe(200)
    expect(lighthouseScroll(-20, 480, 850)).toBe(0)
    expect(lighthouseScroll(700, 480, 850)).toBe(370)
    expect(lighthouseScroll(100, 600, 600)).toBe(0)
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
