/*
 * 卡 136：真实星座的扁平画法。
 *
 *   连线      两端都点亮的段为金色实线；一端点亮、一端学习中为金色虚线（下一步）；其余暗线。
 *   连线星    不是知识点的连线星画成小暗点；借来的暗星未点亮时是虚线小圈，点亮后用细虚线挂到最近的连线星。
 *   地平线    学科视图底部一段该学科行星的弧面，纯色块，拉近后退场。
 *   星座名    进入天区后在星座下方写主题名与星座名，与星名一起避让。
 *
 * 不画任何模糊、光晕、渐变。
 */
import { STATE_IN_PROGRESS, STATE_LIT, type CanvasText, type FlatInk, type SceneData, type SceneFigure, type SceneFrame } from '@/features/starmap/render/types'
import { ramp, type Ramp } from '@/features/starmap/view/semanticZoom'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'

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

/** 星座名的显隐：学科全景不写，进入天区后写出。 */
export const FIGURE_NAMES: Ramp = [1.3, 1.75]

/** 地平线：高度占视口比例与上限，拉近到 out 时退场。 */
export const HORIZON = { share: 0.1, maxPx: 96, minPx: 40, rim: 5, out: [1.4, 2.2] as Ramp, radius: 2.4 } as const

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
 * `segments` 收集画上去的线段，星名据此避让。
 */
export function drawFigures(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  ink: FlatInk,
  dim: (nebula: number) => number,
  segments?: { x0: number; y0: number; x1: number; y1: number }[],
): FigureStats {
  const stats: FigureStats = { figures: 0, segments: 0, litSegments: 0, dots: 0, tethers: 0 }
  const figures = scene.figures
  if (!figures?.length) return stats
  const { width, height } = frame.viewport
  const near = ramp(frame.glyphSize, FIGURE_LOOK.near)
  const lineWidth = FIGURE_LOOK.line.width + (FIGURE_LOOK.line.widthNear - FIGURE_LOOK.line.width) * near
  const litWidth = FIGURE_LOOK.line.lit + (FIGURE_LOOK.line.litNear - FIGURE_LOOK.line.lit) * near
  const pad = 24
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const figure of figures) {
    const box = figureBox(figure, frame)
    if (box.x1 + pad < 0 || box.y1 + pad < 0 || box.x0 - pad > width || box.y0 - pad > height) continue
    stats.figures += 1
    const alpha = dim(figure.nebula)
    const n = figure.mapX.length
    const px = new Float32Array(n)
    const py = new Float32Array(n)
    for (let k = 0; k < n; k += 1) [px[k], py[k]] = figurePoint(figure, k, frame)
    const starOf = (k: number) => figure.star[k]
    // 暗线一笔画完，再画金线。
    for (const look of ['dark', 'next', 'lit'] as const) {
      ctx.beginPath()
      let any = false
      for (let s = 0; s + 1 < figure.segments.length; s += 2) {
        const a = figure.segments[s]
        const b = figure.segments[s + 1]
        if (segmentLook(scene.state, starOf(a), starOf(b)) !== look) continue
        ctx.moveTo(px[a], py[a])
        ctx.lineTo(px[b], py[b])
        segments?.push({ x0: px[a], y0: py[a], x1: px[b], y1: py[b] })
        any = true
        stats.segments += 1
        if (look === 'lit') stats.litSegments += 1
      }
      if (!any) continue
      ctx.globalAlpha = alpha
      ctx.strokeStyle = look === 'dark' ? ink.line : ink.lineLit
      ctx.lineWidth = look === 'dark' ? lineWidth : litWidth
      ctx.setLineDash(look === 'next' ? [...FIGURE_LOOK.dash] : [])
      ctx.stroke()
    }
    // 点亮的借星挂到最近的连线星。
    ctx.setLineDash([...FIGURE_LOOK.tetherDash])
    ctx.lineWidth = 1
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
    // 不是知识点的连线星：小暗点，按星等。
    ctx.fillStyle = ink.figureDot
    for (let k = 0; k < n; k += 1) {
      if (starOf(k) >= 0 || figure.kind[k] !== 0) continue
      const bright = Math.max(0, Math.min(1, (5.5 - figure.mag[k]) / 4))
      const r = (FIGURE_LOOK.dot.min + (FIGURE_LOOK.dot.max - FIGURE_LOOK.dot.min) * near) * (0.75 + 0.5 * bright)
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(px[k], py[k], r, 0, Math.PI * 2)
      ctx.fill()
      stats.dots += 1
    }
  }
  ctx.restore()
  return stats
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
  const alpha = 1 - ramp(frame.pastPanorama, HORIZON.out)
  if (alpha <= 0.01) return null
  const g = centreGalaxy(scene, frame)
  if (g < 0) return null
  const galaxy = scene.galaxies![g]
  const body = planetOrMoon(galaxy.subjectId, galaxy.name)
  const tone = ink.planets[body]
  if (!tone) return null
  const { width, height } = frame.viewport
  const rise = Math.max(HORIZON.minPx, Math.min(HORIZON.maxPx, height * HORIZON.share))
  const r = Math.max(width, height) * HORIZON.radius
  const cx = width / 2
  const top = height - rise
  const cy = top + r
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
    startHere: t('canvas137.startHere'),
    collected: t('canvas137.collected'),
    locked: t('canvas137.locked'),
    lit: t('canvas137.state.lit'),
    inProgress: t('canvas137.state.inProgress'),
    ready: t('canvas137.state.ready'),
    recommended: t('canvas137.state.recommended'),
    waiting: t('canvas137.state.waiting'),
  }
}
