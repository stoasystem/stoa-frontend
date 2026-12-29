/*
 * 卡 137：星座天空的星、提醒动效与描金。
 *
 *   星      六种状态各一个形状（glyph.ts 的 STATE_GLYPH），纯色硬边。
 *   常驻    对准的星座里眼下该去的那一颗慢慢呼吸（只此一颗，卡 137 补）；推荐的星虚线环缓转、每个周期闪一次四芒光；
 *           学习路线上的光（#872，画法在 src/motion/lightFlow.ts）；第 1 级未开始星座的起点信标。一颗星至多一圈环（卡 139 补）：呼吸与静态的信标是一层淡金的面，不描环。
 *           时长与缓动取 lib/attention.ts 的 ATTN
 *           与 motionPolicy 的 BREATHE。
 *   一次性  刚点亮的星在原位从进度环变成四芒星（ignition.ts），通到它的那段线随后描金（constellations.ts）；
 *           整座收集完成时，等它变完再按星序逐段描金；它解锁的星随后亮起来，金线从它描过去（卡 137 补，ATTN.unlock）。
 *
 * 不画模糊、光晕和渐变。
 */
import { withAlpha } from '@/features/starmap/render/flatInk'
import { ATTN, ATTN_MAX_LIVE } from '@/lib/attention'
import { BREATHE, cubicBezier } from '@/features/starmap/motion/motionPolicy'
import { smoothstep, type PathPoint, type RouteMark } from '@/motion'
import { crispWidth, progressArc, STATE_GLYPH } from '@/features/starmap/render/glyph'
import { figurePoint, pathShare, routeLeg, segmentLook, trimSegment } from '@/features/starmap/render/constellations'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, type FlatInk, type SceneData, type SceneFigure, type SceneFrame, type StarMapTheme } from '@/features/starmap/render/types'

/** 从 CSS 的 cubic-bezier(...) 取缓动函数；认不出时线性。 */
export function easeOf(css: string): (t: number) => number {
  const numbers = /cubic-bezier\(([^)]+)\)/.exec(css)?.[1].split(',').map(Number)
  if (!numbers || numbers.length !== 4 || numbers.some((n) => !Number.isFinite(n))) return (t) => t
  return cubicBezier(numbers[0], numbers[1], numbers[2], numbers[3])
}

const beaconEase = easeOf(ATTN.beacon.ease)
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
 * progress 是学习中的星的课程完成比例；dpr 给出时线宽对齐设备像素。
 *
 * 卡 139 补：一颗星至多一圈环。学习中的星那圈就是进度环（淡金底环 + 金弧）；推荐的可以学的星那圈是
 * drawLiveMarks 画的金色虚线环（它会转），这里只画实心底与小芯，不再画白环。悬停、选中（mark）不另加圆，
 * 把这一圈加粗、提亮；没有环的星（点亮的、未解锁的）这时才画一圈细环。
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
  mark: StarMark = NO_MARK,
) {
  if (alpha < 0.01) return
  const g = STATE_GLYPH
  const emphasis = markAmount(mark)
  const line = (share: number) => crispWidth(stroke(share, box) * (1 + (MARK.thicken - 1) * emphasis), dpr)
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
    if (emphasis > 0.01) {
      // 同一圈底环提亮：叠一层白，不叠金（整圈实金会被读成进度已满）。
      ctx.globalAlpha = Math.min(1, alpha) * MARK.brighten * emphasis
      ctx.strokeStyle = theme.text
      circle(ctx, x, y, r)
      ctx.stroke()
      ctx.globalAlpha = Math.min(1, alpha)
    }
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
    if (mark.recommended) {
      // 它的那一圈是外面的金色虚线环：这里只留一个金芯。
      ctx.fillStyle = theme.lit
      circle(ctx, x, y, g.inProgress.core * box)
      ctx.fill()
    } else {
      ctx.stroke()
    }
  } else {
    ctx.fillStyle = ink.starLocked
    circle(ctx, x, y, Math.max(1.5, g.waiting.dot * box))
    ctx.fill()
  }
  // 点亮的、未解锁的星自己没有环：悬停、选中时画一圈细环（选中金，悬停白），在它画出来的外缘外。
  if (state !== STATE_IN_PROGRESS && state !== STATE_READY && emphasis > 0.01) {
    // 选中淡入淡出时，金环盖在悬停的白环上。
    const chosen = Math.max(0, Math.min(1, mark.chosen))
    const hover = Math.min(1, mark.hover) * MARK.hover * (1 - chosen)
    ctx.lineWidth = crispWidth(stroke(MARK.thinRing, box), dpr)
    circle(ctx, x, y, thinRingRadius(box, state))
    for (const [colour, share] of [[theme.text, hover], [theme.lit, chosen]] as const) {
      if (share <= 0.01) continue
      ctx.globalAlpha = Math.min(1, alpha) * share
      ctx.strokeStyle = colour
      ctx.stroke()
    }
    ctx.globalAlpha = Math.min(1, alpha)
  }
}

