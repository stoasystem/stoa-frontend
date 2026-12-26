/**
 * Which five constellations the primary tier's subject map shows (#904,
 * ADR 0009), and where they stand: pure functions, no page.
 */
import { describe, expect, it } from 'vitest'
import { inStepOrder, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { JUNIOR_MAP_PHONE_BELOW, nameRooms, planJuniorMap, type LayoutStop } from '@/features/starmap/junior/juniorMapLayout'
import { juniorPath, type JuniorRole } from '@/features/starmap/junior/juniorPath'
import { cameFromJuniorPath, wantsWholeSky, withWholeSky } from '@/features/starmap/junior/wholeSky'
import type { Star, StarMap } from '@/features/starmap/model/starMap'

type Sky = Pick<StarMap, 'stars' | 'nebulae' | 'subject'>
type Of = { lit?: 'all' | 'some'; year?: number | null; next?: boolean; over?: Partial<Star> }

const ORDER = inStepOrder(subjectRegionProgress({ stars: [] }, 'math')).map(({ region }) => region)
const id = (index: number) => ORDER[index].regionId

/** A subject of the first `count` constellations, each star of a constellation alike; `next` puts the recommendation on it. */
function sky(count: number, of: (index: number) => Of = () => ({})): Sky {
  const stars = ORDER.slice(0, count).flatMap((region, index) => {
    const { lit, year = 4, next = false, over = {} } = of(index)
    return region.units.map((unitId, i) => ({
      unitId,
      nebulaId: region.regionId,
      order: i,
      schoolYear: year,
      state: lit === 'all' || (lit === 'some' && i === 0) ? 'lit' : 'ready',
      recommendation: next && i === region.units.length - 1 ? { source: 'system' } : null,
      unlitPrerequisiteIds: [],
      ...over,
    }))
  })
  return { stars, nebulae: ORDER.slice(0, count).map((region, order) => ({ topicId: region.regionId, subjectId: 'math', order, name: region.regionId })), subject: { subjectId: 'math', name: 'Math' } } as unknown as Sky
}

const shown = (map: Sky, year: number | null = 6, keep: string | null = null) => juniorPath(map, 'math', year, keep).stops.map(({ regionId, role }) => `${ORDER.findIndex((region) => region.regionId === regionId)} ${role}`)
/** The first `n` learned, the next step on the one after them. */
const learnedTo = (n: number, of: (index: number) => Of = () => ({})) => (index: number): Of => ({ ...(index < n ? { lit: 'all' as const } : { next: index === n }), ...of(index) })

describe('the five', () => {
  it('are the two learned before the one being learned, that one, and the two after it', () => {
    const map = sky(9, learnedTo(4))
    expect(shown(map)).toEqual(['2 learned', '3 learned', '4 current', '5 next', '6 next'])
    expect(juniorPath(map, 'math', 6)).toMatchObject({ before: true, after: true })
  })

  it('have the subject’s next step in the middle, wherever its recommendation is', () => {
    expect(shown(sky(9, (i) => ({ lit: i < 2 ? 'all' : undefined, next: i === 6 })))).toEqual(['0 learned', '1 learned', '6 current', '7 next', '8 next'])
    // No recommendation: the first not learned, as `nextStepOf` has it.
    expect(shown(sky(9, (i) => ({ lit: i < 2 ? 'all' : undefined })))).toEqual(['0 learned', '1 learned', '2 current', '3 next', '4 next'])
  })

  it('are three for one who has learned none, and four after the first', () => {
    expect(shown(sky(9, learnedTo(0)))).toEqual(['0 current', '1 next', '2 next'])
    expect(juniorPath(sky(9, learnedTo(0)), 'math', 6)).toMatchObject({ before: false, after: true })
    expect(shown(sky(9, learnedTo(1)))).toEqual(['0 learned', '1 current', '2 next', '3 next'])
  })

  it('take learned ones from after the one being learned where too few stand before it, in the subject’s order', () => {
    expect(shown(sky(9, (i) => ({ lit: [0, 5, 7].includes(i) ? 'all' : undefined, next: i === 2 })))).toEqual(['0 learned', '5 learned', '2 current', '3 next', '4 next'])
  })

  it('are the last five learned when everything is', () => {
    const map = sky(9, () => ({ lit: 'all' }))
    expect(shown(map)).toEqual(['4 learned', '5 learned', '6 learned', '7 learned', '8 learned'])
    expect(juniorPath(map, 'math', 6)).toMatchObject({ before: true, after: false })
    expect(shown(sky(3, () => ({ lit: 'all' })))).toEqual(['0 learned', '1 learned', '2 learned'])
  })

  it('stand in the order of the next step: what a constellation needs before it, else by the numbers (#859)', () => {
    const at = (regionId: string) => ORDER.findIndex((region) => region.regionId === regionId)
    const [powers, equations, shapes, ratio] = ['math-rational-powers', 'math-linear-equations', 'math-plane-shapes', 'math-ratio-percent'].map(at)
    expect([equations, shapes, ratio]).toEqual([powers + 1, powers + 2, powers + 3])
    expect(shown(sky(ratio + 1, learnedTo(powers))).slice(-3)).toEqual([`${powers} current`, `${equations} next`, `${shapes} next`])
  })

  it('are none in a subject without constellations', () => {
    expect(juniorPath(sky(0), 'math', 6)).toEqual({ stops: [], before: false, after: false })
  })
})

describe('the two to come', () => {
  it('are at or below the student’s year first, then one year more at a time', () => {
    const years = [4, 4, 6, 9, 8, 6, 7]
    const map = sky(7, learnedTo(2, (i) => ({ year: years[i] })))
    // Year 6: the other of year 6, then the one of year 7 -- before years 8 and 9, which come earlier in the subject.
    expect(shown(map, 6)).toEqual(['0 learned', '1 learned', '2 current', '5 next', '6 next'])
    // Year 8: 6, 7 and 8 are all alike; the subject's order decides.
    expect(shown(map, 8)).toEqual(['0 learned', '1 learned', '2 current', '4 next', '5 next'])
  })

  it('go above the student’s year only for the places left when one is left within it', () => {
    expect(shown(sky(6, learnedTo(2, (i) => ({ year: [4, 4, 6, 8, 7, 6][i] }))), 6)).toEqual(['0 learned', '1 learned', '2 current', '4 next', '5 next'])
  })

  it('and none is left out for its year when the next step is the last within it', () => {
    const map = sky(5, learnedTo(2, (i) => ({ year: [4, 4, 6, 11, 9][i] })))
    expect(shown(map, 6)).toEqual(['0 learned', '1 learned', '2 current', '3 next', '4 next'])
    expect(juniorPath(map, 'math', 6).after).toBe(false)
  })

  it('count a constellation or a student without a year as the student’s own', () => {
    const map = (none: number | null) => sky(6, learnedTo(2, (i) => ({ year: [4, 4, 6, none, 12, 6][i] })))
    expect(shown(map(null), 6)).toEqual(['0 learned', '1 learned', '2 current', '3 next', '5 next'])
    expect(shown(map(12), null)).toEqual(['0 learned', '1 learned', '2 current', '3 next', '4 next'])
  })

  it('take one from an earlier year with something gone wrong before the others and say so; on the path it stands in the subject’s order', () => {
    const map = sky(8, learnedTo(2, (i) => ({ year: i === 6 ? 5 : 6, over: i === 6 ? { wrongAnswers: 2 } : {} })))
    expect(shown(map, 6)).toEqual(['0 learned', '1 learned', '2 current', '3 next', '6 next'])
    expect(juniorPath(map, 'math', 6).stops.map(({ gap }) => gap)).toEqual([false, false, false, false, true])
  })

  it('leave one of an earlier year, presumed known, for last', () => {
    expect(shown(sky(8, learnedTo(2, (i) => ({ year: i === 3 ? 4 : 6 }))), 6)).toEqual(['0 learned', '1 learned', '2 current', '4 next', '5 next'])
  })

  it('start with the ones after the one being learned; those before it only fill up', () => {
    expect(shown(sky(6, (i) => ({ year: 6, lit: i < 1 ? 'all' : undefined, next: i === 4 })), 6)).toEqual(['0 learned', '4 current', '1 next', '5 next'])
  })

  it('are begun ones too: a constellation half lit is not learned', () => {
    expect(shown(sky(6, learnedTo(2, (i) => ({ year: 6, ...(i === 3 ? { lit: 'some' as const } : {}) }))), 6)).toEqual(['0 learned', '1 learned', '2 current', '3 next', '4 next'])
  })
})

describe('a constellation that must be there, for its lighting moment', () => {
  const map = sky(9, learnedTo(4, () => ({ year: 6 })))
  it('takes the place furthest from the one being learned, on its own side', () => {
    expect(shown(map, 6, id(0))).toEqual(['0 learned', '3 learned', '4 current', '5 next', '6 next'])
    expect(shown(map, 6, id(8))).toEqual(['2 learned', '3 learned', '4 current', '5 next', '8 next'])
  })

  it('changes nothing when it is there already, or is no constellation of the subject', () => {
    for (const keep of [id(3), id(4), id(5), 'german-sentences']) expect(shown(map, 6, keep)).toEqual(shown(map))
  })
})

describe('where they stand', () => {
  const all: JuniorRole[] = ['learned', 'learned', 'current', 'next', 'next']
  const cases: JuniorRole[][] = [all, all.slice(1), all.slice(2), all.slice(2, 4), all.slice(0, 3), all.slice(2, 3), Array(5).fill('learned'), Array(2).fill('learned')]
  type Box = { x0: number; x1: number; y0: number; y1: number }
  const apart = (a: Box, b: Box) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0

  // As wide as a name may be, on one line and on two; and a short one.
  const names = { long: 1, short: 0.45 }
  for (const [width, height] of [[320, 380], [360, 420], [390, 430], [430, 560], [768, 500], [1024, 420], [1440, 560]])
    for (const [kind, share] of Object.entries(names))
      it(`${width} wide, ${kind} names: inside the width, no name on a planet, a name or a line`, () => {
        for (const roles of cases) {
          const rooms = nameRooms(roles, width)
          const stops = roles.map((role, i): LayoutStop => ({ role, name: { width: rooms[i] * share, height: kind === 'long' && role !== 'current' ? 40 : 22 } }))
          // The path goes on only past two learned, or two to come (`juniorPath`).
          const before = roles.filter((role) => role === 'learned').length === (roles.includes('current') ? 2 : 5)
          const after = roles.filter((role) => role === 'next').length === 2
          const plan = planJuniorMap(stops, { before, after }, { width, height, top: 70 })
          const planets = plan.stops.map(({ x, y, r }): Box => ({ x0: x - r, x1: x + r, y0: y - r, y1: y + r }))
          const labels = plan.stops.map(({ x, y, r }, i): Box => ({ x0: x - stops[i].name.width / 2, x1: x + stops[i].name.width / 2, y0: y + r + 5, y1: y + r + 5 + stops[i].name.height }))
          const what = `${roles.join(' ')} at ${width}`
          for (const box of [...planets, ...labels]) {
            expect(box.x0, what).toBeGreaterThanOrEqual(0)
            expect(box.x1, what).toBeLessThanOrEqual(width)
            expect(box.y0, what).toBeGreaterThanOrEqual(69)
            expect(box.y1, what).toBeLessThanOrEqual(Math.max(plan.height, height) + 1)
          }
          labels.forEach((label, i) => {
            labels.slice(i + 1).forEach((other) => expect(apart(label, other), `${what}: names`).toBe(true))
            planets.forEach((planet, j) => i !== j && expect(apart(label, planet), `${what}: name ${i} on planet ${j}`).toBe(true))
            for (const line of [...plan.legs, plan.before ?? [], plan.after ?? []])
              for (const { x, y } of line) expect(x > label.x0 && x < label.x1 && y > label.y0 && y < label.y1, `${what}: a line through name ${i}`).toBe(false)
          })
          // The one being learned is the largest; the order is from the left, or from the bottom.
          const current = roles.indexOf('current')
          if (current >= 0) plan.stops.forEach(({ r }, i) => i !== current && expect(r).toBeLessThan(plan.stops[current].r))
          if (width >= JUNIOR_MAP_PHONE_BELOW) expect(plan.stops.map(({ x }) => x)).toEqual(plan.stops.map(({ x }) => x).sort((a, b) => a - b))
          else expect(plan.stops.map(({ y }) => y)).toEqual(plan.stops.map(({ y }) => y).sort((a, b) => b - a))
          expect(plan.legs).toHaveLength(roles.length - 1)
        }
      })

  it('has no line off the screen where the path does not go on', () => {
    const plan = planJuniorMap([{ role: 'current', name: { width: 60, height: 22 } }], { before: false, after: false }, { width: 390, height: 430, top: 70 })
    expect(plan).toMatchObject({ before: null, after: null, legs: [] })
    expect(planJuniorMap([], { before: false, after: false }, { width: 390, height: 430, top: 70 }).stops).toEqual([])
  })
})

describe('the whole sky’s address', () => {
  it('adds and takes away `whole`, and leaves the rest', () => {
    expect(withWholeSky('', true)).toBe('?whole=1')
    expect(withWholeSky('?points=1000', true)).toBe('?points=1000&whole=1')
    expect(withWholeSky('?points=1000&whole=1', false)).toBe('?points=1000')
    expect(withWholeSky('?whole=1', false)).toBe('')
    expect(withWholeSky('?a=%2C', false)).toBe('?a=%2C')
    // The star of a constellation's address means nothing on either.
    expect(withWholeSky('?star=x', true)).toBe('?whole=1')
    expect([wantsWholeSky('?whole=1'), wantsWholeSky('?whole=0'), wantsWholeSky('')]).toEqual([true, false, false])
    expect([cameFromJuniorPath({ fromJuniorPath: true }), cameFromJuniorPath(null), cameFromJuniorPath({ fromSky: true })]).toEqual([true, false, false])
  })
})
