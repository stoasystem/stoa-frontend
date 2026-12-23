/*
 * 卡 136：真实星座的扁平画法。
 *
 *   连线      卡 138 B：底层一道背景色粗描边，上层细线，在星外留缝不穿星；两端都点亮实金，
 *             通往学习中那颗淡金底上实金按进度推进，可学亮灰实线，有未解锁一端暗灰点线。
 *   连线星    不是知识点的连线星画成小暗点；借来的暗星未点亮时是虚线小圈，点亮后用细虚线挂到最近的连线星。
 *   地平线    学科视图底部一段该学科行星的弧面，纯色块，拉近后退场。
 *   星座名    进入天区后在星座下方写主题名与星座名，与星名一起避让。
 *
 * 不画任何模糊、光晕、渐变。
 */
import { STATE_IN_PROGRESS, STATE_LIT, STATE_WAITING, type CanvasText, type FlatInk, type SceneData, type SceneFigure, type SceneFrame } from '@/features/starmap/render/types'
import { ramp, type Ramp } from '@/features/starmap/view/semanticZoom'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { crispWidth } from '@/features/starmap/render/glyph'
import { SAMPLE } from '@/features/starmap/sample872'
import { drawRouteArrows } from '@/motion'

/** 线宽与点的大小，CSS px；zoom 是星的字形大小（glyphSize）。 */
export const FIGURE_LOOK = {
  line: { width: 1, widthNear: 1.7, lit: 1.8, litNear: 3 },
  /** 字形从 near[0] 长到 near[1] px 时，线宽从远处过渡到近处。 */
  near: [14, 34] as Ramp,
  dash: [4, 6] as readonly number[],
  tetherDash: [2, 4] as readonly number[],
  /** 非知识点连线星的半径：按星等，远处 min，近处 max。 */
  dot: { min: 1.1, max: 2.6 },
  field: { radius: 0.12, dash: [1.5, 2.5] as readonly number[], width: 1 },
} as const

/**
 * 卡 138 B：连线的线宽与留缝（Lines 画板），CSS px，按星框 refBox 时的值；随星框按比例缩放，
 * 夹在 scale 之间。halo 是底层背景色描边，gap 是线头离星的外缘多远。
 */
/**
 * 卡 139 补：鼠标悬停一座星座时，它的连线与星提亮一点（透明度 +15%、线宽 +0.5 px），150 ms 缓入缓出；
 * 减少动效时一步到位。触摸没有悬停，不受影响。
 */
export const FIGURE_HOVER = { ms: 150, alpha: 0.15, widthPx: 0.5 } as const

export const LINE_LOOK = {
  refBox: 25,
  scale: [0.8, 1.6] as Ramp,
  halo: 5,
  lit: 2,
  progressTrack: 1.6,
  progress: 2,
  ready: 1.4,
  locked: 1.2,
  lockedDash: [2, 4] as readonly number[],
  /** 卡 139 L：先修连线比星座连线细一档：各状态线宽乘这一份，任何状态都画成点线。 */
  link: { share: 0.7, dash: [2, 4] as readonly number[] },
  gap: 3,
  /** 两颗星挨得太近时，线段至少留下这一份。 */
  keep: 0.3,
  /** 学习中那颗只上了一点课时，金段至少这么长，看得出方向。 */
  progressMin: 0.15,
  /** 星名的背景色描边宽，盖住从字下穿过的线。 */
  labelHalo: 5,
  /** 卡 140：推荐路线从先到后由细暗到粗亮，分 steps 段过渡；光点沿通向下一颗的那段流动。 */
  route: { width: [0.35, 1.9] as Ramp, alpha: [0.25, 1] as Ramp, steps: 6, flowPeriod: 1800, flowDot: 1.5 },
  /** 卡 140：图形其余的线与装饰线，弱化。 */
  faint: { width: 0.8, alpha: 0.4, done: 0.75 },
  /** 卡 140：装饰星是小四芒，tip 是点半径的倍数；孤星外一圈虚点，离星 gap 的倍数。 */
  deco: { tip: 2.4, waist: 0.32, alpha: 0.7 },
  lone: { gap: 2.5, dash: [1.5, 3] as readonly number[] },
} as const

export type LineLook = 'lit' | 'progress' | 'ready' | 'locked'

