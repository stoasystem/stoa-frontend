/*
 * 光沿着一条路线、从一站走到下一站，用来说「先后」。给一条路线就能走，画在任何 2D 画布上：
 * 星座里的学习路线先用；学科总览的航线、灯塔路线以后把自己的曲线拆成点交进来即可。
 *
 *   const light = createLightFlow('guide')      // 只选角色，手感都在 roles.ts 的 LIGHT_ROLES
 *   每一帧：light.lay(route)                     // 路线此刻在屏幕上的样子；缩放、平移时照给，光记的是「走到第几站」，不会脱线
 *          light.step(dt, wanted)               // 自己的帧循环里走一步；返回还要不要下一帧
 *          light.draw(ctx, { ink, scale })      // 画在站点之上
 *
 * 随时能打断：wanted 变 false 时，光带着现有的速度走向最近的一站（过了半程往前，没过半程原路退回），
 * 被那一站接住、收进去，就静止；再变 true 时从那一站接着走。leave 为 true 时一边收一边淡出。
 * 减弱动效时不要走：用 `drawRouteArrows`，每段一个指向下一站的小箭头。
 */
import { stepSpring } from './progress'
import { LIGHT_ROLES, MOTION_ROLES, type LightRole } from './roles'

export type RoutePoint = { x: number; y: number }
/** 一站：圆心、半径；ring 说它自己是不是一圈环（光绕着环走），不是环的由 paint 画亮起来的样子；busy 说它自己已有光（正在学的那颗），经过时只轻轻描一下环，不盖它。 */
export type RouteStop = RoutePoint & { r: number; ring: boolean; busy?: boolean; paint?: (ctx: CanvasRenderingContext2D, energy: number) => void }
/** legs[i] 是第 i 站到第 i+1 站画出来的那条线（折线点，从站的外缘到外缘）；current 是眼下那一站，没有为 -1。 */
export type LightRoute = { stops: readonly RouteStop[]; legs: readonly (readonly RoutePoint[])[]; current: number }
/** core 光头（冷白），glow 尾与余亮（冷蓝）。 */
export type LightInk = { core: string; glow: string }

type Leg = { points: readonly RoutePoint[]; at: number[]; total: number }

const clamp = (v: number) => Math.max(0, Math.min(1, v))

function measure(points: readonly RoutePoint[]): Leg {
  const at = [0]
  for (let i = 1; i < points.length; i += 1) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  return { points, at, total: at[at.length - 1] }
}

function along(leg: Leg, d: number) {
  let i = 1
  while (i < leg.at.length - 1 && leg.at[i] < d) i += 1
  const a = leg.points[i - 1]
  const b = leg.points[i]
  const span = leg.at[i] - leg.at[i - 1] || 1
  const u = clamp((d - leg.at[i - 1]) / span)
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, ux: (b.x - a.x) / span, uy: (b.y - a.y) / span }
}

/** 光离开一站后，那一站和那段线的余亮各留多久，ms（时间常数）。 */
const AFTER = { stop: 300, line: 420 } as const
/** 水滴的尾巴：拖着最近这么多 ms 走过的路，不长过一段的这一份。 */
const TAIL = { ms: 190, share: 0.7 } as const
/** 光头与尾巴的个头；手机上要一眼看得见。 */
const DROP = { head: 3.4, tail: 5.2, halo: 11 } as const
const FAR = 20000

type Phase = { is: 'rest'; left: number } | { is: 'gather' | 'catch'; x: number; v: number } | { is: 'travel'; x: number; v: number; goal: 0 | 1 }

