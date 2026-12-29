/*
 * 卡 138 B：星座连线按两端状态分画法、两层描边与留缝；学习中的星画进度弧；线宽对齐设备像素。
 */
import { describe, expect, it } from 'vitest'
import { drawFigures, LINE_LOOK, lineScale, segmentLine, trimSegment } from '@/features/starmap/render/constellations'
import { drawStar } from '@/features/starmap/render/constellation137'
import { FLAT_INK } from '@/features/starmap/render/flatInk'
import { crispWidth, progressArc, STATE_GLYPH } from '@/features/starmap/render/glyph'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, STATE_WAITING, type SceneData, type SceneFigure, type SceneFrame, type StarMapTheme } from '@/features/starmap/render/types'

type Stroke = { colour: string; width: number; dash: number[]; segs: [number, number, number, number][] }
type Arc = { x: number; y: number; r: number; from: number; to: number; colour: string; width: number }

/** 记下每一笔：颜色、线宽、虚线与线段；arc 记下角度。 */
function recorder() {
  const strokes: Stroke[] = []
  const arcs: Arc[] = []
  let segs: [number, number, number, number][] = []
  let at: [number, number] = [0, 0]
  let dash: number[] = []
  let pendingArcs: Omit<Arc, 'colour' | 'width'>[] = []
  const ctx = {
    globalAlpha: 1,
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    save() {},
    restore() {},
    setLineDash(d: number[]) {
      dash = [...d]
    },
    beginPath() {
      segs = []
      pendingArcs = []
    },
    moveTo(x: number, y: number) {
      at = [x, y]
    },
    lineTo(x: number, y: number) {
      segs.push([at[0], at[1], x, y])
      at = [x, y]
    },
    arc(x: number, y: number, r: number, from: number, to: number) {
      pendingArcs.push({ x, y, r, from, to })
    },
    closePath() {},
    fill() {},
    stroke() {
      if (segs.length) strokes.push({ colour: String(ctx.strokeStyle), width: ctx.lineWidth, dash, segs })
      for (const a of pendingArcs) arcs.push({ ...a, colour: String(ctx.strokeStyle), width: ctx.lineWidth })
    },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, strokes, arcs }
}

/** 一条横排的星座：四颗星各隔 100 px，依次连线。 */
function scene(states: number[], progress: number[]): { scene: SceneData; frame: SceneFrame } {
  const n = states.length
  const figure: SceneFigure = {
    nebula: 0,
    galaxy: -1,
    mapX: Float32Array.from(states.map((_, i) => i * 100)),
    mapY: new Float32Array(n),
    star: Int32Array.from(states.map((_, i) => i)),
    mag: new Float32Array(n),
    kind: new Uint8Array(n),
    segments: Uint16Array.from(states.slice(1).flatMap((_, i) => [i, i + 1])),
    tethers: new Uint16Array(0),
    topicName: 't',
    name: null,
    latin: null,
    x0: 0,
    y0: 0,
    x1: (n - 1) * 100,
    y1: 0,
  }
  const data = {
    state: Uint8Array.from(states),
    progress: Float32Array.from(progress),
    figures: [figure],
  } as unknown as SceneData
  const frame = {
    viewport: { width: 1000, height: 400 },
    scale: 1,
    ox: 50,
    oy: 200,
    x: Float32Array.from(states.map((_, i) => 50 + i * 100)),
    y: Float32Array.from(states.map(() => 200)),
    glyphSize: 25,
  } as unknown as SceneFrame
  return { scene: data, frame }
}

