/*
 * Where the solar system home puts things (card 136, boards Main and
 * PhoneHome). Wide: the sun in the middle, each planet on its own tilted
 * orbit, the inner ones first. Phone: the sun at the top, the planets down
 * the page, left and right in turn, each on an arc round the sun.
 */
import { ATTN } from '@/lib/attention'

/** The board's size: lengths below are for it and scale with the box. Its height is what the system needs above the dock. */
export const BOARD = { width: 1440, height: 720 } as const

export const SOLAR = {
  /** Orbit radii on the board, from the sun outwards; one per orbit slot: Earth, Mars, Jupiter, Saturn. */
  orbitRx: [270, 390, 530, 650],
  /** How flat an orbit is seen: ry = rx * this. */
  flat: 0.35,
  /** The plane's tilt, degrees. */
  tilt: -7,
  /** Where on its orbit each slot's planet sits, degrees; positive is in front of the sun. */
  angle: [115, -38, 192, 40],
  /** Each slot's planet glyph on the board (the glyph's box; its body is 80/144 of it). */
  glyph: [126, 84, 176, 168],
  /** Subjects without a planet: moons on one orbit outside the planets, at these places in turn. */
  moon: { rx: 740, angle: [75, -122, 100], glyph: 72 },
  sun: 210,
  /** The sun's centre, as a share of the height above the room kept at the bottom. */
  centreY: 0.52,
  /** Room kept at the bottom: the dock alone (the card beside it), or the dock with the card above it. */
  reserve: { beside: 100, above: 196 },
  /** The continue card's height the room above was set for, beside the dock and above it; a taller card takes the difference too, up to `growMax`. */
  card: { beside: 153, above: 93, growMax: 160 },
  /** Smallest and largest scale of the board. */
  minScale: 0.5,
  maxScale: 1.15,
} as const

export const PHONE = {
  /** Below this width the phone layout is used. */
  below: 640,
  sun: 96,
  sunTop: 72,
  glyph: [80, 64, 100, 108],
  moon: 56,
  /** Planet centres, as shares of the width, left and right. */
  side: [0.25, 0.75],
  /** Room kept under the planets: the dock and the continue card. */
  reserve: 200,
  gap: 72,
  /** The step between planets at which they are drawn full size, and the least share they shrink to. */
  roomy: 96,
  minFit: 0.6,
  /** Below this step the names are set smaller and "last here" goes beside the name, so the words still fit between planets. */
  dense: 64,
  /** A short screen with that many planets: a smaller sun, and the planets in one column at the left edge, their names the width of the screen beside them. */
  tight: { sun: 64, gap: 40, left: 16 },
  /** 卡 139：一列放不下时，行星图形不小于这么大，各行按量到的名字块高度往下排，页面变长可滚动；行与行之间再留这么多。 */
  overflow: { glyph: 40, gap: 4 },
  /**
   * Over Murmi's bubble on the galaxy: how far above it the planets end, the
   * least a planet shrinks to, and the step that holds a name with its count under it.
   */
  overBubble: { gap: 8, glyph: 28, twoLines: 44 },
} as const

/** An orbit slot's radius, place and glyph on the board; slots past the planets' are the moons'. */
export function slot(orbit: number): { rx: number; angle: number; glyph: number; phoneGlyph: number } {
  if (orbit < SOLAR.orbitRx.length) return { rx: SOLAR.orbitRx[orbit], angle: SOLAR.angle[orbit], glyph: SOLAR.glyph[orbit], phoneGlyph: PHONE.glyph[orbit] }
  const index = orbit - SOLAR.orbitRx.length
  const angles = SOLAR.moon.angle
  // More moons than places: the next round sits a little further on.
  const angle = angles[index % angles.length] + 24 * Math.floor(index / angles.length)
  return { rx: SOLAR.moon.rx, angle, glyph: SOLAR.moon.glyph, phoneGlyph: PHONE.moon }
}

export type Placed = { x: number; y: number; size: number; front: boolean }

export function boardScale(width: number, height: number): number {
  const fit = Math.min(width / BOARD.width, height / BOARD.height)
  return Math.min(SOLAR.maxScale, Math.max(SOLAR.minScale, fit))
}

/** A point of an orbit slot at `angle` degrees, relative to the sun, scale applied. */
export function onOrbit(orbit: number, angle: number, scale: number): { x: number; y: number } {
  const rx = slot(orbit).rx * scale
  const ry = rx * SOLAR.flat
  const a = (angle * Math.PI) / 180
  const t = (SOLAR.tilt * Math.PI) / 180
  const ex = rx * Math.cos(a)
  const ey = ry * Math.sin(a)
  return { x: ex * Math.cos(t) - ey * Math.sin(t), y: ex * Math.sin(t) + ey * Math.cos(t) }
}

