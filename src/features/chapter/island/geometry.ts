/*
 * Where everything on an island is (stoa-frontend#859), worked out from the
 * room there is and the size of each button. No React, no DOM.
 *
 * The lessons stand along one path that starts at the bottom: in rows, there
 * and back again, on a wide screen, from side to side on a phone. The rocket
 * is the last stop. Each stop takes the first place up the island where it
 * covers nothing below it; what room is left over then goes between them. An
 * island that needs more than the window has grows, and the page scrolls.
 *
 * Every stop keeps room for Murmi, not only the one Murmi is on, so nothing
 * moves from one lesson to the next.
 */
import { outline, type Vertex, type Wave } from '@/features/starmap/islands/shape'

export type Size = { w: number; h: number }
export type Box = { x0: number; y0: number; x1: number; y1: number }
type Point = { x: number; y: number }

export type IslandInput = {
  width: number
  height: number
  /** What stands at the top left: how far it reaches right and down. */
  header: Size
  /** Kept free along the bottom. */
  foot: number
  /** The lessons' buttons, in order. */
  stops: readonly Size[]
  /** The button under the rocket. */
  goal: Size
  /** What Murmi says at stop `at`, over its head. */
  says?: (Size & { at: number }) | null
}

export type StopPlace = Point & { scale: number; button: Point; murmi: Point & { height: number } }
export type Leg = { d: string; points: Point[] }
export type Landmark = Point & { kind: 'arch' | 'pool' | 'crystals'; scale: number }

/** Where something stands and how much room it has. */
export type Place = Point & { w: number; h: number }
/** Room for something small on the open land. */
export type Small = Point & { scale: number }

export type IslandGeometry = {
  phone: boolean
  /** Of the whole picture: the window's, or more. */
  height: number
  horizon: number
  island: Point & { top: Vertex[]; depth: number }
  stops: StopPlace[]
  /** From each stop to the next, the last one to the rocket. */
  legs: Leg[]
  rocket: StopPlace
  says: Point | null
  landmarks: Landmark[]
  small: Small[]
  /** Along the back; `size` of 1 is as wide as a dune of the approved picture. */
  landforms: Place[]
  ripples: (Point & { scale: number })[]
  /** The land that is not needed for the way: where the landforms may be. */
  back: Box
}

/** Under this it is a phone's: the way goes up from side to side. */
export const PHONE_BELOW = 700
/** How wide a button may be; the one to go on from is set larger. */
export const buttonRoom = (width: number, now = false) => (width < PHONE_BELOW ? Math.min(240, Math.round(width * 0.62)) : now ? 280 : 250)

const GAP = 10
const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))

export const overlap = (a: Box, b: Box, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap
/** A box centred on `x`, from `y0` down. */
export const around = (x: number, y0: number, { w, h }: Size): Box => ({ x0: x - w / 2, y0, x1: x + w / 2, y1: y0 + h })

function inside(polygon: readonly Vertex[], x: number, y: number): boolean {
  let within = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [ax, ay] = polygon[i]
    const [bx, by] = polygon[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within
  }
  return within
}
const boxInside = (polygon: readonly Vertex[], centre: Point, box: Box, reach = 1) =>
  [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]].every(([x, y]) => inside(polygon, (x - centre.x) / reach, (y - centre.y) / reach))

/** What a stop covers, seen from its own middle: the stone, its button, Murmi on it, and what Murmi says. */
type Stand = { boxes: (Box & { murmi?: true })[]; place: (at: Point) => StopPlace; says?: Point }

