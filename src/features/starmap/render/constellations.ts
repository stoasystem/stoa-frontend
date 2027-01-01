/*
 * 卡 136：真实星座的扁平画法。
 *
 *   连线      卡 138 B：底层一道背景色粗描边，上层细线，在星外留缝不穿星；两端都点亮实金，
 *             通往学习中那颗淡金底上实金按进度推进，可学亮灰实线，有未解锁一端暗灰点线。
 *             学习路线多一条规则（legIsGold）：进入点亮的星的那一段是金色，不管前一颗。
 *   学习路线  每行从左到右；换行的那一段从行尾向下，沿两行之间的空当绕回左端（routeLeg，#872）。
 *             对准的星座上，光沿它走一遍、再递给眼下那颗（src/motion 的 guide）；减少动态效果时每段一个箭头。
 *   连线星    不是知识点的连线星画成小暗点；借来的暗星未点亮时是虚线小圈，点亮后用细虚线挂到最近的连线星。
 *   地平线    学科视图底部一段该学科行星的弧面，纯色块，拉近后退场。
 *   星座名    进入天区后在星座下方写主题名与点亮数，与星名一起避让。
 *
 * 不画任何模糊、光晕、渐变。
 */
import { STATE_IN_PROGRESS, STATE_LIT, STATE_WAITING, type CanvasText, type FlatInk, type SceneData, type SceneFigure, type SceneFrame } from '@/features/starmap/render/types'
import { ramp, type Ramp } from '@/features/starmap/view/semanticZoom'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { crispWidth } from '@/features/starmap/render/glyph'
import { withAlpha } from '@/features/starmap/render/flatInk'
import { parseColour } from '@/features/starmap/render/labelType'
import { drawRouteArrows, igniteAt, measurePath, pathAt, pathBetween, type PathPoint } from '@/motion'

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
  /** 卡 140：推荐路线从先到后由细暗到粗亮；没有光流的星座（转盘上）光点沿通向下一颗的那段流动。corner：回折线的圆角。 */
  route: { width: [0.35, 1.9] as Ramp, alpha: [0.25, 1] as Ramp, corner: 18, flowPeriod: 1800, flowDot: 1.5 },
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

/**
 * 学习路线上的一段是不是整段金色（产品负责人 2026-12-24）：通到的那颗点亮了就是，不管前一颗。
 * 第一颗没有通进来的段。其余照 segmentLine：从点亮的一颗通往学习中那颗，按进度描一截。
 */
