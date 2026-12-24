/*
 * Light that runs along a route from stop to stop, to say what comes first.
 * Any line on a 2D canvas will do: hand over its curve as points, one list for
 * each leg from one stop to the next.
 *
 *   const light = createLightFlow('guide')      // the role is all a page picks; its feel is in roles.ts
 *   each frame:
 *     light.step(now, wanted)                   // one step on the page's own frame clock; whether it wants another frame
 *     light.lay({ legs, current })              // where the route is on screen now
 *     light.draw(ctx, { ink, scale })           // over the stops
 *
 * It remembers which stop it has reached, not where that was: the route may
 * move and grow under it. Laid no more, it is not drawn.
 *
 * It runs the whole route once, then now and then hands the light from the
 * stop before `current` to `current` (from the first to the second, when the
 * first is current). With no stop current it is done after the one run.
 *
 * It can be stopped at any time: `wanted` false, and it goes on at the speed
 * it has to the nearest stop, back if it has not come halfway, which takes it
 * in. Wanted again it goes on from there; after `away` ms it starts over.
 * `leave`: the route is leaving the page, and the light fades as it comes in.
 *
 * Under reduced motion do not step it: `drawRouteArrows` says the same with
 * one small arrow in the middle of each leg.
 */
import { measurePath, pathAt, pathBetween, type MeasuredPath, type PathPoint } from './path'
import { LONGEST_FRAME, stepSpring } from './progress'
import { LIGHT_ROLES, MOTION_ROLES, type LightRole } from './roles'

/**
 * A stop: its middle and its rim. `ring`: it is drawn as a ring, and the light
 * goes round it; else `paint` draws it lit up (`energy` 0..1). `busy`: it has
 * a light of its own, so this one only traces its rim.
 */
export type RouteStop = PathPoint & { r: number; ring?: boolean; busy?: boolean; paint?: (ctx: CanvasRenderingContext2D, energy: number) => void }
/**
 * `legs[i]` is the line drawn from stop `i` to stop `i + 1`, rim to rim.
 * `current` is the stop at hand, -1 for none. Without `stops`, the light
 * passes the ends of the legs with nothing to light up.
 */
export type LightRoute = { legs: readonly (readonly PathPoint[])[]; current: number; stops?: readonly RouteStop[] }
/** `core`: the head. `glow`: its tail, and what stays lit behind it. */
export type LightInk = { core: string; glow: string }

type Phase = { is: 'rest'; left: number } | { is: 'gather' | 'catch'; x: number; v: number } | { is: 'travel'; x: number; v: number; goal: 0 | 1 }

const clamp = (v: number) => Math.max(0, Math.min(1, v))

/** Stops where the legs meet, for a route that names none. */
function endsOf(legs: LightRoute['legs']): RouteStop[] {
  if (legs.length === 0) return []
  return [legs[0][0], ...legs.map((leg) => leg[leg.length - 1])].map((p) => ({ ...p, r: 0 }))
}

