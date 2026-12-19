/*
 * 卡 137 上线后修复：星座近景的星名（卡 137 补：不再写序号）、星座名跟着实际星位、页面面板的避让、
 * 滚轮放大吸附到星座、选中星在第 3 级、手放大缩小按级别放手。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { boxesOverlap, REGION_NAMED, regionKeyStars } from '@/features/starmap/render/labels'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { STATE_IN_PROGRESS, type SceneData, type SceneFrame, type StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { orderedStars } from '@/features/starmap/model/starMap'
import { regionById } from '@/features/starmap/constellation/regions'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const W = 1440
const H = 900

function sky(size: { width: number; height: number } = { width: W, height: H }, bands: Parameters<StarMapEngine['setViewport']>[3] = { top: 76, bottom: 110 }, first: LayerTarget = { layer: 'map' }) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [], ops: [] }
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
      frame = next
      real.draw(next)
    },
  }
  const levels: number[] = []
  const asked: LayerTarget[] = []
  const clock = fakeClock()
  const engine = new StarMapEngine({
    renderer,
    theme: THEME,
    reducedMotion: true,
    scheduler: clock,
    now: clock.now,
    foveate: false,
    galaxy: true,
    onZoomLevelChange: (level) => levels.push(level),
    onRequestTarget: (target) => asked.push(target),
  })
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  engine.setViewport(size.width, size.height, 1, bands)
  engine.setData(map, first)
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  return { engine, clock, map, levels, asked, counter, settle, stats: () => real.stats, scene: () => scene!, frame: () => frame! }
}

type Sky = ReturnType<typeof sky>

/** 学科里星最多的真实星座区（重组表里的区，十几颗星）。 */
function biggestRegion(s: Sky): string {
  const count = new Map<string, number>()
  for (const star of s.map.stars) count.set(star.nebulaId, (count.get(star.nebulaId) ?? 0) + 1)
  return [...count].filter(([id]) => regionById(id) !== null && (s.map.figures ?? []).some((f) => f.nebulaId === id)).sort((a, b) => b[1] - a[1])[0][0]
}

/** 星下标 → 它这一帧在屏幕上的位置。 */
function starsOf(s: Sky, nebulaId: string): { x: number; y: number }[] {
  const frame = s.frame()
  const ordered = orderedStars(s.map)
  return ordered.flatMap((star, i) => (star.nebulaId === nebulaId ? [{ x: frame.x[i], y: frame.y[i] }] : []))
}

