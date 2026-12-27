/*
 * Where everything stands on a planet's map (stoa-frontend#859): the islands,
 * the button under each and Murmi's place on it, the way between them and the
 * horizon. Pure and deterministic: the same places on the same canvas give
 * the same map, and what has been learned is no part of it, so learning a
 * lesson moves nothing.
 *
 *   - Wide: rows from the bottom up, the way winding through them; the last
 *     place of four or more is the moon in the sky.
 *   - Phone: one by one, from side to side, from the bottom up.
 *   - The islands are as large as the canvas lets them be; on a wide one a
 *     good step smaller, so that there is more planet than island (`AIRY`).
 *     Smaller than `SIZE.wide.least` they never get: then the map is taller
 *     than the canvas, and scrolls.
 *
 * An island's own drawing is in units, its middle at (0, 0); `scale` is the
 * pixels to a unit.
 */
import { landformsOf, SKY_FROM, type LandformKind } from '@/features/starmap/planetMap/landforms'
import { mapLegs } from '@/features/starmap/planetMap/mapLegs'
import { REACH, reachOf, touches, type IslandSite, type MapGeometry, type MapInput, type MapPlace } from '@/features/starmap/planetMap/mapSites'
import { labelLines, textWidth } from '@/features/starmap/surface/geometry/label'
import { isArchipelago } from '@/features/starmap/surface/geometry/route'
import type { Box, Point } from '@/features/starmap/surface/geometry/types'

const SIZE = {
  wide: { most: 1.08, least: 0.5, font: 17, small: 15.5, height: 44, now: 52, pad: 18, gap: 10, tick: 18, segment: 14, segmentGap: 3, segments: 72, room: 24, margin: 16, clear: 14 },
  phone: { most: 0.62, least: 0.5, font: 13, small: 13, height: 34, now: 38, pad: 11, gap: 6, tick: 14, segment: 9, segmentGap: 3, segments: 48, room: 12, margin: 8, clear: 12 },
} as const
type Size = (typeof SIZE)['wide' | 'phone']

/** More lessons than this are one bar, not a segment each. */
export const MOST_SEGMENTS = 8
/** The hard edge under a button, px. */
const BUTTON_DEPTH = 6

/** The planet's circle, of the canvas's width. */
const PLANET = 1.55
export const horizonAt = ({ x, y, r }: MapGeometry['horizon'], at: number) => y + r - Math.sqrt(Math.max(0, r * r - (at - x) ** 2))

const meet = (a: Box, b: Box, clear = 0) => a.left < b.right + clear && a.right > b.left - clear && a.top < b.bottom + clear && a.bottom > b.top - clear

/** Two islands this near each other leave no room for the way between. */
function crowd(a: { x: number; y: number; kind: LandformKind }, b: { x: number; y: number; kind: LandformKind }, scale: number, clear: number): boolean {
  const [p, q] = [reachOf(a.kind), reachOf(b.kind)]
  const dy = Math.max(0, b.y + q.up * scale - (a.y + p.down * scale), a.y + p.up * scale - (b.y + q.down * scale))
  return ((a.x - b.x) / ((p.rx + q.rx) * scale + clear)) ** 2 + (dy / ((p.ry + q.ry) * scale + clear * 0.5)) ** 2 < 1
}

type Plan = { rows: readonly (readonly number[])[]; sky: boolean }

/** Where the islands of a row stand, as shares of the width, in learning order. */
const PLANS: Readonly<Record<number, readonly Plan[]>> = {
  1: [{ rows: [[0.5]], sky: false }],
  2: [{ rows: [[0.3], [0.68]], sky: false }, { rows: [[0.27, 0.73]], sky: false }],
  3: [{ rows: [[0.2, 0.58], [0.8]], sky: false }, { rows: [[0.17, 0.5, 0.83]], sky: false }],
  4: [{ rows: [[0.2, 0.58], [0.8], [0.52]], sky: true }, { rows: [[0.16, 0.5, 0.84], [0.56]], sky: true }],
  5: [{ rows: [[0.17, 0.52], [0.82, 0.38], [0.56]], sky: true }, { rows: [[0.16, 0.5, 0.84], [0.68], [0.5]], sky: true }],
  6: [{ rows: [[0.16, 0.5, 0.84], [0.72, 0.325], [0.52]], sky: true }],
  7: [{ rows: [[0.15, 0.5, 0.85], [0.74, 0.47, 0.2], [0.52]], sky: true }, { rows: [[0.12, 0.37, 0.62, 0.87], [0.74, 0.3], [0.52]], sky: true }],
  8: [{ rows: [[0.12, 0.37, 0.62, 0.87], [0.75, 0.5, 0.25], [0.5]], sky: true }],
}
const THREES = [[0.17, 0.5, 0.83], [0.7, 0.32]]
const PAIRS = [[0.25, 0.68], [0.75, 0.32]]
const ZIGZAG = [[0.287], [0.708]]

