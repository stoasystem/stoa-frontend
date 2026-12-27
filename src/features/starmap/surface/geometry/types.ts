/* What a planet's map is told, and the shapes its numbers are in. No React, no DOM. */

export type Point = readonly [x: number, y: number]
export type Box = { left: number; top: number; right: number; bottom: number }

export type SurfacePlace = {
  id: string
  /** The short name, in the reader's language. */
  name: string
  /** Its direct prerequisites, wherever they are; those outside the constellation do not shape the map. */
  needs: readonly string[]
}

export type SurfaceInput = {
  /** In learning order. */
  places: readonly SurfacePlace[]
  width: number
  height: number
  layout: 'wide' | 'phone'
  /** Kept free at the edges: the header, the card beside the ground, and the ask bar (on a phone with the card over it). */
  reserved: { top: number; right: number; bottom: number }
}
