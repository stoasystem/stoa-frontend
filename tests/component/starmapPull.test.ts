/*
 * 一座星座看得全时，拖它、横滑它：要么回到原处，要么转到旁边一座，不停在两座中间（2026-12-25）。放大后随手拖，但它总留一点在画面里。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { subjectOfNebula } from '@/features/starmap/model/starMap'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { LEVELS } from '@/features/starmap/view/semanticZoom'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

const REGION = 'math-circles-similarity-trig'
const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
/** The order the pager at the foot goes in. */
const ROW = subjectRegionProgress(map, subjectOfNebula(map, REGION)).filter((each) => each.total > 0).map((each) => each.region.regionId)
const NEXT = ROW[ROW.indexOf(REGION) + 1]
const PREVIOUS = ROW[ROW.indexOf(REGION) - 1]
const LAST = ROW[ROW.length - 1]

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

type Size = 'wide' | 'phone'
function sky({ reducedMotion = false, size = 'wide' as Size, region = REGION, from: shown = map } = {}) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let frame: SceneFrame | null = null
  let scene: SceneData | null = null
  const renderer: StarMapRenderer = { ...real, setData: (next) => { scene = next; real.setData(next) }, draw: (next) => { frame = next; real.draw(next) } }
  const clock = fakeClock()
  const asked: LayerTarget[] = []
  const engine: StarMapEngine = new StarMapEngine({
    renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true,
    // As the page does it.
    onRequestTarget: (next) => { asked.push(next); engine.setTarget(next) },
  })
  const width = size === 'wide' ? 1440 : 390
  if (size === 'wide') engine.setViewport(1440, 900, 1, { top: 76, bottom: 110, panels: { card: 384, inset: 64 } })
  else engine.setViewport(390, 844, 1, { top: 270, bottom: 170, sheet: 240 })
  engine.setData(shown, { layer: 'map' })
  const settle = () => { for (let i = 0; i < 40; i += 1) clock.advance(50) }
  settle()
  const enter = (nebulaId: string) => { engine.setTarget({ layer: 'nebula', nebulaId }); settle() }
  enter(region)
  const units = (nebulaId: string) => map.stars.filter((star) => star.nebulaId === nebulaId).map((star) => star.unitId)
  const place = (nebulaId = region) => units(nebulaId).map((unit) => engine.starOnScreen(unit)!).map(({ x, y }) => ({ x, y }))
  /** On empty sky, near the bottom. */
  const from = size === 'wide' ? { x: 900, y: 720 } : { x: 200, y: 640 }
  const drag = (dx: number, dy = 0, { rest = true, up = true, steps = 10 } = {}) => {
    engine.pointerDown(1, from.x, from.y)
    for (let i = 1; i <= steps; i += 1) {
      engine.pointerMove(1, from.x + (dx * i) / steps, from.y + (dy * i) / steps)
      clock.advance(16)
    }
    if (rest) clock.advance(300)
    if (up) engine.pointerUp(1, from.x + dx, from.y + dy)
  }
  /** Where each star's name stands from its star, by the star. */
  const names = () => new Map((real.stats.starNames ?? []).map((box) => [scene!.names[box.star], { dx: box.x0 - frame!.x[box.star], dy: box.y0 - frame!.y[box.star], alpha: box.alpha }]))
  /** The large names under constellations. */
  const regions = () => (real.stats.nebulaNames ?? []).filter((box) => box.alpha > 0.001).map((box) => scene!.nebulae[box.nebula].topicId)
  return { engine, clock, settle, enter, asked, place, drag, from, width, frame: () => frame!, names, regions }
}
type Sky = ReturnType<typeof sky>
const near = (now: { x: number; y: number }[], then: { x: number; y: number }[], digits = 0) =>
  now.forEach((point, i) => { expect(point.x).toBeCloseTo(then[i].x, digits); expect(point.y).toBeCloseTo(then[i].y, digits) })
/** Where each constellation is when it is gone to by the pager. */
const seat = (s: Sky, id: string) => { const other = sky({ size: s.width === 390 ? 'phone' : 'wide', region: id }); return other.place() }

it('has the constellations left to right in the pager’s own order, in every subject', () => {
  for (const subject of ['math', 'physics', 'english', 'german']) {
    const own = projectStarMap(demoKnowledgeMap(1000), { subjectId: subject, language: 'en' })
    const row = subjectRegionProgress(own, subject).filter((each) => each.total > 0).map((each) => each.region.regionId)
    const s = sky({ from: own, region: row[Math.floor(row.length / 2)] })
    const across = row.map((id) => {
      const xs = own.stars.filter((star) => star.nebulaId === id).map((star) => s.engine.starOnScreen(star.unitId)!.x)
      return (Math.min(...xs) + Math.max(...xs)) / 2
    })
    expect(row.length, subject).toBeGreaterThan(1)
    expect([...across].sort((a, b) => a - b), subject).toEqual(across)
  }
})