/** 卡 139 补：悬停（hover，0..1）与选中（chosen，0..1）怎么落在星自己的那一圈上；recommended 时那一圈是虚线环。 */
export type StarMark = { hover: number; chosen: number; recommended: boolean }
const NO_MARK: StarMark = { hover: 0, chosen: 0, recommended: false }

/** 加粗到几倍、提亮多少；没有环的星画的细环的线宽与离外缘的距离（按框的比例）。悬停只走一半。 */
export const MARK = { thicken: 1.7, brighten: 0.45, thinRing: 0.05, thinGap: 0.08, hover: 0.5 } as const

/** 这一圈加强多少：选中 1，悬停最多 MARK.hover。 */
export function markAmount(mark: StarMark): number {
  return Math.max(Math.min(1, mark.chosen), Math.min(1, mark.hover) * MARK.hover)
}

/** 没有环的星（点亮的、未解锁的）选中时那圈细环的半径。 */
const thinRingRadius = (box: number, state: number) => starReach(box, state, false) + MARK.thinGap * box

/** 选中一颗星时标出它的那一圈：半径、线宽、是不是白的；own：就是它自己的环加粗，不是另画的细环。 */
export function chosenLook(box: number, state: number, recommended: boolean, dpr?: number): { r: number; width: number; white: boolean; own: boolean } {
  const g = STATE_GLYPH
  const thick = (share: number) => crispWidth(stroke(share, box) * MARK.thicken, dpr)
  if (state === STATE_IN_PROGRESS) return { r: g.inProgress.ring * box, width: thick(g.inProgress.width), white: false, own: true }
  if (state === STATE_READY && recommended) return { r: g.recommended.ring * box, width: thick(g.recommended.width), white: false, own: true }
  if (state === STATE_READY) return { r: Math.max(2, g.ready.ring * box), width: thick(g.ready.width), white: true, own: true }
  return { r: thinRingRadius(box, state), width: crispWidth(stroke(MARK.thinRing, box), dpr), white: false, own: false }
}

export type TravellingRing = { x: number; y: number; r: number; width: number; white: number; alpha: number }

/**
 * 选中的那一圈此刻在哪（卡 139 补的样子，2026-12-25 起会走）：停在星上时是那颗星自己的标记（chosen 的值）；
 * 在路上是一圈环，样子从来处的渐变成去处的。自己有环的星，环走近时接过去：环淡掉，它自己的那圈加粗。
 */
