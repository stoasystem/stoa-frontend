/*
 * The star itself, all the way from the map to its chapter: the map's glyph
 * at 0 and the chapter's star at 1, one shape turning into the other. Every
 * state has its own glyph on the map (`render/glyph.ts`) and the chapter has
 * one shape for all, a core in a ring, so what a glyph has and the ring has
 * not goes early and what it lacks grows.
 */
import { clamp, mix, smoothstep } from '@/motion'
import { sparklePoints } from '@/features/starmap/components/StarGlyph'
import type { StarDrawn } from '@/features/starmap/engine/starMapEngine'
import { BREATHE } from '@/features/starmap/motion/motionPolicy'
import { MARK } from '@/features/starmap/render/constellation137'
import { withAlpha } from '@/features/starmap/render/flatInk'
import { STATE_GLYPH } from '@/features/starmap/render/glyph'

const TURN = Math.PI * 2

/** What changes as a length or a place: these are carried over when an end turns out to be somewhere else. */
export type Pose = { x: number; y: number; core: number; ring: number; line: number }

/** The star as its chapter draws it: `unit` px to one of its box of 100 (`Destination`, ConstellationPath.tsx). */
export type StarAtHome = { x: number; y: number; unit: number; progress: number; lit: boolean }

export type StarInk = {
  sky: string
  raised: string
  lit: string
  litCore: string
  text: string
  locked: string
  track: string
  ahead: string
}

export function readInk(element: Element): StarInk {
  const style = getComputedStyle(element)
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  return {
    sky: read('--sky', '#0B0E17'),
    raised: read('--sky-2', '#171C2A'),
    lit: read('--lit', '#D4B06A'),
    litCore: read('--starmap-lit-core', 'rgb(234, 219, 180)'),
    text: read('--on-sky-text', '#EDE9DE'),
    locked: read('--starmap-star-locked', 'rgb(95, 101, 120)'),
    track: read('--line-progress', 'rgba(212, 176, 106, 0.32)'),
    ahead: read('--constellation-ahead', 'rgba(255, 255, 255, 0.3)'),
  }
}

/** The chapter's star, of its box of 100: the core to the outside of its outline, the hole inside it, the ring and its line. */
const HOME = { core: 24, hole: 20, ring: 46, line: 5 }

export function poseAtHome({ x, y, unit }: StarAtHome): Pose {
  return { x, y, core: HOME.core * unit, ring: HOME.ring * unit, line: HOME.line * unit }
}

const stroke = (share: number, box: number) => Math.max(STATE_GLYPH.minStroke, share * box)

export function poseOnMap(star: StarDrawn, x: number, y: number): Pose {
  const g = STATE_GLYPH
  const box = star.size
  const thick = star.chosen ? MARK.thicken : 1
  const at = (core: number, ring: number, line: number): Pose => ({ x, y, core: core * box, ring: ring * box, line: stroke(line, box) * thick })
  if (star.look === 'in_progress') return at(g.inProgress.core, g.inProgress.ring, g.inProgress.width)
  if (star.look === 'lit') return at(g.lit.tip * g.lit.waist, g.inProgress.ring, g.inProgress.width)
  if (star.look === 'waiting') return at(g.waiting.dot, g.waiting.dot, g.ready.width)
  return star.recommended ? at(g.inProgress.core, g.recommended.ring, g.recommended.width) : at(0, g.ready.ring, g.ready.width)
}

/** Lengths by their ratio, so the whole grows evenly; what is not there yet grows from nothing. `way` is how far the place has come. */
export function poseBetween(near: Pose, home: Pose, progress: number, way: number): Pose {
  const length = (a: number, b: number) => (a > 0.5 ? a * (b / a) ** progress : mix(a, b, progress))
  return {
    x: mix(near.x, home.x, way),
    y: mix(near.y, home.y, way),
    core: length(near.core, home.core),
    ring: length(near.ring, home.ring),
    line: length(near.line, home.line),
  }
}

/** The light round the star to go on with, as the map breathes it (`drawLiveMarks`): in step with it, so handing over shows nothing. */
function haloOf(star: StarDrawn, now: number) {
  const swell = star.still ? 0.6 : 0.5 - 0.5 * Math.cos(((now % BREATHE.periodMs) / BREATHE.periodMs) * TURN)
  const base = STATE_GLYPH.inProgress.ring * star.size
  return { inner: base * 0.6, radius: Math.max(26, base * 3) * (1 + 0.18 * swell), alpha: mix(0.16, 0.5, swell), swell }
}

