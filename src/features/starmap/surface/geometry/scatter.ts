/*
 * What is strewn over the ground: scenery on the land, sandbars in a lagoon,
 * vehicles at sea, clouds, and the texture of sea and land. All of it keeps off
 * the places, their names, Murmi's spots and the way between them.
 */
import { sample, type Grid } from '@/features/starmap/surface/geometry/grid'
import type { Box, Leg, Point, Prop, Site, Vehicle } from '@/features/starmap/surface/geometry/types'
import { THEMES, type SurfacePlanet } from '@/features/starmap/surface/themes'

type Ground = {
  width: number
  height: number
  grain: number
  sites: readonly Site[]
  legs: readonly Leg[]
  any: Grid
  /** The planet's edge over a given x. */
  horizon: (x: number) => number
  random: () => number
}

const overlaps = (a: Box, b: Box, pad = 0) => a.left - pad < b.right && a.right + pad > b.left && a.top - pad < b.bottom && a.bottom + pad > b.top
const about = (x: number, y: number, w: number, up: number, down = up): Box => ({ left: x - w, right: x + w, top: y - up, bottom: y + down })
const far = (all: readonly { x: number; y: number }[], x: number, y: number, by: number) => all.every((p) => Math.hypot(p.x - x, p.y - y) >= by)

const onPlace = (box: Box, sites: readonly Site[], pad: number) =>
  sites.some((site) => overlaps(box, site.landform, pad) || overlaps(box, site.label, pad) || overlaps(box, site.murmi, pad))
const onRoute = (box: Box, legs: readonly Leg[], pad: number) =>
  legs.some((leg) => leg.points.some(([x, y]) => x > box.left - pad && x < box.right + pad && y > box.top - pad && y < box.bottom + pad))

/** Scenery, per piece of land and from back to front. `arts`: how many drawings there are to take turns. */
export function sceneryOn(pieces: readonly Grid[], ground: Ground, most: number, arts: number): Prop[][] {
  const { width, height, grain, sites, legs, random, horizon } = ground
  const out: Prop[][] = pieces.map(() => [])
  const all: Prop[] = []
  for (let tries = 0; tries < 2600 && all.length < most; tries += 1) {
    const x = 20 + random() * (width - 40)
    const y = random() * height
    if (y < horizon(x) + 36 * grain) continue
    const piece = pieces.findIndex((grid) => sample(grid, x, y) < -16 * grain && sample(grid, x + 20 * grain, y) < -9 && sample(grid, x - 20 * grain, y) < -9)
    if (piece < 0) continue
    const box = about(x, y, 24 * grain, 34 * grain, 9 * grain)
    if (onPlace(box, sites, 4 * grain) || onRoute(box, legs, 7 * grain) || !far(all, x, y, 46 * grain)) continue
    const prop = { x, y, scale: (0.8 + random() * 0.4) * grain, art: (all.length + 1) % arts }
    all.push(prop)
    out[piece].push(prop)
  }
  return out.map((props) => props.sort((a, b) => a.y - b.y))
}

export function sandbarsIn(lagoon: Grid, ground: Ground, vehicles: readonly Vehicle[], most: number): Prop[] {
  const { width, height, grain, sites, legs, any, random } = ground
  const out: Prop[] = []
  for (let tries = 0; tries < 2600 && out.length < most; tries += 1) {
    const x = 24 * grain + random() * (width - 48 * grain)
    const y = random() * height
    if (sample(lagoon, x, y) > -20 * grain || [-22, 0, 22].some((dx) => sample(any, x + dx * grain, y) < 20 * grain)) continue
    const box = about(x, y, 28 * grain, 26 * grain, 14 * grain)
    if (onPlace(box, sites, 6 * grain) || onRoute(box, legs, 8 * grain) || !far(out, x, y, 66 * grain) || !far(vehicles, x, y, 66 * grain)) continue
    out.push({ x, y, scale: (0.7 + random() * 0.6) * grain, art: out.length % 4 })
  }
  return out
}

/** Half a vehicle's width, and how far it stands above and below the line it travels. */
const CRAFT = { half: 26, up: 30, down: 14 } as const