export function chosenRings(marks: readonly RouteMark<number>[], lookOf: (star: number) => ReturnType<typeof chosenLook>, at: { x: ArrayLike<number>; y: ArrayLike<number> }): { chosen: Map<number, number>; rings: TravellingRing[] } {
  const chosen = new Map<number, number>()
  const rings: TravellingRing[] = []
  const most = (star: number, value: number) => chosen.set(star, Math.max(chosen.get(star) ?? 0, value))
  for (const mark of marks) {
    if (!mark.at) {
      most(mark.goal, mark.seen)
      continue
    }
    const ring: TravellingRing = { ...mark.at, r: 0, width: 0, white: 0, alpha: mark.seen }
    for (const [star, share] of mark.looks) {
      const look = lookOf(star)
      ring.r += look.r * share
      ring.width += look.width * share
      if (look.white) ring.white += share
    }
    let taken = 0
    for (const star of mark.homes) {
      const look = lookOf(star)
      if (!look.own) continue
      const near = 1 - smoothstep(0, look.r * 1.6, Math.hypot(ring.x - at.x[star], ring.y - at.y[star]))
      taken = Math.max(taken, near)
      most(star, near * mark.seen)
    }
    ring.alpha *= 1 - taken
    rings.push(ring)
  }
  return { chosen, rings }
}

/** 路上的那一圈，画在星之上。 */
export function drawChosenRings(ctx: CanvasRenderingContext2D, rings: readonly TravellingRing[], theme: StarMapTheme) {
  if (rings.length === 0) return
  ctx.save()
  ctx.setLineDash([])
  for (const ring of rings) {
    if (ring.alpha < 0.01) continue
    circle(ctx, ring.x, ring.y, ring.r)
    ctx.globalAlpha = ring.alpha
    ctx.lineWidth = ring.width
    ctx.strokeStyle = theme.lit
    ctx.stroke()
    if (ring.white > 0.01) {
      ctx.globalAlpha = ring.alpha * Math.min(1, ring.white)
      ctx.strokeStyle = theme.text
      ctx.stroke()
    }
  }
  ctx.restore()
}

/**
 * 一颗星画出来伸到圆心多远，px：名字与它保持距离。卡 139 补：量到它那一圈环加粗（选中）后的外缘；
 * 学习中的星的那一圈是进度环，推荐的虚线环不画在它身上。
 */
export function starReach(box: number, state: number, recommended: boolean): number {
  const g = STATE_GLYPH
  const half = (share: number) => (stroke(share, box) * MARK.thicken) / 2
  if (recommended && state !== STATE_IN_PROGRESS) return g.recommended.ring * box + half(g.recommended.width) + 1
  if (state === STATE_LIT) return g.lit.tip * box
  if (state === STATE_IN_PROGRESS) return g.inProgress.ring * box + half(g.inProgress.width) + 1
  if (state === STATE_READY) return g.ready.ring * box + half(g.ready.width) + 1
  return g.waiting.dot * box
}

/** 推荐的星那一圈金色虚线环画不画：学习中的星已有进度环，不再加一圈。 */
export function dashedRing(state: number): boolean {
  return state !== STATE_IN_PROGRESS
}

/** 呼吸时淡金面的最大不透明度：一层平涂，不是光晕。 */
const BREATHE_GLOW = 0.16
/** 减少动态时呼吸停在这一处（0..1 的涨落）。 */
const BREATHE_STILL = 0.6
/** 该去的那颗的光晕：半径（星环的倍数，至少 minPx）、呼吸时胀到几倍、最暗与最亮的不透明度。 */
const NEXT_GLOW = { reach: 3, minPx: 26, scale: 1.18, dim: 0.16, bright: 0.5 } as const

/** 画布上常驻动效的种类，按优先级：学习中的呼吸、学习路线上的光、推荐与起点信标、首次落地圈住的星座。 */
export const LIVE_KINDS = ['breathe', 'flow', 'guide', 'mark'] as const
export type LiveKind = (typeof LIVE_KINDS)[number]

/** 屏上有的常驻动效里，按优先级留前 max 类在动，其余画成静态。 */
export function liveKinds(present: Readonly<Record<LiveKind, boolean>>, max: number = ATTN_MAX_LIVE): LiveKind[] {
  return LIVE_KINDS.filter((kind) => present[kind]).slice(0, Math.max(0, max))
}

/** 一个周期里走到哪：0..1。 */
const phase = (time: number, period: number, offset = 0) => (((time + offset) % period) + period) % period / period