for (const size of ['wide', 'phone'] as const) {
  describe(`a constellation seen whole, ${size}`, () => {
    it('goes with the hand, and dragged only a little is back where it was', () => {
      const s = sky({ size })
      const before = s.place()
      s.drag(-50, 0, { up: false })
      near(s.place(), before.map(({ x, y }) => ({ x: x - 50, y })))
      s.engine.pointerUp(1, s.from.x - 50, s.from.y)
      s.settle()
      near(s.place(), before, 1)
      expect(s.asked).toEqual([])
      expect(s.engine.settled).toBe(true)
    })

    it.each([[-1, NEXT], [1, PREVIOUS]] as const)('dragged far (%i), it is the neighbour the pager names, once, exactly in its place', (way, id) => {
      const s = sky({ size })
      s.drag(way * s.width * 0.4)
      expect(s.asked).toEqual([{ layer: 'nebula', nebulaId: id }])
      s.settle()
      expect(s.asked).toHaveLength(1)
      near(s.place(id), seat(s, id), 1)
      expect(s.engine.settled).toBe(true)
    })

    it('a short throw goes on as well', () => {
      const s = sky({ size })
      s.drag(-90, 0, { rest: false, steps: 3 })
      expect(s.asked).toEqual([{ layer: 'nebula', nebulaId: NEXT }])
    })

    it('gives a little up and down, then goes back', () => {
      const s = sky({ size })
      const before = s.place()
      s.drag(0, -300, { up: false })
      const moved = before[0].y - s.place()[0].y
      expect(moved).toBeGreaterThan(5)
      expect(moved).toBeLessThan(45)
      s.engine.pointerUp(1, s.from.x, s.from.y - 300)
      s.settle()
      near(s.place(), before, 1)
    })

    it('gives less and less at the end of the row, and comes back', () => {
      const s = sky({ size, region: LAST })
      const before = s.place()
      s.drag(-s.width * 0.45, 0, { up: false })
      const moved = before[0].x - s.place()[0].x
      expect(moved).toBeGreaterThan(20)
      expect(moved).toBeLessThan(100)
      s.engine.pointerUp(1, s.from.x - s.width * 0.45, s.from.y)
      s.settle()
      expect(s.asked).toEqual([])
      near(s.place(), before, 1)
    })
  })
}

it('caught on its way back, it stops under the hand, and goes on from there', () => {
  const s = sky()
  const before = s.place()
  s.drag(-150)
  s.clock.advance(60)
  s.engine.pointerDown(2, 900, 720)
  const caught = s.place()
  expect(caught[0].x).toBeLessThan(before[0].x - 5)
  s.clock.advance(200)
  near(s.place(), caught)
  s.engine.pointerUp(2, 900, 720)
  s.settle()
  near(s.place(), before, 1)
})

it('caught on its way to the neighbour and pulled back, it is the first one again', () => {
  const s = sky()
  const before = s.place()
  s.drag(-600)
  s.clock.advance(16)
  s.engine.pointerDown(2, 300, 720)
  for (let i = 1; i <= 10; i += 1) { s.engine.pointerMove(2, 300 + 60 * i, 720); s.clock.advance(16) }
  s.clock.advance(300)
  s.engine.pointerUp(2, 900, 720)
  s.settle()
  expect(s.asked.map((each) => 'nebulaId' in each && each.nebulaId)).toEqual([NEXT, REGION])
  near(s.place(), before, 1)
})

describe.each(['wide', 'phone'] as const)('names while a constellation goes, %s', (size) => {
  /** Every frame until it rests: no large name comes in, and no star's name changes its place by its star. */
  const watch = (s: Sky, go: () => void) => {
    let last = s.names()
    const hops: string[] = []
    const named = new Set<string>()
    const look = () => {
      const now = s.names()
      for (const [star, at] of now) {
        const was = last.get(star)
        if (was && was.alpha > 0.05 && at.alpha > 0.05 && Math.hypot(at.dx - was.dx, at.dy - was.dy) > 4) hops.push(`${star} ${Math.round(at.dx - was.dx)},${Math.round(at.dy - was.dy)}`)
      }
      for (const id of s.regions()) named.add(id)
      last = now
    }
    go()
    look()
    for (let i = 0; i < 120; i += 1) { s.clock.advance(16); look() }
    return { hops, named: [...named], names: last }
  }
  const moves: [string, (s: Sky) => void][] = [
    ['turned to the next', (s) => s.drag(-s.width * 0.4)],
    ['turned to the one before', (s) => s.drag(s.width * 0.4)],
    ['returned', (s) => s.drag(-60)],
    ['swiped', (s) => { for (let i = 0; i < 4; i += 1) s.engine.swipeBy(60) }],
    ['caught and pulled back', (s) => { s.drag(-s.width * 0.4); s.clock.advance(60); s.engine.pointerDown(2, 100, s.from.y); for (let i = 1; i <= 10; i += 1) { s.engine.pointerMove(2, 100 + s.width * 0.07 * i, s.from.y); s.clock.advance(16) } s.clock.advance(300); s.engine.pointerUp(2, 100 + s.width * 0.7, s.from.y) }],
    ['gone to by the pager', (s) => s.engine.setTarget({ layer: 'nebula', nebulaId: NEXT })],
  ]
  it.each(moves)('%s: no large name, no name hops', (_, go) => {
    for (const region of [REGION, ROW[ROW.indexOf(REGION) + 1], ROW[3], ROW[8], ROW[16]]) {
      const s = sky({ size, region })
      const seen = watch(s, () => go(s))
      expect(seen.named, region).toEqual([])
      expect(seen.hops, region).toEqual([])
    }
  })
})