/**
 * 卡 138 B：一段星座连线怎么画。a、b 是两端的星下标，不是知识点为 -1。
 * 有未解锁一端 locked；两端都点亮 lit；一端点亮一端学习中 progress，fraction 是学习中那颗的进度，
 * towardA 为 true 时金段从 b 画向 a；其余 ready。不是知识点的一端不算状态。
 */
export function segmentLine(
  state: ArrayLike<number>,
  progress: ArrayLike<number>,
  a: number,
  b: number,
): { look: LineLook; fraction: number; towardA: boolean } {
  const sa = a >= 0 ? state[a] : -1
  const sb = b >= 0 ? state[b] : -1
  if (sa === STATE_WAITING || sb === STATE_WAITING) return { look: 'locked', fraction: 0, towardA: false }
  if (sa === STATE_LIT && sb === STATE_LIT) return { look: 'lit', fraction: 1, towardA: false }
  if ((sa === STATE_LIT && sb === STATE_IN_PROGRESS) || (sb === STATE_LIT && sa === STATE_IN_PROGRESS)) {
    const towardA = sa === STATE_IN_PROGRESS
    const p = progress[towardA ? a : b]
    const done = Number.isFinite(p) ? Math.min(1, p) : 0
    return { look: 'progress', fraction: Math.max(LINE_LOOK.progressMin, done), towardA }
  }
  return { look: 'ready', fraction: 0, towardA: false }
}

/** 卡 138 B：线宽随星框缩放的倍数。 */
export function lineScale(box: number): number {
  const [lo, hi] = LINE_LOOK.scale
  return Math.max(lo, Math.min(hi, box / LINE_LOOK.refBox))
}

/**
 * 卡 138 B：两端各退 ra、rb px 后的线段。两颗星挨得太近时（远景）按比例少退，至少留下 keep
 * 的长度，星座的形状不丢；两端重合时为 null。
 */
export function trimSegment(ax: number, ay: number, bx: number, by: number, ra: number, rb: number): Segment4 | null {
  const d = Math.hypot(bx - ax, by - ay)
  if (d <= 0) return null
  const room = d * (1 - LINE_LOOK.keep)
  const f = ra + rb > room ? room / (ra + rb) : 1
  const ux = (bx - ax) / d
  const uy = (by - ay) / d
  return { x0: ax + ux * ra * f, y0: ay + uy * ra * f, x1: bx - ux * rb * f, y1: by - uy * rb * f }
}

type Segment4 = { x0: number; y0: number; x1: number; y1: number }

/** 星座名的显隐：学科全景不写，进入天区后写出。 */
export const FIGURE_NAMES: Ramp = [1.3, 1.75]

/** 地平线：高度占视口比例与上限，拉近到 out 时退场。 */
export const HORIZON = { share: 0.1, maxPx: 96, minPx: 40, rim: 5, out: [1.4, 2.2] as Ramp, radius: 2.4, smoothPx: 1 } as const

/**
 * 地平线正中（最高处）离画布底边多高，CSS px：本色面升起的高度加外圈暗边，再加暗边反走样淡出的那一像素。
 * 页面拿它让底部的轮播卡停在行星边缘之上（StarMapView 写进 `--starmap-horizon`）。
 */
export function horizonReach(height: number): number {
  return horizonRise(height) + HORIZON.rim + HORIZON.smoothPx
}

/** 行星本色面在正中升起多高，CSS px。 */
function horizonRise(height: number): number {
  return Math.max(HORIZON.minPx, Math.min(HORIZON.maxPx, height * HORIZON.share))
}

/** 地平线那颗行星的圆：圆心与本色面的半径（外圈暗边再大 `HORIZON.rim`），画布 CSS px。 */
export function horizonCircle(width: number, height: number): { cx: number; cy: number; r: number; rise: number } {
  const rise = horizonRise(height)
  const r = Math.max(width, height) * HORIZON.radius
  return { cx: width / 2, cy: height - rise + r, r, rise }
}

/**
 * 地平线在横坐标 x 处离画布底多高，CSS px（含暗边与它反走样的一像素）：它是一段弧，正中最高（= horizonReach），
 * 往两边低下去。页面拿它把角上的按钮停在它们底下那段弧之上（StarMapView 的 placeCornerControl）。
 */