/** Rows by turns, for any number of places; the last one alone, in the sky, from four on. */
function byTurns(count: number, turns: readonly (readonly number[])[], top: number): Plan {
  const sky = count >= SKY_FROM
  const rows: number[][] = []
  for (let left = sky ? count - 1 : count, i = 0; left > 0; i += 1) {
    const row = turns[i % turns.length].slice(0, left)
    rows.push(row)
    left -= row.length
  }
  if (sky) rows.push([turns === ZIGZAG ? ZIGZAG[rows.length % 2][0] : top])
  return { rows, sky }
}

function plansFor(count: number, layout: MapInput['layout']): Plan[] {
  if (layout === 'phone') return [count === 1 ? PLANS[1][0] : byTurns(count, ZIGZAG, 0)]
  return [...(PLANS[count] ?? []), byTurns(count, THREES, 0.5), byTurns(count, PAIRS, 0.5)]
}

/** How far the moon hangs over the planet's edge, in units. */
const MOON_OVER = 94

/** Wide: the share of the size that would just fit, the share of the width a full row of islands covers at most, and the size under which none of this makes them smaller. */
const AIRY = { fit: 0.82, row: 0.58, least: 0.56 }
/** Wide: the help star stands over the map's lower left corner, this far in and up from the foot, px. */
const HELP = { right: 84, height: 76 }

/** A plan of smaller islands is worth it only if they come out this much larger. */
const WORTH = 1.2

type Label = { lines: string[]; width: number; height: number; fontSize: number; lineHeight: number; segment: number }

/** The button under an island as large as it ever gets: learned or current, whichever is the wider. */
function labelOf({ name, lessons }: MapPlace, size: Size, scale: number, free: number): Label {
  const fontSize = size === SIZE.wide && scale < 0.78 ? size.small : size.font
  const count = lessons > MOST_SEGMENTS ? 1 : lessons
  const segment = lessons > MOST_SEGMENTS ? size.segments : Math.min(size.segment, Math.floor((size.segments - (count - 1) * size.segmentGap) / Math.max(1, count)))
  const segments = count > 0 ? count * segment + (count - 1) * size.segmentGap + size.gap : 0
  const around = 2 * size.pad + segments + size.tick + size.gap
  const most = size === SIZE.wide ? Math.min(420, free * 0.46) : free * 0.6
  // The current one's words are a tenth larger.
  const larger = 1.1
  const lines = labelLines(name, Math.max(6, (most - around) / (fontSize * larger)))
  const lineHeight = Math.round(fontSize * 1.25)
  const extra = (lines.length - 1) * lineHeight
  return { lines, width: Math.ceil(Math.max(...lines.map(textWidth)) * fontSize * larger + around), height: size.now + extra, fontSize, lineHeight, segment }
}

type Item = { x: number; y: number; kind: LandformKind; row: number; box: Box; label: Label }

const topOf = ({ y, kind }: Item, scale: number) => y + (reachOf(kind).up - reachOf(kind).ry) * scale

/** How often rows are moved apart for a leg that found no way, and by how much each time, px. */
const TRIES = 9
const APART = 10
/** From this try on the moon hangs lower than the header, so that the way comes to it under that. */
const UNDER = 3

export function mapLayout(input: MapInput): MapGeometry {
  const extra = new Map<number, number>()
  let made = layOut(input, extra)
  let best = made
  for (let i = 0; i < TRIES && made.blocked.length > 0; i += 1) {
    for (const place of made.blocked) {
      const { row } = made.map.sites[place]
      // The row over it as well: its names hang down beside the way in.
      for (const one of [row, row + 1]) extra.set(one, (extra.get(one) ?? 0) + APART)
    }
    // On a wide canvas smaller islands leave more between them, too.
    made = layOut(input, extra, input.layout === 'wide' ? made.map.scale - 0.03 : undefined, i >= UNDER)
    if (made.blocked.length < best.blocked.length) best = made
  }
  return best.map
}