describe('a sideways swipe on a trackpad', () => {
  const swipe = (s: Sky, by: number, times: number) => { for (let i = 0; i < times; i += 1) { s.engine.swipeBy(by); s.clock.advance(20) } }

  it('turns one constellation for one gesture, however long', () => {
    const s = sky()
    swipe(s, 120, 6)
    s.settle()
    expect(s.asked).toEqual([{ layer: 'nebula', nebulaId: NEXT }])
    near(s.place(NEXT), seat(s, NEXT), 1)
    swipe(s, -40, 5)
    s.settle()
    expect(s.asked.slice(1)).toEqual([{ layer: 'nebula', nebulaId: REGION }])
  })

  it('follows a short one and goes back when it has stopped', () => {
    const s = sky()
    const before = s.place()
    swipe(s, 20, 3)
    expect(s.place()[0].x).toBeCloseTo(before[0].x - 60, 0)
    s.settle()
    near(s.place(), before, 1)
    expect(s.asked).toEqual([])
    expect(s.engine.settled).toBe(true)
  })
})

it('does not turn with a star’s card open, and goes back beside the card', () => {
  const s = sky()
  const unitId = map.stars.find((star) => star.nebulaId === REGION)!.unitId
  s.engine.setTarget({ layer: 'star', nebulaId: REGION, unitId })
  s.settle()
  const before = s.place()
  s.drag(-600)
  s.settle()
  for (let i = 0; i < 6; i += 1) { s.engine.swipeBy(120); s.clock.advance(20) }
  s.settle()
  expect(s.asked).toEqual([])
  near(s.place(), before, 1)
})

it('with less motion it is simply there when let go', () => {
  const s = sky({ reducedMotion: true })
  const before = s.place()
  s.drag(-80)
  s.clock.advance(16)
  near(s.place(), before, 1)
  s.drag(-600)
  s.settle()
  expect(s.asked).toEqual([{ layer: 'nebula', nebulaId: NEXT }])
  near(s.place(NEXT), seat(s, NEXT), 1)
})

describe('zoomed in past the whole constellation', () => {
  const closer = () => {
    const s = sky()
    const at = s.place()[0]
    s.engine.zoomBy(1.2, at.x, at.y)
    s.settle()
    return s
  }
  const seen = (s: Sky) => s.place().some(({ x, y }) => x >= 0 && x <= 1440 && y >= 76 && y <= 790)

  it('stays where it is dragged to', () => {
    const s = closer()
    const before = s.place()
    s.drag(-60, 30)
    s.settle()
    near(s.place(), before.map(({ x, y }) => ({ x: x - 60, y: y + 30 })))
    expect(s.asked).toEqual([])
  })

  it.each([[-900, 0], [900, 0], [0, -600], [0, 600]])('never leaves the screen altogether (%i, %i)', (dx, dy) => {
    const s = closer()
    for (let i = 0; i < 8; i += 1) { s.drag(dx, dy, { rest: false }); s.settle() }
    for (let i = 0; i < 30; i += 1) { s.engine.swipeBy(-dx); s.clock.advance(16) }
    s.settle()
    expect(s.asked).toEqual([])
    // A star or a piece of its line: the figure is wider than the screen, so its box alone says little.
    const box = s.place()
    expect(Math.min(...box.map(({ x }) => x))).toBeLessThan(1440)
    expect(Math.max(...box.map(({ x }) => x))).toBeGreaterThan(0)
    expect(Math.min(...box.map(({ y }) => y))).toBeLessThan(790)
    expect(Math.max(...box.map(({ y }) => y))).toBeGreaterThan(76)
    if (dy === 0) expect(seen(s)).toBe(true)
  })
})

it('uses the carousel’s own threshold', () => expect(LEVELS.wheelSwipe.px).toBe(120))