function standAt(x: number, { stone, murmi }: { stone: number; murmi: number }, button: Size, width: number, says: Size | null): Stand {
  const half = 62 * stone
  const middle = clamp(x, button.w / 2 + GAP, width - button.w / 2 - GAP)
  const under = 46 * stone + 2
  const feet = 16 * stone
  const boxes: Stand['boxes'] = [
    { x0: x - half, y0: -18 * stone, x1: x + half, y1: 46 * stone },
    around(middle, under, { w: button.w, h: Math.max(44, button.h) }),
    { x0: x - murmi * 0.36, y0: feet - murmi, x1: x + murmi * 0.36, y1: feet, murmi: true },
  ]
  let bubble: Point | undefined
  if (says) {
    bubble = { x: clamp(x + 30, says.w / 2 + GAP, width - says.w / 2 - GAP), y: feet - murmi - says.h - 4 }
    boxes.push(around(bubble.x, bubble.y, says))
  }
  return {
    boxes,
    says: bubble,
    place: ({ y }) => ({ x, y, scale: stone, button: { x: middle, y: y + under }, murmi: { x, y: y + feet, height: murmi } }),
  }
}

/** The rocket, its button, and Murmi beside it, on the side the way comes from. */
function rocketStand(x: number, scale: number, murmi: number, from: -1 | 1, button: Size, width: number): Stand {
  const middle = clamp(x, button.w / 2 + GAP, width - button.w / 2 - GAP)
  const under = 84 * scale
  const beside = clamp(x + from * 74 * scale, murmi * 0.36 + 4, width - murmi * 0.36 - 4)
  const feet = 72 * scale
  return {
    boxes: [
      { x0: x - 42 * scale, y0: -54 * scale, x1: x + 78 * scale, y1: 81 * scale },
      around(middle, under, button),
      { x0: beside - murmi * 0.36, y0: feet - murmi, x1: beside + murmi * 0.36, y1: feet, murmi: true },
    ],
    place: ({ y }) => ({ x, y, scale, button: { x: middle, y: y + under }, murmi: { x: beside, y: y + feet, height: murmi } }),
  }
}

const lifted = (boxes: Stand['boxes'], y: number): Stand['boxes'] => boxes.map((box) => ({ ...box, y0: box.y0 + y, y1: box.y1 + y }))
/** There is one Murmi: never at two stops at once. */
const collides = (some: Stand['boxes'], others: Stand['boxes']) => some.some((a) => others.some((b) => !(a.murmi && b.murmi) && overlap(a, b, GAP)))

/** Stops in rows: each with its place in the row's wave (up is negative). A phone's rows have one each. */
type Row = { stand: Stand; wave: number }[]

/** From the bottom up, 0 for the first row: how high each has to be, at least `step` over the one before. */
function stack(rows: readonly Row[], steps: readonly number[]): number[] {
  const placed: Stand['boxes'] = []
  let y = 0
  return rows.map((row, i) => {
    if (i > 0) y -= steps[i]
    const boxes = () => row.flatMap(({ stand, wave }) => lifted(stand.boxes, y + wave))
    while (collides(boxes(), placed)) y -= 4
    placed.push(...boxes())
    return y
  })
}

const curve = (a: Point, control: Point, b: Point): Leg => ({
  d: `M${Math.round(a.x)} ${Math.round(a.y)}Q${Math.round(control.x)} ${Math.round(control.y)} ${Math.round(b.x)} ${Math.round(b.y)}`,
  points: Array.from({ length: 13 }, (_, i) => {
    const t = i / 12
    return { x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * control.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * control.y + t * t * b.y }
  }),
})

export function islandGeometry(input: IslandInput): IslandGeometry {
  return input.width < PHONE_BELOW ? phoneIsland(input) : wideIsland(input)
}

type Plan = {
  phone: boolean
  /** Everything drawn on it, against the approved picture. */
  size: number
  centre: number
  half: number
  depth: number
  top: number
  waves: readonly Wave[]
  square: number
  rows: Row[]
  /** How high the first of each row is over the last, at least. */
  steps: number[]
  /** From the top of the land down to the last stone, and from the lowest thing down to its near edge. */
  over: number
  under: number
  /** How high the rocket must stay under the top of the land. */
  rocketOver: number
  horizon: number
  mirrored: boolean
  leg: (a: StopPlace, b: StopPlace, i: number) => Leg
}