describe('星座近景的星名', () => {
  // 卡 140：星座天空平时只写序号，选中、推荐与学习中的星才写名字；垫底只剩写了名字的星会有，
  // 所以除了进星座，也选中一颗星飞进去，让选中星的名字有机会垫底。
  it('每颗星都画两位序号；只有选中、推荐、学习中的星写名字；垫了底的名字，序号画在底之后', () => {
    let backed = 0
    let named = 0
    for (const size of [
      { width: W, height: H },
      { width: 1100, height: 700 },
      { width: 900, height: 620 },
      { width: 760, height: 560 },
      { width: 640, height: 480 },
    ]) {
      for (const layer of ['nebula', 'star'] as const) {
        const s = sky(size)
        const region = biggestRegion(s)
        if (layer === 'nebula') s.engine.focusRegion(region)
        else s.engine.setTarget({ layer, nebulaId: region, unitId: s.map.stars.find((each) => each.nebulaId === region)!.unitId })
        s.settle()
        const scene = s.scene()
        const focus = s.frame().focusStar
        const recommended = new Set(scene.recommendations ?? [])
        const names = s.stats().starNames ?? []
        expect(names.length).toBeGreaterThan(0)
        const ops = s.counter.ops!
        for (const name of names) {
          const number = String(scene.starNumber![name.star]).padStart(2, '0')
          const at = ops.indexOf(`text:${number}`)
          expect(at, `${scene.names[name.star]} 没有序号`).toBeGreaterThanOrEqual(0)
          const wrote = ops.some((op) => op.startsWith('text:') && op !== `text:${number}` && op.length > 7 && scene.names[name.star].startsWith(op.slice(5)))
          const asked = name.star === focus || recommended.has(name.star) || scene.state[name.star] === STATE_IN_PROGRESS
          expect(wrote, `${scene.names[name.star]} ${asked ? '该写名字' : '只该写序号'}`).toBe(asked)
          if (wrote) named += 1
          if (!name.backed) continue
          backed += 1
          // 这个名字的第一行字之前最近的一次 fill 是它的底：序号要在它之后。
          const first = ops.findIndex((op, k) => k > at && op.startsWith('text:') && op !== `text:${number}`)
          const fills = ops.slice(0, first).lastIndexOf('fill')
          expect(at, `${scene.names[name.star]} 的序号被底盖住`).toBeGreaterThan(fills)
        }
        s.engine.destroy()
      }
    }
    expect(named).toBeGreaterThan(0)
    // 卡 139 补：压线的名字不垫底色（字下的天空色描边断开线）；垫了底的只剩压到别的星的，有没有看布局，不强求。
    expect(backed).toBeGreaterThanOrEqual(0)
  })

  it('名字不进页面盖在画布上的面板', () => {
    const s = sky()
    const region = biggestRegion(s)
    s.engine.focusRegion(region)
    s.settle()
    const before = s.stats().starNames ?? []
    // 拿一个画出来的名字所在的地方当作侧栏：它得换个地方。
    const panel = { x0: before[0].x0 - 10, y0: before[0].y0 - 10, x1: before[0].x1 + 10, y1: before[0].y1 + 10 }
    s.engine.setKeepOut([panel])
    s.settle()
    const names = [...(s.stats().starNames ?? []), ...(s.stats().figureNameBoxes ?? [])].filter((b) => !('alpha' in b) || (b as { alpha: number }).alpha > 0.5)
    for (const box of names) expect(boxesOverlap(box, panel)).toBe(false)
    s.engine.destroy()
  })
})

describe('星座名跟着实际星位', () => {
  it('放大到星座出了画面，名字仍挨着画面里它自己的星', () => {
    const s = sky()
    const region = biggestRegion(s)
    s.engine.focusRegion(region)
    s.settle()
    // 朝这座星座最左下的一颗星放大：它不动，星座的其余部分出到画面右上方。
    const corner = starsOf(s, region).reduce((a, b) => (b.x - b.y < a.x - a.y ? b : a))
    for (let i = 0; i < 12; i += 1) {
      s.engine.wheelBy(-240, corner.x, corner.y)
      s.clock.advance(60)
    }
    s.settle()
    const figures = s.scene().figures!
    const n = s.scene().nebulae.findIndex((nebula) => nebula.topicId === region)
    const box = (s.stats().figureNameBoxes ?? []).find((b) => figures[b.figure].nebula === n)
    expect(box).toBeDefined()
    const own = starsOf(s, region).filter((p) => p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H)
    expect(own.length).toBeGreaterThan(0)
    // 名字离画面里这座星座最近的一颗星不远。
    const gap = Math.min(...own.map((p) => Math.hypot(Math.max(0, box!.x0 - p.x, p.x - box!.x1), Math.max(0, box!.y0 - p.y, p.y - box!.y1))))
    expect(gap).toBeLessThan(80)
    s.engine.destroy()
  })
})