export function legIsGold(state: ArrayLike<number>, to: number): boolean {
  return to >= 0 && state[to] === STATE_LIT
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

/** 一条线上从 from 到 to 那一截（按长度的比例），粗细明暗也只取那一截。 */
const cutRamp = ([a, b]: Ramp, from: number, to: number): Ramp => [a + (b - a) * from, a + (b - a) * to]

const mix = (a: number, b: number, t: number) => a + (b - a) * t

type Segment4 = { x0: number; y0: number; x1: number; y1: number }

/** 一段折线拆成线段。 */
const segmentsOf = (points: readonly PathPoint[]): Segment4[] => points.slice(1).map((p, i) => ({ x0: points[i].x, y0: points[i].y, x1: p.x, y1: p.y }))

/** 折线按总长取前 share 那一截。 */
export function pathShare(points: readonly PathPoint[], share: number): PathPoint[] {
  const path = measurePath(points)
  return pathBetween(path, 0, path.total * share)
}

/**
 * 星座里第 a 个点到第 b 个点画出来的那条线，两端各退 ra、rb；重合时为 null。画连线、光流、描金都用它。
 * 学习路线上下一颗在左下方（换行）时是一条圆角折线：向下，从两行之间的空当回到左端，再向下（#872）；其余是直线。
 * px、py 是各点此刻在屏幕上的位置，k 是 lineScale。
 */
export function routeLeg(figure: Pick<SceneFigure, 'mapX' | 'segKind'>, px: ArrayLike<number>, py: ArrayLike<number>, a: number, b: number, ra: number, rb: number, k: number): PathPoint[] | null {
  if (!turnsBack(figure, a, b)) {
    const cut = trimSegment(px[a], py[a], px[b], py[b], ra, rb)
    return cut && [{ x: cut.x0, y: cut.y0 }, { x: cut.x1, y: cut.y1 }]
  }
  // 空当的正中：上一行最低的星与下一行最高的星之间。
  let low = py[a]
  for (let i = a; i > 0 && !turnsBack(figure, i - 1, i); i -= 1) low = Math.max(low, py[i - 1])
  let high = py[b]
  for (let i = b; i + 1 < figure.mapX.length && !turnsBack(figure, i, i + 1); i += 1) high = Math.min(high, py[i + 1])
  const mid = (low + high) / 2
  // 远处两行挨得很近时，线头离星少退一点，至少留下 keep。
  const near = (room: number, r: number) => Math.min(r, Math.max(0, room) * (1 - LINE_LOOK.keep))
  const from = { x: px[a], y: py[a] + near(mid - py[a], ra) }
  const to = { x: px[b], y: py[b] - near(py[b] - mid, rb) }
  const r = Math.max(0, Math.min(LINE_LOOK.route.corner * k, mid - from.y, to.y - mid, (from.x - to.x) / 2))
  const points: PathPoint[] = [from]
  const corner = (x: number, x0: number, y0: number, x1: number, y1: number) => {
    for (let q = 0; q <= CORNER_STEPS; q += 1) {
      const t = q / CORNER_STEPS
      const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t]
      points.push({ x: u * x0 + v * x + w * x1, y: u * y0 + v * mid + w * y1 })
    }
  }
  corner(from.x, from.x, mid - r, from.x - r, mid)
  corner(to.x, to.x + r, mid, to.x, mid + r)
  points.push(to)
  return points
}
const CORNER_STEPS = 10

/** 从第 from 个点沿画出来的线走到第 to 个点，经过哪几颗星（含两端，步数最少的一条）；没有连着为 null。装饰线不算路。 */
export function routeWay(figure: Pick<SceneFigure, 'star' | 'segments' | 'segKind'>, from: number, to: number): number[] | null {
  const came = new Map<number, number>([[from, from]])
  const queue = [from]
  for (const at of queue) {
    if (at === to) break
    for (let s = 0; s * 2 + 1 < figure.segments.length; s += 1) {
      if (figure.segKind?.[s] === 2) continue
      const [a, b] = [figure.segments[s * 2], figure.segments[s * 2 + 1]]
      const next = a === at ? b : b === at ? a : -1
      if (next < 0 || came.has(next) || figure.star[next] < 0) continue
      came.set(next, at)
      queue.push(next)
    }
  }
  if (!came.has(to)) return null
  const way = [to]
  while (way[0] !== from) way.unshift(came.get(way[0])!)
  return way
}
/** 减少动态效果时的箭头，名字离它的中心至少这么远（× lineScale），CSS px。 */
const ARROW_KEEP = 8

/** 学习路线在 a、b 之间换行：b 是下一颗，却在 a 的左边。 */
const turnsBack = (figure: Pick<SceneFigure, 'mapX' | 'segKind'>, a: number, b: number) => figure.segKind !== undefined && b === a + 1 && figure.mapX[b] < figure.mapX[a]

/**
 * 一条由细到粗、由暗到亮的线，一笔画完，弯处也没有接缝。粗细随走过的长度变，是一条带子的两边；
 * 明暗是一道从头到尾的渐变：路线的每一段都只向左下或只向右走，投到头尾连线上不会回头。
 */
