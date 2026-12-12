/*
 * 卡 139 补：选中星的关系只有一套画法：静止、拖星、拖天空、缩放时都是弯线，没有一条直线从选中的星出去；
 * 每条弯线都有名字（画面里同座的星由 L3 星名写，别的写在线头），同一座星座的去处合成一条「星座名 (几颗)」，
 * 出本座或出画面的至多 6 条。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { RELATION } from '@/features/starmap/render/links'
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
  const relations = s.real.stats.links?.relations ?? []
  expect(relations.length, state).toBeGreaterThan(0)
  // Curves that leave the constellation or the screen: at most `most` (short ones to named stars beside it do not fan out).
  const own0 = s.scene().nebula[s.focus]
  expect(relations.filter((c) => c.box !== null || s.scene().nebula[c.stars[0]] !== own0).length, state).toBeLessThanOrEqual(RELATION.most)
  expect(straightRelations(s), state).toEqual([])
  const own = s.scene().nebula[s.focus]
  const names = new Set((s.real.stats.starNames ?? []).map((box) => box.star))
  for (const curve of relations) {
    const nebulae = new Set(curve.stars.map((q) => s.scene().nebula[q]))
    // One curve, one constellation; several stars there are one curve with a count.
    expect(nebulae.size, `${state} ${curve.key}`).toBe(1)
    if (curve.stars.length > 1) expect(curve.text, `${state} ${curve.key}`).toContain(`(${curve.stars.length})`)
    // Every curve ends at a name: its own label, or (a star of this constellation on screen) the star's name.
    const labelled = curve.box !== null && Boolean(curve.text)
    const sameOnScreen = curve.stars.length === 1 && s.scene().nebula[curve.stars[0]] === own && curve.box === null
    if (sameOnScreen) expect(names.has(curve.stars[0]), `${state}: ${s.scene().names[curve.stars[0]]} named`).toBe(true)
    else expect(labelled, `${state} ${curve.key} labelled`).toBe(true)
  }
  // Labels never overlap one another.
  const boxes = relations.flatMap((curve) => (curve.box ? [curve.box] : []))
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, state).toBe(false)
  }
}

describe('the chosen star’s relations are curves in every state (card 139 follow-up)', () => {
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

  it('groups a constellation’s several stars into one curve and one name', () => {
    const s = chosen(1280, 800)
    const grouped = (s.real.stats.links?.relations ?? []).filter((curve) => curve.stars.length > 1)
    expect(grouped.length).toBeGreaterThan(0)
    s.engine.destroy()
  })

  it('on a phone too', () => {
    const s = chosen(375, 812)
    checkRelations(s, 'phone rest')
    s.engine.destroy()
  })
})