describe('滚轮与级别', () => {
  it('光标下没有星座时朝最近的星座放大，停下时画面里有那座星座的星', () => {
    const s = sky()
    // 全景上离所有星最远的一点（可用区域内）。
    const frame = s.frame()
    let far = { x: 0, y: 0, d: -1 }
    for (let x = 40; x < W - 40; x += 40) {
      for (let y = 120; y < H - 140; y += 40) {
        let d = Infinity
        for (let i = 0; i < frame.x.length; i += 1) d = Math.min(d, Math.hypot(frame.x[i] - x, frame.y[i] - y))
        if (d > far.d) far = { x, y, d }
      }
    }
    expect(far.d).toBeGreaterThan(60)
    for (let i = 0; i < 8; i += 1) {
      s.engine.wheelBy(-240, far.x, far.y)
      s.clock.advance(60)
    }
    s.settle()
    expect(s.engine.zoomLevel).toBeGreaterThanOrEqual(2)
    const after = s.frame()
    let seen = 0
    for (let i = 0; i < after.x.length; i += 1) if (after.x[i] >= 0 && after.x[i] <= W && after.y[i] >= 76 && after.y[i] <= H - 110) seen += 1
    expect(seen).toBeGreaterThan(0)
    s.engine.destroy()
  })

  it('选中一颗星飞到第 3 级', () => {
    const s = sky()
    const region = biggestRegion(s)
    const star = s.map.stars.find((each) => each.nebulaId === region)!
    s.engine.setTarget({ layer: 'star', nebulaId: region, unitId: star.unitId })
    s.settle()
    expect(s.engine.zoomLevel).toBe(3)
    expect(s.levels[s.levels.length - 1]).toBe(3)
    s.engine.destroy()
  })

  it('手缩小：选中的星退出第 3 级就放手到星座，星座退回第 1 级就放手到全景', () => {
    const s = sky()
    const region = biggestRegion(s)
    const star = s.map.stars.find((each) => each.nebulaId === region)!
    s.engine.setTarget({ layer: 'star', nebulaId: region, unitId: star.unitId })
    s.settle()
    for (let i = 0; i < 30 && s.asked.length === 0; i += 1) {
      s.engine.wheelBy(60, W / 2, H / 2)
      s.clock.advance(60)
    }
    expect(s.asked[0]).toEqual({ layer: 'nebula', nebulaId: region })
    s.engine.setTarget({ layer: 'nebula', nebulaId: region })
    s.settle()
    s.asked.length = 0
    for (let i = 0; i < 60 && s.asked.length === 0; i += 1) {
      s.engine.wheelBy(60, W / 2, H / 2)
      s.clock.advance(60)
    }
    expect(s.asked[0]).toEqual({ layer: 'map' })
    expect(s.engine.zoomLevel).toBe(1)
    s.engine.destroy()
  })
})

describe('卡 137 补：打开一个星座区的地址（第 2 级）就有星名', () => {
  // 页面在三种屏上量给画布的取景（StarMapView 的 controlBands / clusterPanels / sheetBand，在预览里读出来的值）：
  // 这时星座区的取景正好落在最远的倍率（转盘的倍率）上，以前因此判成第 1 级，星名不出来。
  const pages = [
    { name: '1280×800', width: 1280, height: 744, bands: { top: 150, bottom: 178, panels: { card: 444, inset: 68 } } },
    { name: '1024×768', width: 1024, height: 712, bands: { top: 150, bottom: 178, panels: { card: 444, inset: 68 } } },
    { name: '375×812', width: 375, height: 768, bands: { top: 144, bottom: 148, sheet: 184, panels: { card: 0, inset: 80 } } },
  ]
  for (const page of pages) {
    for (const nebulaId of ['math-functions', 'math-equations', 'math-integers']) {
      it(`${page.name} ${nebulaId}：落地即第 2 级，只写关键星（下一步那颗与在学的，每座至多两颗），名字不互相压`, () => {
        const s = sky(page, page.bands, { layer: 'nebula', nebulaId })
        const frame = s.frame()
        const scene = s.scene()
        expect(frame.level).toBe(2)
        expect(s.engine.zoomLevel).toBe(2)
        expect(frame.starLabelAlpha).toBe(1)
        expect(frame.restStarNames).toBe(0)
        const names = (s.stats().starNames ?? []).filter((b) => b.alpha > 0.5)
        for (let a = 0; a < names.length; a += 1) for (let b = a + 1; b < names.length; b += 1) expect(boxesOverlap(names[a], names[b])).toBe(false)
        const next = new Set([...(scene.regionNext ?? [])].filter((i) => i >= 0))
        const perRegion = new Map<number, number>()
        for (const name of names) {
          expect(next.has(name.star) || scene.state[name.star] === STATE_IN_PROGRESS, scene.names[name.star]).toBe(true)
          const n = scene.nebula[name.star]
          perRegion.set(n, (perRegion.get(n) ?? 0) + 1)
        }
        for (const count of perRegion.values()) expect(count).toBeLessThanOrEqual(REGION_NAMED)
        const breathing = frame.attention?.breathe ?? -1
        if (breathing >= 0) expect(names.some((b) => b.star === breathing)).toBe(true)
        s.engine.destroy()
      })
    }
  }
})