function phoneIsland(input: IslandInput): IslandGeometry {
  const { width, height, header, stops, goal, says } = input
  const size = clamp(width / 390, 0.88, 1.15)
  const n = stops.length
  const sides = [width * 0.277, width * 0.708]
  const rocketRight = n % 2 === 1 || n === 0
  const rocketX = rocketRight ? width * 0.744 : width * 0.256
  const rows: Row[] = stops.map((button, i) => [
    { stand: standAt(sides[i % 2], { stone: 0.58 * size, murmi: 78 * size }, button, width, says?.at === i ? says : null), wave: 0 },
  ])
  rows.push([{ stand: rocketStand(rocketX, 0.74 * size, 78 * size, rocketRight ? -1 : 1, goal, width), wave: 0 }])
  const top = Math.round(clamp(height * 0.196, header.h + 14, header.h + 80))
  return build(input, {
    phone: true,
    size,
    centre: width / 2,
    half: width * 0.533,
    depth: 34,
    top,
    waves: [[3, 0.015, 2.8], [4, 0.015, 1]],
    square: 0.72,
    rows,
    steps: rows.map(() => 96 * size),
    over: 176 * size,
    under: 40 * size,
    rocketOver: 88 * size,
    horizon: top - 16,
    mirrored: !rocketRight,
    leg(a, b, i) {
      const from = { x: a.x, y: a.y + 5 }
      if (i === n - 1) {
        const to = { x: b.x + (b.x > a.x ? -18 : 18) * size, y: b.murmi.y - 5 * size }
        return curve(from, { x: from.x + (to.x - from.x) * 0.675, y: from.y - 16 }, to)
      }
      const to = { x: b.x, y: b.y + 5 }
      return b.x > a.x ? curve(from, { x: from.x + (to.x - from.x) * 0.72, y: from.y - 12 }, to) : curve(from, { x: from.x + (to.x - from.x) * 0.4, y: to.y + 24 }, to)
    },
  })
}

