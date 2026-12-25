/*
 * The planet's ground for one constellation (stoa-frontend#859): where its
 * places stand, the way between them, the land under them and everything
 * strewn over it. Generated from the places' order and their prerequisites;
 * no constellation is drawn by hand.
 *
 *   - A place that builds directly on the one before it is on the same land:
 *     a road joins them. Otherwise there is water between, crossed by a dotted
 *     line with a vehicle on it: only the suggested order.
 *   - Where no place of the constellation needs another, they are an
 *     archipelago: islands in one shallow lagoon, one vehicle in all.
 *
 * Pure and deterministic: the same input gives the same ground, and progress
 * is not part of it, so learning a lesson moves nothing.
 */
import { outlinePath, outlines } from '@/features/starmap/surface/geometry/grid'
import { horizonAt, horizonOf, ridgePath } from '@/features/starmap/surface/geometry/horizon'
import { softLoop } from '@/features/starmap/surface/geometry/curve'
import { lagoonOf, landOf, pieceOf } from '@/features/starmap/surface/geometry/land'
import { hashOf, randomFrom } from '@/features/starmap/surface/geometry/random'
import { isArchipelago, routeLegs } from '@/features/starmap/surface/geometry/route'
import { boxAround, placeRows, REACH } from '@/features/starmap/surface/geometry/rows'
import { cloudsOver, puffsAlong, sandbarsIn, sceneryOn, textureOf, vehiclesOn } from '@/features/starmap/surface/geometry/scatter'
import type { Point, Site, SurfaceGeometry, SurfaceInput } from '@/features/starmap/surface/geometry/types'
import { landformAt, THEMES } from '@/features/starmap/surface/themes'

/** How many drawings of scenery each planet has (`art/scenery.tsx`). */
export const SCENERY_COUNT = { saturn: 6, earth: 5, mars: 5, jupiter: 4 } as const

/** The drawings' own padding round the shore: how far the cliff shows under the land. */
export const cliffOf = (grain: number) => (grain < 1 ? 8 : 12)

export function surfaceGeometry(input: SurfaceInput): SurfaceGeometry {
  const { places, planet, width, reserved, layout } = input
  if (places.length === 0) throw new Error('A planet needs at least one place')
  const theme = THEMES[planet]
  const phone = layout === 'phone'
  const grain = phone ? 0.78 : 1
  const seed = hashOf(places.map((place) => place.id).join(' '))
  const random = randomFrom(seed)
  const landforms = places.map((_, i) => landformAt(planet, i, seed % 4))

  const horizon = horizonOf(width, reserved.top + (phone ? 28 : 4), phone ? (26 * width) / 390 : (96 * width) / 1440)
  const edge = (x: number) => horizonAt(horizon, x)
  const placed = placeRows(input, landforms.map(([, top]) => top), edge)
  const { unit, at, height } = placed
  const legs = routeLegs(places, placed)
  const archipelago = isArchipelago(places)
  const piece = pieceOf(legs)
  const centres = at.map(({ x, y }): Point => [x, y])

  const sites: Site[] = places.map((place, i) => {
    const { x, y, label } = at[i]
    const [kind, top] = landforms[i]
    return {
      id: place.id,
      x,
      y,
      kind,
      land: piece[i],
      label,
      landform: boxAround(x, y, unit, { left: -REACH.half, right: REACH.half, top, bottom: REACH.below }),
      murmi: boxAround(x, y, unit, REACH.murmi),
    }
  })

  // Ground round a place: wide on one's own, narrower where a neighbour in the row is another island.
  const beside = Math.min(...legs.map((leg, i) => (leg.kind === 'sea' && at[i].row === at[i + 1].row ? at[i + 1].x - at[i].x : Infinity)))
  const puff = theme.puffy ? (phone ? 11 : 22) : 0
  const site = Math.max(60 * unit, Math.min((phone ? 70 : archipelago ? 74 : 88) * unit, (beside - 34 * grain) / 2.24)) - puff * 0.5
  const land = landOf(centres, legs, width, height, {
    site,
    road: site * (legs.some((leg, i) => leg.kind === 'land' && at[i].row !== at[i + 1].row) ? 0.4 : 0.66),
    verge: phone ? 14 : 18,
    // Cloud swells out past its shore on both sides.
    strait: (phone ? 18 : 30) + 1.9 * puff,
    rough: phone ? 0.6 : 1.15,
    islands: archipelago,
    cell: phone ? 6 : 8,
  })
  const lagoon = archipelago ? lagoonOf(centres, land.any, site + (phone ? 34 : 58), phone ? 22 : 46, phone ? 0.7 : 1.3) : null

  const craft = (phone ? 0.72 : 1.05) * Math.min(1, unit / (phone ? 0.8 : 1))
  const crossings = legs.filter((leg) => leg.kind === 'sea')
  // An archipelago has one boat in all, on its longest crossing.
  const sailed = archipelago ? crossings.slice().sort((a, b) => b.points.length - a.points.length).slice(0, 1) : crossings
  const vehicles = vehiclesOn(sailed, sites, craft)

  const ground = { width, height, grain, sites, legs, any: land.any, horizon: edge, random }
  const scenery = sceneryOn(land.pieces, ground, phone ? 22 : 42, SCENERY_COUNT[planet])
  const sandbars = lagoon ? sandbarsIn(lagoon, ground, vehicles, phone ? 11 : 17) : []
  const clouds = cloudsOver(ground, [...vehicles, ...scenery.flat(), ...sandbars], height - reserved.bottom, phone ? 4 : 6)
  const texture = textureOf(planet, ground, [...scenery.flat(), ...sandbars, ...vehicles.map((v) => ({ ...v, art: 0 }))], phone ? 300 : 560)

  return {
    width,
    height,
    unit,
    grain,
    archipelago,
    sites,
    legs,
    lands: land.pieces.map((grid, i) => {
      const shore = outlines(grid, 0)
      return {
        shore: shore.map(softLoop).join(''),
        top: outlinePath(grid, -6 * grain),
        mid: outlinePath(grid, -site * 0.2),
        up: outlinePath(grid, -site * 0.36),
        peak: outlinePath(grid, -site * 0.58),
        puffs: puff ? puffsAlong(shore, puff) : '',
        scenery: scenery[i],
      }
    }),
    water: {
      shelf: outlinePath(land.any, phone ? 13 : 20),
      foam: theme.foam ? outlinePath(land.any, 8 * grain) : '',
      shelfFar: lagoon ? '' : outlinePath(land.any, 38 * grain),
      lagoon: lagoon && outlinePath(lagoon, 0),
      lagoonFar: lagoon && outlinePath(lagoon, phone ? 9 : 15),
    },
    sandbars,
    vehicles,
    clouds,
    texture,
    horizon: {
      ...horizon,
      far: ridgePath(horizon, planet, width, height, 34 * grain, 1.3, grain),
      near: ridgePath(horizon, planet, width, height, 22 * grain, 4.1, grain),
    },
  }
}
