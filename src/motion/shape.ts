import type { MotionRoleSpec } from './roles'

/**
 * The shapes a surface passes through between what it came from (progress 0)
 * and itself (1), from two rectangles. Nothing here touches the page.
 *
 * The surface is clipped, never scaled, so what is in it is not squashed. It
 * is carried as well only as far as its origin lies outside it, or, led by
 * its corner, all the way: then what is in its top left is seen throughout.
 */
export type Rect = { left: number; top: number; width: number; height: number }

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** With no origin to use, it fades and comes up by this much (px). */
export const DRIFT = 24
/** One that unfolds from its own top edge has this much of it there from the first (px): about its title. */
export const HEAD = 72
/** Room for the surface's own shadow around the clip as it arrives (px). */
const BLEED = 40
/** Room around the origin's twin for its focus ring (px). */
const HALO = 4
/** An `edge` surface needs at least this much way up from its origin (px), and its origin within it by this much. */
const LEAST_TRAVEL = 40
const STRAY = 8
/** Pulled down from the top of the screen, square corners are round again after this much (px). */
const ROUND_OVER = 20

export type Growth = {
  grows: MotionRoleSpec['grows']
  /** The origin's box from the surface's own sides, once carried by `carry`. */
  inset: { top: number; right: number; bottom: number; left: number }
  carry: { x: number; y: number }
  radius: number
  originRadius: number
}

/** The way from `origin` to `surface`, or null when there is none to show: the origin gone, off screen, or out of an `edge` surface's reach. */
export function growthFrom({
  surface,
  origin,
  viewport,
  grows,
  radius,
  originRadius,
  corner = false,
  whole = false,
}: {
  surface: Rect
  origin: Rect | null
  viewport: { width: number; height: number }
  grows: MotionRoleSpec['grows']
  radius: number
  originRadius: number
  /** Its top left corner sets out from the origin's. */
  corner?: boolean
  /** An origin wider than it is met at its whole width. */
  whole?: boolean
}): Growth | null {
  if (!origin || !(origin.width > 0) || !(origin.height > 0)) return null
  const seen =
    origin.left < viewport.width && origin.top < viewport.height && origin.left + origin.width > 0 && origin.top + origin.height > 0
  if (!seen) return null
  const width = whole ? origin.width : Math.min(origin.width, surface.width)
  const height = Math.min(origin.height, surface.height)
  // The place in the surface nearest to the origin; the rest of the way it is carried.
  const left = corner ? surface.left : clamp(origin.left + (origin.width - width) / 2, surface.left, surface.left + surface.width - width)
  const top = corner ? surface.top : clamp(origin.top + (origin.height - height) / 2, surface.top, surface.top + surface.height - height)
  const carry = { x: origin.left + (origin.width - width) / 2 - left, y: origin.top + (origin.height - height) / 2 - top }
  const inset = {
    top: top - surface.top,
    left: left - surface.left,
    right: surface.left + surface.width - left - width,
    bottom: surface.top + surface.height - top - height,
  }
  if (grows === 'edge' && (inset.top < LEAST_TRAVEL || Math.abs(carry.x) > STRAY || Math.abs(carry.y) > STRAY)) return null
  return { grows, inset, carry, radius, originRadius: Math.min(originRadius, height / 2) }
}

/** The clip, its top edge, corners and place at `progress`; past 1 an `edge` surface is pulled up beyond open. */
export function growthAt(growth: Growth, progress: number, anchored = false) {
  const { inset, carry, radius, originRadius } = growth
  const ring = anchored ? HALO : 0
  if (growth.grows === 'edge') {
    const p = clamp(progress)
    const down = (1 - progress) * inset.top
    // The sides reach the surface's within the first half of the way up.
    const wide = smoothstep(0, 0.5, p)
    const open = radius < ROUND_OVER ? mix(radius, ROUND_OVER, clamp(down / ROUND_OVER)) : radius
    const top = mix(originRadius + ring, open, clamp((inset.top - down) / 80))
    const bottom = mix(originRadius + ring, 0, smoothstep(0.1, 0.6, p))
    const side = (px: number) => (px - ring) * (1 - wide)
    return {
      wide,
      top: down - ring * (1 - wide),
      carry: { x: carry.x * (1 - wide), y: carry.y * (1 - wide) },
      clipPath: `inset(${down - ring * (1 - wide)}px ${side(inset.right)}px ${side(inset.bottom)}px ${side(inset.left)}px round ${top}px ${top}px ${bottom}px ${bottom}px)`,
    }
  }
  const p = clamp(progress)
  const at = (px: number) => (px - ring) * (1 - p)
  // Only once the others are there too: beside a side still on its way it
  // would show what is still to be uncovered, and the corners would be square.
  const below = BLEED * smoothstep(0.2, 0.6, p) * clamp(1 - Math.abs(at(Math.max(inset.right, inset.bottom, inset.left))) / 8)
  // With only the top edge still to come, the shadow below need not wait for
  // it, or it would jump out at the end; the sides and the top do, to the last
  // pixel, or the surface's own border would stand up past that edge.
  const bleed = below * clamp(1 - Math.abs(at(inset.top)))
  const side = (px: number) => `${at(px) - bleed}px`
  const corner = mix(originRadius + ring, radius, p)
  const top = corner + bleed
  const bottom = Math.max(0, top - (below - bleed))
  return {
    wide: p,
    top: at(inset.top),
    carry: { x: carry.x * (1 - p), y: carry.y * (1 - p) },
    clipPath: `inset(${side(inset.top)} ${side(inset.right)} ${at(inset.bottom) - below}px ${side(inset.left)} round ${top}px ${top}px ${bottom}px ${bottom}px)`,
  }
}

/**
 * How much of the surface shows over its origin. One that carries the origin's
 * twin (`anchored`) is the origin as it sets out, and gives way to the real one
 * only over the last of the way home; any other fades through at the origin.
 */
export function presence(progress: number, { anchored, homeward }: { anchored: boolean; homeward: boolean }) {
  if (anchored) return homeward ? smoothstep(0, 0.1, progress) : 1
  return smoothstep(0, 0.35, progress)
}

/** Where the marked parts of an `edge` surface stand, `down` px below open and `risen` px above the origin, under a header `lid` high. */
export function partsAt(down: number, risen: number, lid: number) {
  return {
    /**
     * The header rides on the top edge, and shows once there is room for it and
     * a line under it: its ground first, so its words never lie on others.
     */
    edge: { y: down, ground: smoothstep(lid * 1.4, lid * 1.7, risen), words: smoothstep(lid * 1.65, lid * 2.2, risen) },
    /** What ends at the origin stays there; its last lines come up from behind it. */
    end: Math.max(0, 80 - risen),
    /** What begins at the top starts on the edge, and is pushed down as the header comes in. */
    start: down - lid * (1 - smoothstep(0, lid * 2.8, risen)),
  }
}