function drawTaper(ctx: CanvasRenderingContext2D, points: readonly PathPoint[], colour: string, width: Ramp, alpha: Ramp) {
  const path = measurePath(points)
  if (!(path.total > 0)) return
  const [first, last] = [points[0], points[points.length - 1]]
  const [dx, dy] = [last.x - first.x, last.y - first.y]
  const span = dx * dx + dy * dy
  if (!(span > 0)) return
  const at = (range: Ramp, i: number) => range[0] + ((range[1] - range[0]) * path.at[i]) / path.total
  const ink = ctx.createLinearGradient(first.x, first.y, last.x, last.y)
  let reached = 0
  points.forEach((p, i) => {
    reached = Math.max(reached, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / span))
    ink.addColorStop(reached, withAlpha(colour, at(alpha, i)))
  })
  const side = (sign: 1 | -1) =>
    points.flatMap((p, i) => {
      const [before, after] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
      const length = Math.hypot(after.x - before.x, after.y - before.y)
      if (!(length > 0)) return []
      const half = (sign * at(width, i)) / 2
      return [{ x: p.x - ((after.y - before.y) / length) * half, y: p.y + ((after.x - before.x) / length) * half }]
    })
  ctx.fillStyle = ink
  ctx.beginPath()
  ;[...side(1), ...side(-1).reverse()].forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.closePath()
  ctx.fill()
}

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