function wideIsland(input: IslandInput): IslandGeometry {
  const { width, height, header, stops, goal, says } = input
  const size = clamp(Math.min(width / 1440, height / 844), 0.62, 1.2)
  const n = stops.length
  const centre = width / 2
  const half = width * 0.464
  const look = { stone: 1.1 * size, murmi: 138 * size }

  // How far apart two neighbours of a row have to be for their buttons to stand side by side.
  const reach = (i: number) => Math.max(stops[i]?.w ?? 0, says?.at === i ? says.w + 60 : 0, 150 * size)
  const pitch = stops.slice(1).reduce((most, _, i) => Math.max(most, (reach(i) + reach(i + 1)) / 2 + 2 * GAP), 0)
  const rocketAt = centre + half * 0.741
  const first = centre - half * 0.584
  const alone = (rocketAt - first) / Math.max(1, n - 1 + 0.7)
  // In one row, every other stop higher and the last one low, before the rocket, they stand closer than that: as long as none covers another.
  const high = 120 * size
  const inOne = stops.map((button, i) => lifted(standAt(first + alone * i, look, button, width, says?.at === i ? says : null).boxes, (n - 1 - i) % 2 ? -high : 0))
  const fits = inOne.every((boxes, i) => !inOne.slice(i + 1).some((others) => collides(boxes, others)))

  let places: { x: number; row: number; j: number }[]
  if (n <= 1 || fits) {
    places = stops.map((_, i) => ({ x: n === 1 ? centre - half * 0.36 : first + alone * i, row: 0, j: i }))
    places.push({ x: rocketAt, row: 0, j: n })
  } else {
    const [left, right] = [centre - half * 0.66, centre + half * 0.66]
    const columns = Math.max(2, Math.min(n, Math.floor((right - left) / pitch) + 1))
    const count = Math.ceil((n + 1) / columns)
    const [each, extra] = [Math.floor((n + 1) / count), (n + 1) % count]
    const widest = each + (extra > 0 ? 1 : 0)
    const apart = widest > 1 ? (right - left) / (widest - 1) : 0
    places = []
    let [column, way] = [0, 1]
    for (let row = 0; row < count; row += 1) {
      const long = each + (row < extra ? 1 : 0)
      for (let j = 0; j < long; j += 1) places.push({ x: left + apart * (column + way * j), row, j })
      column += way * (long - 1)
      way = -way
    }
  }
  const last = places[places.length - 1]
  const before = places[places.length - 2]
  const single = last.row === 0
  const wave = single ? high : 44 * size
  const rows: Row[] = Array.from({ length: last.row + 1 }, () => [])
  places.slice(0, -1).forEach(({ x, row, j }, i) => {
    rows[row].push({ stand: standAt(x, look, stops[i], width, says?.at === i ? says : null), wave: (single ? n - 1 - j : j) % 2 ? -wave : 0 })
  })
  const side = before && before.x > last.x + 1 ? 1 : before && before.x < last.x - 1 ? -1 : last.x > centre ? -1 : 1
  const rocket = rocketStand(last.x, 1.3 * size, look.murmi, side, goal, width)
  // It stands back: over its row, clear of all that is in it.
  const own = rows[last.row]
  let lift = -(single ? 205 : 150) * size
  while (collides(lifted(rocket.boxes, lift), own.flatMap(({ stand, wave: up }) => lifted(stand.boxes, up)))) lift -= 4
  own.push({ stand: rocket, wave: lift })

  // The land's edge is round: a short title leaves the sky beside it, a long one pushes the land down.
  const across = clamp((centre - header.w) / half, 0, 1)
  const round = (1 - (1 - across ** (2 / 0.86)) ** 0.43) * 200 * size
  const top = Math.round(Math.max(height * 0.165, header.h + 14 - round))
  return build(input, {
    phone: false,
    size,
    centre,
    half,
    depth: 58 * size,
    top,
    waves: [[2, 0.012, 0.5], [3, 0.02, 2.8], [4, 0.018, 1]],
    square: 0.86,
    rows,
    steps: rows.map(() => 130 * size),
    over: 215 * size,
    under: 56 * size,
    rocketOver: 78 * size,
    horizon: top - 36 * size,
    mirrored: last.x < centre,
    leg(a, b, i) {
      const from = { x: a.x, y: a.y + 8 * size }
      if (i === n - 1) {
        const near = Math.sign(b.x - a.x) || side * -1
        const to = { x: b.x - near * 19 * size, y: b.murmi.y + 12 * size }
        return Math.abs(b.x - a.x) < 40 ? bulge(from, to, side * -1) : curve(from, { x: from.x + (to.x - from.x) * 0.83, y: from.y - 8 * size }, to)
      }
      const to = { x: b.x, y: b.y + 8 * size }
      if (Math.abs(b.x - a.x) < 40) return bulge(from, to, Math.sign(a.x - centre))
      return curve(from, { x: from.x + (to.x - from.x) * 0.58, y: from.y + (to.y < from.y ? 12 : -8) * size }, to)
    },
  })

  /** From one row up to the next, out round the buttons between them. */
  function bulge(a: Point, b: Point, outward: number): Leg {
    return curve(a, { x: a.x + outward * 190 * size, y: (a.y + b.y) / 2 + 10 }, b)
  }
}