describe('连线按两端状态分画法', () => {
  const state = [STATE_LIT, STATE_LIT, STATE_IN_PROGRESS, STATE_READY, STATE_WAITING]
  const progress = [1, 1, 0.6, 0, 0]

  it('两端点亮实金，点亮通往学习中按进度推进，可学亮灰，有未解锁一端点线', () => {
    expect(segmentLine(state, progress, 0, 1).look).toBe('lit')
    expect(segmentLine(state, progress, 1, 2)).toEqual({ look: 'progress', fraction: expect.closeTo(0.6, 5), towardA: false })
    // 反过来写的段，金段仍从点亮的一端出发。
    expect(segmentLine(state, progress, 2, 1)).toEqual({ look: 'progress', fraction: expect.closeTo(0.6, 5), towardA: true })
    expect(segmentLine(state, progress, 2, 3).look).toBe('ready')
    expect(segmentLine(state, progress, 0, 3).look).toBe('ready')
    expect(segmentLine(state, progress, 3, 4).look).toBe('locked')
    expect(segmentLine(state, progress, 0, 4).look).toBe('locked')
  })

  it('学习中只上了一点课时金段不短于 progressMin；非知识点一端不算状态', () => {
    expect(segmentLine([STATE_LIT, STATE_IN_PROGRESS], [1, 0.02], 0, 1).fraction).toBe(LINE_LOOK.progressMin)
    expect(segmentLine(state, progress, 0, -1).look).toBe('ready')
    expect(segmentLine(state, progress, -1, 4).look).toBe('locked')
  })

  it('先画背景色粗描边，再按状态画细线，颜色与线宽各不相同', () => {
    const { scene: data, frame } = scene(state, progress)
    const { ctx, strokes } = recorder()
    const stats = drawFigures(ctx, data, frame, FLAT_INK, () => 1, undefined, { box: 25, reach: () => 8 })
    expect(stats.segments).toBe(4)
    expect(stats.litSegments).toBe(1)
    const k = lineScale(25)
    // 第一笔是底层描边，盖住全部四段。
    expect(strokes[0]).toMatchObject({ colour: FLAT_INK.lineHalo, width: LINE_LOOK.halo * k })
    expect(strokes[0].segs).toHaveLength(4)
    const by = (colour: string) => strokes.filter((s) => s.colour === colour)
    expect(by(FLAT_INK.lineLocked)[0]).toMatchObject({ width: LINE_LOOK.locked * k, dash: LINE_LOOK.lockedDash.map((d) => d * k) })
    expect(by(FLAT_INK.lineReady)[0].width).toBe(LINE_LOOK.ready * k)
    expect(by(FLAT_INK.lineProgress)[0].width).toBe(LINE_LOOK.progressTrack * k)
    // 实金两笔：先是学习中那段的推进，后是两端点亮的整段。
    const gold = by(FLAT_INK.lineWalked)
    expect(gold.map((s) => s.width)).toEqual([LINE_LOOK.progress * k, LINE_LOOK.lit * k])
    // 细线都在描边之上。
    for (const s of strokes.slice(1)) expect(s.width).toBeLessThan(strokes[0].width)
  })

  it('线在星外留缝，不穿过星；金段从点亮的一端推进到 progress 处', () => {
    const { scene: data, frame } = scene(state, progress)
    const { ctx, strokes } = recorder()
    const reach = 8
    drawFigures(ctx, data, frame, FLAT_INK, () => 1, undefined, { box: 25, reach: () => reach })
    const gap = LINE_LOOK.gap * lineScale(25)
    const halo = strokes[0]
    // 第一段从星 0（x=50）到星 1（x=150）：两头各退 reach + gap。
    expect(halo.segs[0][0]).toBeCloseTo(50 + reach + gap)
    expect(halo.segs[0][2]).toBeCloseTo(150 - reach - gap)
    const [track] = strokes.filter((s) => s.colour === FLAT_INK.lineProgress)
    const [going] = strokes.filter((s) => s.colour === FLAT_INK.lineWalked)
    const [x0, , x1] = track.segs[0]
    expect(going.segs[0][0]).toBeCloseTo(x0)
    expect(going.segs[0][2]).toBeCloseTo(x0 + (x1 - x0) * 0.6)
  })

  it('两颗星挨得太近时少退，线段仍留下 keep 的长度', () => {
    const cut = trimSegment(0, 0, 10, 0, 8, 8)!
    expect(cut.x1 - cut.x0).toBeCloseTo(10 * LINE_LOOK.keep)
    expect(trimSegment(5, 5, 5, 5, 1, 1)).toBeNull()
  })
})

