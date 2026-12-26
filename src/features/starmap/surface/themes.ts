/*
 * What sets one planet's ground apart from another's (stoa-frontend#859): the
 * landforms its places are, and how the land and the horizon are built. The
 * colours are in `surface.css`, the drawings in `art/`.
 *
 * The landforms carry their names from the IAU's list of planetary features
 * (mons, lacus, tholus…). They are there to look at and to recognise a place
 * by; they say nothing about difficulty.
 */
import { planetOf } from '@/features/solarSystem/subjectPlanet'

export const SURFACE_PLANETS = ['saturn', 'earth', 'mars', 'jupiter'] as const
export type SurfacePlanet = (typeof SURFACE_PLANETS)[number]

export type LandformKind =
  | 'mons' | 'arcus' | 'tholus' | 'lacus'
  | 'collis' | 'promontorium'
  | 'mensa' | 'crater' | 'vallis'
  | 'facula' | 'macula' | 'patera'

type PlanetTheme = {
  /** Four of them, and how far each reaches above its foot with the flag up, in units of the drawing. */
  landforms: readonly (readonly [kind: LandformKind, top: number])[]
  /** Land is cloud: its shore is a row of puffs. */
  puffy: boolean
  /** A line of foam runs along the shore. */
  foam: boolean
  /** How the far range on the horizon is cut. */
  ridge: 'rolling' | 'stepped' | 'puffy'
  /** What the sea's texture is made of, and the land's. */
  waves: 'ripples' | 'dunes' | 'streaks'
  tufts: 'grass' | 'dunes'
}

export const THEMES: Record<SurfacePlanet, PlanetTheme> = {
  saturn: {
    landforms: [['mons', -82], ['arcus', -68], ['tholus', -58], ['lacus', -26]],
    puffy: false, foam: true, ridge: 'rolling', waves: 'ripples', tufts: 'dunes',
  },
  earth: {
    landforms: [['mons', -70], ['collis', -50], ['promontorium', -57], ['lacus', -38]],
    puffy: false, foam: true, ridge: 'rolling', waves: 'ripples', tufts: 'grass',
  },
  mars: {
    landforms: [['mons', -50], ['mensa', -65], ['crater', -38], ['vallis', -47]],
    puffy: false, foam: false, ridge: 'stepped', waves: 'dunes', tufts: 'dunes',
  },
  jupiter: {
    landforms: [['facula', -67], ['mons', -70], ['macula', -24], ['patera', -53]],
    puffy: true, foam: false, ridge: 'puffy', waves: 'streaks', tufts: 'dunes',
  },
}

/** The ground a subject lands on. One without a planet of its own, or on a planet with no ground drawn yet, gets the plainest: Mars. */
export function surfacePlanetOf(subjectId: string): SurfacePlanet {
  const planet = planetOf(subjectId)
  return SURFACE_PLANETS.find((candidate) => candidate === planet) ?? 'mars'
}

/** The planets whose places are islands on a map (`planetMap/`), each with its own inside (`chapter/island`). The others keep the old ground. */
const ISLAND_PLANETS: readonly SurfacePlanet[] = SURFACE_PLANETS

export const hasIslands = (subjectId: string) => ISLAND_PLANETS.includes(surfacePlanetOf(subjectId))

/** Which of the four each place is. Neighbours differ, along the row and, in rows of two or four, across them. */
const TURNS = [0, 1, 2, 3, 1, 0, 3, 2]

export function landformAt(planet: SurfacePlanet, index: number, seed: number): readonly [kind: LandformKind, top: number] {
  return THEMES[planet].landforms[(TURNS[index % TURNS.length] + seed) % 4]
}