/** Where each stood on the approved picture, as shares of the land and of how far the drawing is from its middle. */
const LANDMARKS = {
  wide: [
    { kind: 'arch', x: -0.76, y: 0.58, scale: 0.95 },
    { kind: 'pool', x: 0.18, y: 0.418, scale: 0.95 },
    { kind: 'crystals', x: 0.521, y: 0.557, scale: 0.72 },
  ],
  phone: [
    { kind: 'arch', x: 0.16, y: 0.817, scale: 0.46 },
    { kind: 'pool', x: -0.4, y: 0.605, scale: 0.5 },
    { kind: 'crystals', x: 0.13, y: 0.402, scale: 0.46 },
  ],
} as const
const REACH = {
  arch: { x0: -84, y0: -116, x1: 84, y1: 14 },
  pool: { x0: -94, y0: -38, x1: 94, y1: 38 },
  crystals: { x0: -54, y0: -106, x1: 78, y1: 20 },
} as const
/** A small thing at scale 1, how many a window's worth of land has at the most, and how far apart they stand. */
const SMALL = { reach: { x0: -34, y0: -58, x1: 34, y1: 12 }, wide: { most: 8, apart: 170, scale: 1.1 }, phone: { most: 5, apart: 92, scale: 0.56 } } as const
/** Dunes of the approved picture: how far from the middle and under the top of the land, and how big. */
const LANDFORMS = {
  wide: [[-290, 154, 150, 104], [-105, 104, 110, 62], [220, 136, 140, 88], [350, 98, 90, 48]],
  phone: [[-85, 102, 74, 52], [1, 72, 52, 30]],
} as const
/** x from the middle, y as a share of the land. */
const RIPPLES = {
  wide: [[-240, 0.876], [-160, 0.931], [410, 0.729]],
  phone: [[15, 0.9]],
} as const

