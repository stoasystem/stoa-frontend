/*
 * 卡 136 修复轮（Fable P0-2、P1-2、P1-7）：
 *   - 横屏时天区整体重排成更宽的网格，天区内部图形只等比缩放；
 *   - 天区名锚在天区包围盒正下方固定间距，左右留安全边，下有「星座名 · x / y」与金色进度细条；
 *   - 星座天空里的先修线是细虚线，不垫发光底；
 *   - 手机进入天区时，学习中的星留在安全边以内。
 * 卡 137：天区换成星座区（数学 16 个，一区一个星座），断言里的天区 id 随之换成新的；
 * 「横屏四个天区一行」改为按分区成行，「放不下的天区取最大的星座」改为整个星座取景（一区只剩一个星座）。
 * 卡 139：取景边距从 FIGURED_NEBULA.sidePx 挪到 CLUSTER_FRAME（星座近景扣面板后的取景区），手机左右边换成 CLUSTER_FRAME.phone.padX。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { starLabel } from '@/features/starmap/model/starMap'
import { CLUSTER_FRAME } from '@/features/starmap/view/semanticZoom'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { figureBox } from '@/features/starmap/render/constellations'
import { placeEdgeBox } from '@/features/starmap/render/links'
import { STATE_IN_PROGRESS, type SceneData, type SceneFrame, type StarMapRenderer } from '@/features/starmap/render/types'
import { landscapeConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { REGIONS_137, SECTORS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import type { KnowledgeMapResponse } from '@/types/practice'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const MATH = REGIONS_137.filter((r) => r.subjectId === 'math').map((r) => r.regionId)
const GEOMETRY = 'math-plane-geometry'

type Fill = { x: number; y: number; w: number; h: number; style: string }

function recordingContext(fills: Fill[], texts: string[] = []) {
  const store: Record<string | symbol, unknown> = { globalAlpha: 1, font: '' }
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => ({ addColorStop() {} })
      if (prop === 'measureText') return (text: string) => ({ width: 8 * String(text).length })
      if (prop === 'fillText' || prop === 'strokeText') return (text: string) => texts.push(String(text))
      if (prop === 'fillRect') return (x: number, y: number, w: number, h: number) => fills.push({ x, y, w, h, style: String(target.fillStyle) })
      return () => undefined
    },
    set(target, prop, value) {
      target[prop] = value
      return true
    },
    has(target, prop) {
      return prop in target
    },
  }) as unknown as CanvasRenderingContext2D
}

function view(width: number, height: number, data: KnowledgeMapResponse, target: Parameters<StarMapEngine['setData']>[1] = { layer: 'map' }) {
  const fills: Fill[] = []
  const texts: string[] = []
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const main = { width: 1, height: 1, getContext: () => recordingContext(fills, texts) } as unknown as HTMLCanvasElement
  const real = createCanvas2DRenderer(main, { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let frame: SceneFrame | null = null
  let scene: SceneData | null = null
  const renderer: StarMapRenderer = {
    ...real,
    draw: (next) => {
      frame = next
      real.draw(next)
    },
    setData: (next) => {
      scene = next
      real.setData(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(width, height, 1, width < 768 ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 110 })
  engine.setData(projectStarMap(data, { subjectId: 'math', language: 'de' }), target)
  for (let i = 0; i < 30; i += 1) clock.advance(100)
  fills.length = 0
  texts.length = 0
  real.draw(frame!)
  return { stats: real.stats, scene: scene!, frame: frame!, fills, texts }
}

describe('横屏重排', () => {
  it('数学按分区排成三行：数与运算与代数、几何、数据与概率，天区内部只等比缩放', () => {
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'de' })
    const wide = landscapeConstellationSky(map)
    expect(landscapeConstellationSky(map).stars).toBe(wide.stars)
    const boxOf = (figures: NonNullable<typeof wide.figures>, id: string) => figures.find((f) => f.nebulaId === id)!.box
    const rowOf = new Map<string, number>()
    const tops = [...new Set(MATH.map((id) => Math.round(((boxOf(wide.figures!, id).y0 + boxOf(wide.figures!, id).y1) / 2) * 1e4)))].sort((a, b) => a - b)
    expect(tops.length).toBeGreaterThanOrEqual(3)
    for (const id of MATH) {
      const b = boxOf(wide.figures!, id)
      rowOf.set(id, tops.findIndex((t) => Math.abs(t - Math.round(((b.y0 + b.y1) / 2) * 1e4)) <= 1))
    }
    const sector = (id: string) => REGIONS_137.find((r) => r.regionId === id)!.sector
    const rows = (s: string) => [...new Set(MATH.filter((id) => sector(id) === s).map((id) => rowOf.get(id)))]
    expect(rows('math-numbers')).toEqual([0])
    expect(rows('math-algebra')).toEqual([0])
    expect(rows('math-geometry')).toEqual([1])
    expect(rows('math-data')).toEqual([2])
    // 同一行从左到右按重组表的顺序。
    for (const row of [0, 1, 2]) {
      const xs = MATH.filter((id) => rowOf.get(id) === row).map((id) => boxOf(wide.figures!, id).x0)
      expect(xs).toEqual([...xs].sort((a, b) => a - b))
    }
    // 同一天区里两颗星的距离之比处处相同。
    const own = map.stars.flatMap((star, i) => (star.nebulaId === GEOMETRY ? [i] : []))
    const d = (stars: typeof map.stars, a: number, b: number) => Math.hypot(stars[a].x - stars[b].x, stars[a].y - stars[b].y)
    const ratio = d(wide.stars, own[0], own[1]) / d(map.stars, own[0], own[1])
    expect(d(wide.stars, own[2], own[5]) / d(map.stars, own[2], own[5])).toBeCloseTo(ratio, 6)
  })
})

describe.each([
  ['wide', 1440, 900],
  ['phone', 390, 844],
] as const)('天区名：%s', (_size, width, height) => {
  // 卡 138 A：全景是转盘，区名只在信息卡里；第 2、3 级本就不写（卡 137 起由侧栏标题代替），
  // 带星座的天空画布上已不再出现区名，原先「锚在包围盒正下方、带进度细条、不互相压」两条随之删去。
  it('全景转盘上不写区名', () => {
    const { stats } = view(width, height, demoKnowledgeMap(1000))
    expect(stats.nebulaNames ?? []).toEqual([])
  })
})

// 卡 138 补：画布上不再写分区标题（大写的分区名与后面拉到行尾的细线），分区只在星座列表里分组。
describe('分区标题', () => {
  for (const [label, width, height, target] of [
    ['宽屏转盘', 1440, 900, { layer: 'map' }],
    ['手机转盘', 390, 844, { layer: 'map' }],
    ['宽屏星座近景', 1440, 900, { layer: 'nebula', nebulaId: GEOMETRY }],
  ] as const) {
    it(`画布上不写（${label}）`, () => {
      const { scene, texts } = view(width, height, demoKnowledgeMap(1000), target)
      expect(scene).not.toHaveProperty('sectors')
      const headings = SECTORS_137.map((s) => s.names.de.toLocaleUpperCase())
      expect(texts.filter((text) => headings.includes(text))).toEqual([])
    })
  }
})

describe('手机进入天区', () => {
  it('学习中的星留在左右安全边以内', () => {
    const data = demoKnowledgeMap(1000)
    const placed = projectStarMap(data, { subjectId: 'math', language: 'de' })
    const geometry = placed.stars.filter((star) => star.nebulaId === GEOMETRY)
    const leftmost = geometry.reduce((a, b) => (b.x < a.x ? b : a))
    const edited: KnowledgeMapResponse = {
      ...data,
      stars: data.stars.map((star) =>
        star.unitId === leftmost.unitId ? { ...star, state: 'in_progress' } : geometry.some((g) => g.unitId === star.unitId) && star.state === 'in_progress' ? { ...star, state: 'ready' } : star,
      ),
    }
    const { scene, frame } = view(390, 844, edited, { layer: 'nebula', nebulaId: GEOMETRY })
    const i = scene.names.findIndex((name, k) => name === starLabel(leftmost) && scene.nebulae[scene.nebula[k]].topicId === GEOMETRY)
    expect(scene.state[i]).toBe(STATE_IN_PROGRESS)
    expect(frame.x[i]).toBeGreaterThanOrEqual(CLUSTER_FRAME.phone.padX - 0.5)
    expect(frame.x[i]).toBeLessThanOrEqual(390 - CLUSTER_FRAME.phone.padX + 0.5)
  })
})

/*
 * 卡 136 修复第二轮（Fable 复审 N3、N9、N8）：
 *   - 手机进入放不下的天区：最大的星座连同学习中的星完整取景并居中，宁可字形小；
 *   - 进入天区后屏内每个星座都有「主题 · 星座 · x / y」，锚在它自己下方；
 *   - 去向名让开选中星的锁定环与星名。
 */
