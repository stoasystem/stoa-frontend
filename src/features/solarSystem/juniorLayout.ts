/*
 * Where the primary tier's home (ADR 0009, #903) puts the sun and the planets.
 * Few and large: the planets stand in two columns either side of the sun, each
 * in a row of its own, so none can meet another whatever their number, their
 * names or the screen. Each then gets the orbit that runs through it.
 */
import type { PlanetBody } from '@/features/solarSystem/planetArt'

/** Below this width the phone's sizes are used. */
export const JUNIOR_PHONE_BELOW = 640

type Spec = {
  /** The sun's glyph box; its rays reach `SUN_REACH` of it from the centre. */
  sun: number
  /** The progress ring's diameter round each planet. */
  ring: number
  ringMin: number
  /** The name under the ring, the gap included. */
  name: number
  /** The least between a row and the next. */
  gap: number
  /** How flat an orbit is: ry = rx * this. */
  flat: number
  /** How far from the sun, in shares of half the width, in the planets' order. */
  out: readonly number[]
}

/** A planet's ring against `Spec.ring`; a body not named is that size. */
const BODY_SIZE: Partial<Record<PlanetBody, number>> = { moon: 0.72, mars: 0.82, jupiter: 1.12, saturn: 1.18 }

/** How far a planet is drawn from its centre, in rings: Saturn's own rings pass its progress ring. */
const drawnReach = (body: PlanetBody) => (body === 'saturn' ? 0.7 : 0.5)

export const JUNIOR: Record<'wide' | 'phone', Spec> = {
  wide: { sun: 210, ring: 152, ringMin: 44, name: 40, gap: 6, flat: 0.42, out: [0.5, 0.4, 0.56, 0.52, 0.4, 0.6] },
  phone: { sun: 124, ring: 94, ringMin: 44, name: 32, gap: 4, flat: 1, out: [0.55, 0.64, 0.5, 0.52] },
}

/** The sun's rays, from its centre, as a share of its box. */
export const SUN_REACH = 0.38
/** How far off its row's middle a planet stands, as a share of the room left there: the two columns do not sit level. */
const STAGGER = 0.3
/** The widest the wide layout spreads. */
const SPREAD = 1440

export type JuniorPlaced = { x: number; y: number; ring: number; orbit: { rx: number; ry: number } }

/** Which column each of `count` planets stands in. One alone is right of the sun; of three, two are. */
export function columnsOf(count: number): ('left' | 'right')[] {
  if (count === 1) return ['right']
  return Array.from({ length: count }, (_, index) => (index % 2 === 0 && !(count === 3 && index === 2) ? 'left' : 'right'))
}

const rowsIn = (count: number) => {
  const columns = columnsOf(count)
  return Math.max(1, columns.filter((side) => side === 'left').length, columns.filter((side) => side === 'right').length)
}

/** The least height the sky takes for so many planets; on a shorter screen the page scrolls. */
export function juniorMinHeight(count: number, width: number): number {
  const spec = JUNIOR[width < JUNIOR_PHONE_BELOW ? 'phone' : 'wide']
  return rowsIn(count) * (spec.ringMin + spec.name + spec.gap)
}

export function placeJunior(bodies: readonly PlanetBody[], width: number, height: number) {
  const phone = width < JUNIOR_PHONE_BELOW
  const spec = JUNIOR[phone ? 'phone' : 'wide']
  const half = Math.min(width, SPREAD) / 2
  const scale = phone ? 1 : Math.min(1.1, Math.max(0.75, width / SPREAD))
  const sun = {
    x: width / 2,
    y: height * (phone ? 0.42 : 0.5),
    size: Math.max(56, Math.min(spec.sun * scale, height * 0.55, width * 0.32)),
  }
  const reach = sun.size * SUN_REACH
  const columns = columnsOf(bodies.length)
  // One size for all, from the tightest column: a planet alone in its column is not drawn larger than its fellows.
  const largest = Math.max(1, ...bodies.map((body) => BODY_SIZE[body] ?? 1))
  const base = Math.min(spec.ring * scale, (height / rowsIn(bodies.length) - spec.name - spec.gap) / largest)
  const planets = bodies.map((body, index): JuniorPlaced => {
    const side = columns[index]
    const rows = columns.filter((column) => column === side).length
    const row = columns.slice(0, index).filter((column) => column === side).length
    const cell = height / rows
    const away = spec.out[index % spec.out.length] * half
    let ring = Math.max(spec.ringMin, base * (BODY_SIZE[body] ?? 1))
    const top = () => {
      const free = Math.max(0, cell - ring - spec.name)
      return cell * row + free / 2 + (side === 'left' || bodies.length === 1 ? 1 : -1) * STAGGER * free
    }
    // Level with the sun, the ring stays clear of its rays.
    if (top() < sun.y + reach && top() + ring > sun.y - reach) ring = Math.max(spec.ringMin, Math.min(ring, 2 * (away - reach - spec.gap)))
    const edge = ring * drawnReach(body) + 8
    const x = Math.min(width - edge, Math.max(edge, sun.x + (side === 'left' ? -away : away)))
    const y = top() + ring / 2
    return { x, y, ring, orbit: orbitThrough(x - sun.x, y - sun.y, spec.flat, Math.min(sun.y, height - sun.y) - 2) }
  })
  return { phone, sun, planets, orbits: apart(planets.map((planet) => planet.orbit)) }
}

/**
 * The orbit through a planet `dx`, `dy` from the sun. One that would leave the
 * sky's top or bottom is drawn flatter instead, `room` high, unless the planet
 * itself stands too near that edge for it.
 */
function orbitThrough(dx: number, dy: number, flat: number, room: number): JuniorPlaced['orbit'] {
  const rx = Math.hypot(dx, dy / flat)
  const share = Math.abs(dy) / room
  if (rx * flat <= room || !(share < 0.85)) return { rx, ry: rx * flat }
  return { rx: Math.abs(dx) / Math.sqrt(1 - share * share), ry: room }
}

/** The orbits to draw: two almost on each other would read as one smudged line, so the second is left out. */
function apart(orbits: readonly JuniorPlaced['orbit'][]) {
  const drawn: JuniorPlaced['orbit'][] = []
  for (const orbit of orbits) if (!drawn.some((other) => Math.abs(other.rx - orbit.rx) < 12 && Math.abs(other.ry - orbit.ry) < 12)) drawn.push(orbit)
  return drawn
}