export function drawStarAt(c: CanvasRenderingContext2D, star: StarDrawn, home: Pick<StarAtHome, 'progress' | 'lit'>, pose: Pose, progress: number, ink: StarInk) {
  const p = progress
  const { look } = star
  const lit = look === 'lit'
  const back = 1 - p
  const disc = (radius: number, fill: string, alpha = 1) => {
    if (alpha <= 0.002 || radius <= 0.05) return
    c.globalAlpha = alpha
    c.fillStyle = fill
    c.beginPath()
    c.arc(0, 0, radius, 0, TURN)
    c.fill()
  }
  const halo = star.breathes ? haloOf(star, performance.now()) : null

  c.save()
  c.translate(pose.x, pose.y)
  // A lit star has no ring on the map: it opens out of the core.
  const folded = lit ? 1 - smoothstep(0.1, 0.6, p) : 0
  const ring = mix(pose.ring, Math.max(0.1, pose.core - pose.line / 2), folded)
  if (folded < 0.999) {
    // Solid until its chapter's lines are there to be seen through it.
    disc(ring, ink.sky, 1 - smoothstep(0.55, 1, p))
    c.lineWidth = pose.line
    const track = (colour: string, alpha: number, dash?: number[]) => {
      if (alpha <= 0.002) return
      c.globalAlpha = alpha
      c.strokeStyle = colour
      c.setLineDash(dash ?? [])
      c.beginPath()
      c.arc(0, 0, ring, 0, TURN)
      c.stroke()
      c.setLineDash([])
    }
    if (look === 'in_progress') {
      track(ink.track, back)
      if (star.chosen) track(ink.text, MARK.brighten * back)
    } else if (look === 'ready' && star.recommended) {
      const share = ring / STATE_GLYPH.recommended.ring
      track(ink.lit, 0.95 * (1 - smoothstep(0, 0.35, p)), [STATE_GLYPH.recommended.dash[0] * share, STATE_GLYPH.recommended.dash[1] * share])
    } else if (look === 'ready') {
      track(ink.text, 1 - smoothstep(0, 0.6, p))
      if (halo) track(ink.lit, (0.75 + 0.25 * halo.swell) * (1 - smoothstep(0, 0.4, p)))
    }
    track(ink.ahead, p)
    const walked = mix(look === 'in_progress' ? clamp(star.progress) : lit ? 1 : 0, home.progress, p)
    if (walked > 0) {
      c.globalAlpha = 1
      c.strokeStyle = ink.lit
      c.lineCap = walked < 1 ? 'round' : 'butt'
      c.beginPath()
      c.arc(0, 0, ring, -Math.PI / 2, -Math.PI / 2 + TURN * walked)
      c.stroke()
      c.lineCap = 'butt'
    }
  }

  if (look === 'waiting') disc(pose.core, ink.locked, 1 - smoothstep(0, 0.5, p))
  const rays = lit ? 1 - smoothstep(0, 0.32, p) : 0
  if (rays > 0) {
    // Every point of the four rays sinks to the core's own edge.
    const points = sparklePoints(STATE_GLYPH.lit.tip * star.size * (pose.ring / (STATE_GLYPH.inProgress.ring * star.size)), STATE_GLYPH.lit.waist)
    c.globalAlpha = 1
    c.fillStyle = ink.lit
    c.beginPath()
    for (let i = 0; i < points.length; i += 1) {
      const [ax, ay] = points[i]
      const [bx, by] = points[(i + 1) % points.length]
      for (let k = 0; k < 8; k += 1) {
        const x = mix(ax, bx, k / 8)
        const y = mix(ay, by, k / 8)
        const far = Math.hypot(x, y)
        const r = mix(pose.core, far, rays)
        c.lineTo((x / far) * r, (y / far) * r)
      }
    }
    c.closePath()
    c.fill()
  } else disc(pose.core, ink.lit, look === 'waiting' ? smoothstep(0, 0.5, p) : 1)
  if (!home.lit) disc(pose.core * (HOME.hole / HOME.core) * smoothstep(0.28, 0.85, p), ink.raised)
  if (rays > 0) disc(STATE_GLYPH.lit.core * star.size * rays, ink.litCore)

  if (star.reviewDue && lit) {
    const gone = 1 - smoothstep(0, 0.2, p)
    const at = STATE_GLYPH.review.offset * star.size
    c.translate(at, -at)
    disc(STATE_GLYPH.review.radius * star.size + stroke(STATE_GLYPH.review.outline, star.size) / 2, ink.sky, gone)
    disc(Math.max(1.5, STATE_GLYPH.review.radius * star.size), ink.text, gone)
    c.translate(-at, at)
  }

  const glow = halo ? halo.alpha * (1 - smoothstep(0, 0.4, p)) : 0
  if (halo && glow > 0.004) {
    const light = c.createRadialGradient(0, 0, halo.inner, 0, 0, halo.radius)
    light.addColorStop(0, ink.lit)
    light.addColorStop(0.35, withAlpha(ink.lit, 0.42))
    light.addColorStop(1, withAlpha(ink.lit, 0))
    c.globalAlpha = glow
    c.fillStyle = light
    c.beginPath()
    c.arc(0, 0, halo.radius, 0, TURN)
    c.fill()
  }
  c.restore()
  c.globalAlpha = 1
}
