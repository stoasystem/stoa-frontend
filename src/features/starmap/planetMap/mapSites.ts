/* A planet's map in numbers (stoa-frontend#859): what goes in, what comes out, and how much room an island takes. No React, no DOM. */
import type { LandformKind } from '@/features/starmap/planetMap/landforms'
import type { Box, Point, SurfacePlace } from '@/features/starmap/surface/geometry/types'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

export type MapPlace = SurfacePlace & {
  /** How many lessons it has: a segment each on its button. */
  lessons: number
}

export type MapInput = {
  /** Whose landforms; Saturn's where nothing is said. */
  planet?: SurfacePlanet
  places: readonly MapPlace[]
  width: number
  height: number
  layout: 'wide' | 'phone'
  /** Kept free at the edges: the header, a card beside the map, and what lies over the foot. */
  reserved: { top: number; right: number; bottom: number }
  /** Wide: what is free between the header's two sides, from the canvas's left, and how far down the right one reaches. */
  corner?: { left: number; right: number; bottom: number }
}

export type IslandLabel = Box & { lines: readonly string[]; fontSize: number; lineHeight: number; segment: number }

export type IslandSite = {
  id: string
  x: number
  y: number
  kind: LandformKind
  /** Which row it is in, from the bottom. */
  row: number
  label: IslandLabel
  /** What the drawing covers. */
  island: Box
  murmi: Box
}

export type MapLeg = {
  /** Into which place it leads: the one after `to - 1`. */
  to: number
  /** `builds`: the place it leads to needs the one before. `order`: that comes first only in the suggested order. */
  kind: 'builds' | 'order'
  path: string
  /** The same line, for whoever has to know what it passes. */
  points: readonly Point[]
}

export type MapGeometry = {
  width: number
  /** The canvas's height, or more where the map scrolls. */
  height: number
  scale: number
  archipelago: boolean
  sites: readonly IslandSite[]
  legs: readonly MapLeg[]
  /** The planet's edge: its highest point, and the radius of the circle. */
  horizon: { x: number; y: number; r: number }
}

/** Of an island on the ground and of the moon, in units: an ellipse, drawn out from `up` to `down`; and where the button begins. */
export const REACH = {
  ground: { rx: 156, ry: 80, up: -18, down: 54, button: 122 },
  moon: { rx: 70, ry: 70, up: 0, down: 0, button: 74 },
  /** Murmi's feet and size, from the middle of the island. */
  murmi: { x: 72, foot: 14, size: 118, body: 34, height: 112 },
} as const

type Reach = (typeof REACH)['ground' | 'moon']
export const reachOf = (kind: LandformKind): Reach => REACH[kind === 'moon' ? 'moon' : 'ground']

/** Whether an island comes within `clear` px of a box. */
export function touches(site: { x: number; y: number; kind: LandformKind }, scale: number, box: Box, clear = 0): boolean {
  const { rx, ry, up, down } = reachOf(site.kind)
  const dx = Math.max(0, box.left - site.x, site.x - box.right)
  const dy = Math.max(0, box.top - (site.y + down * scale), site.y + up * scale - box.bottom)
  return (dx / (rx * scale + clear)) ** 2 + (dy / (ry * scale + clear)) ** 2 < 1
}
