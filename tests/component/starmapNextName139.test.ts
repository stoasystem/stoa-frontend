/*
 * 卡 139 补：第 1 级（转盘正中那座）与第 2 级（对准的星座）里，该去的那颗星（restingNext）名字写成「下一步：名字」，
 * 只写这一次（不再另写平常的名字）；点这行字和点星一样，打开那颗星的星卡。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { CanvasText } from '@/features/starmap/render/types'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { orderedStars, starLabel } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const TEXT: CanvasText = {
  startHere: 'Start here',
  collected: 'Collected',
  locked: 'Locked',
  lit: 'Lit',
  inProgress: 'In progress',
  ready: 'Ready to learn',
  recommended: 'Recommended next',
  waiting: 'Not unlocked yet',
  next: 'Next:',
}

function sky(width = 1280, height = 800) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  const clock = fakeClock()
  const requested: LayerTarget[] = []
  const engine = new StarMapEngine({ renderer: real, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true, onRequestTarget: (target) => requested.push(target) })
  engine.setViewport(width, height, 1, { top: 76, bottom: 110 })
  engine.setCanvasText(TEXT)
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  engine.setData(map, { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  /** Draw one fresh frame, its texts only. */
  const redraw = () => {
    counter.texts!.length = 0
    engine.setCanvasText({ ...TEXT })
    clock.advance(100)
  }
  // The engine's star indices are in learning order.
  const stars = orderedStars(map)
  return { engine, real, counter, map, stars, settle, redraw, requested }
}

function nextBoxes(s: ReturnType<typeof sky>) {
  return (s.real.stats.starNames ?? []).filter((box) => box.next)
}

function expectNextLabel(s: ReturnType<typeof sky>) {
  s.redraw()
  const boxes = nextBoxes(s)
  expect(boxes).toHaveLength(1)
  const [box] = boxes
  const name = starLabel(s.stars[box.star])
  const texts = s.counter.texts!
  // The prefix (muted) and the short name (bright), inside the label's box.
  const inBox = (t: { x: number; y: number }) => t.x >= box.x0 - 1 && t.x <= box.x1 + 1 && t.y >= box.y0 - 1 && t.y <= box.y1 + 1
  expect(texts.some((t) => t.text === 'Next:' && inBox(t))).toBe(true)
  expect(texts.some((t) => t.text.trim().length > 0 && name.startsWith(t.text.trim().replace(/…$/, '')) && inBox(t))).toBe(true)
  // Never named a second time elsewhere.
  expect((s.real.stats.starNames ?? []).filter((each) => each.star === box.star)).toHaveLength(1)
  return box
}

describe('Next: <name> beside the breathing star (card 139 follow-up)', () => {
  it('at level 1 names the next star of the constellation in the middle of the carousel', () => {
    const s = sky()
    expect(s.engine.zoomLevel).toBe(1)
    const box = expectNextLabel(s)
    expect(s.stars[box.star].nebulaId).toBe(s.engine.carouselRegion)
    s.engine.destroy()
  })

  it('at level 2 names the next star of the focused constellation', () => {
    const s = sky()
    s.engine.focusRegion('math-integers')
    s.settle()
    expect(s.engine.zoomLevel).toBe(2)
    const box = expectNextLabel(s)
    expect(s.stars[box.star].nebulaId).toBe('math-integers')
    s.engine.destroy()
  })

  it('a tap on the label opens that star, as a tap on the star does', () => {
    const s = sky()
    s.redraw()
    const [box] = nextBoxes(s)
    const star = s.stars[box.star]
    // The label's own middle, away from the star.
    const x = (box.x0 + box.x1) / 2
    const y = (box.y0 + box.y1) / 2
    expect(s.engine.cursorAt(x, y)).toBe('pointer')
    s.engine.pointerDown(1, x, y)
    s.engine.pointerUp(1, x, y)
    expect(s.requested[s.requested.length - 1]).toEqual({ layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
    s.engine.destroy()
  })

  it('without a word for it, no prefix is drawn', () => {
    const s = sky()
    s.engine.setCanvasText({ ...TEXT, next: undefined })
    s.settle()
    expect(nextBoxes(s)).toHaveLength(0)
    s.engine.destroy()
  })
})