describe('手机进入天区', () => {
  it('星座连同学习中的星完整在左右安全边以内并居中', () => {
    const { scene, frame } = view(390, 844, demoKnowledgeMap(1000), { layer: 'nebula', nebulaId: GEOMETRY })
    const n = scene.nebulae.findIndex((nebula) => nebula.topicId === GEOMETRY)
    const own = scene.figures!.filter((figure) => figure.nebula === n)
    expect(own).toHaveLength(1)
    const stars = (figure: (typeof own)[number]) => [...figure.star].filter((k) => k >= 0).length
    const biggest = own.reduce((best, figure) => (stars(figure) > stars(best) ? figure : best))
    const box = figureBox(biggest, frame)
    const keys = [...scene.state].flatMap((state, i) => (state === STATE_IN_PROGRESS && scene.nebula[i] === n ? [i] : []))
    const x0 = Math.min(box.x0, ...keys.map((i) => frame.x[i]))
    const x1 = Math.max(box.x1, ...keys.map((i) => frame.x[i]))
    expect(x0).toBeGreaterThanOrEqual(CLUSTER_FRAME.phone.padX - 0.5)
    expect(x1).toBeLessThanOrEqual(390 - CLUSTER_FRAME.phone.padX + 0.5)
    expect(Math.abs((x0 + x1) / 2 - 195)).toBeLessThan(1)
    expect(box.y0).toBeGreaterThanOrEqual(112)
    expect(box.y1).toBeLessThanOrEqual(844 - 68)
  })
})

