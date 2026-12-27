/*
 * The way from island to island (stoa-frontend#859). Each leg is one bend from
 * the edge of an island to the edge of the next. Of the bends there could be,
 * the shortest is taken that passes over no other island and no button; none
 * is drawn by hand.
 */
import { buildsOn } from '@/features/starmap/surface/geometry/route'
import type { Box, Point, SurfacePlace } from '@/features/starmap/surface/geometry/types'
import { reachOf, touches, type IslandSite, type MapLeg } from '@/features/starmap/planetMap/mapSites'

/** Where a leg may leave an island and come into the next, by the angle on its outline; straight down is its button. */
const OUT = [4, 176, -20, 200, -45, 225, -64, 244, -78, 258, -90]
const IN = [8, 172, 26, 154, -16, 196, -45, 225, -90]
const BENDS = [0.16, -0.16, 0.28, -0.28, 0.06, -0.06, 0.4, -0.4, 0.56, -0.56, 0.7, -0.7]
const STEPS = 20

type Room = { left: number; right: number; top: number; header: Box; tools: Box }

/** A point on an island's outline, a little off it. */
function off({ x, y, kind }: IslandSite, scale: number, degrees: number, clear: number): Point {
  const { rx, ry, up, down } = reachOf(kind)
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  return [x + cos * (rx * scale + clear), y + sin * (ry * scale + clear) + (sin < 0 ? up * -sin : down * sin * 0.4) * scale]
}

const inside = (box: Box, [x, y]: Point, by: number) => x > box.left - by && x < box.right + by && y > box.top - by && y < box.bottom + by
const spot = ([x, y]: Point): Box => ({ left: x, right: x, top: y, bottom: y })

/** `blocked`: the places a leg reaches only over something. */
export function mapLegs(places: readonly SurfacePlace[], sites: readonly IslandSite[], scale: number, room: Room): { legs: MapLeg[]; blocked: number[] } {
  const wide = 5 * scale + 3
  let before: readonly Point[] = []
  const blocked: number[] = []
  const legs = places.slice(1).map((place, index): MapLeg => {
    const [from, to] = [sites[index], sites[index + 1]]
    let best: { cost: number; hits: number; path: string; points: Point[] } | null = null
    for (const out of OUT) {
      const a = off(from, scale, out, 10 * scale)
      for (const into of IN) {
        const b = off(to, scale, into, 14 * scale)
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
        const straight = Math.hypot(dx, dy)
        for (const bend of BENDS) {
          const c: Point = [a[0] + dx / 2 + dy * bend, a[1] + dy / 2 - dx * bend]
          let cost = straight * (1 + Math.abs(bend)) + Math.max(0, 96 * scale - straight) * (straight < 24 * scale ? 12 : 4)
          // Swinging up reads as going on; the other way only where it has to.
          if (c[1] > a[1] + dy / 2) cost += 14 * scale
          if (best !== null && cost >= best.cost) continue
          const points = Array.from({ length: STEPS + 1 }, (_, i): Point => {
            const [t, u] = [i / STEPS, 1 - i / STEPS]
            return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]
          })
          let hits = 0
          for (const [i, point] of points.entries()) {
            // Dearer already than what there is.
            if (best !== null && cost + hits * 400 >= best.cost) break
            const over = (by: number) => sites.some((site) => inside(site.label, point, by) || touches(site, scale, spot(point), site === from || site === to ? Math.min(by, 4 * scale) : by))
            if (over(wide * 0.75)) hits += 1
            // The rocket is about half way, and wider than the line.
            else if (i > STEPS * 0.25 && i < STEPS * 0.75 && over(wide + 12 * scale)) cost += 40 * scale
            // Not out of the arrow that has just come in, nor along that way.
            if (before.some((other) => Math.hypot(point[0] - other[0], point[1] - other[1]) < 26 * scale)) cost += 60 * scale
            if (point[0] < room.left + wide || point[0] > room.right - wide || point[1] < room.top || inside(room.header, point, 0) || inside(room.tools, point, 0)) hits += 1
          }
          cost += hits * 400
          if (best === null || cost < best.cost) {
            const n = (value: number) => Math.round(value * 10) / 10
            best = { cost, hits, points, path: `M${n(a[0])} ${n(a[1])}Q${n(c[0])} ${n(c[1])} ${n(b[0])} ${n(b[1])}` }
          }
        }
      }
    }
    const { path, points, hits } = best!
    if (hits > 0) blocked.push(index + 1)
    before = points
    return { to: index + 1, kind: buildsOn(place, places[index]) ? 'builds' : 'order', path, points }
  })
  return { legs, blocked }
}