function build(input: IslandInput, plan: Plan): IslandGeometry {
  const { phone, size, centre, depth, top, rows } = plan
  const { width, height, foot } = input
  const n = input.stops.length
  const heights = stack(rows, plan.steps)
  const all = () => rows.flatMap((row, i) => row.map(({ stand, wave }) => ({ stand, y: heights[i] + wave })))
  const rocketY = () => all()[n].y
  /** From the lowest thing up to what has to be under the top of the land. */
  const lowest = Math.max(...rows.flatMap((row, i) => row.flatMap(({ stand, wave }) => lifted(stand.boxes, heights[i] + wave).map((box) => box.y1))))
  const highest = () => {
    const stones = all().slice(0, n).map(({ y, stand }) => Math.min(y - plan.over, stand.says ? stand.says.y + y - GAP : 0))
    return Math.min(rocketY() - plan.rocketOver, ...stones, ...all().slice(0, n).map(({ y, stand }) => y + stand.boxes[2].y0))
  }
  const room = height - foot - 6 - depth - top - plan.under
  const need = lowest - highest()
  if (need < room && rows.length > 1) {
    const last = heights[heights.length - 1]
    const more = (room - need) / Math.max(1, -last)
    for (let i = 1; i < heights.length; i += 1) heights[i] *= 1 + more
  }
  const tall = Math.max(room, lowest - highest())
  const bottom = top + tall + plan.under
  // The top of the land and what is nearest to it are where they have to be; a single row stands in the middle of what is left.
  const spare = tall - (lowest - highest())
  const down = bottom - plan.under - lowest - spare * 0.4

  const placed = all().map(({ stand, y }) => ({ stand, y: y + down, at: stand.place({ x: 0, y: Math.round(y + down) }) }))
  const stops = placed.slice(0, n).map(({ at }) => at)
  const rocket = placed[n].at
  const legs = stops.map((stop, i) => plan.leg(stop, stops[i + 1] ?? rocket, i))
  const boxes = placed.flatMap(({ stand, y }) => lifted(stand.boxes, y))
  // Of the rocket, its foot and its tip: the corners beside its nose are air.
  const stones = placed.slice(0, n).map(({ stand, y }) => lifted([stand.boxes[0]], y)[0])
  stones.push({ x0: rocket.x - 42 * rocket.scale, y0: rocket.y + 50 * rocket.scale, x1: rocket.x + 78 * rocket.scale, y1: rocket.y + 81 * rocket.scale })
  stones.push({ x0: rocket.x - 6, y0: rocket.y - 54 * rocket.scale, x1: rocket.x + 6, y1: rocket.y })

  // As round as the approved picture, unless a stone or the way would stand over its edge.
  const middle = { x: centre, y: (top + bottom) / 2 }
  let square = plan.square
  // The squarer, the straighter its edge: the same waves would dent it.
  const edge = () => outline(plan.half, (bottom - top) / 2, plan.waves.map(([times, deep, turn]): Wave => [times, deep * (square / plan.square) ** 1.5, turn]), square)
  let land = edge()
  const holds = () => stones.every((box) => boxInside(land, middle, box, 0.96)) && legs.every(({ points }) => points.every(({ x, y }) => inside(land, (x - centre) / 0.96, (y - middle.y) / 0.96)))
  while (square > 0.24 && !holds()) {
    square -= 0.04
    land = edge()
  }

  const turn = plan.mirrored ? -1 : 1
  const spread = phone ? size : plan.half / 668
  const way = [...boxes, ...legs.flatMap(({ points }) => points.map(({ x, y }) => ({ x0: x - 14, y0: y - 14, x1: x + 14, y1: y + 14 })))]
  // What would stand behind the rocket or the title goes to the side of it, as far as the land does, and to nobody else's place.
  const nose = { x0: rocket.x - 34 * rocket.scale, y0: rocket.y - 54 * rocket.scale, x1: rocket.x + 34 * rocket.scale, y1: rocket.y + 81 * rocket.scale }
  const title = { x0: 0, y0: 0, x1: input.header.w, y1: input.header.h }
  const boxOf = ({ x, y, w, h }: Place, wide = 0.8): Box => ({ x0: x - w * wide, y0: y - h, x1: x + w * wide, y1: y + 6 })
  const beside = (spot: Place, i: number, all: readonly Place[]) => {
    const seen = (at: Place) => !overlap(boxOf(at), nose, 6) && (phone || !overlap(boxOf(at), title, 4))
    if (seen(spot)) return spot
    const fits = (at: Place) => seen(at) && boxInside(land, middle, { ...boxOf(at), y0: at.y - 10 }, 0.94) && !way.some((box) => overlap(boxOf(at), box, 4)) && !all.some((other, j) => j !== i && overlap(boxOf(at, 0.6), boxOf(other, 0.6)))
    // Sideways before down, and no further than it has to.
    for (let far = 10; far <= 420 * size; far += 10) {
      for (let down = 0; down <= Math.min(far, 160 * size); down += 10) {
        for (const x of [spot.x - far + down, spot.x + far - down]) {
          const at = { ...spot, x, y: spot.y + down }
          if (fits(at)) return at
        }
      }
    }
    return spot
  }
  const landforms = LANDFORMS[phone ? 'phone' : 'wide']
    .map(([x, y, w, h]): Place => ({ x: centre + x * spread * turn, y: top + y * size, w: w * Math.min(spread, size * 1.1), h: h * size }))
  // One after the other: each knows where those before it went.
  landforms.forEach((spot, i) => {
    landforms[i] = beside(spot, i, landforms)
  })
  const taken = [...way]
  const free = (box: Box) => box.x0 > 4 && box.x1 < width - 4 && !taken.some((other) => overlap(box, other, 4)) && boxInside(land, middle, box, 0.95)

  // One of each for about as much land as the approved picture has, near where it stood there.
  const window = phone ? 592 * size : 612 * size
  const sections = Math.max(1, Math.round((bottom - top) / window))
  const landmarks: Landmark[] = []
  const backs = landforms.map(({ x, y, w, h }) => ({ x0: x - w, y0: y - h, x1: x + w, y1: y + h * 0.28 }))
  for (let section = 0; section < sections; section += 1) {
    for (const { kind, x, y, scale } of LANDMARKS[phone ? 'phone' : 'wide']) {
      const wanted = { x: centre + x * plan.half * turn, y: top + ((section + y) / sections) * (bottom - top) }
      const spot = nearest(wanted, window * 0.55, (at) => {
        const box = reachOf(kind, at, scale * size)
        return free(box) && !backs.some((other) => overlap(box, other))
      })
      if (!spot) continue
      taken.push(reachOf(kind, spot, scale * size))
      landmarks.push({ kind, ...spot, scale: scale * size })
    }
  }
  const ripples = RIPPLES[phone ? 'phone' : 'wide']
    .map(([x, y]) => ({ x: centre + x * spread, y: top + y * (bottom - top), scale: phone ? size * 0.5 : size }))
    .filter(({ x, y, scale }) => free({ x0: x, y0: y - 8 * scale, x1: x + 144 * scale, y1: y + 8 * scale }))

  // What is still open gets small things, spread out: the same places for the same island every time.
  const sparse = SMALL[phone ? 'phone' : 'wide']
  const small: Small[] = []
  taken.push(...ripples.map(({ x, y, scale }) => ({ x0: x, y0: y - 8 * scale, x1: x + 144 * scale, y1: y + 8 * scale })))
  for (let i = 1; i <= 260 && small.length < sparse.most * sections; i += 1) {
    const at = { x: Math.round(centre + (halton(i, 2) * 2 - 1) * plan.half * 0.92), y: Math.round(top + (0.16 + halton(i, 3) * 0.8) * (bottom - top)) }
    // The nearer, the larger.
    const scale = sparse.scale * size * (0.84 + (0.3 * (at.y - top)) / (bottom - top))
    const box = { x0: at.x + SMALL.reach.x0 * scale, y0: at.y + SMALL.reach.y0 * scale, x1: at.x + SMALL.reach.x1 * scale, y1: at.y + SMALL.reach.y1 * scale }
    if (small.some((other) => Math.hypot(other.x - at.x, (other.y - at.y) * 1.6) < sparse.apart * size)) continue
    if (!free(box) || backs.some((other) => overlap(box, other))) continue
    taken.push(box)
    small.push({ ...at, scale })
  }
  small.sort((a, b) => a.y - b.y)

  const speaking = input.says ? placed[input.says.at] : null
  const says = speaking?.stand.says ? { x: speaking.stand.says.x, y: speaking.stand.says.y + speaking.y } : null
  return {
    phone,
    height: Math.max(height, Math.ceil(bottom + depth + foot + 6)),
    horizon: plan.horizon,
    island: { ...middle, top: land, depth },
    stops,
    legs,
    rocket,
    says,
    landmarks,
    small,
    landforms,
    ripples,
    back: { x0: centre - plan.half, y0: top, x1: centre + plan.half, y1: top + (phone ? 116 : 180) * size },
  }
}

