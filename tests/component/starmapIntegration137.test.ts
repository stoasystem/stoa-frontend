/*
 * 卡 137 集成收尾：零进度学科全景对准推荐星座、第 3 级星名下的状态行、常驻动效限额。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { liveKinds, LIVE_KINDS } from '@/features/starmap/render/constellation137'
import type { CanvasText, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { orderedStars, type StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ATTN_MAX_LIVE } from '@/lib/attention'
import { keepInside } from '@/features/solarSystem/layout'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const TEXT: CanvasText = {
  startHere: 'Start here',
  collected: 'Collected',
  locked: 'Locked',
}

function sky({ width = 1440, height = 900, reducedMotion = true, map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' }) }: { width?: number; height?: number; reducedMotion?: boolean; map?: StarMap } = {}) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let frame: SceneFrame | null = null
  const renderer: StarMapRenderer = {
    ...real,
    draw: (next) => {
      frame = next
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const phone = width < 768
  engine.setViewport(width, height, 1, phone ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 110 })
  engine.setCanvasText(TEXT)
  engine.setData(map, { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  return { engine, clock, real, counter, map, settle, frame: () => frame! }
}

/** 一个星座区的星都在可用区域里。 */
function regionOnScreen(s: ReturnType<typeof sky>, regionId: string, width: number, top: number, bottom: number) {
  const stars = s.map.stars.filter((star) => star.nebulaId === regionId)
  return stars.every((star) => {
    const at = s.engine.starOnScreen(star.unitId)
    return at !== null && at.x >= 0 && at.x <= width && at.y >= top && at.y <= bottom
  })
}

describe('零进度学科：全景对准推荐星座', () => {
  it('手机两列竖排时，屏外的星座移进画面，仍是第 1 级', () => {
    const s = sky({ width: 390, height: 844 })
    const regions = [...new Set(orderedStars(s.map).filter((star) => star.nebulaId.startsWith('math-')).map((star) => star.nebulaId))]
    const far = regions[regions.length - 1]
    expect(regionOnScreen(s, far, 390, 0, 844)).toBe(false)
    s.engine.aimRegion(far)
    s.settle()
    expect(s.engine.zoomLevel).toBe(1)
    expect(regionOnScreen(s, far, 390, 112, 844 - 68)).toBe(true)
    s.engine.destroy()
  })

  // 卡 138 A：第 1 级是转盘，对准就是转过去；已停在正中的那座不动。
  it('星座已整个在画面里时不动', () => {
    const s = sky()
    const regionId = s.engine.carouselRegion!
    const before = s.frame().x.slice()
    s.engine.aimRegion(regionId)
    s.settle()
    expect(Array.from(s.frame().x)).toEqual(Array.from(before))
    s.engine.destroy()
  })

  it('地图还没到时记下，到了再对准', () => {
    const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
    const renderer = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
    const regions = [...new Set(orderedStars(map).filter((star) => star.nebulaId.startsWith('math-')).map((star) => star.nebulaId))]
    const far = regions[regions.length - 1]
    engine.aimRegion(far)
    engine.setViewport(390, 844, 1, { top: 112, bottom: 68, sheet: sheetBand(0) })
    engine.setData(map, { layer: 'map' })
    for (let i = 0; i < 30; i += 1) clock.advance(100)
    const stars = map.stars.filter((star) => star.nebulaId === far)
    expect(stars.every((star) => {
      const at = engine.starOnScreen(star.unitId)
      return at !== null && at.y >= 112 && at.y <= 844 - 68
    })).toBe(true)
    engine.destroy()
  })
})