describe.each([
  ['wide', 1440, 900],
  ['phone', 390, 844],
] as const)('星座名：%s', (_size, width, height) => {
  const bottom = width < 768 ? 68 : 110
  it('选中一颗星（第 3 级）时，它所在星座不在画布上写名字（卡 139 补：面包屑与星卡已经写了，线后面不留虚影）', () => {
    const data = demoKnowledgeMap(1000)
    const placed = projectStarMap(data, { subjectId: 'math', language: 'de' })
    const first = placed.stars.find((star) => star.nebulaId === GEOMETRY)!
    const { stats, scene } = view(width, height, data, { layer: 'star', nebulaId: GEOMETRY, unitId: first.unitId })
    const n = scene.nebulae.findIndex((nebula) => nebula.topicId === GEOMETRY)
    expect((stats.figureNameBoxes ?? []).filter((box) => scene.figures![box.figure].nebula === n)).toEqual([])
    expect((stats.nebulaNames ?? []).filter((box) => box.nebula === n)).toEqual([])
  })

  it.each(['nebula'] as const)('进入天区（%s）后屏内每个星座都有名字，锚在它自己下方', (layer) => {
    const data = demoKnowledgeMap(1000)
    const { stats, scene, frame } = view(width, height, data, { layer, nebulaId: GEOMETRY })
    const named = new Map((stats.figureNameBoxes ?? []).map((box) => [box.figure, box]))
    const n = scene.nebulae.findIndex((nebula) => nebula.topicId === GEOMETRY)
    const inView = scene.figures!.flatMap((figure, f) => {
      const box = figureBox(figure, frame)
      return figure.nebula === n && box.x1 > 0 && box.x0 < width && box.y1 > 0 && box.y0 < height - bottom ? [f] : []
    })
    expect(inView.length).toBeGreaterThan(0)
    for (const f of inView) {
      const label = named.get(f)
      expect(label, scene.figures![f].name ?? '').toBeDefined()
      const box = figureBox(scene.figures![f], frame)
      // 水平压在星座屏内的部分之下（只露出一角的星座，名字夹在屏边），竖直不在星座上沿之上。
      const left = Math.max(0, box.x0)
      const right = Math.min(width, box.x1)
      const mid = (label!.x0 + label!.x1) / 2
      if (right - left >= label!.x1 - label!.x0) {
        expect(mid).toBeGreaterThanOrEqual(left - 0.5)
        expect(mid).toBeLessThanOrEqual(right + 0.5)
      } else {
        expect(label!.x1).toBeGreaterThan(left)
        expect(label!.x0).toBeLessThan(right)
      }
      expect(label!.y0).toBeGreaterThan(box.y0)
      expect(label!.y1).toBeLessThanOrEqual(height)
    }
  })
})

describe('去向名', () => {
  it('不压在留出的地方上：选中星的环与星名', () => {
    const area = { x0: 0, y0: 0, x1: 390, y1: 844 }
    const kept = { x0: 160, y0: 380, x1: 230, y1: 450 }
    const spots = [
      { x0: 100, y0: 390, x1: 300, y1: 414 },
      { x0: 100, y0: 340, x1: 300, y1: 364 },
    ]
    expect(placeEdgeBox(spots, { segments: [], boxes: [] }, area)).toEqual(spots[0])
    expect(placeEdgeBox(spots, { segments: [], boxes: [], keep: [kept] }, area)).toEqual(spots[1])
  })
})
