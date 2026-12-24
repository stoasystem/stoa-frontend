/*
 * A star lighting up in its own place: its progress ring runs full, closes
 * into the core, and the core grows into the lit star. Drawn by the map
 * instead of the star's usual shape while it lasts, so nothing lies double.
 * It starts as `drawStar`'s in-progress star and ends as its lit one, to the
 * pixel; the pace is `IGNITE_ROLES.star` (src/motion).
 */
import { drawStar, starReach, type StarMark } from '@/features/starmap/render/constellation137'
import { withAlpha } from '@/features/starmap/render/flatInk'
import { crispWidth, STATE_GLYPH } from '@/features/starmap/render/glyph'
import { STATE_IN_PROGRESS, STATE_LIT, type FlatInk, type SceneFrame, type StarMapTheme } from '@/features/starmap/render/types'
import { igniteAt, type Ignition } from '@/motion'

/** The light behind it: its radius in boxes, never under `minPx` so it still shows on the overview's small stars, and where in it the core's edge is. */
const GLOW = { reach: 1.7, minPx: 24, inner: 0.127 } as const

/** The stars lighting up in this frame, by index. */
export function ignitionLooks(frame: Pick<SceneFrame, 'attention'>): Map<number, Ignition> {
  return new Map((frame.attention?.ignitions ?? []).map(({ star, ms, from }) => [star, igniteAt('star', ms, from)]))
}

/** How far the star reaches from its centre while it changes: lines and names follow it instead of jumping. */
export function ignitionReach(look: Ignition, box: number): number {
  const ring = starReach(box, STATE_IN_PROGRESS, false)
  return ring + (starReach(box, STATE_LIT, false) - ring) * look.shape
}

/** The warm light, under the star. */
export function drawIgnitionGlow(ctx: CanvasRenderingContext2D, x: number, y: number, box: number, look: Ignition, alpha: number, theme: StarMapTheme) {
  const strength = look.glow * Math.min(1, alpha)
  if (strength < 0.004) return
  const r = Math.max(GLOW.minPx, GLOW.reach * box)
  const light = ctx.createRadialGradient(x, y, r * GLOW.inner, x, y, r)
  light.addColorStop(0, theme.lit)
  light.addColorStop(0.35, withAlpha(theme.lit, 0.42))
  light.addColorStop(1, withAlpha(theme.lit, 0))
  ctx.globalAlpha = strength
  ctx.fillStyle = light
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/** A round core of `radius` (`shape` 0) growing into the lit star's outline (1), which it meets exactly. */
function corePath(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, box: number, shape: number) {
  const tip = STATE_GLYPH.lit.tip * box
  const waist = tip * STATE_GLYPH.lit.waist
  ctx.beginPath()
  // A multiple of 8, so the four points and the four waists are among them.
  const steps = 64
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2
    const off = Math.abs(((angle + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4)
    const star = (tip * waist) / (waist * Math.cos(off) + (tip - waist) * Math.sin(off))
    const r = radius + (star - radius) * shape
    ctx.lineTo(x + Math.sin(angle) * r, y - Math.cos(angle) * r)
  }
  ctx.closePath()
}

/** The star itself in this frame; `box` and `alpha` as for `drawStar`. */
export function drawIgnition(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  box: number,
  look: Ignition,
  review: boolean,
  alpha: number,
  theme: StarMapTheme,
  ink: FlatInk,
  dpr?: number,
  mark?: StarMark,
) {
  if (alpha < 0.01) return
  if (look.shape >= 1) return drawStar(ctx, x, y, box, STATE_LIT, review, alpha, theme, ink, 1, dpr, mark)
  if (look.fold <= 0) return drawStar(ctx, x, y, box, STATE_IN_PROGRESS, false, alpha, theme, ink, look.ring, dpr, mark)
  const g = STATE_GLYPH
  const core = g.inProgress.core * box * look.core
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.setLineDash([])
  if (look.fold < 1) {
    const width = crispWidth(Math.max(g.minStroke, g.inProgress.width * box), dpr)
    const full = g.inProgress.ring * box
    const r = full + (Math.max(0.1, core - width / 2) - full) * look.fold
    ctx.fillStyle = ink.starFill
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = ink.lineProgress
    ctx.stroke()
    ctx.strokeStyle = theme.lit
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * look.ring)
    ctx.stroke()
    ctx.lineCap = 'butt'
  }
  ctx.fillStyle = theme.lit
  corePath(ctx, x, y, core, box, look.shape)
  ctx.fill()
  if (look.shape > 0) {
    ctx.fillStyle = ink.litCore
    ctx.beginPath()
    ctx.arc(x, y, Math.max(1, g.lit.core * box) * look.shape, 0, Math.PI * 2)
    ctx.fill()
  }
}
