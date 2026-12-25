/*
 * The way from the first place to the last. Inside a row it dips a little from
 * one place to the next; at the end of a row it swings round the last place,
 * runs back under the row and comes into the next one from the left.
 */
import { bezier } from '@/features/starmap/surface/geometry/curve'
import { REACH, type PlacedRows } from '@/features/starmap/surface/geometry/rows'
import type { Leg, Point, SurfacePlace } from '@/features/starmap/surface/geometry/types'

/** Whether a place builds directly on the one before it. */
export const buildsOn = (place: SurfacePlace, before: SurfacePlace) => place.needs.includes(before.id)

/** No place of the constellation needs another of its places: they are islands in one lagoon. */
export function isArchipelago(places: readonly SurfacePlace[]): boolean {
  const ids = new Set(places.map((place) => place.id))
  return !places.some((place) => place.needs.some((id) => id !== place.id && ids.has(id)))
}

export function routeLegs(places: readonly SurfacePlace[], { at, lanes, unit }: PlacedRows): Leg[] {
  return places.slice(1).map((place, index) => {
    const from = at[index]
    const to = at[index + 1]
    const a: Point = [from.x, from.y]
    const b: Point = [to.x, to.y]
    const kind = buildsOn(place, places[index]) ? 'land' : 'sea'
    if (from.row === to.row) {
      const dip = 9 * unit
      const dx = b[0] - a[0]
      return { to: index + 1, kind, points: bezier(a, [a[0] + dx / 3, a[1] + dip], [a[0] + (dx * 2) / 3, b[1] + dip], b, 24) }
    }
    const { y, slope } = lanes[from.row]
    // Downhill all the way back, so that it reads as one line with the rows.
    const [high, low] = [y - slope, y + slope]
    // A cubic with both handles this far out swings out by three quarters of it.
    const out = (REACH.turn * unit) / 0.75
    const right: Point = [from.x + 10 * unit, high]
    const left: Point = [to.x - 10 * unit, low]
    return {
      to: index + 1,
      kind,
      points: [
        ...bezier(a, [a[0] + out, a[1]], [right[0] + out, high], right, 26),
        ...bezier(right, [right[0] + (left[0] - right[0]) * 0.4, high], [left[0] - (left[0] - right[0]) * 0.4, low], left, Math.max(8, Math.round(Math.abs(right[0] - left[0]) / 14))).slice(1),
        ...bezier(left, [left[0] - out, low], [b[0] - out, b[1]], b, 26).slice(1),
      ],
    }
  })
}