describe('卡 139 补：第 2 级其余的星悬停、聚焦才写名字；第 3 级照旧', () => {
  const page = { width: 1280, height: 744, bands: { top: 150, bottom: 178, panels: { card: 444, inset: 68 } } }
  const others = (s: Sky, nebulaId: string) => {
    const scene = s.scene()
    const n = scene.nebulae.findIndex((nebula) => nebula.topicId === nebulaId)
    const named = new Set((s.stats().starNames ?? []).filter((b) => b.alpha > 0.5).map((b) => b.star))
    const frame = s.frame()
    const out: number[] = []
    for (let i = 0; i < scene.count; i += 1) {
      if (scene.nebula[i] !== n || named.has(i)) continue
      if (frame.x[i] < 40 || frame.x[i] > page.width - 40 || frame.y[i] < 200 || frame.y[i] > page.height - 220) continue
      out.push(i)
    }
    return out
  }

  it('悬停一颗没写名字的星，它的名字出来', () => {
    const s = sky(page, page.bands, { layer: 'nebula', nebulaId: 'math-integers' })
    const quiet = others(s, 'math-integers')
    expect(quiet.length).toBeGreaterThan(0)
    const star = quiet[0]
    s.engine.hoverAt(s.frame().x[star], s.frame().y[star])
    s.settle()
    expect((s.stats().starNames ?? []).some((b) => b.star === star && b.alpha > 0.5)).toBe(true)
    s.engine.hoverAt(null)
    s.settle()
    expect((s.stats().starNames ?? []).some((b) => b.star === star && b.alpha > 0.5)).toBe(false)
    s.engine.destroy()
  })

  it('键盘聚焦一颗没写名字的星，它的名字出来', () => {
    const s = sky(page, page.bands, { layer: 'nebula', nebulaId: 'math-integers' })
    const star = others(s, 'math-integers')[0]
    s.engine.setFocusStar(star)
    s.settle()
    expect((s.stats().starNames ?? []).some((b) => b.star === star && b.alpha > 0.5)).toBe(true)
    s.engine.destroy()
  })

  it('第 3 级（选中一颗星）照旧写其余星的名字', () => {
    const s = sky(page, page.bands, { layer: 'nebula', nebulaId: 'math-integers' })
    // 第 3 级选中星以外的名字淡到 0.35（照旧），所以按 0.3 数。
    const shown = () => (s.stats().starNames ?? []).filter((b) => b.alpha > 0.3).length
    const atTwo = shown()
    const star = s.map.stars.find((each) => each.nebulaId === 'math-integers')!
    s.engine.setTarget({ layer: 'star', nebulaId: 'math-integers', unitId: star.unitId })
    s.settle()
    expect(s.engine.zoomLevel).toBe(3)
    expect(s.frame().restStarNames).toBe(1)
    expect(shown()).toBeGreaterThan(atTwo)
    s.engine.destroy()
  })
})

describe('卡 139 补：星座近景的关键星', () => {
  it('每座先取下一步那颗，再按星序取在学的，至多两颗；没有下一步也没有在学的，一颗不写', () => {
    const P = STATE_IN_PROGRESS
    // 星 0–4 在第 0 座（下一步是 3，在学的有 1、2、4，星序 4 号最前），星 5–6 在第 1 座（都没在学），星 7 在第 2 座（在学，没有下一步）。
    const key = regionKeyStars(
      {
        count: 8,
        state: [0, P, P, 3, P, 3, 3, P],
        nebula: [0, 0, 0, 0, 0, 1, 1, 2],
        regionNext: [3, -1, -1],
        starNumber: [1, 5, 3, 4, 2, 1, 2, 1],
      },
      P,
    )
    expect([...key]).toEqual([0, 0, 0, 1, 1, 0, 0, 1])
    expect(REGION_NAMED).toBe(2)
  })
})