/** `extra`: px more under a row, by its number. */
function layOut(input: MapInput, extra: ReadonlyMap<number, number>, most = Infinity, under = false): { map: MapGeometry; blocked: number[] } {
  const { places, width, height, layout, reserved } = input
  if (places.length === 0) throw new Error('A planet needs at least one place')
  const size = SIZE[layout]
  const free = width - reserved.right
  const foot = height - reserved.bottom
  const planet = { x: width / 2, r: PLANET * width }
  const corner = layout === 'phone' ? { left: free, right: free, bottom: 0 } : (input.corner ?? { left: free * 0.42, right: free - 190, bottom: 130 })
  const header: Box = { left: -Infinity, right: corner.left, top: -Infinity, bottom: reserved.top }
  const tools: Box = { left: corner.right, right: Infinity, top: -Infinity, bottom: corner.bottom }
  // The header is written on the sky: the planet's edge passes under its far end.
  const least = reserved.top - (horizonAt({ ...planet, y: 0 }, Math.min(corner.left, planet.x)))

  const place = (plan: Plan, scale: number) => {
    const ids = places.map(({ id }) => id)
    const kinds = landformsOf(ids, plan.sky, input.planet)
    const labels = places.map((one) => labelOf(one, size, scale, free))
    const items: Item[] = []
    const at = (index: number, share: number, row: number, y: number): Item => {
      const kind = kinds[index]
      const { rx, button } = reachOf(kind)
      // Its shadow falls to the right.
      const half = (rx + (kind === 'moon' ? 0 : 14)) * scale
      const label = labels[index]
      // The way to the moon comes round the left of its name: there has to be some sky between that and the header.
      const clear = kind === 'moon' && layout === 'wide' ? Math.min(corner.left + label.width / 2 + 60, corner.right - label.width / 2 - 20) : 0
      const x = Math.min(free - size.margin - half, Math.max(size.margin + half, share * free, clear))
      const left = Math.min(free - size.margin - label.width, Math.max(size.margin, x - label.width / 2))
      const top = y + button * scale
      return { x, y, kind, row, label, box: { left, right: left + label.width, top, bottom: top + label.height + BUTTON_DEPTH } }
    }
    let index = 0
    let last = 0
    let tight = false
    plan.rows.forEach((row, r) => {
      const from = index
      index += row.length
      const sky = plan.sky && r === plan.rows.length - 1
      // The middle of three stands a little further off, so that the way swings.
      const lift = (i: number) => (row.length > 2 && i % 2 ? 40 * scale : 0)
      const build = (y: number) => row.map((share, i) => at(from + i, share, r, y - lift(i)))
      const clash = (some: readonly Item[]) =>
        some.some((a) => items.some((b) => crowd(a, b, scale, size.room) || meet(a.box, b.box, size.clear) || touches(a, scale, b.box, size.clear * 0.5) || touches(b, scale, a.box, size.clear * 0.5)))
      // The planet's edge passes between the moon and the islands.
      let y = r === 0 ? 0 : sky ? Math.min(...items.map((item) => topOf(item, scale) - horizonAt({ ...planet, y: 0 }, item.x))) - (MOON_OVER + 10) * scale : last - 60 * scale
      if (r > 0) while (clash(build(y))) y -= 4
      y -= extra.get(r) ?? 0
      const some = build(y)
      if (some.some((a, i) => some.slice(i + 1).some((b) => crowd(a, b, scale, size.room * 1.6) || meet(a.box, b.box, size.clear) || touches(a, scale, b.box) || touches(b, scale, a.box)))) tight = true
      items.push(...some)
      last = y - Math.max(0, ...row.map((_, i) => (sky ? 0 : lift(i))))
    })
    return { items, tight, kinds }
  }

  const moved = (item: Item, by: number): Item => ({ ...item, y: item.y + by, box: { ...item.box, top: item.box.top + by, bottom: item.box.bottom + by } })

  /** How far down the whole has to come for nothing of it to be under the header, off the sky or over the planet's edge. */
  const short = (items: readonly Item[], plan: Plan, scale: number) => {
    let by = 0
    const edge = () => horizonOf(items.map((item) => moved(item, by)), plan, scale)
    const wrong = () => {
      const y = edge()
      return items.some((one) => {
        const item = moved(one, by)
        if (under && item.kind === 'moon' && item.y < reserved.top) return true
        if (topOf(item, scale) < 8 || [header, tools].some((box) => meet(item.box, box) || touches(item, scale, box, 6))) return true
        return item.kind !== 'moon' && topOf(item, scale) < horizonAt({ ...planet, y }, item.x) + 8 * scale
      })
    }
    while (wrong() && by < 4000) by += 4
    return by
  }
  function horizonOf(items: readonly Item[], plan: Plan, scale: number) {
    if (plan.sky) return Math.max(least, items[items.length - 1].y + MOON_OVER * scale)
    return Math.max(least, Math.min(...items.map((item) => topOf(item, scale) - horizonAt({ ...planet, y: 0 }, item.x))) - 40 * scale)
  }

  const settle = (plan: Plan, scale: number) => {
    const { items, tight } = place(plan, scale)
    const low = Math.max(...items.map((item) => item.box.bottom + (layout === 'wide' && item.box.left < HELP.right ? HELP.height : 0)))
    const stood = items.map((item) => moved(item, foot - low))
    return { plan, scale, items: stood, tight, down: short(stood, plan, scale) }
  }
  const best = (plan: Plan) => {
    for (let scale = Math.min(most, size.most); scale > size.least; scale -= 0.02) {
      const one = settle(plan, scale)
      if (one.tight || one.down > 0) continue
      if (layout === 'phone') return one
      const across = Math.max(...plan.rows.map((row) => row.length)) * 2 * REACH.ground.rx
      const smaller = Math.max(AIRY.least, Math.min(scale * AIRY.fit, (free * AIRY.row) / across))
      const airy = smaller < scale ? settle(plan, smaller) : one
      return airy.tight || airy.down > 0 ? one : airy
    }
    return settle(plan, size.least)
  }
  const all = plansFor(places.length, layout).map(best).filter((one, i, list) => !one.tight || list.every((other) => other.tight))
  // The first plan is the one meant for so many; another only for a good reason.
  const cost = (one: (typeof all)[number]) => one.scale / (1 + one.down / height)
  const chosen = all.reduce((kept, one) => (cost(one) > cost(kept) * WORTH ? one : kept))

  const { plan, scale } = chosen
  let items = chosen.items.map((item) => moved(item, chosen.down))
  // Room to spare goes between the rows, as far as that looks well; what is left, half under them.
  if (chosen.down === 0) {
    const rows = plan.rows.length
    const spread = (by: number) => items.map((item) => moved(item, -by * item.row))
    let by = 0
    while (rows > 1 && by < (layout === 'wide' ? 150 : 70) * scale && short(spread(by + 4), plan, scale) === 0) by += 4
    items = spread(by)
    let up = 0
    while (up < height && short(items.map((item) => moved(item, -(up + 4))), plan, scale) === 0) up += 4
    items = items.map((item) => moved(item, -up / 2))
  }

  const horizon = { ...planet, y: Math.round(horizonOf(items, plan, scale)) }
  const sites = items.map(({ x: ax, y: ay, kind, row, box, label }, i): IslandSite => {
    const [x, y] = [Math.round(ax), Math.round(ay)]
    const { rx, ry, up, down } = reachOf(kind)
    const { murmi } = REACH
    const feet: Point = kind === 'moon' ? [x + 30 * scale, y + 34 * scale] : [x + murmi.x * scale, y + murmi.foot * scale]
    const top = Math.round(box.top)
    const left = Math.round(box.left)
    return {
      id: places[i].id,
      x,
      y,
      kind,
      row,
      label: { left, right: left + label.width, top, bottom: top + label.height, lines: label.lines, fontSize: label.fontSize, lineHeight: label.lineHeight, segment: label.segment },
      island: { left: x - rx * scale, right: x + rx * scale, top: y + (up - ry) * scale, bottom: y + (down + ry) * scale },
      murmi: { left: feet[0] - (murmi.size / 2) * scale, right: feet[0] + (murmi.size / 2) * scale, top: feet[1] - murmi.height * scale, bottom: feet[1] },
    }
  })
  const archipelago = isArchipelago(places)
  const { legs, blocked } = archipelago ? { legs: [], blocked: [] } : mapLegs(places, sites, scale, { left: 4, right: free - 4, top: 4, header, tools })
  const map = {
    width,
    height: height + Math.round(chosen.down),
    scale,
    archipelago,
    sites,
    legs,
    horizon,
  }
  return { map, blocked }
}