export function horizonReachAt(x: number, width: number, height: number): number {
  const { cx, cy, r } = horizonCircle(width, height)
  const outer = r + HORIZON.rim
  const dx = Math.min(Math.abs(x - cx), outer)
  return Math.max(0, height - (cy - Math.sqrt(outer * outer - dx * dx)) + HORIZON.smoothPx)
}

/** 星座名在这次拉近下的强度。 */
export function figureNameAlpha(frame: Pick<SceneFrame, 'pastPanorama'>): number {
  return frame.pastPanorama === undefined ? 1 : ramp(frame.pastPanorama, FIGURE_NAMES)
}

export type FigureStats = { figures: number; segments: number; litSegments: number; dots: number; tethers: number }

/** 星座点在屏幕上的位置：知识点星跟着星走（拖动、环绕都算），其余由地图坐标换算。 */
export function figurePoint(figure: SceneFigure, k: number, frame: Pick<SceneFrame, 'x' | 'y' | 'ox' | 'oy' | 'scale' | 'galaxyShift'>): [number, number] {
  const star = figure.star[k]
  if (star >= 0) return [frame.x[star], frame.y[star]]
  const shift = figure.galaxy >= 0 ? (frame.galaxyShift?.[figure.galaxy] ?? 0) : 0
  return [frame.ox + (figure.mapX[k] + shift) * frame.scale, frame.oy + figure.mapY[k] * frame.scale]
}

/** 星座在屏幕上的外框。 */
export function figureBox(figure: SceneFigure, frame: Pick<SceneFrame, 'ox' | 'oy' | 'scale' | 'galaxyShift'>) {
  const shift = figure.galaxy >= 0 ? (frame.galaxyShift?.[figure.galaxy] ?? 0) : 0
  return {
    x0: frame.ox + (figure.x0 + shift) * frame.scale,
    y0: frame.oy + figure.y0 * frame.scale,
    x1: frame.ox + (figure.x1 + shift) * frame.scale,
    y1: frame.oy + figure.y1 * frame.scale,
  }
}

/**
 * 卡 137：星座按画出来的样子在屏幕上的外框：知识点星取它这一帧的实际位置（缩放、拖动后），
 * 只取连线星与知识点星，不含散在框里的暗星。名字锚在这里，不锚布局外框。
 * within 给出时只算落在这个区域里的点；一个都不在时退回全部点。
 */
export function figureDrawnBox(
  figure: SceneFigure,
  frame: Pick<SceneFrame, 'x' | 'y' | 'ox' | 'oy' | 'scale' | 'galaxyShift'>,
  within?: { x0: number; y0: number; x1: number; y1: number },
) {
  const all = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  const seen = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (let k = 0; k < figure.star.length; k += 1) {
    if (figure.star[k] < 0 && figure.kind[k] !== 0) continue
    const [px, py] = figurePoint(figure, k, frame)
    all.x0 = Math.min(all.x0, px)
    all.y0 = Math.min(all.y0, py)
    all.x1 = Math.max(all.x1, px)
    all.y1 = Math.max(all.y1, py)
    if (within && px >= within.x0 && px <= within.x1 && py >= within.y0 && py <= within.y1) {
      seen.x0 = Math.min(seen.x0, px)
      seen.y0 = Math.min(seen.y0, py)
      seen.x1 = Math.max(seen.x1, px)
      seen.y1 = Math.max(seen.y1, py)
    }
  }
  if (all.x0 === Infinity) return figureBox(figure, frame)
  return within && seen.x0 !== Infinity ? seen : all
}

/** 一段线的样子：lit 金色实线，next 金色虚线，dark 暗线。 */
export function segmentLook(state: ArrayLike<number>, a: number, b: number): 'lit' | 'next' | 'dark' {
  if (a < 0 || b < 0) return 'dark'
  const sa = state[a]
  const sb = state[b]
  if (sa === STATE_LIT && sb === STATE_LIT) return 'lit'
  if ((sa === STATE_LIT && sb === STATE_IN_PROGRESS) || (sb === STATE_LIT && sa === STATE_IN_PROGRESS)) return 'next'
  return 'dark'
}

