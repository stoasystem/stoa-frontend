/* The planet's ground in numbers: what goes in, what comes out. No React, no DOM. */
import type { LandformKind, SurfacePlanet } from '@/features/starmap/surface/themes'

export type Point = readonly [x: number, y: number]
export type Box = { left: number; top: number; right: number; bottom: number }

export type SurfacePlace = {
  id: string
  /** The short name, in the reader's language. */
  name: string
  /** Its direct prerequisites, wherever they are; those outside the constellation do not shape the ground. */
  needs: readonly string[]
}

export type SurfaceInput = {
  /** In learning order. */
  places: readonly SurfacePlace[]
  planet: SurfacePlanet
  width: number
  height: number
  layout: 'wide' | 'phone'
  /** Kept free at the edges: the header, the card beside the ground, and the ask bar (on a phone with the card over it). */
  reserved: { top: number; right: number; bottom: number }
}

export type PlaceLabel = Box & {
  lines: readonly string[]
  fontSize: number
  lineHeight: number
}

export type Site = {
  id: string
  x: number
  y: number
  kind: LandformKind
  /** Which piece of land it stands on. */
  land: number
  label: PlaceLabel
  /** What the landform covers, its flag and what grows round it once learned included. */
  landform: Box
  /** Where Murmi stands when the student is here. */
  murmi: Box
}

export type Leg = {
  /** Into which place it leads: the one after `to - 1`. */
  to: number
  /** `land`: the place it leads to builds directly on the one before. `sea`: only the suggested order. */
  kind: 'land' | 'sea'
  points: readonly Point[]
}

export type LandShape = {
  /** The outline, and the lighter steps inside it, from the shore inwards. */
  shore: string
  top: string
  mid: string
  up: string
  peak: string
  /** Puffs along the outline, where land is cloud. */
  puffs: string
  scenery: readonly Prop[]
}

/** A small thing standing on the ground: which of the planet's drawings, where, how big. */
export type Prop = { x: number; y: number; scale: number; art: number }

export type Vehicle = { x: number; y: number; scale: number; facing: 1 | -1 }

export type SurfaceGeometry = {
  width: number
  /** The drawing's height: the canvas's, or more when the places do not fit and it scrolls. */
  height: number
  /** Pixels to one unit of the landform drawings. */
  unit: number
  /** Pixels to one unit of everything else that is drawn: textures, scenery, vehicles. */
  grain: number
  archipelago: boolean
  sites: readonly Site[]
  legs: readonly Leg[]
  lands: readonly LandShape[]
  water: {
    /** The paler rims of the sea round the land, from the land outwards, and the line of foam on them. */
    shelf: string
    foam: string
    shelfFar: string
    /** The shallow lagoon all islands of an archipelago share, and its outer rim. */
    lagoon: string | null
    lagoonFar: string | null
  }
  sandbars: readonly Prop[]
  vehicles: readonly Vehicle[]
  clouds: readonly Prop[]
  texture: { sea: string; land: string }
  horizon: { x: number; y: number; r: number; far: string; near: string }
}