export function createLightFlow(role: LightRole) {
  const spec = LIGHT_ROLES[role]
  let route: LightRoute | null = null
  let legs: Leg[] = []
  let phase: Phase = { is: 'rest', left: spec.settle }
  /** 光在哪一站（rest、gather、catch），或正从哪一站出发（travel）。 */
  let at = 0
  let end = -1
  let whole = true
  let presence = 0
  let presenceV = 0
  let idle = 0
  let glowStops: number[] = []
  let glowLegs: number[] = []
  /** 接住时光从哪个角度进来。 */
  let entry = 0
  let halted = false

  const last = () => legs.length
  function begin() {
    const now = route!.current
    if (whole || spec.then === 'again' || now < 0) {
      at = 0
      end = last()
    } else {
      // 只递一次：从前一站递给眼下这一站；第一站就是眼下这一站时，由它往下递。
      at = Math.max(0, now - 1)
      end = at + 1
    }
    phase = { is: 'gather', x: 0, v: 0 }
  }
  const exitAngle = (stop: number) => {
    const s = route!.stops[stop]
    const p = legs[Math.min(stop, last() - 1)]?.points[stop < last() ? 0 : legs[last() - 1].points.length - 1]
    return Math.atan2(p.y - s.y, p.x - s.x)
  }
  const comeFrom = (stop: number, leg: number) => {
    const s = route!.stops[stop]
    const p = legs[leg].points[stop === leg ? 0 : legs[leg].points.length - 1]
    return Math.atan2(p.y - s.y, p.x - s.x)
  }
  /** 长的一段多花一点时间，但不按比例：一拍一站的节奏还在。 */
  const paceOf = (leg: number) => {
    const mean = legs.reduce((sum, l) => sum + l.total, 0) / legs.length || 1
    const stretch = Math.max(0.68, Math.min(1.2, (mean / Math.max(1, legs[leg].total)) ** 0.4))
    return { pace: spec.travel.pace * stretch, tail: spec.travel.tail }
  }

  return {
    role,
    get alive() {
      return presence > 0.004
    },
    lay(next: LightRoute) {
      if (!route || next.stops.length !== route.stops.length) {
        glowStops = next.stops.map(() => 0)
        glowLegs = next.legs.map(() => 0)
        at = 0
        end = next.legs.length
      }
      route = next
      legs = next.legs.map(measure)
    },
    /** 走 dt 毫秒。wanted：要不要继续往下走；leave：这条路线正在离开画面。返回还要不要下一帧。 */
    step(dt: number, wanted: boolean, leave = false): boolean {
      if (!route || legs.length === 0) return wanted
      const shown = stepSpring(presence, presenceV, leave ? 0 : 1, leave ? MOTION_ROLES.surface.close : MOTION_ROLES.surface.open, dt)
      presence = shown.value
      presenceV = shown.velocity
      for (let i = 0; i < glowStops.length; i += 1) glowStops[i] *= Math.exp(-dt / AFTER.stop)
      for (let i = 0; i < glowLegs.length; i += 1) glowLegs[i] *= Math.exp(-dt / AFTER.line)
      if (!wanted) {
        halted = true
        idle += dt
      } else if (halted) {
        // 回来了：没走完就从接住它的那一站接着走；离开太久就从头说一遍。
        halted = false
        if (idle > FAR) whole = true
        if (phase.is === 'rest') phase = idle > FAR || at >= end ? { is: 'rest', left: spec.settle } : { is: 'gather', x: 0, v: 0 }
        if (phase.is === 'travel') phase = { ...phase, goal: 1 }
        idle = 0
      }
      const now = phase
      if (now.is === 'rest') {
        if (!wanted) return !shown.arrived || glowStops.some((g) => g > 0.01) || glowLegs.some((g) => g > 0.01)
        now.left -= dt
        if (now.left <= 0) begin()
      } else if (now.is === 'gather') {
        const s = stepSpring(now.x, now.v, wanted ? 1 : 0, spec.gather, dt)
        if (!s.arrived) phase = { is: 'gather', x: s.value, v: s.velocity }
        else if (!wanted) phase = { is: 'rest', left: spec.settle }
        else {
          glowStops[at] = 1
          phase = { is: 'travel', x: 0, v: 0, goal: 1 }
        }
      } else if (now.is === 'travel') {
        const goal = wanted ? 1 : now.x < 0.5 && now.v < 0.0015 ? 0 : now.goal
        const s = stepSpring(now.x, now.v, goal, paceOf(at), dt)
        glowLegs[at] = Math.max(glowLegs[at], s.value * (1 - 0.3 * s.value))
        if (!s.arrived) phase = { is: 'travel', x: s.value, v: s.velocity, goal }
        else {
          const leg = at
          if (goal === 1) at += 1
          entry = comeFrom(at, leg)
          // 涌：线上的起伏穿过这一站接着走，速度只收一收，不停下。
          if (spec.shape === 'swell' && wanted && at < end) {
            glowStops[at] = 1
            phase = { is: 'travel', x: 0, v: now.v * 0.8, goal: 1 }
          } else phase = { is: 'catch', x: 0, v: 0 }
        }
      } else {
        const s = stepSpring(now.x, now.v, 1, spec.catch, dt)
        if (!s.arrived) phase = { is: 'catch', x: s.value, v: s.velocity }
        else {
          glowStops[at] = 1
          if (wanted && at < end) phase = { is: 'travel', x: 0, v: 0, goal: 1 }
          else {
            if (at >= end) whole = false
            phase = { is: 'rest', left: spec.rest }
          }
        }
      }
      return true
    },
    draw(ctx: CanvasRenderingContext2D, { ink, scale = 1, alpha = 1 }: { ink: LightInk; scale?: number; alpha?: number }) {
      if (!route || presence <= 0.004) return
      const strength = alpha * presence * spec.light
      ctx.save()
      ctx.setLineDash([])
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      const strand = (leg: Leg, from: number, to: number, width: number, a: number, colour: string) => {
        if (to - from < 0.2 || a < 0.01) return
        ctx.globalAlpha = Math.min(1, a)
        ctx.strokeStyle = colour
        ctx.lineCap = 'butt'
        ctx.lineWidth = width
        ctx.beginPath()
        const p = along(leg, from)
        ctx.moveTo(p.x, p.y)
        for (let i = 0; i < leg.at.length; i += 1) if (leg.at[i] > from && leg.at[i] < to) ctx.lineTo(leg.points[i].x, leg.points[i].y)
        const q = along(leg, to)
        ctx.lineTo(q.x, q.y)
        ctx.stroke()
      }
      const travelling = phase.is === 'travel' ? phase : null
      // 余亮：光走过的线还亮一会儿，越靠近光越亮。
      glowLegs.forEach((g, i) => {
        if (g < 0.02 || spec.shape === 'swell') return
        const leg = legs[i]
        const upTo = travelling && at === i ? travelling.x * leg.total : leg.total
        for (let q = 0; q < 6; q += 1) strand(leg, (upTo * q) / 6, (upTo * (q + 1)) / 6, 2 * scale, strength * 0.6 * g * ((q + 1) / 6), ink.glow)
      })
      // 站的余亮与接住：光从进来的那一侧沿环两边绕过去，在出口合拢，再放出去。
      const rim = (stop: number, from: number, x: number, a: number, width: number) => {
        const s = route!.stops[stop]
        if (a < 0.01) return
        if (!s.ring) {
          s.paint?.(ctx, Math.min(1, a))
          return
        }
        ctx.strokeStyle = ink.core
        ctx.globalAlpha = Math.min(1, a) * (s.busy ? 0.7 : 1)
        ctx.lineCap = 'round'
        ctx.lineWidth = s.busy ? Math.min(width, 2 * scale) : width
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.r, from - Math.PI * x, from + Math.PI * x)
        ctx.stroke()
        if (s.busy) return
        // 环里也盛一点光：白环的星靠它看得出「接住了」。
        ctx.globalAlpha = Math.min(1, a) * 0.5 * x
        ctx.fillStyle = ink.glow
        ctx.beginPath()
        ctx.arc(s.x, s.y, Math.max(0, s.r - 1.2 * scale), 0, Math.PI * 2)
        ctx.fill()
      }
      glowStops.forEach((g, i) => rim(i, 0, 1, strength * 0.75 * g, (1.5 + 1.5 * g) * scale))
      if (phase.is === 'gather' && at < last()) rim(at, exitAngle(at) + Math.PI, phase.x, strength * (0.25 + 0.6 * phase.x), 1.6 * scale)
      if (phase.is === 'catch') rim(at, entry, phase.x, strength * (0.95 - 0.2 * phase.x), 3 * scale)
      if (travelling) {
        const leg = legs[at]
        const head = travelling.x * leg.total
        const speed = Math.abs(travelling.v) * leg.total
        const back = travelling.v < 0 ? -1 : 1
        if (spec.shape === 'swell') {
          // 线自己鼓起来：中间最宽最亮，两头化进线里；跨过站时前后两段一起画。
          const half = Math.min(64 * scale, leg.total * 0.5) * (0.75 + Math.min(0.5, speed * 1.2))
          const wave = (l: Leg, centre: number, fade: number) => {
            const from = Math.max(0, centre - half)
            const to = Math.min(l.total, centre + half * 0.6)
            const n = 14
            for (let q = 0; q < n; q += 1) {
              const d0 = from + ((to - from) * q) / n
              const d1 = from + ((to - from) * (q + 1)) / n
              const off = (d0 + d1) / 2 - centre
              const bell = Math.cos((Math.PI / 2) * clamp(Math.abs(off) / (off < 0 ? half : half * 0.6))) ** 2
              strand(l, d0, d1, (0.6 + 2.2 * bell) * scale, strength * bell * fade, q > n / 2 ? ink.core : ink.glow)
            }
          }
          const rise = at === 0 ? clamp(travelling.x * 5) : 1
          wave(leg, head, rise)
          if (at > 0) wave(legs[at - 1], legs[at - 1].total + head, 1)
          if (at + 1 < legs.length) wave(legs[at + 1], head - leg.total, 1)
        } else {
          // 水滴：越快越细长，慢下来缩成一点；尾巴从出发的那一站里抽出来。
          const tail = Math.min(leg.total * TAIL.share, speed * TAIL.ms)
          const slim = 1 - Math.min(0.3, speed * 0.35)
          const n = 12
          for (let q = 0; q < n; q += 1) {
            const u0 = q / n
            const u1 = (q + 1) / n
            const a0 = clamp((head - back * tail * (1 - u0)) / leg.total) * leg.total
            const a1 = clamp((head - back * tail * (1 - u1)) / leg.total) * leg.total
            strand(leg, Math.min(a0, a1), Math.max(a0, a1), (0.8 + DROP.tail * u1 ** 1.5) * slim * scale, strength * (0.12 + 0.88 * u1 ** 1.5), u1 > 0.7 ? ink.core : ink.glow)
          }
          const p = along(leg, head)
          // 光头外一小圈柔光：只够把它从线上托出来，不成光晕。
          const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, DROP.halo * scale)
          halo.addColorStop(0, ink.glow)
          halo.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.globalAlpha = Math.min(1, strength) * 0.55
          ctx.fillStyle = halo
          ctx.beginPath()
          ctx.arc(p.x, p.y, DROP.halo * scale, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = Math.min(1, strength)
          ctx.fillStyle = ink.core
          ctx.beginPath()
          ctx.ellipse(p.x, p.y, (DROP.head + Math.min(2.6, speed * 3)) * scale, DROP.head * slim * scale, Math.atan2(p.uy, p.ux), 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    },
    /** 给测试和调试看：此刻在哪一站、哪个阶段、走到哪。 */
    get state() {
      return { at, phase: phase.is, x: 'x' in phase ? phase.x : 0, presence, whole }
    },
  }
}

export type LightFlow = ReturnType<typeof createLightFlow>

/** 减弱动效时的静态说法：每段正中一个小箭头，指向下一站。 */
export function drawRouteArrows(ctx: CanvasRenderingContext2D, route: Pick<LightRoute, 'legs'>, colourOf: (leg: number) => string, { scale = 1, alpha = 1 }: { scale?: number; alpha?: number } = {}) {
  const s = 4 * scale
  ctx.save()
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.6 * scale
  ctx.globalAlpha = alpha
  route.legs.map(measure).forEach((leg, i) => {
    const p = along(leg, leg.total / 2)
    ctx.strokeStyle = colourOf(i)
    ctx.beginPath()
    ctx.moveTo(p.x - p.ux * s - p.uy * s, p.y - p.uy * s + p.ux * s)
    ctx.lineTo(p.x + p.ux * s * 0.4, p.y + p.uy * s * 0.4)
    ctx.lineTo(p.x - p.ux * s + p.uy * s, p.y - p.uy * s - p.ux * s)
    ctx.stroke()
  })
  ctx.restore()
}