/** 一座星座的连线画在哪，不画：按 `frame` 里的星位与 `box` 的星大小，与 `drawFigures` 收集的一致（排星名用）。 */
export function figureLines(figure: SceneFigure, frame: Pick<SceneFrame, 'x' | 'y' | 'ox' | 'oy' | 'scale' | 'galaxyShift'>, box: number, reach: (star: number) => number) {
  const k = lineScale(box)
  const at = Array.from(figure.star, (_, i) => figurePoint(figure, i, frame))
  const [px, py] = [at.map(([x]) => x), at.map(([, y]) => y)]
  const endOf = (i: number) => (figure.star[i] >= 0 ? reach(figure.star[i]) : 0) + LINE_LOOK.gap * k
  return Array.from({ length: figure.segments.length >> 1 }, (_, s) => {
    const [a, b] = [figure.segments[s * 2], figure.segments[s * 2 + 1]]
    return segmentsOf(routeLeg(figure, px, py, a, b, endOf(a), endOf(b), k) ?? [])
  }).flat()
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
 * 对准的星座把它的路线交给 frame.attention.flow 里的光（光由调用者在画完星之后画）。
 */
export function drawFigures(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  ink: FlatInk,
  dim: (nebula: number) => number,
  segments?: { x0: number; y0: number; x1: number; y1: number; arrow?: boolean }[],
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
    // 按画出来的位置算：手机上行距按画布高度拉开，会超出布局外框（#873）。
    const [frameBox, drawnBox] = [figureBox(figure, frame), figureDrawnBox(figure, frame)]
    if (Math.max(frameBox.x1, drawnBox.x1) + pad < 0 || Math.max(frameBox.y1, drawnBox.y1) + pad < 0 || Math.min(frameBox.x0, drawnBox.x0) - pad > width || Math.min(frameBox.y0, drawnBox.y0) - pad > height) continue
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
    const igniting = new Map((frame.attention?.ignitions ?? []).map((ignition) => [ignition.star, ignition]))
    // turn：学习中的那一截金色（粗细一致）变成整段金色（由细到粗）走了多少，0..1；只有正在点亮时不是 0。
    type Drawn = { points: PathPoint[]; look: LineLook; fraction: number; turn: number; kind: number; next: boolean }
    const drawn: Drawn[] = []
    // 卡 140：整座学完时装饰星与装饰线一起亮起。
    let members = 0
    let unlit = 0
    for (let i = 0; i < n; i += 1) {
      const st = starOf(i)
      if (st < 0) continue
      members += 1
      if (scene.state[st] !== STATE_LIT) unlit += 1
    }
    const done = members > 0 && unlit === 0
    // 下一颗与光晕、星名、转盘按钮同一颗（#908）；场景没给时为 -1，不画引路的光点。
    const nextStar = scene.regionNext?.[figure.nebula] ?? -1
    const routed = figure.segKind !== undefined
    for (let s = 0; s + 1 < figure.segments.length; s += 2) {
      const a = figure.segments[s]
      const b = figure.segments[s + 1]
      const kind = figure.segKind?.[s / 2] ?? 0
      let line = segmentLine(scene.state, scene.progress, starOf(a), starOf(b))
      let turn = 0
      if (routed && kind === 0) {
        const ignition = igniting.get(starOf(b))
        if (ignition) {
          // 通到的那颗正在点亮：等它变成四芒星，从已有的那一截金色接着描到头；没有那一截就从前一颗描起。
          const drawnLine = igniteAt('star', ignition.ms).line
          const had = ignition.started ? segmentLine([scene.state[starOf(a)] ?? -1, STATE_IN_PROGRESS], [0, ignition.from], 0, 1).fraction : 0
          line = { look: 'progress', fraction: had + (1 - had) * drawnLine, towardA: false }
          turn = had > 0 ? drawnLine : 1
        } else if (legIsGold(scene.state, starOf(b))) line = { look: 'lit', fraction: 1, towardA: false }
      }
      // 金段从点亮的一端画向学习中那颗：towardA 时把 a、b 对调。推荐路线始终从先到后。
      const [from, to] = line.towardA && !routed ? [b, a] : [a, b]
      const points = routeLeg(figure, px, py, from, to, endOf(from), endOf(to), k)
      if (!points) continue
      const fraction = line.fraction
      drawn.push({ points, look: line.look, fraction, turn, kind, next: routed && kind === 0 && nextStar >= 0 && starOf(b) === nextStar && line.look !== 'lit' })
      segments?.push(...segmentsOf(points))
      stats.segments += 1
      if (line.look === 'lit') stats.litSegments += 1
    }
    const stroke = (list: readonly { points: readonly PathPoint[] }[], colour: string, lineWidth: number, dash: readonly number[] = [], share = 1) => {
      if (list.length === 0) return
      ctx.beginPath()
      for (const { points } of list) points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
      ctx.globalAlpha = alpha * share
      ctx.strokeStyle = colour
      ctx.lineWidth = lineWidth
      ctx.setLineDash(dash)
      ctx.stroke()
    }
    const main = drawn.filter((d) => d.kind === 0)
    const of = (l: LineLook) => main.filter((d) => d.look === l)
    const walkedOf = (list: readonly Drawn[]) => list.filter((d) => d.fraction > 0).map((d) => ({ points: pathShare(d.points, d.fraction) }))
    // 底层：背景色粗描边，先于所有细线。
    stroke(main, ink.lineHalo, wide(LINE_LOOK.halo))
    if (routed) {
      const R = LINE_LOOK.route
      const faint = drawn.filter((d) => d.kind !== 0)
      const gold = faint.filter((d) => done || (d.kind === 1 && d.look === 'lit'))
      stroke(faint.filter((d) => !gold.includes(d)), ink.lineReady, wide(LINE_LOOK.locked * LINE_LOOK.faint.width), [], LINE_LOOK.faint.alpha)
      stroke(gold, ink.lineWalked, wide(LINE_LOOK.locked * LINE_LOOK.faint.width), [], LINE_LOOK.faint.done)
      // 推荐路线：从先到后由细暗到粗亮。
      const taper = (list: readonly Drawn[], colour: string, base: number, from = 0, to = 1, share = 1, even = 0) => {
        if (to - from < 0.001 || share <= 0) return
        ctx.globalAlpha = alpha * share
        // even：离粗细明暗一致的那一截（学习中的金色）还有多近。
        const width = R.width.map((s) => mix(Math.max(1 / (dpr || 1), base * s * k) + FIGURE_HOVER.widthPx * glow, wide(LINE_LOOK.progress), even)) as unknown as Ramp
        const ink = R.alpha.map((a) => mix(a, 1, even)) as unknown as Ramp
        for (const d of list) {
          const path = from > 0 || to < 1 ? measurePath(d.points) : null
          drawTaper(ctx, path ? pathBetween(path, path.total * from, path.total * to) : d.points, colour, cutRamp(width, from, to), cutRamp(ink, from, to))
        }
      }
      const turning = main.filter((d) => d.turn > 0)
      const going = of('progress').filter((d) => d.turn === 0)
      taper([...of('ready'), ...of('locked'), ...going], ink.lineReady, LINE_LOOK.ready)
      for (const d of turning) {
        taper([d], ink.lineReady, LINE_LOOK.ready, 0, d.fraction, 1 - d.turn)
        taper([d], ink.lineReady, LINE_LOOK.ready, d.fraction, 1)
      }
      taper(of('lit'), ink.lineWalked, LINE_LOOK.lit)
      for (const d of turning) taper([d], ink.lineWalked, LINE_LOOK.lit, 0, d.fraction, 1, 1 - d.turn)
      stroke(walkedOf(going), ink.lineWalked, wide(LINE_LOOK.progress))
      ctx.setLineDash([])
      const flow = frame.attention?.flow
      const light = flow?.lights.get(figure.nebula)
      const focused = flow?.focus === figure.nebula
      const legs = main.map((d) => d.points)
      if (light) {
        // 眼下该去的那颗（金色光晕在它身上）；全点亮了没有。
        const at = Array.from({ length: n }, (_, i) => starOf(i))
        const current = nextStar >= 0 ? at.indexOf(nextStar) : -1
        light.lay({
          legs,
          current,
          stops: at.map((star, i) => ({
            x: px[i],
            y: py[i],
            r: Math.max(2, reach(star) - 2 * k),
            ring: scene.state[star] !== STATE_LIT,
            busy: i === current,
            paint: (c, energy) => look?.sparkle?.(c, star, energy),
          })),
        })
      } else if (focused && frame.attention!.still) {
        drawRouteArrows(ctx, legs, (i) => (main[i].look === 'lit' ? ink.lineWalked : ink.starRing), { scale: k, alpha })
        // 星名也避开箭头：箭头正中横着的一小段。
        for (const leg of legs) {
          const path = measurePath(leg)
          const p = pathAt(path, path.total / 2)
          const half = ARROW_KEEP * k
          segments?.push({ x0: p.x - p.uy * half, y0: p.y + p.ux * half, x1: p.x + p.uy * half, y1: p.y - p.ux * half, arrow: true })
        }
      } else if (!focused) {
        // 光点沿通向下一颗的那段流动；减少动态效果时停在中点。
        const moving = frame.attention && !frame.attention.still
        const t = moving ? ((frame.attention!.time % R.flowPeriod) + R.flowPeriod) % R.flowPeriod / R.flowPeriod : 0.5
        ctx.fillStyle = ink.lineWalked
        for (const d of main) {
          if (!d.next) continue
          const path = measurePath(d.points)
          const p = pathAt(path, path.total * t)
          ctx.globalAlpha = alpha * (moving ? Math.sin(t * Math.PI) : 1)
          ctx.beginPath()
          ctx.arc(p.x, p.y, R.flowDot * k, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    } else {
      stroke(of('locked'), ink.lineLocked, wide(LINE_LOOK.locked), LINE_LOOK.lockedDash.map((d) => d * k))
      stroke(of('ready'), ink.lineReady, wide(LINE_LOOK.ready))
      const going = of('progress')
      stroke(going, ink.lineProgress, wide(LINE_LOOK.progressTrack))
      stroke(walkedOf(going), ink.lineWalked, wide(LINE_LOOK.progress))
      stroke(of('lit'), ink.lineWalked, wide(LINE_LOOK.lit))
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

/** 视口中央是哪个学科（galaxy 下标，没有为 -1）；正从它转到隔壁那一科时（中央在两科之间），还有隔壁是哪个、走到了几分（0 到 0.5）。 */
function centreGalaxies(scene: SceneData, frame: SceneFrame): { g: number; next: number; share: number } {
  const galaxies = scene.galaxies ?? []
  const mid = (frame.viewport.width / 2 - frame.ox) / frame.scale
  let best = -1
  let bestGap = Infinity
  let next = -1
  let nextGap = Infinity
  galaxies.forEach((galaxy, g) => {
    const shift = frame.galaxyShift?.[g] ?? 0
    const x0 = galaxy.x0 + shift
    const x1 = galaxy.x1 + shift
    const gap = mid < x0 ? x0 - mid : mid > x1 ? mid - x1 : 0
    if (gap < bestGap) {
      next = best
      nextGap = bestGap
      bestGap = gap
      best = g
    } else if (gap < nextGap) {
      nextGap = gap
      next = g
    }
  })
  return { g: best, next, share: next < 0 || bestGap === 0 ? 0 : bestGap / (bestGap + nextGap) }
}

/** 地平线上混着的行星，自下而上：哪一科的，盖上来几分。 */
export type HorizonPlanets = readonly { g: number; alpha: number }[]

/**
 * 学科视图底部的行星地平线；返回画的是哪颗行星，和混着的各颗。
 * `before`：隔得远的跳转开始时画着的各颗，新的从它们上面盖过来（`frame.handover`）。
 */
export function drawHorizon(ctx: CanvasRenderingContext2D, scene: SceneData, frame: SceneFrame, ink: FlatInk, before: HorizonPlanets = []): { body: string | null; planets: HorizonPlanets } {
  const none = { body: null, planets: [] }
  if (!scene.figures?.length || frame.pastPanorama === undefined) return none
  const alpha = 1 - ramp(frame.pastPanorama, HORIZON.out)
  if (alpha <= 0.01) return none
  const { g, next, share } = centreGalaxies(scene, frame)
  if (g < 0) return none
  const jump = frame.handover
  let planets: { g: number; alpha: number }[]
  if (jump && jump.leavingFor >= 0) planets = [{ g: jump.leavingFor, alpha: 1 }]
  else if (share === 0) planets = [{ g, alpha: 1 }]
  else {
    // 转到隔壁那一科的路上，两颗行星的颜色按走到几分混：不跳。谁在上面一路不变。
    const [under, over] = g < next ? [g, next] : [next, g]
    planets = [{ g: under, alpha: 1 }, { g: over, alpha: over === g ? 1 - share : share }]
  }
  if (jump) planets = [...before, ...planets.map((one) => ({ ...one, alpha: one.alpha * jump.under }))]
  // 每颗行星的圆都一样，只有颜色不同：把几颗的颜色按盖上来几分混好，画一颗。逐颗半透明地叠，一层层圆会比两边都亮。
  let look: { tone: PlanetTone; dim: number } | null = null
  let body: string | null = null
  for (const one of planets) {
    const galaxy = scene.galaxies![one.g]
    const own = galaxy && planetOrMoon(galaxy.subjectId, galaxy.name)
    const tone = own && ink.planets[own]
    if (!tone || one.alpha <= 0) continue
    if (body === null || one.g === g) body = own
    look = look ? { tone: mixTones(look.tone, tone, one.alpha), dim: look.dim + (galaxy.dim - look.dim) * one.alpha } : { tone, dim: galaxy.dim }
  }
  if (look) drawPlanet(ctx, frame, look.tone, alpha * look.dim)
  return { body, planets }
}

type PlanetTone = FlatInk['planets'][string]

function mixTones(from: PlanetTone, to: PlanetTone, share: number): PlanetTone {
  if (share >= 1) return to
  const mix = (part: keyof PlanetTone) => {
    const [a, b] = [parseColour(from[part]), parseColour(to[part])]
    return `rgb(${(['r', 'g', 'b'] as const).map((one) => Math.round(a[one] + (b[one] - a[one]) * share)).join(', ')})`
  }
  return { base: mix('base'), light: mix('light'), dark: mix('dark'), band: mix('band') }
}

function drawPlanet(ctx: CanvasRenderingContext2D, frame: SceneFrame, tone: PlanetTone, alpha: number): void {
  const { width, height } = frame.viewport
  const { cx, cy, r, rise } = horizonCircle(width, height)
  ctx.save()
  ctx.globalAlpha = alpha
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
}

/** 卡 137：画布上的四语文字，键在 starmap:canvas137。 */
export function canvasText(t: (key: string) => string): CanvasText {
  return {
    collected: t('canvas137.collected'),
  }
}