/** 卡 137：行星沿轨道摆到 ±ATTN.sway.deg 时相对原位的位移，CSS 在两端之间往返。 */
export function swayEnds(orbit: number, scale: number): { from: { x: number; y: number }; to: { x: number; y: number } } {
  const { angle } = slot(orbit)
  const at = onOrbit(orbit, angle, scale)
  const end = (deg: number) => {
    const point = onOrbit(orbit, angle + deg, scale)
    return { x: point.x - at.x, y: point.y - at.y }
  }
  return { from: end(-ATTN.sway.deg), to: end(ATTN.sway.deg) }
}

export function placeWide(orbits: readonly number[], width: number, height: number, reserve: number) {
  const room = Math.max(0, height - reserve)
  const scale = boardScale(width, room)
  const cx = width / 2
  const cy = room * SOLAR.centreY
  const planets: Placed[] = orbits.map((orbit) => {
    const { angle, glyph } = slot(orbit)
    const point = onOrbit(orbit, angle, scale)
    return { x: cx + point.x, y: cy + point.y, size: glyph * scale, front: point.y > 0 }
  })
  return { scale, sun: { x: cx, y: cy, size: SOLAR.sun * scale }, planets }
}

/**
 * 卡 139：rows 是量到的每颗行星名字块的高度。等分的一格放不下某一行时，各行按实际高度往下排，
 * height 随之变长，首页在手机上滚动，继续卡与收藏卡跟着下移。
 *
 * `clear`: what Murmi's bubble on the galaxy takes at the foot, its head too.
 * The planets then stand closer together above it, each on the side it has
 * without the bubble, so that they only slide back once it is gone. Where a
 * name with its count under it does not fit, the two stand on one line; the
 * page scrolls only if that is not enough either.
 */
export function placePhone(orbits: readonly number[], width: number, height: number, lift = 0, rows: readonly number[] = [], clear = 0) {
  const foot = PHONE.reserve + lift
  const reserve = Math.max(foot, clear)
  const band = (sunSize: number, gap: number, kept = reserve) => {
    const sun = { x: width / 2, y: PHONE.sunTop + sunSize / 2, size: sunSize }
    const top = sun.y + gap
    const bottom = Math.max(top, height - kept)
    return { sun, top, step: orbits.length > 0 ? (bottom - top) / orbits.length : 0 }
  }
  const roomy = band(PHONE.sun, PHONE.gap)
  const dense = roomy.step < PHONE.dense
  const column = band(PHONE.sun, PHONE.gap, foot).step < PHONE.dense
  const { sun, top, step } = dense ? band(PHONE.tight.sun, PHONE.tight.gap) : roomy
  // A short screen draws the planets smaller rather than on top of each other.
  const fit = Math.min(1, Math.max(PHONE.minFit, step / PHONE.roomy))
  // 一列时行星一样大：名字都从同一条竖线起，大行星的到期角标不会探进小行星那行的进度字上。
  const columnSize = Math.min(Math.max(...orbits.map((orbit) => slot(orbit).phoneGlyph * fit)), Math.max(step, PHONE.overflow.glyph))
  // Over the bubble no planet is taller than its step, and where a step has no room for two lines the count stands beside the name.
  const over = clear > foot
  const oneLine = over && step < PHONE.overBubble.twoLines
  const tallest = over ? Math.max(step, PHONE.overBubble.glyph) : Infinity
  const sizes = orbits.map((orbit) => Math.min(tallest, column ? columnSize : slot(orbit).phoneGlyph * fit))
  const need = sizes.map((size, index) => Math.max(size, rows[index] ?? 0))
  const overflow = need.some((n) => n > step)
  const centres: number[] = []
  let y = top
  for (const n of need) {
    const room = overflow ? n + PHONE.overflow.gap : step
    centres.push(y + room / 2)
    y += room
  }
  const planets: Placed[] = sizes.map((size, index) => ({
    x: column ? PHONE.tight.left + size / 2 : width * PHONE.side[index % 2],
    y: centres[index],
    size,
    front: true,
  }))
  const tall = overflow ? Math.max(height, y + reserve) : height
  return { sun, planets, dense, column, oneLine, height: tall }
}

/**
 * 卡 137：宽屏行星名居中写在行星下方，长的起点文字会伸出屏幕边。返回名字横向要挪多少 px，
 * 让它留在 [edge, room - edge] 里；比这段还宽时居中。
 */
export function keepInside(centre: number, width: number, room: number, edge: number): number {
  if (room <= 0 || width <= 0) return 0
  if (width + 2 * edge >= room) return room / 2 - centre
  const left = centre - width / 2
  if (left < edge) return edge - left
  const right = centre + width / 2
  if (right > room - edge) return room - edge - right
  return 0
}
