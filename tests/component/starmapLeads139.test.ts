/*
 * 卡 139 补：选中星通往画面外别的星座的线（去向线）：每个去处一条弯线，名字在它出屏的屏幕边上，
 * 彼此不压、离屏幕边至少 16；弯线让开已有的名字；虚线流动只在会动时，减少动态时不要帧。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { boxesOverlap, type Box } from '@/features/starmap/render/labels'
import { LEAD, layoutLeads, quadAt, type LeadInput } from '@/features/starmap/render/links'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const AREA: Box = { x0: 0, y0: 100, x1: 1280, y1: 700 }
const from = { x: 600, y: 400 }
const lead = (key: number, angle: number, half = 90): LeadInput => ({ key, x: from.x, y: from.y, ux: Math.cos(angle), uy: Math.sin(angle), half })

describe('the leads out of a constellation (card 139 follow-up)', () => {
  it('names each destination at the screen edge where its curve leaves, 16 px in, none over another', () => {
    // Three nearly the same way, two others.
    const leads = [lead(1, 0.3), lead(2, 0.33), lead(3, 0.36), lead(4, 2.6), lead(5, -1.4)]
    const laid = layoutLeads(leads, AREA, { segments: [], boxes: [] }, [])
    expect(laid).toHaveLength(5)
    for (const { box } of laid) {
      expect(box.x0).toBeGreaterThanOrEqual(AREA.x0 + LEAD.margin - 0.5)
      expect(box.x1).toBeLessThanOrEqual(AREA.x1 - LEAD.margin + 0.5)
      expect(box.y0).toBeGreaterThanOrEqual(AREA.y0 + LEAD.margin - 0.5)
      expect(box.y1).toBeLessThanOrEqual(AREA.y1 - LEAD.margin + 0.5)
      // At an edge: against a side, or against the top or bottom.
      const atEdge = Math.min(box.x0 - AREA.x0, AREA.x1 - box.x1, box.y0 - AREA.y0, AREA.y1 - box.y1)
      expect(atEdge).toBeLessThanOrEqual(LEAD.margin + 0.5)
    }
    for (let a = 0; a < laid.length; a += 1) for (let b = a + 1; b < laid.length; b += 1) expect(boxesOverlap(laid[a].box, laid[b].box)).toBe(false)
    // Each curve runs from the star to its own name.
    for (const { curve, box } of laid) {
      expect([curve.x0, curve.y0]).toEqual([from.x, from.y])
      const end = { x: curve.x1, y: curve.y1 }
      const gap = Math.hypot(Math.max(0, box.x0 - end.x, end.x - box.x1), Math.max(0, box.y0 - end.y, end.y - box.y1))
      expect(gap).toBeLessThanOrEqual(LEAD.endGap + 0.5)
    }
  })

  it('bows its curve round a name already placed on the way', () => {
    // A star name sitting right on the straight way to the right edge.
    const name: Box = { x0: 760, y0: 385, x1: 900, y1: 415 }
    const [laid] = layoutLeads([lead(1, 0)], AREA, { segments: [], boxes: [name] }, [])
    expect(laid).toBeDefined()
    for (let i = 1; i < 20; i += 1) {
      const p = quadAt(laid.curve, i / 20)
      expect(p.x > name.x0 && p.x < name.x1 && p.y > name.y0 && p.y < name.y1, `t=${i / 20}`).toBe(false)
    }
    // The control point is off the straight line: it bows.
    expect(Math.abs(laid.curve.cy - from.y)).toBeGreaterThan(10)
  })

  it('stops short of a page panel in the way (the star card): the names line up 16 px before its face', () => {
    const card: Box = { x0: 840, y0: 120, x1: 1240, y1: 690 }
    const laid = layoutLeads([lead(1, 0.1), lead(2, -0.2), lead(3, 0.3)], AREA, { segments: [], boxes: [card] }, [], [card])
    expect(laid).toHaveLength(3)
    for (const { box } of laid) {
      expect(boxesOverlap(box, card)).toBe(false)
      expect(card.x0 - box.x1).toBeCloseTo(LEAD.margin, 0)
    }
  })

  it('bends every curve the same way when nothing is in the way', () => {
    const laid = layoutLeads([lead(1, 0.2), lead(2, 1.2), lead(3, -2.4)], AREA, { segments: [], boxes: [] }, [])
    for (const { curve } of laid) {
      // Left of the way it goes: the cross product of chord and (control - start) is negative in screen coordinates.
      const cross = (curve.x1 - curve.x0) * (curve.cy - curve.y0) - (curve.y1 - curve.y0) * (curve.cx - curve.x0)
      expect(cross).toBeGreaterThan(0)
    }
  })
})

describe('the leads in the sky', () => {
  function sky(reducedMotion: boolean) {
    const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [], ops: [] }
    const renderer = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas({ drawImage: 0, filterSets: 0 }, w, h) })!
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
    engine.setViewport(1280, 744, 1, { top: 150, bottom: 178, panels: { card: 444, inset: 68 } })
    const star = map.stars.find((each) => each.nebulaId === 'math-integers' && each.state === 'in_progress')!
    engine.setData(map, { layer: 'star', nebulaId: 'math-integers', unitId: star.unitId })
    for (let i = 0; i < 40; i += 1) clock.advance(100)
    return { engine, renderer, clock }
  }

  // 卡 141：星座天空不画通往别处星座的线、不写别处星座的名字（去向看第 1 级的树）；本座里的弯线照样流动。
  it('draws no curve or name out to another constellation; its own curves flow, and with reduced motion they hold still and ask for no frames', () => {
    const moving = sky(false)
    const links = moving.renderer.stats.links!
    expect(links.labels).toBe(0)
    expect(links.flows).toBeGreaterThan(0)
    expect(moving.clock.pending).toBeGreaterThan(0)
    moving.engine.destroy()
    const still = sky(true)
    expect(still.renderer.stats.links!.labels).toBe(0)
    expect(still.renderer.stats.links!.flows ?? 0).toBe(0)
    expect(still.clock.pending).toBe(0)
    still.engine.destroy()
  })
})
