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
  // 卡 143：星座天空每颗星都写短名；序号不写，先后看路线和学习顺序条。除了进星座，也选中一颗星飞进去，让选中星的名字有机会垫底。
  it('每颗星都画名字，不画序号', () => {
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
        const names = s.stats().starNames ?? []
        expect(names.length).toBeGreaterThan(0)
        const ops = s.counter.ops!
        for (const name of names) {
          const wrote = ops.some((op) => op.startsWith('text:') && op.length > 7 && scene.names[name.star].startsWith(op.slice(5)))
          expect(wrote, `${scene.names[name.star]} 该写名字`).toBe(true)
          named += 1
        }
        expect(ops.filter((op) => /^text:0\d$/.test(op))).toEqual([])
        s.engine.destroy()
      }
    }
    expect(named).toBeGreaterThan(0)
  })

  // 鼠标悬停时写在星座旁的大字名、星座名与进度条。
  it('悬停的星座：名字与它的星、星名之间留出空', () => {
    let checked = 0
    for (const size of [{ width: 1280, height: 800 }, { width: W, height: H }, { width: 390, height: 844 }]) {
      for (const region of ['math-triangles-proof', 'math-solids', 'math-linear-equations']) {
        const s = sky(size)
        s.engine.focusRegion(region)
        s.settle()
        const over = starsOf(s, region)[0]
        s.engine.hoverAt(over.x, over.y)
        s.settle()
        const scene = s.scene()
        for (const box of s.stats().nebulaNames ?? []) {
          // 名字只写一份：画布上小的那份让位。
          expect((s.stats().figureNameBoxes ?? []).some((name) => scene.figures![name.figure].nebula === box.nebula)).toBe(false)
          const stars = starsOf(s, scene.nebulae[box.nebula].topicId)
          const names = (s.stats().starNames ?? []).filter((name) => scene.nebula[name.star] === box.nebula)
          const bottom = Math.max(...stars.map((star) => star.y), ...names.map((name) => name.y1))
          const top = Math.min(...stars.map((star) => star.y), ...names.map((name) => name.y0))
          expect(box.y0 >= bottom + 20 || box.y1 <= top - 20, `${size.width} ${scene.nebulae[box.nebula].topicId}`).toBe(true)
          checked += 1
        }
        s.engine.destroy()
      }
    }
    expect(checked).toBeGreaterThan(0)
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
    for (const nebulaId of ['math-calculus', 'math-linear-equations', 'math-counting-to-1000', 'math-plane-shapes']) {
      it(`${page.name} ${nebulaId}：落地即第 2 级，星名写出来（卡 143：每颗星都写），名字不互相压，下一步那颗一定写`, () => {
        const s = sky(page, page.bands, { layer: 'nebula', nebulaId })
        const frame = s.frame()
        const scene = s.scene()
        expect(frame.level).toBe(2)
        expect(s.engine.zoomLevel).toBe(2)
        expect(frame.starLabelAlpha).toBe(1)
        expect(frame.restStarNames).toBe(1)
        const names = (s.stats().starNames ?? []).filter((b) => b.alpha > 0.5)
        expect(names.length).toBeGreaterThan(0)
        for (let a = 0; a < names.length; a += 1) for (let b = a + 1; b < names.length; b += 1) expect(boxesOverlap(names[a], names[b])).toBe(false)
        expect(names.every((b) => scene.names[b.star] !== undefined)).toBe(true)
        const breathing = frame.attention?.breathe ?? -1
        if (breathing >= 0) expect(names.some((b) => b.star === breathing)).toBe(true)
        s.engine.destroy()
      })
    }
  }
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

describe('卡 143：进入任何一个星座都写星名', () => {
  // 星多的星座取景时倍率可能已到最远，级别曾被判回第 1 级，星名与序号整片不画。
  it('每个星座区在宽屏与手机上进入后都是第 2 级并画出星名', () => {
    const missing: string[] = []
    // 上下避让取真实页面的量级：宽屏上方是星座标题，下方是学习顺序栏与输入框。
    for (const size of [
      { width: W, height: H, top: 200, bottom: 180, inset: 60 },
      { width: 1280, height: 800, top: 200, bottom: 180, inset: 60 },
      { width: 1280, height: 800, top: 76, bottom: 110 },
      { width: 390, height: 844, top: 144, bottom: 180, inset: 60 },
    ]) {
      const bands = { top: size.top ?? 76, bottom: size.bottom ?? 110, ...(size.inset ? { panels: { card: 0, inset: size.inset } } : {}) }
      const probe = sky(size, bands)
      const regions = [...new Set(probe.map.stars.map((star) => star.nebulaId))].filter((id) => regionById(id) !== null && (probe.map.figures ?? []).some((f) => f.nebulaId === id))
      probe.engine.destroy()
      for (const region of regions) {
        // 直接打开星座的网址：数据与目标一起到。
        const s = sky(size, bands, { layer: 'nebula', nebulaId: region })
        s.settle()
        if (s.frame().starLabelAlpha < 0.99 || (s.stats().starNames ?? []).length === 0) missing.push(`${size.width}x${size.height}+${size.top}/${size.bottom}:${region}:${s.frame().starLabelAlpha.toFixed(2)}:${(s.stats().starNames ?? []).length}:${s.levels.join("")}`)
        s.engine.destroy()
      }
    }
    expect(missing).toEqual([])
    // 70 座 × 4 种窗口，机器忙时超过默认的 15 秒。
  }, 60_000)
})
