/** The carousel turned to a constellation far off: one picture makes way for the other, at the pace of the heading over it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapEngine, type CarouselState } from '@/features/starmap/engine/starMapEngine'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { createHandover, SWAP_ROLES } from '@/motion'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

describe('the numbers of one picture for another', () => {
  it('the old one goes before the new one comes, and what lies under both changes from the start', () => {
    const one = createHandover('heading')
    expect([one.seen, one.under, one.running]).toEqual([1, 1, false])
    one.change(1000)
    expect([one.leaving, one.seen]).toEqual([true, 1])
    let seen = 1
    let gone = 0
    for (let t = 8; one.running; t += 8) {
      const was = one.leaving
      one.step(8, 1000 + t)
      if (was && !one.leaving) {
        gone = t
        expect(seen).toBeLessThan(0.1)
        expect(one.seen).toBeLessThan(0.1)
      } else if (one.leaving) expect(one.seen).toBeLessThanOrEqual(seen)
      else expect(one.seen).toBeGreaterThanOrEqual(seen)
      seen = one.seen
      expect(t).toBeLessThan(1500)
    }
    expect(gone).toBeGreaterThan(30)
    expect(gone).toBeLessThan(100)
    expect([one.seen, one.under]).toEqual([1, 1])
  })

  it('counts from the change: a long frame it came in the middle of puts it no further', () => {
    const [long, short] = [createHandover('heading'), createHandover('heading')]
    for (const one of [long, short]) one.change(1000)
    long.step(64, 1010)
    short.step(10, 1010)
    expect(long.seen).toBe(short.seen)
    expect(long.seen).toBeGreaterThan(0.85)
  })

  it('in a run it is there at once, as far as the last had come', () => {
    const one = createHandover('heading')
    one.change(0)
    for (let t = 0; t < 160; t += 8) one.step(8, t + 8)
    const seen = one.seen
    expect(seen).toBeGreaterThan(0.4)
    one.change(SWAP_ROLES.heading.run - 80)
    expect([one.leaving, one.seen]).toEqual([false, seen])
  })
})

function sky(reducedMotion = false) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  const frames: SceneFrame[] = []
  const turns: (CarouselState | null)[] = []
  const renderer: StarMapRenderer = {
    ...real,
    draw: (next) => {
      frames.push(structuredClone({ ...next, handover: next.handover }) as SceneFrame)
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true, onCarousel: (state) => turns.push(state) })
  engine.setViewport(1440, 900, 1, { top: 76, bottom: 110 })
  const map = (subjectId: string) => projectStarMap(demoKnowledgeMap(1000), { subjectId, language: 'en' })
  engine.setData(map('math'), { layer: 'map' })
  const pass = (ms: number) => {
    for (let t = 0; t < ms; t += 10) clock.advance(10)
  }
  pass(3000)
  frames.length = 0
  const at = () => turns[turns.length - 1]!
  return { engine, frames, pass, at, map }
}
const FAR = 'english-culture'
const OTHER = 'physics-waves-sound-light'
const cx = (frame: SceneFrame) => frame.ox

describe('the carousel', () => {
  it('goes far: the old place while it goes, then the new one, nothing drawn over anything', () => {
    const { engine, frames, pass, at } = sky()
    engine.carouselTo(FAR)
    pass(1500)
    expect(at().regionId).toBe(FAR)
    const places = [...new Set(frames.map(cx))]
    expect(places).toHaveLength(2)
    expect(frames.every((frame) => frame.crossfade === 0)).toBe(true)
    const swap = frames.findIndex((frame) => cx(frame) === places[1])
    expect(frames[swap - 1].handover!.seen).toBeLessThan(0.2)
    expect(frames[swap].handover!.seen).toBeLessThan(0.1)
    // What names it is told at once: heading and picture start together.
    expect(frames[0].handover!.leavingFor).toBeGreaterThanOrEqual(0)
    expect(frames[frames.length - 1].handover).toBeUndefined()
    expect(engine.flying).toBe(false)
  })

  it('while it goes nothing in it moves: its name, its place, whatever the new title and card need, or new data', () => {
    const { engine, frames, pass, at, map } = sky()
    engine.carouselTo(at().nextId!)
    pass(1500)
    const still = frames[frames.length - 1]
    frames.length = 0
    engine.setData(map('english'), { layer: 'map' })
    engine.setCarouselTitle(140)
    engine.setCarouselRoom(260)
    engine.setData({ ...map('english') }, { layer: 'map' })
    pass(30)
    expect(frames.length).toBeGreaterThan(1)
    for (const frame of frames) {
      expect([frame.ox, frame.oy, frame.scale]).toEqual([still.ox, still.oy, still.scale])
      expect(frame.titledNebula).toBe(still.titledNebula)
      expect(frame.nextName).toEqual(still.nextName)
      // And the planet below is on its way to the right one from the start.
      expect(engine.galaxies[frame.handover!.leavingFor].subjectId).toBe('english')
    }
    pass(1500)
    // The room the title asked for is given with the change.
    const after = frames[frames.length - 1]
    engine.setCarouselTitle(140)
    pass(200)
    expect(frames[frames.length - 1].oy).toBe(after.oy)
    expect(after.oy).not.toBe(still.oy)
  })

  it('another far one at once: the same going, and only the last one comes', () => {
    const { engine, frames, pass, at } = sky()
    engine.carouselTo(FAR)
    pass(20)
    const seen = frames[frames.length - 1].handover!.seen
    engine.carouselTo(OTHER)
    pass(10)
    expect(frames[frames.length - 1].handover!.seen).toBeLessThanOrEqual(seen)
    pass(1500)
    expect(new Set(frames.map(cx)).size).toBe(2)
    expect(at().regionId).toBe(OTHER)
  })

  it('a turn to the one beside it while it is coming in: it turns, and goes on coming in', () => {
    const { engine, frames, pass, at } = sky()
    engine.carouselTo(FAR)
    pass(120)
    const seen = frames[frames.length - 1].handover!.seen
    expect(seen).toBeGreaterThan(0.2)
    engine.carouselTo(at().nextId!)
    pass(10)
    const next = frames[frames.length - 1].handover!.seen
    expect(next).toBeGreaterThanOrEqual(seen)
    expect(next - seen).toBeLessThan(0.2)
    pass(1500)
    expect(new Set(frames.map(cx)).size).toBeGreaterThan(10)
    expect(engine.flying).toBe(false)
  })

  it('a turn to one beside it is as before: no making way', () => {
    const { engine, frames, pass, at } = sky()
    engine.carouselTo(at().nextId!)
    pass(1500)
    expect(frames.every((frame) => frame.handover === undefined)).toBe(true)
  })

  it('reduced motion, asked for on the way or before: there at once', () => {
    const { engine, frames, pass } = sky()
    engine.carouselTo(FAR)
    pass(20)
    engine.setReducedMotion(true)
    pass(100)
    expect(frames[frames.length - 1].handover).toBeUndefined()
    expect(engine.flying).toBe(false)
    const calm = sky(true)
    calm.engine.carouselTo(FAR)
    calm.pass(100)
    expect(calm.frames.every((frame) => frame.handover === undefined && frame.crossfade === 0)).toBe(true)
    expect(new Set(calm.frames.map(cx)).size).toBe(1)
  })
})