/** One vehicle on each leg asked for, where the leg is clearest. */
export function vehiclesOn(legs: readonly Leg[], sites: readonly Site[], scale: number): Vehicle[] {
  return legs.map((leg) => {
    const gapTo = ([x, y]: Point, box: Box) =>
      Math.max(box.left - (x + CRAFT.half * scale), x - CRAFT.half * scale - box.right, box.top - (y + CRAFT.down * scale), y - CRAFT.up * scale - box.bottom)
    const last = leg.points.length - 1
    let best = Math.round(last / 2)
    let most = -Infinity
    let space = 0
    leg.points.forEach((point, i) => {
      if (i < last * 0.12 || i > last * 0.88) return
      const room = Math.min(6, ...sites.flatMap((site) => [gapTo(point, site.landform), gapTo(point, site.label), gapTo(point, site.murmi) * 0.1]))
      // Among equally clear spots, the one nearest the middle.
      const worth = room - Math.abs(i / last - 0.5) * 50
      if (worth > most) [best, most, space] = [i, worth, room]
    })
    const [x, y] = leg.points[best]
    const ahead = leg.points[Math.min(last, best + 1)][0] - leg.points[Math.max(0, best - 1)][0]
    // Between two close islands it is drawn smaller rather than over one of them.
    return { x, y, scale: scale * Math.max(0.5, Math.min(1, 1 + space / (CRAFT.half * scale))), facing: ahead < 0 ? -1 : 1 }
  })
}

export function cloudsOver(ground: Ground, others: readonly { x: number; y: number }[], floor: number, most: number): Prop[] {
  const { width, height, grain, sites, legs, any, random, horizon } = ground
  const out: Prop[] = []
  for (let tries = 0; tries < 700 && out.length < most; tries += 1) {
    const x = random() * width
    const y = random() * height
    const scale = (0.62 + random() * 0.5) * (grain < 1 ? 0.62 : 1)
    const box = about(x, y, 66 * scale, 16 * scale, 42 * scale)
    // Not half behind what lies over the foot of the canvas.
    if (y < horizon(x) + 40 * grain || box.bottom > floor) continue
    if ([box.left, x, box.right].some((at) => Math.min(sample(any, at, y), sample(any, at, box.bottom)) < 14 * grain)) continue
    if (onPlace(box, sites, 6) || onRoute(box, legs, 10) || !far(out, x, y, 260 * grain) || !far(others, x, y, 96 * grain)) continue
    out.push({ x, y, scale, art: 0 })
  }
  return out
}

/** Two single paths: strokes on the sea, and tufts or ripples on the land. */
export function textureOf(planet: SurfacePlanet, ground: Ground, props: readonly Prop[], tries: number): { sea: string; land: string } {
  const { width, height, grain, sites, legs, any, random, horizon } = ground
  const { waves, tufts, puffy } = THEMES[planet]
  let sea = ''
  let land = ''
  for (let i = 0; i < tries; i += 1) {
    const x = Math.round(random() * width)
    const y = Math.round(random() * height)
    if (y < horizon(x) + 44 * grain) continue
    const depth = sample(any, x + 9, y)
    const box = about(x + 9, y, 13 * grain, 8 * grain)
    if (onPlace(box, sites, 5 * grain) || onRoute(box, legs, 12 * grain) || !far(props, x + 9, y, 36 * grain)) continue
    const at = `M${x} ${y}`
    if (depth < -16 * grain) {
      if (i % 2) land += tufts === 'grass' ? `${at}l2 -6m2 6v-7m2 7l2 -6` : `${at}q9 -7 18 0m-11 6q8 -6 16 0`
    } else if (depth > (puffy ? 46 : 30) * grain && i % 3 === 0) {
      if (waves === 'streaks') sea += `${at}h${20 + (i % 40)}m-14 8h${12 + (i % 20)}`
      else if (waves === 'dunes') sea += `${at}q12 -7 24 0m-16 7q9 -6 18 0`
      else sea += `${at}q5 -5 10 0t10 0${i % 2 ? 'm-8 7q4 -4 8 0t8 0' : ''}`
    }
  }
  return { sea, land }
}

/** Overlapping puffs along a shore, as one path. */
export function puffsAlong(loops: readonly (readonly Point[])[], radius: number): string {
  let d = ''
  let n = 0
  for (const loop of loops) {
    let last: Point | null = null
    for (const p of loop) {
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < radius * 1.25) continue
      last = p
      const r = Math.round(radius * (0.82 + ((n * 37) % 10) / 22) * 10) / 10
      n += 1
      d += `M${Math.round(p[0] - r)} ${Math.round(p[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
    }
  }
  return d
}