/** Evenly spread numbers between 0 and 1, never two together. */
function halton(i: number, base: number): number {
  let [share, sum] = [1, 0]
  for (let n = i; n > 0; n = Math.floor(n / base)) {
    share /= base
    sum += share * (n % base)
  }
  return sum
}

/** Which of `count` small things stands at each place: the one whose like is furthest away, so that no two alike are neighbours. */
export function takeTurns(places: readonly Point[], count: number): number[] {
  const chosen: number[] = []
  for (const [i, { x, y }] of places.entries()) {
    const away = Array.from({ length: count }, (_, kind) => Math.min(1e6 + ((i - kind + count) % count === 0 ? 1 : 0), ...chosen.flatMap((other, j) => (other === kind ? [Math.hypot(places[j].x - x, places[j].y - y)] : []))))
    chosen.push(away.indexOf(Math.max(...away)))
  }
  return chosen
}

function reachOf(kind: Landmark['kind'], { x, y }: Point, scale: number): Box {
  const reach = REACH[kind]
  return { x0: x + reach.x0 * scale, y0: y + reach.y0 * scale, x1: x + reach.x1 * scale, y1: y + reach.y1 * scale }
}

/** The nearest place to `wanted` that will do, looked for in rings round it. */
function nearest(wanted: Point, within: number, fits: (at: Point) => boolean): Point | null {
  for (let r = 0; r <= within; r += 14) {
    const steps = r === 0 ? 1 : 16
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * 2 * Math.PI
      const at = { x: Math.round(wanted.x + Math.cos(angle) * r), y: Math.round(wanted.y + Math.sin(angle) * r) }
      if (fits(at)) return at
    }
  }
  return null
}
