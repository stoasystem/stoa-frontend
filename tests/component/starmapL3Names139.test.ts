/*
 * 卡 139 补：第 3 级（选中一颗星）只写选中的星、和它在本座里直接相连的星（窄舞台至多最近 3 颗）；
 * 别的星只在悬停、聚焦、拖动时写。压线的名字字下有 4 px、不透明的天空色描边（挖空），读得清。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer, NARROW_LINKED_NAMES } from '@/features/starmap/render/canvas2d'
import { boxHitsCircle, boxHitsSegment } from '@/features/starmap/render/labels'
import { haloInk, LABEL_TYPE } from '@/features/starmap/render/labelType'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { orderedStars } from '@/features/starmap/model/starMap'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const REGION = 'math-integers'

function chosen(width: number, height: number) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [], strokes: [], ops: [] }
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
      counter.ops!.length = 0
      counter.texts!.length = 0
      counter.strokes!.length = 0
      frame = next
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const phone = width < 768
  engine.setViewport(width, height, 1, phone ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 110 })
  const stars = orderedStars(map)
  // The in-progress star of the region: it has prerequisites and unlocks in it.
  const star = map.stars.find((each) => each.nebulaId === REGION && each.state === 'in_progress')!
  engine.setData(map, { layer: 'star', nebulaId: REGION, unitId: star.unitId })
  for (let i = 0; i < 40; i += 1) clock.advance(100)
  const focus = stars.findIndex((each) => each.unitId === star.unitId)
  return { engine, counter, real, focus, scene: () => scene!, frame: () => frame! }
}

function linkedInRegion(scene: SceneData, focus: number): number[] {
  const out = new Set<number>()
  for (const { from, to } of scene.starLinks) {
    const other = from === focus ? to : to === focus ? from : -1
    if (other >= 0 && other !== focus && scene.nebula[other] === scene.nebula[focus]) out.add(other)
  }
  return [...out]
}

describe('level 3 names only the chosen star and its neighbours (card 139 follow-up)', () => {
  it('on a wide stage: the chosen star and every star linked to it inside the constellation, no other', () => {
    const s = chosen(1280, 800)
    expect(s.engine.zoomLevel).toBe(3)
    const linked = linkedInRegion(s.scene(), s.focus)
    expect(linked.length).toBeGreaterThan(0)
    const named = new Set((s.real.stats.starNames ?? []).map((box) => box.star))
    expect(named.has(s.focus)).toBe(true)
    for (const star of named) expect(star === s.focus || linked.includes(star), `star ${s.scene().names[star]} should not be named`).toBe(true)
    // Region has more stars than that: the others stay quiet.
    const inRegion = Array.from(s.scene().nebula).filter((n) => n === s.scene().nebula[s.focus]).length
    expect(inRegion).toBeGreaterThan(named.size)
    s.engine.destroy()
  })

  it(`on a narrow stage: at most the ${NARROW_LINKED_NAMES} nearest linked stars beside the chosen one`, () => {
    const s = chosen(375, 812)
    expect(s.engine.zoomLevel).toBe(3)
    const named = (s.real.stats.starNames ?? []).map((box) => box.star)
    expect(named).toContain(s.focus)
    expect(named.filter((star) => star !== s.focus).length).toBeLessThanOrEqual(NARROW_LINKED_NAMES)
    const linked = linkedInRegion(s.scene(), s.focus)
    for (const star of named) expect(star === s.focus || linked.includes(star)).toBe(true)
    s.engine.destroy()
  })

  it.each([[1280, 800], [1024, 768], [375, 812]] as const)('%i×%i: no other name sits on the chosen star’s ring', (w, h) => {
    const s = chosen(w, h)
    const frame = s.frame()
    const ring = { x: frame.x[s.focus], y: frame.y[s.focus], r: frame.glyphSize / 2 }
    for (const box of s.real.stats.starNames ?? []) {
      if (box.star === s.focus) continue
      expect(boxHitsCircle(box, ring), s.scene().names[box.star]).toBe(false)
    }
    s.engine.destroy()
  })

  it('a name over a line stays legible: a 4 px opaque sky halo is drawn under its letters first', () => {
    expect(LABEL_TYPE.halo).toEqual({ widthPx: 4, alpha: 1 })
    let crossing = 0
    for (const [w, h] of [[1280, 800], [1024, 768], [375, 812]]) {
      const s = chosen(w, h)
      const frame = s.frame()
      const scene = s.scene()
      const segments = scene.starLinks.map(({ from, to }) => ({ x0: frame.x[from], y0: frame.y[from], x1: frame.x[to], y1: frame.y[to] }))
      for (const box of s.real.stats.starNames ?? []) {
        if (box.backed) continue
        const strokes = s.counter.strokes!.filter((each) => each.y >= box.y0 && each.y <= box.y1 && each.x >= box.x0 - 1 && each.x <= box.x1 + 1)
        // Every unbacked name has its halo, 4 px, the sky at full opacity, before its fill.
        expect(strokes.length).toBeGreaterThan(0)
        for (const each of strokes) {
          expect(each.lineWidth).toBe(4)
          expect(each.strokeStyle).toBe(haloInk(THEME.sky))
          const ops = s.counter.ops!
          expect(ops.indexOf(`halo:${each.text}`)).toBeLessThan(ops.lastIndexOf(`text:${each.text}`))
        }
        if (segments.some((seg) => boxHitsSegment(box, seg))) crossing += 1
      }
      s.engine.destroy()
    }
    // At least one name in these skies does sit over a line.
    expect(crossing).toBeGreaterThan(0)
  })
})
