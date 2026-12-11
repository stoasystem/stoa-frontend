/*
 * 卡 137：星座天空的星、提醒动效与描金。
 *
 *   星      六种状态各一个形状（glyph.ts 的 STATE_GLYPH），纯色硬边。
 *   常驻    对准的星座里眼下该去的那一颗慢慢呼吸（只此一颗，卡 137 补）；推荐的星虚线环缓转、每个周期闪一次四芒光；
 *           第 1 级未开始星座的起点信标。减少动态效果时都画成静态的加粗环。时长与缓动取 lib/attention.ts 的 ATTN
 *           与 motionPolicy 的 BREATHE。
 *   一次性  刚点亮的星白闪加光芒；它所在星座的金线描一遍；整座收集完成时按星序逐段描金；
 *           它解锁的星随后亮起来，金线从它描过去（卡 137 补，ATTN.unlock）。
 *
 * 不画模糊、光晕和渐变。
 */
import { ATTN, ATTN_MAX_LIVE } from '@/lib/attention'
import { BREATHE, cubicBezier } from '@/features/starmap/motion/motionPolicy'
import { crispWidth, progressArc, STATE_GLYPH } from '@/features/starmap/render/glyph'
import { figurePoint, segmentLook, trimSegment } from '@/features/starmap/render/constellations'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, type FlatInk, type SceneData, type SceneFrame, type StarMapTheme } from '@/features/starmap/render/types'

/** 从 CSS 的 cubic-bezier(...) 取缓动函数；认不出时线性。 */
export function easeOf(css: string): (t: number) => number {
  const numbers = /cubic-bezier\(([^)]+)\)/.exec(css)?.[1].split(',').map(Number)
  if (!numbers || numbers.length !== 4 || numbers.some((n) => !Number.isFinite(n))) return (t) => t
  return cubicBezier(numbers[0], numbers[1], numbers[2], numbers[3])
}

const beaconEase = easeOf(ATTN.beacon.ease)
const sparkEase = easeOf(ATTN.spark.ease)
const flareEase = easeOf(ATTN.flare.ease)
const unlockEase = easeOf(ATTN.unlock.ease)

/** 线宽：按框的比例，不细于 STATE_GLYPH.minStroke。 */
const stroke = (share: number, box: number) => Math.max(STATE_GLYPH.minStroke, share * box)

/** 四芒星：尖到圆心 tip，腰是 tip 的 waist 倍。 */
export function sparklePath(ctx: CanvasRenderingContext2D, x: number, y: number, tip: number, waist: number) {
  const k = tip * waist
  ctx.beginPath()
  ctx.moveTo(x, y - tip)
  ctx.lineTo(x + k, y - k)
  ctx.lineTo(x + tip, y)
  ctx.lineTo(x + k, y + k)
  ctx.lineTo(x, y + tip)
  ctx.lineTo(x - k, y + k)
  ctx.lineTo(x - tip, y)
  ctx.lineTo(x - k, y - k)
  ctx.closePath()
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2)
}

/**
 * 一颗星的形状，画在 (x, y)，框边长 box px。state 是 STATE_*；review 该复习（只对点亮的星）；
 * recommended 只画中间的空心圆，外面的虚线环由 drawLiveMarks 画（它会转）。
 * progress 是学习中的星的课程完成比例；dpr 给出时线宽对齐设备像素。
 */