// 卡 139 补：状态由星形说（星卡与可访问名里也有），画布上的星名只写一行，不再写状态行。
describe('第 3 级：星名只一行', () => {
  it('选中一颗星飞到第 3 级后，名字下不写状态，每个名字一行', () => {
    const s = sky()
    // 卡 139 补：第 3 级只写选中的星与它相连的星，所以选一颗在学的星（它有相连的）。
    const star = s.map.stars.find((each) => each.nebulaId === 'math-integers' && each.state === 'in_progress')!
    s.engine.setTarget({ layer: 'star', nebulaId: 'math-integers', unitId: star.unitId })
    s.settle()
    expect(s.engine.zoomLevel).toBe(3)
    s.counter.texts!.length = 0
    s.engine.setCanvasText({ ...TEXT })
    s.clock.advance(100)
    const boxes = s.real.stats.starNames ?? []
    expect(boxes.length).toBeGreaterThan(0)
    const statusWords = ['Lit', 'In progress', 'Ready to learn', 'Recommended next', 'Not unlocked yet']
    const texts = s.counter.texts ?? []
    expect(texts.some((each) => statusWords.includes(each.text))).toBe(false)
    for (const box of boxes) {
      // 一行：盒子高就是一行的行高，盒里的字都在同一条基线上。
      expect(box.y1 - box.y0).toBeLessThanOrEqual(21)
      const inside = texts.filter((each) => each.x >= box.x0 - 1 && each.x <= box.x1 + 1 && each.y >= box.y0 && each.y <= box.y1)
      expect(new Set(inside.map((each) => Math.round(each.y))).size).toBeLessThanOrEqual(1)
    }
    s.engine.destroy()
  })
})

describe('常驻动效限额', () => {
  it('按优先级最多留 ATTN_MAX_LIVE 类：学习中、推荐与起点在先', () => {
    expect(ATTN_MAX_LIVE).toBe(2)
    expect(liveKinds({ breathe: true, guide: true, mark: true })).toEqual(['breathe', 'guide'])
    expect(liveKinds({ breathe: false, guide: true, mark: true })).toEqual(['guide', 'mark'])
    expect(liveKinds({ breathe: true, guide: false, mark: false })).toEqual(['breathe'])
    for (const mask of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const present = Object.fromEntries(LIVE_KINDS.map((kind, k) => [kind, Boolean(mask & (1 << k))])) as Record<(typeof LIVE_KINDS)[number], boolean>
      expect(liveKinds(present).length).toBeLessThanOrEqual(ATTN_MAX_LIVE)
    }
  })

  it('画布上三类都在时，圈住的星座不再脉动', () => {
    const s = sky({ reducedMotion: false })
    // 卡 137 补：呼吸的只有对准的星座里该去的那一颗：对准推荐星所在的星座（第 2 级），呼吸与推荐都在屏内。
    const recommended = s.map.stars.find((star) => star.recommendation && star.nebulaId.startsWith('math-'))!
    s.engine.focusRegion(recommended.nebulaId)
    s.settle()
    const cluster = s.map.stars.find((star) => star.nebulaId.startsWith('math-'))!.nebulaId
    s.engine.setMarkedCluster(cluster)
    const alphas: number[] = []
    const live: string[][] = []
    for (let i = 0; i < 30; i += 1) {
      s.clock.advance(170)
      alphas.push(s.frame().markAlpha ?? 1)
      live.push([...(s.frame().attention?.live ?? [])])
    }
    for (const kinds of live) expect(kinds.length).toBeLessThanOrEqual(ATTN_MAX_LIVE)
    if (live.some((kinds) => kinds.includes('breathe') && kinds.includes('guide'))) expect(new Set(alphas)).toEqual(new Set([1]))
    expect(live.some((kinds) => kinds.length === ATTN_MAX_LIVE)).toBe(true)
    s.engine.destroy()
  })
})

describe('首页行星名不出屏', () => {
  it('靠边的名字横移回 [edge, room - edge]，太宽时居中，放得下时不动', () => {
    expect(keepInside(117, 250, 820, 12)).toBeCloseTo(12 - (117 - 125))
    expect(keepInside(780, 120, 820, 12)).toBeCloseTo(820 - 12 - 840)
    expect(keepInside(400, 200, 820, 12)).toBe(0)
    expect(keepInside(100, 900, 820, 12)).toBe(410 - 100)
  })
})