describe('引路的光点走向下一颗（#908）', () => {
  /** 静止时光点停在一段的正中；星 i 在 x = 50 + 100i。 */
  const dotsAt = (states: number[], regionNext?: Int32Array) => {
    const { scene: base, frame } = scene(states, states.map((s) => (s === STATE_LIT ? 1 : 0)))
    const figures = base.figures!.map((figure) => ({ ...figure, segKind: new Uint8Array(states.length - 1) }))
    const starNumber = Uint16Array.from(states, (_, i) => i + 1)
    const { ctx } = recorder()
    let at = 0
    const dots: number[] = []
    // 推荐路线是渐变的带子，记录器没有的画法在这里补空。
    const canvas = new Proxy(Object.assign(ctx, { arc: (x: number) => { at = x }, fill: () => { if (ctx.fillStyle === FLAT_INK.lineWalked) dots.push(at) } }), {
      get: (own, key) => (key in own ? own[key as keyof typeof own] : () => ({ addColorStop() {} })),
    })
    drawFigures(canvas, { ...base, figures, starNumber, regionNext }, frame, FLAT_INK, () => 1, undefined, { box: 25, reach: () => 8 })
    return dots
  }

  it('推荐的那颗不紧跟在点亮的后面：光点在通向它的那段，不在通向第一颗未点亮的那段', () => {
    const states = [STATE_LIT, STATE_READY, STATE_READY, STATE_WAITING]
    const dots = dotsAt(states, Int32Array.of(2))
    expect(dots).toHaveLength(1)
    expect(dots[0]).toBeCloseTo(200)
    expect(dotsAt(states, Int32Array.of(1))[0]).toBeCloseTo(100)
  })

  it('没有下一颗、或场景没给时不画光点', () => {
    expect(dotsAt([STATE_LIT, STATE_LIT], Int32Array.of(-1))).toEqual([])
    expect(dotsAt([STATE_LIT, STATE_READY])).toEqual([])
  })
})

describe('学习中的星画进度弧', () => {
  it('从正上方顺时针，弧长 = progress，夹在 0..1', () => {
    expect(progressArc(0.25)).toEqual({ from: -Math.PI / 2, to: 0 })
    expect(progressArc(0.75).to - progressArc(0.75).from).toBeCloseTo(Math.PI * 1.5)
    expect(progressArc(1.4).to - progressArc(1.4).from).toBeCloseTo(Math.PI * 2)
    expect(progressArc(-1).to).toBe(progressArc(-1).from)
    expect(progressArc(Number.NaN).to).toBe(progressArc(Number.NaN).from)
  })

  it('画布在淡金底环上画实金弧，进度不同弧长不同', () => {
    const theme = { lit: 'gold', text: 'white', sky: 'sky' } as unknown as StarMapTheme
    const spans = [0.25, 0.5, 0.75].map((p) => {
      const { ctx, arcs } = recorder()
      drawStar(ctx, 0, 0, 40, STATE_IN_PROGRESS, false, 1, theme, FLAT_INK, p)
      const track = arcs.find((a) => a.colour === FLAT_INK.lineProgress)!
      const gold = arcs.find((a) => a.colour === 'gold')!
      expect(track.r).toBeCloseTo(STATE_GLYPH.inProgress.ring * 40)
      expect(gold.r).toBeCloseTo(track.r)
      expect(gold.from).toBeCloseTo(-Math.PI / 2)
      return gold.to - gold.from
    })
    expect(spans[0]).toBeCloseTo(Math.PI / 2)
    expect(spans[1]).toBeCloseTo(Math.PI)
    expect(spans[2]).toBeCloseTo(Math.PI * 1.5)
  })
})

describe('线宽对齐设备像素', () => {
  it('按 dpr 取整到设备像素，至少 1 个设备像素；不给 dpr 原样', () => {
    expect(crispWidth(1.4, 2)).toBe(1.5)
    expect(crispWidth(1.4, 1)).toBe(1)
    expect(crispWidth(0.2, 2)).toBe(0.5)
    expect(crispWidth(2, 3)).toBe(2)
    expect(crispWidth(1.4)).toBe(1.4)
  })

  it('连线的线宽在 DPR 2 下是半像素的整数倍', () => {
    const { scene: data, frame } = scene([STATE_LIT, STATE_READY, STATE_WAITING], [1, 0, 0])
    const { ctx, strokes } = recorder()
    drawFigures(ctx, data, frame, FLAT_INK, () => 1, undefined, { box: 31, dpr: 2, reach: () => 6 })
    for (const s of strokes) expect((s.width * 2) % 1).toBe(0)
  })
})
