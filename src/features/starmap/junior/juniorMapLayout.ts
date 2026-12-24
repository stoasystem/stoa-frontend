/*
 * Where the five constellations of the primary tier's subject map stand
 * (`juniorPath.ts`, #904), and the line between them. Wide: one wave from left
 * to right. Phone: from the bottom up, two learned, the one being learned in
 * the middle, two to come above it.
 *
 * Every name is under its planet, and the line never goes through one: on a
 * wide screen it leaves a planet on the right and comes in on the left; on a
 * phone it leaves by the top, where no name is, and comes in from the side.
 *
 * Pure. The names' sizes are measured by the page and given.
 */
import type { JuniorPath, JuniorRole } from '@/features/starmap/junior/juniorPath'
import type { PathPoint } from '@/motion'

export type NameSize = { width: number; height: number }
export type LayoutStop = { role: JuniorRole; name: NameSize }
/** `r`: the progress ring's radius. */
export type PlacedStop = { x: number; y: number; r: number }
export type JuniorMapPlan = {
  stops: PlacedStop[]
  /** From each stop to the next, rim to rim. */
  legs: PathPoint[][]
  /** Off the edge of the screen, where the path goes on. */
  before: PathPoint[] | null
  after: PathPoint[] | null
  /** What it takes; more than it was given and the page scrolls. */
  height: number
}

/** Below this width it goes from the bottom up. */
export const JUNIOR_MAP_PHONE_BELOW = 640

const NAME_GAP = 5
/** The line starts and ends this far off a ring. */
const RIM = 5
const EDGE = 12

const PHONE = { small: 25, large: 50, most: 1.45, least: 0.82, columns: [0.24, 0.76], middle: 0.5, step: 1.5, gap: 8, slack: 26 } as const
const WIDE = {
  small: 48,
  large: 102,
  /** How much more room the one being learned gets. */
  share: 1.5,
  unit: 262,
  /** Above or below the one being learned, in small radii: learned, learned, current, next, next. */
  wave: [1, -0.25, 0, -0.45, 0.75],
} as const

/** Which of the five places each stop takes: the one being learned is always the third. */
export function slotsOf(roles: readonly JuniorRole[]): number[] {
  const current = roles.indexOf('current')
  // Everything learned: from the first place on.
  return roles.map((_, index) => (current < 0 ? index : 2 + index - current))
}

const isLarge = (role: JuniorRole) => role === 'current'

function wideCells(roles: readonly JuniorRole[], width: number) {
  const shares = roles.map((role) => (isLarge(role) ? WIDE.share : 1))
  const unit = Math.min(WIDE.unit, (width - 2 * EDGE) / shares.reduce((sum, share) => sum + share, 0))
  const total = shares.reduce((sum, share) => sum + share * unit, 0)
  let left = (width - total) / 2
  return shares.map((share) => {
    const cell = share * unit
    const x = left + cell / 2
    left += cell
    return { x, cell }
  })
}

/** The widest each name may be; a longer one takes another line. */
export function nameRooms(roles: readonly JuniorRole[], width: number): number[] {
  if (width >= JUNIOR_MAP_PHONE_BELOW) return wideCells(roles, width).map(({ cell }) => Math.floor(cell - 18))
  const slots = slotsOf(roles)
  // The middle one stops short of the line going up on its right; the others at the edge.
  const middle = 2 * ((PHONE.columns[1] - PHONE.middle) * width - RIM - 6)
  const side = 2 * (PHONE.columns[0] * width - 6)
  return slots.map((slot) => Math.floor(slot === 2 ? middle : side))
}

function curve(a: PathPoint, b: PathPoint, c: PathPoint, d: PathPoint, steps = 28): PathPoint[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const u = 1 - t
    const mix = (p: number, q: number, r: number, s: number) => u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s
    return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) }
  })
}

/** Out of `a` on the right, into `b` on the left. */
function across(a: PlacedStop, b: PlacedStop): PathPoint[] {
  const from = { x: a.x + a.r + RIM, y: a.y }
  const to = { x: b.x - b.r - RIM, y: b.y }
  const mid = (from.x + to.x) / 2
  return curve(from, { x: mid, y: from.y }, { x: mid, y: to.y }, to)
}

/** Out of `a` at the top, round, and into the side of `b` that faces it. */
function upAndIn(a: PlacedStop, b: PlacedStop): PathPoint[] {
  const from = { x: a.x, y: a.y - a.r - RIM }
  const to = { x: b.x + Math.sign(a.x - b.x) * (b.r + RIM), y: b.y }
  const k = 0.6
  return curve(from, { x: from.x, y: from.y + (to.y - from.y) * k }, { x: to.x + (from.x - to.x) * k, y: to.y }, to)
}