export function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  box: number,
  state: number,
  review: boolean,
  alpha: number,
  theme: StarMapTheme,
  ink: FlatInk,
  progress = 0,
  dpr?: number,
) {
  if (alpha < 0.01) return
  const g = STATE_GLYPH
  const line = (share: number) => crispWidth(stroke(share, box), dpr)
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.setLineDash([])
  if (state === STATE_LIT) {
    ctx.fillStyle = theme.lit
    sparklePath(ctx, x, y, g.lit.tip * box, g.lit.waist)
    ctx.fill()
    ctx.fillStyle = ink.litCore
    circle(ctx, x, y, Math.max(1, g.lit.core * box))
    ctx.fill()
    if (review) {
      const off = g.review.offset * box
      ctx.fillStyle = theme.text
      ctx.strokeStyle = theme.sky
      ctx.lineWidth = line(g.review.outline)
      circle(ctx, x + off, y - off, Math.max(1.5, g.review.radius * box))
      ctx.stroke()
      ctx.fill()
    }
  } else if (state === STATE_IN_PROGRESS) {
    const r = g.inProgress.ring * box
    ctx.fillStyle = ink.starFill
    ctx.strokeStyle = ink.lineProgress
    ctx.lineWidth = line(g.inProgress.width)
    circle(ctx, x, y, r)
    ctx.fill()
    ctx.stroke()
    const arc = progressArc(progress)
    if (arc.to > arc.from) {
      ctx.strokeStyle = theme.lit
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(x, y, r, arc.from, arc.to)
      ctx.stroke()
      ctx.lineCap = 'butt'
    }
    ctx.fillStyle = theme.lit
    circle(ctx, x, y, g.inProgress.core * box)
    ctx.fill()
  } else if (state === STATE_READY) {
    ctx.fillStyle = ink.starFill
    ctx.strokeStyle = theme.text
    ctx.lineWidth = line(g.ready.width)
    circle(ctx, x, y, Math.max(2, g.ready.ring * box))
    ctx.fill()
    ctx.stroke()
  } else {
    ctx.fillStyle = ink.starLocked
    circle(ctx, x, y, Math.max(1.5, g.waiting.dot * box))
    ctx.fill()
  }
}

/** 一颗星画出来伸到圆心多远，px：名字与它保持距离。 */
export function starReach(box: number, state: number, recommended: boolean): number {
  const g = STATE_GLYPH
  if (recommended) return g.recommended.ring * box + 1
  if (state === STATE_LIT) return g.lit.tip * box
  if (state === STATE_IN_PROGRESS) return g.inProgress.ring * box + 1
  if (state === STATE_READY) return g.ready.ring * box + 1
  return g.waiting.dot * box
}

/** 呼吸时淡金面的最大不透明度：一层平涂，不是光晕。 */
const BREATHE_GLOW = 0.16

/** 画布上常驻动效的种类，按优先级：学习中的呼吸、推荐与起点信标、首次落地圈住的星座。 */
export const LIVE_KINDS = ['breathe', 'guide', 'mark'] as const
export type LiveKind = (typeof LIVE_KINDS)[number]

/** 屏上有的常驻动效里，按优先级留前 max 类在动，其余画成静态。 */
export function liveKinds(present: Readonly<Record<LiveKind, boolean>>, max: number = ATTN_MAX_LIVE): LiveKind[] {
  return LIVE_KINDS.filter((kind) => present[kind]).slice(0, Math.max(0, max))
}

/** 一个周期里走到哪：0..1。 */
const phase = (time: number, period: number, offset = 0) => (((time + offset) % period) + period) % period / period

/**
 * 常驻的提醒：学习中的星呼吸环，推荐的星转动的虚线环与周期的四芒光，起点信标。
 * stars 是要画的星下标与框大小；beacons 是起点星。still 时一律静态加粗环。
 */
