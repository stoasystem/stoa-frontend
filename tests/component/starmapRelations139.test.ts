/*
 * 卡 142：星座天空里选中一颗星时不画先修虚线（先学的、学完解锁的都不画），星座内的连接由星座线表达，
 * 去向看第 1 级的树。卡 139 补留下的一条：静止、拖星、拖天空、缩放时都没有一条直线从选中的星出去
 * （拖动时也不再有亮白直线）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { orderedStars } from '@/features/starmap/model/starMap'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

/** "Place value and number systems": many unlocks, in its own constellation and in others. */
const UNIT = 'zahlen-stellenwerte-und-zahlensysteme'
const REGION = 'math-integers'

function chosen(width: number, height: number) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [], paths: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas({ drawImage: 0, filterSets: 0 }, w, h) })!
  let scene: SceneData | null = null
  let frame: SceneFrame | null = null
  const renderer: StarMapRenderer = {
    ...real,
    setData: (next) => {
      scene = next
      real.setData(next)
    },
    draw: (next) => {
      counter.paths!.length = 0
      counter.texts!.length = 0
      frame = next
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const phone = width < 768
  engine.setViewport(width, height, 1, phone ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 110 })
  engine.setData(map, { layer: 'star', nebulaId: REGION, unitId: UNIT })
  for (let i = 0; i < 40; i += 1) clock.advance(100)
  const focus = orderedStars(map).findIndex((each) => each.unitId === UNIT)
  return { engine, clock, counter, real, focus, scene: () => scene!, frame: () => frame! }
}

type Chosen = ReturnType<typeof chosen>

function related(s: Chosen): number[] {
  const out = new Set<number>()
  for (const { from, to } of s.scene().starLinks) {
    if (from === s.focus) out.add(to)
    if (to === s.focus) out.add(from)
  }
  out.delete(s.focus)
  return [...out]
}

/** Stars joined to the focus by its constellation's own lines (those are straight, and are not relations drawn). */
function figureNeighbours(s: Chosen): Set<number> {
  const out = new Set<number>()
  for (const figure of s.scene().figures ?? []) {
    for (let k = 0; k + 1 < figure.segments.length; k += 2) {
      const [a, b] = [figure.star[figure.segments[k]], figure.star[figure.segments[k + 1]]]
      if (a === s.focus && b >= 0) out.add(b)
      if (b === s.focus && a >= 0) out.add(a)
    }
  }
  return out
}

/** Straight strokes leaving the focus star toward a related star that is not one of its constellation's own lines. */
function straightRelations(s: Chosen): string[] {
  const f = s.frame()
  const fx = f.x[s.focus]
  const fy = f.y[s.focus]
  const own = figureNeighbours(s)
  const bad: string[] = []
  for (const path of s.counter.paths!) {
    if (path.kind !== 'line') continue
    const [nx, ny, ox, oy] = Math.hypot(path.x0 - fx, path.y0 - fy) < Math.hypot(path.x1 - fx, path.y1 - fy) ? [path.x0, path.y0, path.x1, path.y1] : [path.x1, path.y1, path.x0, path.y0]
    if (Math.hypot(nx - fx, ny - fy) > 40) continue
    const along = Math.atan2(oy - fy, ox - fx)
    for (const q of related(s)) {
      if (own.has(q)) continue
      const toward = Math.atan2(f.y[q] - fy, f.x[q] - fx)
      const gap = Math.abs(Math.atan2(Math.sin(along - toward), Math.cos(along - toward)))
      if (gap < 0.02 && Math.hypot(ox - nx, oy - ny) > 12) bad.push(`${s.scene().names[q]}`)
    }
  }
  return bad
}

function checkRelations(s: Chosen, state: string) {
  // No relation lines at all: no curves, no straight strokes from the chosen star, no names at the screen's edge for a drag.
  const links = s.real.stats.links
  expect(links?.lines ?? 0, state).toBe(0)
  expect(links?.dragLabels ?? 0, state).toBe(0)
  expect(straightRelations(s), state).toEqual([])
}

describe('the chosen star draws no prerequisite lines in the constellation sky (card 142)', () => {
  it('at rest, while the sky is dragged, while the star itself is dragged, and while zooming', () => {
    const s = chosen(1280, 800)
    expect(s.engine.zoomLevel).toBe(3)
    expect(related(s).length).toBeGreaterThan(6)
    checkRelations(s, 'rest')

    // Drag the sky from an empty spot.
    s.engine.pointerDown(1, 60, 700, 'mouse')
    for (let i = 1; i <= 8; i += 1) {
      s.engine.pointerMove(1, 60 + i * 20, 700 - i * 10)
      s.clock.advance(16)
    }
    checkRelations(s, 'sky drag')
    s.engine.pointerUp(1, 220, 620)
    for (let i = 0; i < 40; i += 1) s.clock.advance(100)

    // Drag the chosen star itself.
    const f = s.frame()
    const [x, y] = [f.x[s.focus], f.y[s.focus]]
    s.engine.pointerDown(2, x, y, 'mouse')
    for (let i = 1; i <= 8; i += 1) {
      s.engine.pointerMove(2, x + i * 12, y + i * 6)
      s.clock.advance(16)
    }
    expect(s.frame().drag?.star).toBe(s.focus)
    checkRelations(s, 'star drag')
    s.engine.pointerUp(2, x + 96, y + 48)
    for (let i = 0; i < 40; i += 1) s.clock.advance(100)

    // Zoom.
    s.engine.wheelBy(40, 640, 400)
    s.clock.advance(32)
    checkRelations(s, 'zoom')
    s.engine.destroy()
  })

  it('on a phone too', () => {
    const s = chosen(375, 812)
    checkRelations(s, 'phone rest')
    s.engine.destroy()
  })
})