function placeWide(stops: readonly LayoutStop[], width: number, height: number, top: number) {
  const roles = stops.map((stop) => stop.role)
  const cells = wideCells(roles, width)
  const slots = slotsOf(roles)
  const at = (scale: number) => {
    const placed = stops.map((stop, i): PlacedStop => ({ x: cells[i].x, y: WIDE.wave[slots[i]] * WIDE.small * scale, r: (isLarge(stop.role) ? WIDE.large : WIDE.small) * scale }))
    const high = Math.min(...placed.map(({ y, r }) => y - r))
    const low = Math.max(...placed.map(({ y, r }, i) => y + r + NAME_GAP + stops[i].name.height))
    return { placed, high, tall: low - high }
  }
  const room = height - top
  let scale = Math.min(1.15, ...cells.map(({ cell }, i) => (cell - 36) / 2 / (isLarge(roles[i]) ? WIDE.large : WIDE.small)))
  let fit = at(scale)
  while (fit.tall > room && scale > 0.55) fit = at((scale = Math.max(0.55, scale - 0.05)))
  const shift = top + Math.max(0, room - fit.tall) / 2 - fit.high
  return { stops: fit.placed.map((stop) => ({ ...stop, y: stop.y + shift })), height: top + fit.tall }
}

function placePhone(stops: readonly LayoutStop[], width: number, height: number, top: number) {
  const slots = slotsOf(stops.map((stop) => stop.role))
  const x = [PHONE.columns[0], PHONE.columns[1], PHONE.middle, PHONE.columns[0], PHONE.columns[1]].map((share) => share * width)
  const at = (scale: number, slack: number) => {
    const radius = (i: number) => (isLarge(stops[i].role) ? PHONE.large : PHONE.small) * scale
    const placed: PlacedStop[] = []
    const put = (i: number, y: number) => (placed[i] = { x: x[slots[i]], y, r: radius(i) })
    const foot = (i: number) => placed[i].y + placed[i].r + NAME_GAP + stops[i].name.height
    const [first, second, middle, third, fourth] = [0, 1, 2, 3, 4].map((slot) => slots.indexOf(slot))
    let y = top
    // The furthest stands higher than the one before it by enough for the line to go up and over.
    if (fourth >= 0) put(fourth, y + radius(fourth))
    if (third >= 0) put(third, fourth >= 0 ? placed[fourth].y + PHONE.step * radius(fourth) : y + radius(third))
    y = Math.max(y, ...[third, fourth].filter((i) => i >= 0).map((i) => foot(i) + PHONE.gap + slack))
    if (middle >= 0) {
      put(middle, y + radius(middle))
      const named = { left: placed[middle].x - stops[middle].name.width / 2, right: placed[middle].x + stops[middle].name.width / 2 }
      // Beside the name where there is room, else under it.
      const below = (i: number, inner: number) => {
        const beside = i === second ? inner > named.right + 4 : inner < named.left - 4
        return Math.max(placed[middle].y + 26, beside ? placed[middle].y + placed[middle].r * 0.7 : foot(middle) + 4) + slack + radius(i)
      }
      // The line between the two runs under that name.
      const underName = first >= 0 && second >= 0 ? foot(middle) + PHONE.gap : 0
      const lowest = [first, second].filter((i) => i >= 0).map((i) => below(i, x[slots[i]] + (i === second ? -1 : 1) * Math.max(radius(i), stops[i].name.width / 2)))
      // The first stands a little lower than the second, never far: the line between them stays off their names.
      const y1 = Math.max(underName, ...lowest)
      if (second >= 0) put(second, y1)
      if (first >= 0) put(first, y1 + 0.4 * radius(first))
    } else {
      if (second >= 0) put(second, y + radius(second))
      if (first >= 0) put(first, y + 1.4 * radius(first))
    }
    return { placed, bottom: Math.max(...stops.map((_, i) => foot(i))) }
  }
  let scale: number = PHONE.most
  let fit = at(scale, 0)
  while (fit.bottom > height && scale > PHONE.least) fit = at((scale = Math.max(PHONE.least, scale - 0.05)), 0)
  // Room left over goes between the rows.
  if (fit.bottom < height) {
    const free = at(scale, Math.min(PHONE.slack, (height - fit.bottom) / 2))
    if (free.bottom <= height) fit = free
  }
  const shift = Math.max(0, height - fit.bottom) / 2
  return { stops: fit.placed.map((stop) => ({ ...stop, y: stop.y + shift })), height: fit.bottom }
}

/** `top`: what the page keeps at the top for where you are. */
export function planJuniorMap(stops: readonly LayoutStop[], path: Pick<JuniorPath, 'before' | 'after'>, box: { width: number; height: number; top: number }): JuniorMapPlan {
  if (stops.length === 0) return { stops: [], legs: [], before: null, after: null, height: box.top }
  const phone = box.width < JUNIOR_MAP_PHONE_BELOW
  const { stops: placed, height } = phone ? placePhone(stops, box.width, box.height, box.top) : placeWide(stops, box.width, box.height, box.top)
  const slots = slotsOf(stops.map((stop) => stop.role))
  const legs = placed.slice(1).map((to, i) => (phone && slots[i] !== 0 ? upAndIn(placed[i], to) : across(placed[i], to)))
  const start = placed[0]
  const end = placed[placed.length - 1]
  const drop = phone ? 0.5 : 0.9
  return {
    stops: placed,
    legs,
    before: path.before ? across({ x: -40, y: start.y + drop * start.r, r: 0 }, start) : null,
    after: path.after ? across(end, { x: box.width + 40, y: end.y - drop * end.r, r: 0 }) : null,
    height,
  }
}