/**
 * 画全部星座的连线、借星细线与非知识点的星点。`dim(n)` 是天区 n 退后的程度；
 * `segments` 收集画上去的线段（已留缝），星名据此避让。
 * 卡 138 B：look 给出星框、设备像素比与每颗星伸出多远（留缝用）；不给时按 glyphSize 估。
 */
export function drawFigures(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  ink: FlatInk,
  dim: (nebula: number) => number,
  segments?: { x0: number; y0: number; x1: number; y1: number }[],
  look?: { box?: number; dpr?: number; reach?: (star: number) => number; glow?: (nebula: number) => number; sparkle?: (ctx: CanvasRenderingContext2D, star: number, energy: number) => void },
): FigureStats {
  const stats: FigureStats = { figures: 0, segments: 0, litSegments: 0, dots: 0, tethers: 0 }
  const figures = scene.figures
  if (!figures?.length) return stats
  const { width, height } = frame.viewport
  const near = ramp(frame.glyphSize, FIGURE_LOOK.near)
  const box = look?.box ?? frame.glyphSize
  const k = lineScale(box)
  const dpr = look?.dpr
  const w = (px: number) => crispWidth(px * k, dpr)
  const gap = LINE_LOOK.gap * k
  const reach = look?.reach ?? (() => box * 0.32)
  const dotRadius = (figure: SceneFigure, i: number) => {
    const bright = Math.max(0, Math.min(1, (5.5 - figure.mag[i]) / 4))
    return (FIGURE_LOOK.dot.min + (FIGURE_LOOK.dot.max - FIGURE_LOOK.dot.min) * near) * (0.75 + 0.5 * bright)
  }
  const pad = 24
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const figure of figures) {
    const frameBox = figureBox(figure, frame)
    if (frameBox.x1 + pad < 0 || frameBox.y1 + pad < 0 || frameBox.x0 - pad > width || frameBox.y0 - pad > height) continue
    stats.figures += 1
    // 卡 139 补：悬停的星座提亮：透明度 +15%（不过 1）、线宽 +0.5 px。
    const glow = look?.glow?.(figure.nebula) ?? 0
    const alpha = Math.min(1, dim(figure.nebula) * (1 + FIGURE_HOVER.alpha * glow))
    const wide = (px: number) => w(px) + FIGURE_HOVER.widthPx * glow
    const n = figure.mapX.length
    const px = new Float32Array(n)
    const py = new Float32Array(n)
    for (let i = 0; i < n; i += 1) [px[i], py[i]] = figurePoint(figure, i, frame)
    const starOf = (i: number) => figure.star[i]
    const endOf = (i: number) => (starOf(i) >= 0 ? reach(starOf(i)) : dotRadius(figure, i)) + gap
    type Drawn = Segment4 & { look: LineLook; fraction: number; kind: number; next: boolean }
    const drawn: Drawn[] = []
    // 样稿（#872）：每段画出来的线，按学习顺序，交给光流。
    const lights = frame.attention?.flow
    const light = lights?.lights.get(figure.nebula)
    const flow = lights && (light || lights.focus === figure.nebula) && figure.kind[0] === 0 ? lights : undefined
    const legs: SamplePt[][] = []
    const legLooks: LineLook[] = []
    const wraps: { pieces: SamplePt[][]; look: LineLook; fraction: number; next: boolean }[] = []
    // 卡 140：整座学完时装饰星与装饰线一起亮起；下一颗是按序号第一颗未点亮的。
    let members = 0
    let unlit = 0
    let nextStar = -1
    for (let i = 0; i < n; i += 1) {
      const st = starOf(i)
      if (st < 0) continue
      members += 1
      if (scene.state[st] === STATE_LIT) continue
      unlit += 1
      const rank = scene.starNumber?.[st] ?? 0
      if (nextStar < 0 || rank < (scene.starNumber?.[nextStar] ?? 0)) nextStar = st
    }
    const done = members > 0 && unlit === 0
    const routed = figure.segKind !== undefined
    for (let s = 0; s + 1 < figure.segments.length; s += 2) {
      const a = figure.segments[s]
      const b = figure.segments[s + 1]
      const kind = figure.segKind?.[s / 2] ?? 0
      const line = segmentLine(scene.state, scene.progress, starOf(a), starOf(b))
      // 金段从点亮的一端画向学习中那颗：towardA 时把 a、b 对调。推荐路线始终从先到后。
      const [from, to] = line.towardA && !routed ? [b, a] : [a, b]
      if ((SAMPLE.wrap === 'A' || SAMPLE.wrap === 'B') && px[b] < px[a] - 1) {
        const pieces = wrapPieces(px, py, a, b, endOf(a), endOf(b), k)
        wraps.push({ pieces, look: line.look, fraction: line.towardA ? 0 : line.fraction, next: nextStar >= 0 && starOf(b) === nextStar && line.look !== 'lit' })
        segments?.push(...slicePieces(pieces, 0, 1))
        legs.push(pieces.flat())
        legLooks.push(line.look)
        stats.segments += 1
        if (line.look === 'lit') stats.litSegments += 1
        continue
      }
      const cut = trimSegment(px[from], py[from], px[to], py[to], endOf(from), endOf(to))
      if (!cut) continue
      const fraction = line.towardA && routed ? 0 : line.fraction
      drawn.push({ ...cut, look: line.look, fraction, kind, next: routed && kind === 0 && nextStar >= 0 && starOf(b) === nextStar && line.look !== 'lit' })
      segments?.push(cut)
      legs.push([{ x: cut.x0, y: cut.y0 }, { x: cut.x1, y: cut.y1 }])
      legLooks.push(line.look)
      stats.segments += 1
      if (line.look === 'lit') stats.litSegments += 1
    }
    const stroke = (list: readonly Segment4[], colour: string, lineWidth: number, dash: readonly number[] = [], share = 1) => {
      if (list.length === 0) return
      ctx.beginPath()
      for (const seg of list) {
        ctx.moveTo(seg.x0, seg.y0)
        ctx.lineTo(seg.x1, seg.y1)
      }
      ctx.globalAlpha = alpha * share
      ctx.strokeStyle = colour
      ctx.lineWidth = lineWidth
      ctx.setLineDash(dash)
      ctx.stroke()
    }
    const main = drawn.filter((d) => d.kind === 0)
    const of = (l: LineLook) => main.filter((d) => d.look === l)
    // 底层：背景色粗描边，先于所有细线。
    stroke(main, ink.lineHalo, wide(LINE_LOOK.halo))
    if (routed) {
      const R = LINE_LOOK.route
      const faint = drawn.filter((d) => d.kind !== 0)
      const gold = faint.filter((d) => done || (d.kind === 1 && d.look === 'lit'))
      stroke(faint.filter((d) => !gold.includes(d)), ink.lineReady, wide(LINE_LOOK.locked * LINE_LOOK.faint.width), [], LINE_LOOK.faint.alpha)
      stroke(gold, ink.lineWalked, wide(LINE_LOOK.locked * LINE_LOOK.faint.width), [], LINE_LOOK.faint.done)
      // 推荐路线：从先到后由细暗到粗亮。
      const taper = (list: readonly Drawn[], colour: string, base: number) => {
        ctx.lineCap = 'butt'
        for (let step = 0; step < R.steps; step += 1) {
          const t0 = step / R.steps
          const t1 = (step + 1) / R.steps
          const mid = (t0 + t1) / 2
          stroke(
            list.map((d) => ({ x0: d.x0 + (d.x1 - d.x0) * t0, y0: d.y0 + (d.y1 - d.y0) * t0, x1: d.x0 + (d.x1 - d.x0) * t1, y1: d.y0 + (d.y1 - d.y0) * t1 })),
            colour,
            wide(base * (R.width[0] + (R.width[1] - R.width[0]) * mid)),
            [],
            R.alpha[0] + (R.alpha[1] - R.alpha[0]) * mid,
          )
        }
        ctx.lineCap = 'round'
      }
      taper([...of('ready'), ...of('locked'), ...of('progress')], ink.lineReady, LINE_LOOK.ready)
      taper(of('lit'), ink.lineWalked, LINE_LOOK.lit)
      const going = of('progress').filter((d) => d.fraction > 0)
      stroke(
        going.map((d) => ({ x0: d.x0, y0: d.y0, x1: d.x0 + (d.x1 - d.x0) * d.fraction, y1: d.y0 + (d.y1 - d.y0) * d.fraction })),
        ink.lineWalked,
        wide(LINE_LOOK.progress),
      )
      // 光点沿通向下一颗的那段流动；减少动态效果时停在中点。
      const moving = frame.attention && !frame.attention.still
      const t = moving ? ((frame.attention!.time % R.flowPeriod) + R.flowPeriod) % R.flowPeriod / R.flowPeriod : 0.5
      ctx.setLineDash([])
      ctx.fillStyle = ink.lineWalked
      for (const d of main) {
        if (!d.next || flow) continue
        ctx.globalAlpha = alpha * (moving ? Math.sin(t * Math.PI) : 1)
        ctx.beginPath()
        ctx.arc(d.x0 + (d.x1 - d.x0) * t, d.y0 + (d.y1 - d.y0) * t, R.flowDot * k, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      stroke(of('locked'), ink.lineLocked, wide(LINE_LOOK.locked), LINE_LOOK.lockedDash.map((d) => d * k))
      stroke(of('ready'), ink.lineReady, wide(LINE_LOOK.ready))
      const going = of('progress')
      stroke(going, ink.lineProgress, wide(LINE_LOOK.progressTrack))
      stroke(
        going.map((d) => ({ x0: d.x0, y0: d.y0, x1: d.x0 + (d.x1 - d.x0) * d.fraction, y1: d.y0 + (d.y1 - d.y0) * d.fraction })),
        ink.lineWalked,
        wide(LINE_LOOK.progress),
      )
      stroke(of('lit'), ink.lineWalked, wide(LINE_LOOK.lit))
    }
    for (const wrap of wraps) {
      const R = LINE_LOOK.route
      const lit = wrap.look === 'lit'
      const colour = lit ? ink.lineWalked : ink.lineReady
      const base = lit ? LINE_LOOK.lit : LINE_LOOK.ready
      stroke(slicePieces(wrap.pieces, 0, 1), ink.lineHalo, wide(LINE_LOOK.halo))
      const steps = SAMPLE.wrap === 'B' ? 1 : 36
      ctx.lineCap = SAMPLE.wrap === 'B' ? 'round' : 'butt'
      for (let step = 0; step < steps; step += 1) {
        const mid = SAMPLE.wrap === 'B' ? 0.75 : (step + 0.5) / steps
        stroke(slicePieces(wrap.pieces, step / steps, Math.min(1, (step + 1.05) / steps)), colour, wide(base * (R.width[0] + (R.width[1] - R.width[0]) * mid)), [], R.alpha[0] + (R.alpha[1] - R.alpha[0]) * mid)
      }
      ctx.lineCap = 'round'
      if (wrap.fraction > 0) stroke(slicePieces(wrap.pieces, 0, wrap.fraction), ink.lineWalked, wide(LINE_LOOK.progress))
      // 箭头：形状同寻路的箭头（links.ts strokeArrow）。A 在回折线正中，B 在两小段的头上。
      const heads = SAMPLE.wrap === 'B' ? wrap.pieces.map((p) => ({ ...p[1], ux: 1, uy: 0 })) : slicePieces(wrap.pieces, 0.495, 0.505).slice(0, 1).map((s) => ({ x: s.x1, y: s.y1, ux: Math.sign(s.x1 - s.x0), uy: 0 }))
      const s = 5 * k
      if (!SAMPLE.flow) stroke(heads.flatMap((h) => {
        const tip = { x: h.x + h.ux * (SAMPLE.wrap === 'B' ? 0 : s * 0.6), y: h.y }
        return [-1, 1].map((side) => ({ x0: tip.x - h.ux * s * 1.2, y0: tip.y + side * s, x1: tip.x, y1: tip.y }))
      }), colour, wide(1.8), [], 0.9)
      if (wrap.next && !flow) {
        const at = slicePieces(wrap.pieces, SAMPLE.wrap === 'B' ? 0.75 : 0.7, 1)[0]
        ctx.fillStyle = ink.lineWalked
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.arc(at.x0, at.y0, R.flowDot * k, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    if (flow && legs.length === n - 1 && n > 1) {
      if (frame.attention!.still) {
        if (flow.focus === figure.nebula) drawRouteArrows(ctx, { legs }, (leg) => (legLooks[leg] === 'lit' ? ink.lineWalked : ink.starRing), { scale: k, alpha })
      } else if (light) {
        const next = nextStar < 0 ? -1 : Array.from(figure.star).indexOf(nextStar)
        light.lay({
          legs,
          current: next,
          stops: Array.from({ length: n }, (_, i) => ({ x: px[i], y: py[i], r: Math.max(2, reach(starOf(i)) - 2 * k), ring: scene.state[starOf(i)] !== STATE_LIT, busy: i === next, paint: look?.sparkle ? (c: CanvasRenderingContext2D, energy: number) => look.sparkle!(c, starOf(i), energy) : undefined })),
        })
      }
    }
    // 点亮的借星挂到最近的连线星。
    ctx.setLineDash([...FIGURE_LOOK.tetherDash])
    ctx.lineWidth = crispWidth(1, dpr)
    ctx.strokeStyle = ink.lineLit
    for (let s = 0; s + 1 < figure.tethers.length; s += 2) {
      const f = figure.tethers[s]
      const l = figure.tethers[s + 1]
      if (starOf(f) < 0 || scene.state[starOf(f)] !== STATE_LIT) continue
      ctx.globalAlpha = alpha * 0.7
      ctx.beginPath()
      ctx.moveTo(px[f], py[f])
      ctx.lineTo(px[l], py[l])
      ctx.stroke()
      stats.tethers += 1
    }
    ctx.setLineDash([])
    // 卡 140：孤星外一圈虚点，不连线。
    if (routed) {
      ctx.strokeStyle = ink.lineReady
      ctx.lineWidth = crispWidth(1, dpr)
      ctx.setLineDash(LINE_LOOK.lone.dash.map((d) => d * k))
      for (let i = 0; i < n; i += 1) {
        if (starOf(i) < 0 || figure.kind[i] !== 1) continue
        ctx.strokeStyle = scene.state[starOf(i)] === STATE_LIT ? ink.lineWalked : ink.lineReady
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.arc(px[i], py[i], endOf(i) + gap * LINE_LOOK.lone.gap, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.setLineDash([])
    }
    // 不是知识点的连线星：小暗点，按星等。
    ctx.fillStyle = routed && done ? ink.lineWalked : ink.figureDot
    for (let i = 0; i < n; i += 1) {
      if (starOf(i) >= 0 || figure.kind[i] !== 0) continue
      ctx.globalAlpha = alpha * (routed && !done ? LINE_LOOK.deco.alpha : 1)
      ctx.beginPath()
      if (routed) {
        const tip = dotRadius(figure, i) * LINE_LOOK.deco.tip * (done ? LINE_LOOK.route.flowDot : 1)
        const waist = tip * LINE_LOOK.deco.waist
        for (let q = 0; q < 8; q += 1) {
          const angle = (q * Math.PI) / 4 - Math.PI / 2
          const r = q % 2 === 0 ? tip : waist
          if (q === 0) ctx.moveTo(px[i] + Math.cos(angle) * r, py[i] + Math.sin(angle) * r)
          else ctx.lineTo(px[i] + Math.cos(angle) * r, py[i] + Math.sin(angle) * r)
        }
        ctx.closePath()
      } else ctx.arc(px[i], py[i], dotRadius(figure, i), 0, Math.PI * 2)
      ctx.fill()
      stats.dots += 1
    }
  }
  ctx.restore()
  return stats
}

type SamplePt = { x: number; y: number }

/** 样稿（#872）：下一行行首在左边时，这一段怎么画。A 一条圆角回折线；B 行尾、行首各一小段。 */
function wrapPieces(px: Float32Array, py: Float32Array, a: number, b: number, endA: number, endB: number, k: number): SamplePt[][] {
  if (SAMPLE.wrap === 'B') {
    const len = 15 * k
    return [
      [{ x: px[a] + endA, y: py[a] }, { x: px[a] + endA + len, y: py[a] }],
      [{ x: px[b] - endB - len, y: py[b] }, { x: px[b] - endB, y: py[b] }],
    ]
  }
  // 两行之间的空当：上一行最低的星与下一行最高的星正中。
  let low = py[a]
  for (let i = a; i > 0 && px[i - 1] < px[i]; i -= 1) low = Math.max(low, py[i - 1])
  const mid = (low + py[b]) / 2
  const r = Math.min(18 * k, Math.abs(mid - py[a] - endA) * 0.8, Math.abs(py[b] - endB - mid) * 0.8, Math.abs(px[a] - px[b]) / 2)
  const out: SamplePt[] = [{ x: px[a], y: py[a] + endA }]
  const corner = (cx: number, cy: number, x0: number, y0: number, x1: number, y1: number) => {
    for (let q = 0; q <= 8; q += 1) {
      const t = q / 8
      out.push({ x: (1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1, y: (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1 })
    }
  }
  corner(px[a], mid, px[a], mid - r, px[a] - r, mid)
  corner(px[b], mid, px[b] + r, mid, px[b], mid + r)
  out.push({ x: px[b], y: py[b] - endB })
  return [out]
}

/** 折线按总长取 [t0, t1] 那一截，拆成线段。 */
function slicePieces(pieces: readonly SamplePt[][], t0: number, t1: number): { x0: number; y0: number; x1: number; y1: number }[] {
  const segs = pieces.flatMap((p) => p.slice(1).map((q, i) => ({ x0: p[i].x, y0: p[i].y, x1: q.x, y1: q.y })))
  const total = segs.reduce((sum, s) => sum + Math.hypot(s.x1 - s.x0, s.y1 - s.y0), 0)
  const out: { x0: number; y0: number; x1: number; y1: number }[] = []
  let at = 0
  for (const s of segs) {
    const d = Math.hypot(s.x1 - s.x0, s.y1 - s.y0)
    const u0 = Math.max(0, (t0 * total - at) / (d || 1))
    const u1 = Math.min(1, (t1 * total - at) / (d || 1))
    if (d > 0 && u1 > u0) out.push({ x0: s.x0 + (s.x1 - s.x0) * u0, y0: s.y0 + (s.y1 - s.y0) * u0, x1: s.x0 + (s.x1 - s.x0) * u1, y1: s.y0 + (s.y1 - s.y0) * u1 })
    at += d
  }
  return out
}

/** 视口中央是哪个学科（galaxy 下标），没有为 -1。 */
export function centreGalaxy(scene: SceneData, frame: SceneFrame): number {
  const galaxies = scene.galaxies ?? []
  const mid = (frame.viewport.width / 2 - frame.ox) / frame.scale
  let best = -1
  let bestGap = Infinity
  galaxies.forEach((galaxy, g) => {
    const shift = frame.galaxyShift?.[g] ?? 0
    const x0 = galaxy.x0 + shift
    const x1 = galaxy.x1 + shift
    const gap = mid < x0 ? x0 - mid : mid > x1 ? mid - x1 : 0
    if (gap < bestGap) {
      bestGap = gap
      best = g
    }
  })
  return best
}

/** 学科视图底部的行星地平线；返回画的是哪颗行星。 */
export function drawHorizon(ctx: CanvasRenderingContext2D, scene: SceneData, frame: SceneFrame, ink: FlatInk): string | null {
  if (!scene.figures?.length || frame.pastPanorama === undefined) return null
  // 样稿 C：一行铺开时倍率更大，行星地平线照旧留着。
  const alpha = SAMPLE.wrap === 'C' ? 1 : 1 - ramp(frame.pastPanorama, HORIZON.out)
  if (alpha <= 0.01) return null
  const g = centreGalaxy(scene, frame)
  if (g < 0) return null
  const galaxy = scene.galaxies![g]
  const body = planetOrMoon(galaxy.subjectId, galaxy.name)
  const tone = ink.planets[body]
  if (!tone) return null
  const { width, height } = frame.viewport
  const { cx, cy, r, rise } = horizonCircle(width, height)
  ctx.save()
  ctx.globalAlpha = alpha * galaxy.dim
  const disc = (radius: number, fill: string, drop = 0) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(cx, cy + drop, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  // 暗边、亮面、本色、条带、背光面：一层层纯色圆。
  disc(r + HORIZON.rim, tone.dark)
  disc(r, tone.light)
  disc(r, tone.base, rise * 0.12)
  disc(r - rise * 0.4, tone.band, rise * 0.12)
  disc(r - rise * 0.62, tone.base, rise * 0.12)
  disc(r - rise * 0.8, tone.dark, rise * 0.12)
  ctx.restore()
  return body
}

/** 卡 137：画布上的四语文字，键在 starmap:canvas137。 */
export function canvasText(t: (key: string) => string): CanvasText {
  return {
    collected: t('canvas137.collected'),
    locked: t('canvas137.locked'),
  }
}