export function drawLiveMarks(
  ctx: CanvasRenderingContext2D,
  frame: SceneFrame,
  theme: StarMapTheme,
  marks: { breathe: readonly number[]; recommended: readonly number[]; beacons: readonly number[] },
  boxOf: (i: number) => number,
  alphaOf: (i: number) => number,
  beaconShare = 1,
) {
  const attention = frame.attention
  const time = attention?.time ?? 0
  const allStill = attention?.still ?? true
  // 超出限额的种类画成静态；没给 live 时按全部在动。
  const moving = (kind: LiveKind) => !allStill && (attention?.live ? attention.live.includes(kind) : true)
  const { x, y } = frame
  ctx.save()
  ctx.strokeStyle = theme.lit
  ctx.fillStyle = theme.lit
  ctx.lineCap = 'round'
  const stillBreathe = !moving('breathe')
  const stillGuide = !moving('guide')
  for (const i of marks.breathe) {
    const box = boxOf(i)
    const base = STATE_GLYPH.inProgress.ring * box
    const a = alphaOf(i)
    if (stillBreathe) {
      // 卡 138 B：静态环用淡金，整圈实金会被读成进度已满。
      ctx.globalAlpha = a
      ctx.strokeStyle = theme.flat?.lineProgress ?? theme.lit
      ctx.lineWidth = ATTN.still.stroke
      ctx.setLineDash([])
      circle(ctx, x[i], y[i], base + ATTN.still.gap + ATTN.still.stroke)
      ctx.stroke()
      ctx.strokeStyle = theme.lit
      continue
    }
    // 卡 137 补：慢慢地一涨一落（BREATHE 的周期，余弦起伏），不再一圈圈向外散：淡金的面与环一起涨到 ATTN.breathe.scale 倍。
    const swell = 0.5 - 0.5 * Math.cos(phase(time, BREATHE.periodMs) * Math.PI * 2)
    const r = base * (1 + (ATTN.breathe.scale - 1) * swell)
    ctx.globalAlpha = a * BREATHE_GLOW * swell
    circle(ctx, x[i], y[i], r)
    ctx.fill()
    ctx.globalAlpha = a * ATTN.breathe.opacity * (0.35 + 0.65 * swell)
    ctx.lineWidth = stroke(STATE_GLYPH.inProgress.width, box)
    ctx.setLineDash([])
    circle(ctx, x[i], y[i], r)
    ctx.stroke()
  }
  for (const i of marks.recommended) {
    const box = boxOf(i)
    const g = STATE_GLYPH.recommended
    const r = g.ring * box
    const a = alphaOf(i)
    const dash = [Math.max(2, g.dash[0] * box), Math.max(2, g.dash[1] * box)]
    ctx.globalAlpha = a * 0.95
    ctx.lineWidth = stillGuide ? ATTN.still.stroke : stroke(g.width, box)
    ctx.setLineDash(dash)
    // 虚线环转：12 秒一圈。
    const turn = stillGuide ? 0 : phase(time, ATTN.turn.period) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(x[i], y[i], r, turn, turn + Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    if (!stillGuide) {
      // 每个周期闪一次四芒光：0 → 1 → 0。
      const p = phase(time, ATTN.spark.period) * ATTN.spark.period
      if (p < ATTN.spark.flash) {
        const half = ATTN.spark.flash / 2
        const amount = sparkEase(p < half ? p / half : (ATTN.spark.flash - p) / half)
        ctx.globalAlpha = a * amount
        sparklePath(ctx, x[i], y[i], r * 1.45, 0.12)
        ctx.fill()
      }
    }
  }
  for (const i of marks.beacons) {
    const box = Math.max(10, boxOf(i))
    const a = alphaOf(i) * beaconShare
    const dot = STATE_GLYPH.ready.ring * box * ATTN.beacon.dot
    ctx.setLineDash([])
    if (stillGuide) {
      ctx.globalAlpha = a
      ctx.lineWidth = ATTN.still.stroke
      for (let k = 1; k <= ATTN.beacon.rings; k += 1) {
        circle(ctx, x[i], y[i], dot + k * (ATTN.still.gap + ATTN.still.stroke * 2))
        ctx.stroke()
      }
      continue
    }
    // 两圈细环错开半个周期向外扩散；中间的点随之微微脉动。
    for (let k = 0; k < ATTN.beacon.rings; k += 1) {
      const t = beaconEase(phase(time, ATTN.beacon.period, (k * ATTN.beacon.period) / ATTN.beacon.rings))
      ctx.globalAlpha = a * ATTN.beacon.opacity * (1 - t)
      ctx.lineWidth = 1.2
      circle(ctx, x[i], y[i], dot * (1 + (ATTN.beacon.scale - 1) * t) + 2)
      ctx.stroke()
    }
    const swell = 0.5 - 0.5 * Math.cos(phase(time, ATTN.beacon.period) * Math.PI * 2)
    ctx.globalAlpha = a * (0.75 + 0.25 * swell)
    circle(ctx, x[i], y[i], dot * 0.55)
    ctx.fill()
  }
  ctx.restore()
}

/** 刚点亮的星：白闪加八道金色光芒，t 为 0..1。 */
export function drawFlashes(ctx: CanvasRenderingContext2D, frame: SceneFrame, theme: StarMapTheme, boxOf: (i: number) => number) {
  const flashes = frame.attention?.flashes ?? []
  if (flashes.length === 0) return
  ctx.save()
  ctx.lineCap = 'round'
  for (const { star, t } of flashes) {
    const box = boxOf(star)
    const e = flareEase(t)
    const px = frame.x[star]
    const py = frame.y[star]
    ctx.globalAlpha = Math.max(0, 1 - e) * 0.9
    ctx.fillStyle = theme.text
    circle(ctx, px, py, box * (0.25 + 0.45 * e))
    ctx.fill()
    ctx.strokeStyle = theme.lit
    ctx.lineWidth = Math.max(1.2, box * 0.06)
    ctx.globalAlpha = Math.max(0, 1 - e)
    for (let k = 0; k < 8; k += 1) {
      const angle = (k * Math.PI) / 4
      const inner = box * (0.45 + 0.4 * e)
      const outer = inner + box * (k % 2 === 0 ? 0.45 : 0.25) * (1 - 0.4 * e)
      ctx.beginPath()
      ctx.moveTo(px + Math.cos(angle) * inner, py + Math.sin(angle) * inner)
      ctx.lineTo(px + Math.cos(angle) * outer, py + Math.sin(angle) * outer)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/**
 * 星座连线描金：刚点亮一颗星时它所在星座的金线从头描一遍；收集完成时按星序逐段描金
 * （每段 ATTN.collect.step），最后整座加粗一下。画在已有的连线之上。
 */
export function drawLineDraws(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  theme: StarMapTheme,
  widthOf: (lit: boolean) => number,
  /** 卡 138 B：线头离星心多远，与连线同样留缝；不给时画到星心。 */
  endOf?: (star: number) => number,
) {
  const draws = frame.attention?.draws ?? []
  if (draws.length === 0 || !scene.figures?.length) return
  const number = scene.starNumber
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = theme.lit
  ctx.setLineDash([])
  for (const draw of draws) {
    for (const figure of scene.figures) {
      if (figure.nebula !== draw.nebula) continue
      const segs: { a: number; b: number; order: number }[] = []
      for (let s = 0; s + 1 < figure.segments.length; s += 2) {
        const a = figure.segments[s]
        const b = figure.segments[s + 1]
        if (segmentLook(scene.state, figure.star[a], figure.star[b]) !== 'lit') continue
        const rank = (k: number) => (figure.star[k] >= 0 && number ? number[figure.star[k]] || 999 : 999)
        // 从序号小的一端描向大的一端。
        const [from, to] = rank(a) <= rank(b) ? [a, b] : [b, a]
        segs.push({ a: from, b: to, order: Math.max(rank(a), rank(b)) })
      }
      segs.sort((p, q) => p.order - q.order)
      const total = segs.length * ATTN.collect.step
      segs.forEach((seg, j) => {
        let p: number
        if (draw.collect) p = Math.max(0, Math.min(1, (draw.ms - j * ATTN.collect.step) / ATTN.collect.step))
        else p = Math.min(1, draw.ms / (ATTN.flare.duration * 0.7))
        if (p <= 0) return
        const [fx, fy] = figurePoint(figure, seg.a, frame)
        const [tx, ty] = figurePoint(figure, seg.b, frame)
        const cut = endOf ? trimSegment(fx, fy, tx, ty, endOf(figure.star[seg.a]), endOf(figure.star[seg.b])) : { x0: fx, y0: fy, x1: tx, y1: ty }
        if (!cut) return
        const { x0: ax, y0: ay, x1: bx, y1: by } = cut
        const fade = draw.collect ? 1 : 1 - Math.max(0, (draw.ms - ATTN.flare.duration * 0.7) / (ATTN.flare.duration * 0.3))
        // 收集完成的收尾：整座线宽 2 → 3 → 2 一次。
        const tail = draw.collect && draw.ms > total ? Math.sin(Math.min(1, (draw.ms - total) / ATTN.flare.duration) * Math.PI) : 0
        ctx.globalAlpha = Math.max(0, fade)
        ctx.lineWidth = widthOf(true) * (1 + 0.5 * tail)
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(ax + (bx - ax) * p, ay + (by - ay) * p)
        ctx.stroke()
      })
    }
  }
  ctx.restore()
}

/** 一次解锁在 ms 时走到哪：金线描了多少（没有线为 0），亮起来的进度（还没到为 -1）。 */
export function unlockPhase(ms: number, withLine: boolean): { line: number; ignite: number } {
  const u = ATTN.unlock
  const drawFrom = u.delay
  const igniteFrom = withLine ? u.delay + u.draw : u.delay
  const line = withLine ? Math.max(0, Math.min(1, (ms - drawFrom) / u.draw)) : 0
  const ignite = ms < igniteFrom ? -1 : Math.min(1, (ms - igniteFrom) / u.ignite)
  return { line, ignite }
}

/** 一次解锁从开始到播完的毫秒数。 */
export function unlockMs(withLine: boolean): number {
  const u = ATTN.unlock
  return u.delay + (withLine ? u.draw : 0) + u.ignite
}

/**
 * 解锁的星这一帧怎么画：亮起来之前（ignite < 0）仍画成等待中的小点（waiting），亮起来时从 0.55 倍放大到原样（grow）。
 * 不在解锁里的星不在表里。
 */
export function unlockLooks(frame: Pick<SceneFrame, 'attention'>): Map<number, { waiting: boolean; grow: number }> {
  const looks = new Map<number, { waiting: boolean; grow: number }>()
  for (const { from, star, ms } of frame.attention?.unlocks ?? []) {
    const { ignite } = unlockPhase(ms, from >= 0)
    looks.set(star, ignite < 0 ? { waiting: true, grow: 1 } : { waiting: false, grow: 0.55 + 0.45 * unlockEase(ignite) })
  }
  return looks
}

/** 一点在不在 width × height 的屏上。 */
const onScreen = (x: number, y: number, width: number, height: number) => x >= 0 && y >= 0 && x <= width && y <= height

/**
 * 卡 137 补：解锁的金线，从点亮的星描向它解锁的星；亮起来时淡去。画在连线之上、星之下。
 * 两头都在屏上才画：解锁的星在屏外（多半在别的星座）时，一条伸出屏去的线说不清它通到哪里；
 * 屏内的星照样亮起来（drawUnlockIgnites）。
 */
export function drawUnlockLines(
  ctx: CanvasRenderingContext2D,
  frame: SceneFrame,
  theme: StarMapTheme,
  lineWidth: number,
  endOf: (star: number) => number,
  screen: { width: number; height: number },
) {
  const unlocks = frame.attention?.unlocks ?? []
  if (unlocks.length === 0) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = theme.lit
  ctx.lineWidth = lineWidth
  ctx.setLineDash([])
  for (const { from, star, ms } of unlocks) {
    if (from < 0) continue
    if (!onScreen(frame.x[from], frame.y[from], screen.width, screen.height) || !onScreen(frame.x[star], frame.y[star], screen.width, screen.height)) continue
    const { line, ignite } = unlockPhase(ms, true)
    if (line <= 0) continue
    const cut = trimSegment(frame.x[from], frame.y[from], frame.x[star], frame.y[star], endOf(from), endOf(star))
    if (!cut) continue
    const p = unlockEase(line)
    ctx.globalAlpha = ignite < 0 ? 1 : Math.max(0, 1 - ignite)
    ctx.beginPath()
    ctx.moveTo(cut.x0, cut.y0)
    ctx.lineTo(cut.x0 + (cut.x1 - cut.x0) * p, cut.y0 + (cut.y1 - cut.y0) * p)
    ctx.stroke()
  }
  ctx.restore()
}

/** 卡 137 补：解锁的星亮起来：一层淡金的面一闪，一圈金环向外散开、淡去。画在星之上。 */
export function drawUnlockIgnites(ctx: CanvasRenderingContext2D, frame: SceneFrame, theme: StarMapTheme, boxOf: (i: number) => number) {
  const unlocks = frame.attention?.unlocks ?? []
  if (unlocks.length === 0) return
  ctx.save()
  ctx.strokeStyle = theme.lit
  ctx.fillStyle = theme.lit
  ctx.setLineDash([])
  for (const { from, star, ms } of unlocks) {
    const { ignite } = unlockPhase(ms, from >= 0)
    if (ignite < 0 || ignite >= 1) continue
    const box = boxOf(star)
    const e = unlockEase(ignite)
    const px = frame.x[star]
    const py = frame.y[star]
    ctx.globalAlpha = 0.35 * Math.sin(Math.PI * Math.min(1, ignite * 1.6))
    circle(ctx, px, py, STATE_GLYPH.inProgress.ring * box * (0.8 + 0.4 * e))
    ctx.fill()
    ctx.globalAlpha = 0.9 * (1 - e)
    ctx.lineWidth = stroke(STATE_GLYPH.inProgress.width, box)
    circle(ctx, px, py, STATE_GLYPH.ready.ring * box * (1 + (ATTN.ripple.scale - 1) * e))
    ctx.stroke()
  }
  ctx.restore()
}
