/** `createRouteMark`: one mark that goes along a drawn route from the last choice to the next, sent elsewhere at any point. */
import { describe, expect, it } from 'vitest'
import { createRouteMark, type RouteGeometry } from '@/motion'

/** a — b — c along the top, down to d, on to e; z on its own. */
const AT: Record<string, { x: number; y: number }> = { a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, c: { x: 200, y: 0 }, d: { x: 200, y: 100 }, e: { x: 300, y: 100 }, z: { x: 900, y: 0 } }
const LINE = ['a', 'b', 'c', 'd', 'e']
const route: RouteGeometry<string> = {
  way(from, to) {
    const [i, j] = [LINE.indexOf(from), LINE.indexOf(to)]
    if (i < 0 || j < 0) return from === to ? [from] : null
    return i <= j ? LINE.slice(i, j + 1) : LINE.slice(j, i + 1).reverse()
  },
  leg: (from, to) => [AT[from], AT[to]],
}
const FRAME = 1000 / 60

function standing(at: string) {
  const mark = createRouteMark<string>('choice')
  mark.jump(at)
  return mark
}
const only = (mark: ReturnType<typeof standing>) => {
  const all = mark.marks(route)
  expect(all).toHaveLength(1)
  return all[0]
}
/** The frames it takes, and every place it was seen at. */
function run(mark: ReturnType<typeof standing>, most = 120) {
  const places: { x: number; y: number }[] = []
  let frames = 0
  while (frames < most && mark.step(FRAME)) {
    frames += 1
    const at = mark.marks(route)[0]?.at
    if (at) places.push(at)
  }
  return { ms: (frames + 1) * FRAME, places }
}

describe('from one stop to another', () => {
  it('goes along the line, never past the stop, and is at rest there', () => {
    const mark = standing('a')
    mark.to('b', route)
    expect(only(mark).at).toEqual(AT.a)
    const { places } = run(mark)
    expect(places.length).toBeGreaterThan(10)
    places.forEach((place, i) => {
      expect(place.y).toBe(0)
      expect(place.x).toBeLessThanOrEqual(100)
      if (i > 0) expect(place.x).toBeGreaterThan(places[i - 1].x)
    })
    expect(only(mark)).toMatchObject({ at: null, goal: 'b', seen: 1 })
    expect(mark.moving).toBe(false)
  })

  it('takes about as long however far it is', () => {
    const [near, far] = ['b', 'e'].map((to) => {
      const mark = standing('a')
      mark.to(to, route)
      return run(mark).ms
    })
    expect(near).toBeGreaterThan(300)
    expect(near).toBeLessThan(480)
    expect(Math.abs(near - far)).toBeLessThan(FRAME * 2)
  })

  it('stays on the drawn lines round a corner, not across', () => {
    const mark = standing('b')
    mark.to('e', route)
    for (const { x, y } of run(mark).places) expect(y === 0 || Math.abs(x - 200) < 1e-6 || y === 100).toBe(true)
  })

  it('has the look of where it comes from, and more and more that of where it goes; together always one', () => {
    const mark = standing('a')
    mark.to('b', route)
    let last = 0
    for (let i = 0; i < 12; i += 1) {
      mark.step(FRAME)
      const { looks } = only(mark)
      expect([...looks.values()].reduce((sum, each) => sum + each, 0)).toBeCloseTo(1)
      expect(looks.get('b')!).toBeGreaterThan(last)
      last = looks.get('b')!
    }
  })
})

describe('sent elsewhere on its way', () => {
  it('goes on from where it is, with the speed it has', () => {
    const mark = standing('a')
    mark.to('b', route)
    for (let i = 0; i < 5; i += 1) mark.step(FRAME)
    const before = only(mark).at!
    mark.step(FRAME)
    const now = only(mark).at!
    mark.to('c', route)
    expect(only(mark).at!.x).toBeCloseTo(now.x, 5)
    mark.step(FRAME)
    const speed = now.x - before.x
    expect(only(mark).at!.x - now.x).toBeGreaterThan(speed * 0.6)
    expect(only(mark).at!.x - now.x).toBeLessThan(speed * 2.2)
    run(mark)
    expect(only(mark)).toMatchObject({ at: null, goal: 'c' })
  })

  it('turns round without a jump, and without going past the stop it was at', () => {
    const mark = standing('b')
    mark.to('c', route)
    for (let i = 0; i < 6; i += 1) mark.step(FRAME)
    const { x } = only(mark).at!
    mark.to('a', route)
    expect(only(mark).at!.x).toBeCloseTo(x, 5)
    const { places } = run(mark)
    // It has to slow down first, a little, then comes back.
    expect(Math.max(...places.map((place) => place.x))).toBeLessThan(200)
    expect(Math.min(...places.map((place) => place.x))).toBeGreaterThanOrEqual(0)
    expect(only(mark)).toMatchObject({ at: null, goal: 'a' })
  })

  it('many times in a row it is still one mark, and it stops', () => {
    const mark = standing('a')
    for (let i = 0; i < 40; i += 1) {
      mark.to(LINE[(i * 3) % 5], route)
      mark.step(FRAME)
      only(mark)
    }
    run(mark)
    expect(mark.moving).toBe(false)
  })
})

describe('with no line between them', () => {
  it('goes out at the one and comes in at the other, with no way in between', () => {
    const mark = standing('a')
    mark.to('z', route)
    for (let i = 0; i < 6; i += 1) mark.step(FRAME)
    const all = mark.marks(route)
    expect(all.map(({ goal, at }) => [goal, at])).toEqual([['a', null], ['z', null]])
    for (const { seen } of all) {
      expect(seen).toBeGreaterThan(0)
      expect(seen).toBeLessThan(1)
    }
    run(mark)
    expect(only(mark)).toMatchObject({ goal: 'z', seen: 1 })
  })

  it('back and forth in a hurry leaves no more than there are places', () => {
    const mark = standing('a')
    for (let i = 0; i < 30; i += 1) {
      mark.to(i % 2 ? 'a' : 'z', route)
      mark.step(FRAME)
      expect(mark.marks(route).length).toBeLessThanOrEqual(2)
    }
  })

  it('nothing chosen: it goes out where it is, and what it picked out waits for `forget`', () => {
    const mark = standing('a')
    mark.to(null, route)
    run(mark)
    expect(mark.marks(route)).toEqual([])
    expect(mark.share('a')).toBe(1)
    mark.forget()
    run(mark)
    expect(mark.share('a')).toBe(0)
  })
})

it('one star is picked out as the other is let go', () => {
  const mark = standing('a')
  mark.to('b', route)
  for (let i = 0; i < 6; i += 1) mark.step(FRAME)
  expect(mark.share('a')).toBeGreaterThan(0)
  expect(mark.share('a') + mark.share('b')).toBeCloseTo(1)
  run(mark)
  expect([mark.share('a'), mark.share('b')]).toEqual([0, 1])
})