export function createLightFlow(role: LightRole) {
  const spec = LIGHT_ROLES[role]
  let legs: MeasuredPath[] | null = null
  let stops: readonly RouteStop[] = []
  let current = -1
  let laid = false
  let phase: Phase = { is: 'rest', left: spec.settle }
  /** The stop the light is at, or has set off from. */
  let at = 0
  let end = 0
  /** The whole route is still to be run. */
  let whole = true
  let shown = { value: 0, velocity: 0 }
  let glowStops: number[] = []
  let glowLegs: number[] = []
  /** The angle the light came in at. */
  let entry = 0
  let last: number | null = null
  /** When it was last no longer wanted; null while it is, or before it ever was. */
  let leftAt: number | null = null

  function startOver() {
    whole = true
    at = 0
    end = legs?.length ?? 0
    phase = { is: 'rest', left: spec.settle }
  }

  function begin() {
    if (whole) {
      at = 0
      end = legs!.length
    } else {
      at = Math.max(0, Math.min(legs!.length, current) - 1)
      end = at + 1
    }
    phase = { is: 'gather', x: 0, v: 0 }
  }

  /** The way from stop `stop` to its end of leg `leg`. */
  const towards = (stop: number, leg: number) => {
    const { points } = legs![leg]
    const p = points[stop === leg ? 0 : points.length - 1]
    return Math.atan2(p.y - stops[stop].y, p.x - stops[stop].x)
  }

  /** A long leg takes longer, though not in proportion: the beat of one stop at a time stays. */
  const paceOf = (leg: number) => {
    const mean = legs!.reduce((sum, l) => sum + l.total, 0) / legs!.length || 1
    const stretch = Math.max(0.68, Math.min(1.2, (mean / Math.max(1, legs![leg].total)) ** 0.4))
    return { pace: spec.travel.pace * stretch, tail: spec.travel.tail }
  }

  const finished = () => legs !== null && (legs.length === 0 || (!whole && current < 0 && phase.is === 'rest'))

  return {
    role,
    /** It has run the route and there is no stop to hand the light to: nothing more will move. */
    get finished() {
      return finished()
    },
    lay(route: LightRoute) {
      if (!legs || route.legs.length !== legs.length) {
        glowLegs = route.legs.map(() => 0)
        glowStops = [0, ...glowLegs]
        legs = route.legs.map(measurePath)
        startOver()
      } else legs = route.legs.map(measurePath)
      stops = route.stops ?? endsOf(route.legs)
      current = route.current
      laid = true
    },
    step(now: number, wanted: boolean, leave = false): boolean {
      const dt = last === null ? 0 : Math.max(0, Math.min(LONGEST_FRAME, now - last))
      last = now
      // Not laid yet: the frame that draws it does that.
      if (!legs) return wanted
      if (legs.length === 0) return false
      const fade = stepSpring(shown.value, shown.velocity, leave ? 0 : 1, leave ? MOTION_ROLES.surface.close : MOTION_ROLES.surface.open, dt)
      shown = fade
      for (let i = 0; i < glowStops.length; i += 1) glowStops[i] *= Math.exp(-dt / spec.after.stop)
      for (let i = 0; i < glowLegs.length; i += 1) glowLegs[i] *= Math.exp(-dt / spec.after.line)

      if (wanted) {
        if (leftAt !== null && now - leftAt > spec.away) startOver()
        else if (leftAt !== null) {
          if (phase.is === 'rest') phase = at < end ? { is: 'gather', x: 0, v: 0 } : { is: 'rest', left: spec.settle }
          else if (phase.is === 'travel') phase = { ...phase, goal: 1 }
        }
        leftAt = null
      } else leftAt ??= now

      const was = phase
      if (was.is === 'rest') {
        if (!wanted || finished()) return !fade.arrived || glowStops.some((g) => g > 0.01) || glowLegs.some((g) => g > 0.01)
        was.left -= dt
        if (was.left <= 0) begin()
      } else if (was.is === 'gather') {
        const s = stepSpring(was.x, was.v, wanted ? 1 : 0, spec.gather, dt)
        if (!s.arrived) phase = { is: 'gather', x: s.value, v: s.velocity }
        else if (!wanted) phase = { is: 'rest', left: spec.settle }
        else {
          glowStops[at] = 1
          phase = { is: 'travel', x: 0, v: 0, goal: 1 }
        }
      } else if (was.is === 'travel') {
        const goal = wanted ? 1 : was.x < 0.5 && was.v < spec.pastTurning ? 0 : was.goal
        const s = stepSpring(was.x, was.v, goal, paceOf(at), dt)
        glowLegs[at] = Math.max(glowLegs[at], s.value * (1 - 0.3 * s.value))
        if (!s.arrived) phase = { is: 'travel', x: s.value, v: s.velocity, goal }
        else {
          const leg = at
          if (goal === 1) at += 1
          entry = towards(at, leg)
          phase = { is: 'catch', x: 0, v: 0 }
        }
      } else {
        const s = stepSpring(was.x, was.v, 1, spec.catch, dt)
        if (!s.arrived) phase = { is: 'catch', x: s.value, v: s.velocity }
        else {
          glowStops[at] = 1
          if (at >= end) whole = false
          phase = wanted && at < end ? { is: 'travel', x: 0, v: 0, goal: 1 } : { is: 'rest', left: spec.rest }
        }
      }
      return true
    },
    draw(ctx: CanvasRenderingContext2D, { ink, scale = 1, alpha = 1 }: { ink: LightInk; scale?: number; alpha?: number }) {
      const fresh = laid
      laid = false
      if (!fresh || !legs || shown.value <= 0.004) return
      const strength = alpha * shown.value
      ctx.save()
      ctx.setLineDash([])
      ctx.lineJoin = 'round'
      const strand = (leg: MeasuredPath, from: number, to: number, width: number, a: number, colour: string) => {
        if (to - from < 0.2 || a < 0.01) return
        ctx.globalAlpha = Math.min(1, a)
        ctx.strokeStyle = colour
        ctx.lineCap = 'butt'
        ctx.lineWidth = width
        ctx.beginPath()
        pathBetween(leg, from, to).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
        ctx.stroke()
      }
      const travelling = phase.is === 'travel' ? phase : null
      // What stays lit behind it, brighter the nearer the light.
      glowLegs.forEach((g, i) => {
        if (g < 0.02) return
        const upTo = legs![i].total * (travelling && at === i ? travelling.x : 1)
        for (let q = 0; q < 6; q += 1) strand(legs![i], (upTo * q) / 6, (upTo * (q + 1)) / 6, 2 * scale, strength * 0.6 * g * ((q + 1) / 6), ink.glow)
      })
      // A stop taking it in: from where it came, round both sides of the rim, until they meet.
      const rim = (stop: number, from: number, x: number, a: number, width: number) => {
        const s = stops[stop]
        if (a < 0.01 || !s) return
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
        // And a little light in it, or a white ring would not show that it was caught.
        ctx.globalAlpha = Math.min(1, a) * 0.5 * x
        ctx.fillStyle = ink.glow
        ctx.beginPath()
        ctx.arc(s.x, s.y, Math.max(0, s.r - 1.2 * scale), 0, Math.PI * 2)
        ctx.fill()
      }
      glowStops.forEach((g, i) => rim(i, 0, 1, strength * 0.75 * g, (1.5 + 1.5 * g) * scale))
      if (phase.is === 'gather' && at < legs.length) rim(at, towards(at, at) + Math.PI, phase.x, strength * (0.25 + 0.6 * phase.x), 1.6 * scale)
      if (phase.is === 'catch') rim(at, entry, phase.x, strength * (0.95 - 0.2 * phase.x), 3 * scale)
      if (travelling) {
        const { drop } = spec
        const leg = legs[at]
        const head = travelling.x * leg.total
        // px/ms: the faster, the longer and slimmer; slowing down it draws together.
        const speed = Math.abs(travelling.v) * leg.total
        const slim = 1 - Math.min(0.3, speed * 0.35)
        const tail = Math.min(leg.total * drop.tail.share, speed * drop.tail.ms) * (travelling.v < 0 ? -1 : 1)
        const n = 12
        for (let q = 0; q < n; q += 1) {
          const u = (q + 1) / n
          const a = Math.max(0, Math.min(leg.total, head - tail * (1 - q / n)))
          const b = Math.max(0, Math.min(leg.total, head - tail * (1 - u)))
          strand(leg, Math.min(a, b), Math.max(a, b), (0.8 + drop.tail.width * u ** 1.5) * slim * scale, strength * (0.12 + 0.88 * u ** 1.5), u > 0.7 ? ink.core : ink.glow)
        }
        const p = pathAt(leg, head)
        const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, drop.halo * scale)
        halo.addColorStop(0, ink.glow)
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.globalAlpha = Math.min(1, strength) * 0.55
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(p.x, p.y, drop.halo * scale, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = Math.min(1, strength)
        ctx.fillStyle = ink.core
        ctx.beginPath()
        ctx.ellipse(p.x, p.y, (drop.head + Math.min(2.6, speed * 3)) * scale, drop.head * slim * scale, Math.atan2(p.uy, p.ux), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    },
    /** Where the light is, for tests: at (or from) which stop, doing what, how far. */
    get state() {
      return { at, phase: phase.is, x: clamp('x' in phase ? phase.x : 0), v: 'v' in phase ? phase.v : 0, shown: shown.value }
    },
  }
}

export type LightFlow = ReturnType<typeof createLightFlow>

/** The still version, for reduced motion: a small arrow in the middle of each leg, pointing on. */
export function drawRouteArrows(ctx: CanvasRenderingContext2D, legs: LightRoute['legs'], colourOf: (leg: number) => string, { scale = 1, alpha = 1 }: { scale?: number; alpha?: number } = {}) {
  const s = 4 * scale
  ctx.save()
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.6 * scale
  ctx.globalAlpha = alpha
  legs.map(measurePath).forEach((leg, i) => {
    const p = pathAt(leg, leg.total / 2)
    ctx.strokeStyle = colourOf(i)
    ctx.beginPath()
    ctx.moveTo(p.x - p.ux * s - p.uy * s, p.y - p.uy * s + p.ux * s)
    ctx.lineTo(p.x + p.ux * s * 0.4, p.y + p.uy * s * 0.4)
    ctx.lineTo(p.x - p.ux * s + p.uy * s, p.y - p.uy * s - p.ux * s)
    ctx.stroke()
  })
  ctx.restore()
}