/**
 * 常驻的提醒：下一步那颗星呼吸（卡 139 补：一层淡金的面一涨一落，不描环；减少动态时是一层不动的淡金面），
 * 推荐的星转动的虚线环（学习中的星不画，它的那一圈是进度环）与周期的四芒光，起点信标（减少动态时也是一层淡金面）。
 * stars 是要画的星下标与框大小；beacons 是起点星。emphasisOf 是悬停、选中把虚线环加粗多少（0..1）。
 */
export function drawLiveMarks(
  ctx: CanvasRenderingContext2D,
  frame: SceneFrame,
  theme: StarMapTheme,
  marks: { breathe: readonly number[]; recommended: readonly number[]; beacons: readonly number[] },
  boxOf: (i: number) => number,
  alphaOf: (i: number) => number,
  beaconShare = 1,
  emphasisOf: (i: number) => number = () => 0,
  stateOf: (i: number) => number = () => STATE_READY,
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
    // 一团淡金的光晕，慢慢亮起又暗下（2026-12-22 产品负责人：先学哪颗由光说，不写字）；静态时停在一半多一点。
    const swell = stillBreathe ? BREATHE_STILL : 0.5 - 0.5 * Math.cos(phase(time, BREATHE.periodMs) * Math.PI * 2)
    const r = Math.max(NEXT_GLOW.minPx, base * NEXT_GLOW.reach) * (1 + (NEXT_GLOW.scale - 1) * swell)
    const glow = ctx.createRadialGradient(x[i], y[i], base * 0.6, x[i], y[i], r)
    glow.addColorStop(0, theme.lit)
    glow.addColorStop(0.35, withAlpha(theme.lit, 0.42))
    glow.addColorStop(1, withAlpha(theme.lit, 0))
    ctx.globalAlpha = a * (NEXT_GLOW.dim + (NEXT_GLOW.bright - NEXT_GLOW.dim) * swell)
    ctx.fillStyle = glow
    circle(ctx, x[i], y[i], r)
    ctx.fill()
    ctx.fillStyle = theme.lit
    // 可以学的星那一圈本是白的：该去的这颗染成金色。
    if (stateOf(i) === STATE_READY) {
      ctx.globalAlpha = a * (0.75 + 0.25 * swell)
      ctx.lineWidth = stroke(STATE_GLYPH.ready.width, box)
      circle(ctx, x[i], y[i], STATE_GLYPH.ready.ring * box)
      ctx.stroke()
    }
  }
  for (const i of marks.recommended) {
    const box = boxOf(i)
    const g = STATE_GLYPH.recommended
    const r = g.ring * box
    const a = alphaOf(i)
    if (dashedRing(stateOf(i))) {
      const dash = [Math.max(2, g.dash[0] * box), Math.max(2, g.dash[1] * box)]
      ctx.globalAlpha = a * 0.95
      ctx.lineWidth = (stillGuide ? ATTN.still.stroke : stroke(g.width, box)) * (1 + (MARK.thicken - 1) * emphasisOf(i))
      ctx.setLineDash(dash)
      // 虚线环转：12 秒一圈。
      const turn = stillGuide ? 0 : phase(time, ATTN.turn.period) * Math.PI * 2
      ctx.beginPath()
      ctx.arc(x[i], y[i], r, turn, turn + Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }
  for (const i of marks.beacons) {
    const box = Math.max(10, boxOf(i))
    const a = alphaOf(i) * beaconShare
    const dot = STATE_GLYPH.ready.ring * box * ATTN.beacon.dot
    ctx.setLineDash([])
    if (stillGuide) {
      // 卡 139 补：静态时不画两圈环，一层不动的淡金面，与呼吸的静态一样。
      ctx.globalAlpha = a * BREATHE_GLOW
      circle(ctx, x[i], y[i], STATE_GLYPH.ready.ring * box * ATTN.breathe.scale)
      ctx.fill()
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

/** 一座星座的点此刻在屏幕上的位置。 */
function drawnPoints(figure: SceneFigure, frame: SceneFrame) {
  const at = Array.from(figure.star, (_, i) => figurePoint(figure, i, frame))
  return { px: at.map(([x]) => x), py: at.map(([, y]) => y) }
}

function strokePath(ctx: CanvasRenderingContext2D, points: readonly PathPoint[]) {
  ctx.beginPath()
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
}

/**
 * 星座收集完成：连线按星序逐段描金（每段 ATTN.collect.step），最后整座加粗一下，再淡回平时的样子。
 * 画在已有的连线之上。
 */
export function drawLineDraws(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  theme: StarMapTheme,
  widthOf: (lit: boolean) => number,
  /** 卡 138 B：线头离星心多远，与连线同样留缝；不给时画到星心。 */
  endOf: (star: number) => number = () => 0,
  /** lineScale：回折线的圆角按它。 */
  scale = 1,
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
      const { px, py } = drawnPoints(figure, frame)
      segs.forEach((seg, j) => {
        const p = Math.max(0, Math.min(1, (draw.ms - j * ATTN.collect.step) / ATTN.collect.step))
        if (p <= 0) return
        const leg = routeLeg(figure, px, py, seg.a, seg.b, endOf(figure.star[seg.a]), endOf(figure.star[seg.b]), scale)
        if (!leg) return
        // 收尾：整座线宽 2 → 3 → 2 一次，后一半淡去，露出底下平时的线。
        const end = Math.max(0, Math.min(1, (draw.ms - total) / ATTN.flare.duration))
        const tail = Math.sin(end * Math.PI)
        ctx.globalAlpha = Math.min(1, 2 - 2 * end)
        ctx.lineWidth = widthOf(true) * (1 + 0.5 * tail)
        strokePath(ctx, pathShare(leg, p))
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
 * 屏内的星照样亮起来（drawUnlockIgnites）。同一条学习路线上往后的星沿路线描过去（#872），其余是直线。
 */
export function drawUnlockLines(
  ctx: CanvasRenderingContext2D,
  scene: Pick<SceneData, 'figures'>,
  frame: SceneFrame,
  theme: StarMapTheme,
  lineWidth: number,
  endOf: (star: number) => number,
  screen: { width: number; height: number },
  /** lineScale：回折线的圆角按它。 */
  scale = 1,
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
    const legs = unlockLegs(scene, frame, from, star, endOf, scale)
    if (legs.length === 0) continue
    const p = unlockEase(line)
    ctx.globalAlpha = ignite < 0 ? 1 : Math.max(0, 1 - ignite)
    // 隔着几颗星时一段接一段描过去。
    legs.forEach((leg, i) => {
      const share = Math.min(1, p * legs.length - i)
      if (share > 0) strokePath(ctx, pathShare(leg, share))
    })
  }
  ctx.restore()
}

/** 从 from 描到 star 的线：同一条学习路线上往后的，是中间的每一段；否则一条直线。 */
function unlockLegs(scene: Pick<SceneData, 'figures'>, frame: SceneFrame, from: number, star: number, endOf: (star: number) => number, scale: number): PathPoint[][] {
  for (const figure of scene.figures ?? []) {
    const [a, b] = [figure.star.indexOf(from), figure.star.indexOf(star)]
    if (a < 0 || b <= a || figure.segKind === undefined || figure.segments.length !== 2 * (figure.star.length - 1)) continue
    const { px, py } = drawnPoints(figure, frame)
    return Array.from({ length: b - a }, (_, i) => routeLeg(figure, px, py, a + i, a + i + 1, endOf(figure.star[a + i]), endOf(figure.star[a + i + 1]), scale)).filter((leg) => leg !== null)
  }
  const cut = trimSegment(frame.x[from], frame.y[from], frame.x[star], frame.y[star], endOf(from), endOf(star))
  return cut ? [[{ x: cut.x0, y: cut.y0 }, { x: cut.x1, y: cut.y1 }]] : []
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
