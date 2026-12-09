/*
 * Where the solar system home puts things (card 136, boards Main and
 * PhoneHome). Wide: the sun in the middle, each planet on its own tilted
 * orbit, the inner ones first. Phone: the sun at the top, the planets down
 * the page, left and right in turn, each on an arc round the sun.
 */

/** The board's size: lengths below are for it and scale with the box. Its height is what the system needs above the dock. */
export const BOARD = { width: 1440, height: 720 } as const

export const SOLAR = {
  /** Orbit radii on the board, from the sun outwards; one per orbit slot. */
  orbitRx: [260, 390, 530, 650],
  /** How flat an orbit is seen: ry = rx * this. */
  flat: 0.35,
  /** The plane's tilt, degrees. */
  tilt: -7,
  /** Where on its orbit each slot's planet sits, degrees; positive is in front of the sun. */
  angle: [115, -38, 192, 40],
  /** Each slot's planet glyph on the board (the glyph's box; its body is 80/144 of it). */
  glyph: [126, 84, 176, 168],
  sun: 210,
  /** The sun's centre, as a share of the height above the room kept at the bottom. */
  centreY: 0.52,
  /** Room kept at the bottom: the dock alone (the card beside it), or the dock with the card above it. */
  reserve: { beside: 100, above: 196 },
  /** Smallest and largest scale of the board. */
  minScale: 0.5,
  maxScale: 1.15,
  /** The slow sway round each planet's place: amplitude in degrees, period in ms; a short step every tick, so a planet stands still most of the time. */
  driftDeg: 5,
  driftPeriod: 90_000,
  driftTick: 4_000,
} as const

export const PHONE = {
  /** Below this width the phone layout is used. */
  below: 640,
  sun: 96,
  sunTop: 72,
  glyph: [80, 64, 100, 108],
  /** Planet centres, as shares of the width, left and right. */
  side: [0.25, 0.75],
  /** Room kept under the planets: the dock and the continue card. */
  reserve: 200,
  gap: 72,
  /** The step between planets at which they are drawn full size, and the least share they shrink to. */
  roomy: 96,
  minFit: 0.6,
} as const

export type Placed = { x: number; y: number; size: number; front: boolean }

export function boardScale(width: number, height: number): number {
  const fit = Math.min(width / BOARD.width, height / BOARD.height)
  return Math.min(SOLAR.maxScale, Math.max(SOLAR.minScale, fit))
}

/** A point of an orbit slot at `angle` degrees, relative to the sun, scale applied. */
export function onOrbit(orbit: number, angle: number, scale: number): { x: number; y: number } {
  const rx = SOLAR.orbitRx[orbit] * scale
  const ry = rx * SOLAR.flat
  const a = (angle * Math.PI) / 180
  const t = (SOLAR.tilt * Math.PI) / 180
  const ex = rx * Math.cos(a)
  const ey = ry * Math.sin(a)
  return { x: ex * Math.cos(t) - ey * Math.sin(t), y: ex * Math.sin(t) + ey * Math.cos(t) }
}

/** The sway of a slot's planet at `elapsed` ms, degrees. */
export function drift(orbit: number, elapsed: number): number {
  return SOLAR.driftDeg * Math.sin((2 * Math.PI * elapsed) / SOLAR.driftPeriod + orbit * 1.7)
}

export function placeWide(orbits: readonly number[], width: number, height: number, elapsed: number, reserve: number) {
  const room = Math.max(0, height - reserve)
  const scale = boardScale(width, room)
  const cx = width / 2
  const cy = room * SOLAR.centreY
  const planets: Placed[] = orbits.map((orbit) => {
    const point = onOrbit(orbit, SOLAR.angle[orbit] + drift(orbit, elapsed), scale)
    return { x: cx + point.x, y: cy + point.y, size: SOLAR.glyph[orbit] * scale, front: point.y > 0 }
  })
  return { scale, sun: { x: cx, y: cy, size: SOLAR.sun * scale }, planets }
}

export function placePhone(orbits: readonly number[], width: number, height: number, lift = 0) {
  const sun = { x: width / 2, y: PHONE.sunTop + PHONE.sun / 2, size: PHONE.sun }
  const top = sun.y + PHONE.gap
  const bottom = Math.max(top, height - PHONE.reserve - lift)
  const step = orbits.length > 0 ? (bottom - top) / orbits.length : 0
  // A short screen draws the planets smaller rather than on top of each other.
  const fit = Math.min(1, Math.max(PHONE.minFit, step / PHONE.roomy))
  const planets: Placed[] = orbits.map((orbit, index) => ({
    x: width * PHONE.side[index % 2],
    y: top + step * (index + 0.5),
    size: PHONE.glyph[orbit] * fit,
    front: true,
  }))
  return { sun, planets }
}
