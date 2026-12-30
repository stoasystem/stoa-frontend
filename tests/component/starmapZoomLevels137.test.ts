/*
 * 卡 137 Z 包：同一张画布上的三级缩放、星座区对准、第 1 级横滑换学科、起点与序号。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine, type CarouselState } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { wrapWholeWords, wrapWords } from '@/features/starmap/render/labels'
import { REGION_UNTOUCHED, type SceneData, type SceneFrame, type StarMapRenderer } from '@/features/starmap/render/types'
import { regionById, regionProgress } from '@/features/starmap/constellation/regions'
import { orderedStars } from '@/features/starmap/model/starMap'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { LEVELS, ZOOM, zoomLevelFor } from '@/features/starmap/view/semanticZoom'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

function sky({ reducedMotion = true } = {}) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let scene: SceneData | null = null
  let frame: SceneFrame | null = null
  const renderer: StarMapRenderer = {
    ...real,
    setData: (next) => {
      scene = next
      real.setData(next)
    },
    draw: (next) => {
      frame = next
      real.draw(next)
    },
  }
  const levels: number[] = []
  const regions: (string | null)[] = []
  const turns: (CarouselState | null)[] = []
  const clock = fakeClock()
  const engine = new StarMapEngine({
    renderer,
    theme: THEME,
    reducedMotion,
    scheduler: clock,
    now: clock.now,
    foveate: false,
    galaxy: true,
    onZoomLevelChange: (level) => levels.push(level),
    onRegionFocus: (id) => regions.push(id),
    onCarousel: (state) => turns.push(state),
  })
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  engine.setViewport(1440, 900, 1, { top: 76, bottom: 110 })
  engine.setData(map, { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  return { engine, clock, map, levels, regions, turns, settle, scene: () => scene!, frame: () => frame! }
}

describe('级别判定', () => {
  it('进入第 2、3 级按门槛，回退要再低 10%', () => {
    expect(zoomLevelFor(0.5, 1)).toBe(1)
    expect(zoomLevelFor(LEVELS.enter[2], 1)).toBe(2)
    expect(zoomLevelFor(LEVELS.enter[2] * 0.95, 2)).toBe(2)
    expect(zoomLevelFor(LEVELS.enter[2] * 0.89, 2)).toBe(1)
    expect(zoomLevelFor(LEVELS.enter[3], 2)).toBe(3)
    expect(zoomLevelFor(LEVELS.enter[3] * 0.95, 3)).toBe(3)
    expect(zoomLevelFor(LEVELS.enter[3] * 0.89, 3)).toBe(2)
  })

  it('滚轮一格 ×1.15，120 ms 滑到', () => {
    expect(2 ** (ZOOM.wheelPerPx * 100)).toBeCloseTo(1.15, 6)
    expect(ZOOM.glideMs).toBe(120)
  })
})

describe('引擎的三级', () => {
  // #787：引导走完，手机上转盘转向推荐的星座，公告同时出来、正中的框小一截。页面到第 2 级就收起公告、框变回去，两级会来回闪。
  it.each([
    ['从旁边转来', 1],
    ['从远处交叉淡入', 7],
  ])('手机上转盘%s，途中正中的框变小、变回：一直是第 1 级，最后对在框里', (_, away) => {
    const s = sky({ reducedMotion: false })
    s.engine.setViewport(390, 800, 1, { top: 80, bottom: 96, sheet: 200 })
    s.engine.setCarouselTitle(76)
    s.engine.setCarouselRoom(174)
    s.settle()
    const state = () => s.turns[s.turns.length - 1]!
    const TO = 'math-counting-to-1000'
    s.engine.carouselTo(TO)
    s.settle()
    const whole = s.frame().scale
    for (let i = 0; i < away; i += 1) {
      s.engine.carouselTo(state().nextId!)
      s.settle()
    }
    const from = state().regionId
    for (const when of [0, 100, 250]) {
      s.levels.length = 0
      s.engine.carouselTo(TO)
      s.clock.advance(when)
      s.engine.setCarouselBubble({ y0: 427, y1: 614 })
      s.settle()
      expect(s.levels, `${when} ms`).toEqual([])
      expect(s.frame().scale, `${when} ms`).toBeLessThan(whole * 0.95)
      s.engine.carouselTo(from)
      s.clock.advance(when)
      s.engine.setCarouselBubble(null)
      s.settle()
      expect(s.levels, `${when} ms, back`).toEqual([])
    }
    s.engine.destroy()
  })

  it('全景是第 1 级；对准星座区到第 2 级并报出区；回全景报 null 与 1', () => {
    const s = sky()
    expect(s.engine.zoomLevel).toBe(1)
    s.engine.focusRegion('math-plane-shapes')
    s.settle()
    expect(s.engine.zoomLevel).toBe(2)
    expect(s.engine.zoom.percent).toBeCloseTo(1, 1)
    expect(s.levels[s.levels.length - 1]).toBe(2)
    expect(s.regions[s.regions.length - 1]).toBe('math-plane-shapes')
    expect(s.frame().level).toBe(2)
    s.engine.toOverview()
    s.settle()
    expect(s.engine.zoomLevel).toBe(1)
    expect(s.levels[s.levels.length - 1]).toBe(1)
    expect(s.regions[s.regions.length - 1]).toBe(null)
    s.engine.destroy()
  })

  // 两颗、三颗、六颗：短路线很扁，光标在画面正中时离它的星有一段距离，也要一路放大到头。
  it.each(['math-solids', 'math-plane-shapes', 'math-linear-equations'])('%s 最多放大到星座区铺满的 4 倍，之后是第 3 级', (regionId) => {
    const s = sky()
    s.engine.focusRegion(regionId)
    s.settle()
    for (let i = 0; i < 40; i += 1) {
      s.engine.wheelBy(-100, 720, 450)
      s.clock.advance(60)
    }
    s.settle()
    expect(s.engine.zoomLevel).toBe(3)
    expect(s.engine.zoom.percent).toBeLessThanOrEqual(LEVELS.max + 1e-6)
    expect(s.engine.zoom.percent).toBeGreaterThan(LEVELS.max * 0.95)
    s.engine.destroy()
  })

  it('卡 138 A：第 1 级横滑超过门槛转一座，一次手势只转一座，方向随手指；仍在第 1 级', () => {
    const s = sky()
    const start = s.engine.carouselRegion!
    const first = s.turns[s.turns.length - 1]!
    expect(first.regionId).toBe(start)
    s.engine.swipeBy(LEVELS.wheelSwipe.px + 1)
    s.engine.swipeBy(50)
    s.settle()
    expect(s.engine.carouselRegion).toBe(first.nextId)
    s.clock.advance(LEVELS.wheelSwipe.quietMs + 10)
    s.engine.swipeBy(-(LEVELS.wheelSwipe.px + 1))
    s.settle()
    expect(s.engine.carouselRegion).toBe(start)
    expect(s.engine.zoom.level).toBe(1)
    s.engine.destroy()
  })

  it('第 2 级横滑是平移，转盘不转', () => {
    const s = sky()
    s.engine.focusRegion('math-plane-shapes')
    s.settle()
    s.engine.swipeBy(LEVELS.wheelSwipe.px * 3)
    s.settle()
    expect(s.engine.zoomLevel).toBe(2)
    s.engine.destroy()
  })
})

describe('画布上的星座区数据', () => {
  it('状态与起点照 regionProgress；序号与星卡的第 n 颗同序', () => {
    const s = sky()
    const scene = s.scene()
    const ordered = orderedStars(s.map)
    let untouched = 0
    scene.nebulae.forEach((nebula, n) => {
      if (!scene.regionState) throw new Error('no region state')
      if (!regionById(nebula.topicId)) return
      const progress = regionProgress(s.map, nebula.topicId)
      if (progress.state !== 'untouched') return
      untouched += 1
      expect(scene.regionState[n]).toBe(REGION_UNTOUCHED)
      expect(ordered[scene.regionStart![n]]?.unitId).toBe(progress.nextUnitId)
    })
    expect(untouched).toBeGreaterThan(0)
    // 卡 137 I：与学习顺序条、星卡同一个次序（regionMembers：重组表星序），不是 unit.order。
    const inGeometry = regionMembers(s.map, 'math-plane-shapes')
    expect(inGeometry.map((star) => star.unitId)).not.toEqual(orderedStars(s.map).filter((star) => star.nebulaId === 'math-plane-shapes').map((star) => star.unitId))
    inGeometry.forEach((star, k) => expect(scene.starNumber![ordered.findIndex((each) => each.unitId === star.unitId)]).toBe(k + 1))
    s.engine.destroy()
  })
})

describe('区名折行', () => {
  const measure = (text: string) => 8 * text.length
  // 卡 138 B：原来长词断开加连字符（生产上出现「Comprehe-nsion」），改成只在词间折行。
  it('只在词间折行，不拆单词，不加连字符', () => {
    const { lines, fits } = wrapWords('Reading Comprehension and Oscillations', measure, 120)
    expect(fits).toBe(true)
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(120)
    expect(lines.some((line) => line.includes('-'))).toBe(false)
    expect(lines.flatMap((line) => line.split(' '))).toEqual(['Reading', 'Comprehension', 'and', 'Oscillations'])
  })

  it('整词放不下时先缩一级字号', () => {
    const at = (px: number) => (text: string) => (px / 2) * text.length
    // 15 px 下 Comprehension 宽 97.5，放不进 90；13 px 下 84.5，放得下。
    const { lines, px } = wrapWholeWords('Reading Comprehension', at, [15, 13], 90, 3)
    expect(px).toBe(13)
    expect(lines).toEqual(['Reading', 'Comprehension'])
  })

  it('缩了字号仍放不下才截断加省略号，不拆成两行', () => {
    const at = (px: number) => (text: string) => (px / 2) * text.length
    const { lines, px } = wrapWholeWords('Gleichungssysteme', at, [15, 13], 60, 3)
    expect(px).toBe(13)
    expect(lines).toHaveLength(1)
    expect(lines[0].endsWith('…')).toBe(true)
    expect(lines[0]).not.toContain('-')
  })

  it('超过行数时最后一行截断加省略号', () => {
    const { lines, fits } = wrapWords('one two three four five six seven', measure, 48, 2)
    expect(fits).toBe(false)
    expect(lines).toHaveLength(2)
    expect(lines[1].endsWith('…')).toBe(true)
  })
})
