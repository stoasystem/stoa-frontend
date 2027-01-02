/*
 * The ground of each subject's planet as a landing comes down on it. Where its
 * own pattern goes: a planet with stripes has them lie down into bands of
 * ground, one with patches (land, sand, craters) has each flatten into a piece
 * of it. What stands on it is drawn already, on the planet's own map.
 */
import type { PlanetBody } from '@/features/solarSystem/planetArt'

export type Tone = 'base' | 'light' | 'dark' | 'band'
/** What can stand there, and how high it is over its foot (`pieces.tsx` has the drawings). */
export const PIECE_HEIGHTS = {
  SnowPeak: 102, Volcano: 108, Cactus: 78, Pine: 64,
  Windmill: 146, RoundTree: 89, Fir: 83, Hut: 80, Palm: 118, Icebergs: 86,
  Olympus: 104, Pillars: 104, Rover: 104,
  IceHills: 86, Crystals: 104, BentTree: 110, Tornado: 104,
} as const
export type PieceName = keyof typeof PIECE_HEIGHTS

/** `x`: from the middle of the screen; `under`: below the horizon; both in px as it is stood on, for a 1440 or a 390 px wide window. */
export type Spot = {
  x: number
  under: number
  scale: number
  /** Drawn from its foot, each with its own place and size on the spot. */
  pieces: { name: PieceName; x?: number; y?: number; scale?: number }[]
  /** The planet's patch of this number becomes the ground here, this wide and deep (half of each). */
  patch?: { index: number; rx: number; ry: number }
}

export type Land = {
  /** How far the view turns on the way down (degrees), and how far the planet's own pattern is turned in its picture. */
  roll: number
  tilted: number
  /** Top to bottom: an edge in its picture (-40 to 40), how far under the horizon it lies once stood on, and what is below it. */
  stripes: [edge: number, under: number, tone: Tone][]
  spots: { wide: Spot[]; phone: Spot[] }
}

export const LANDS: Partial<Record<PlanetBody, Land>> = {
  saturn: {
    roll: 14,
    tilted: -14,
    stripes: [[-23, 146, 'band'], [-15, 188, 'base'], [-5, 262, 'light'], [4, 284, 'base'], [12, 372, 'band'], [20, 440, 'base']],
    spots: {
      wide: [
        { x: -430, under: 26, scale: 1.75, pieces: [{ name: 'SnowPeak' }] },
        { x: -292, under: 64, scale: 1.35, pieces: [{ name: 'Pine' }, { name: 'Pine', x: 34, y: 9, scale: 0.8 }] },
        { x: 392, under: 34, scale: 1.6, pieces: [{ name: 'Volcano' }] },
        { x: 120, under: 128, scale: 1.75, pieces: [{ name: 'Cactus' }] },
      ],
      phone: [
        { x: -112, under: 22, scale: 1, pieces: [{ name: 'SnowPeak' }] },
        { x: -28, under: 62, scale: 1, pieces: [{ name: 'Pine' }, { name: 'Pine', x: 28, y: 9, scale: 0.8 }] },
        { x: 104, under: 28, scale: 0.8, pieces: [{ name: 'Volcano' }] },
      ],
    },
  },
  earth: {
    roll: -38,
    tilted: -18,
    stripes: [],
    spots: {
      wide: [
        { x: 110, under: 26, scale: 0.95, pieces: [{ name: 'Icebergs' }] },
        { x: -400, under: 62, scale: 1.35, patch: { index: 0, rx: 200, ry: 26 }, pieces: [{ name: 'Windmill', x: -60, y: 4 }, { name: 'RoundTree', x: 40, y: -2, scale: 0.95 }, { name: 'Fir', x: 104, y: 6, scale: 0.9 }] },
        { x: 420, under: 92, scale: 1.4, patch: { index: 1, rx: 180, ry: 26 }, pieces: [{ name: 'Hut', x: -34, y: 4 }, { name: 'Palm', x: 70, y: 2 }] },
        { x: -40, under: 262, scale: 1, patch: { index: 2, rx: 430, ry: 42 }, pieces: [] },
      ],
      phone: [
        { x: 22, under: 18, scale: 0.6, pieces: [{ name: 'Icebergs' }] },
        { x: -94, under: 46, scale: 0.84, patch: { index: 0, rx: 112, ry: 18 }, pieces: [{ name: 'Windmill', x: -30, y: 2 }, { name: 'RoundTree', x: 46, scale: 0.9 }] },
        { x: 84, under: 104, scale: 0.84, patch: { index: 1, rx: 112, ry: 18 }, pieces: [{ name: 'Hut', x: -30, y: 3 }, { name: 'Palm', x: 44, scale: 0.9 }] },
        { x: -30, under: 236, scale: 1, patch: { index: 2, rx: 190, ry: 28 }, pieces: [] },
      ],
    },
  },
  mars: {
    roll: -46,
    tilted: -10,
    stripes: [],
    // Its patches: two fields of dark sand, then three craters.
    spots: {
      wide: [
        { x: -420, under: 30, scale: 1.7, pieces: [{ name: 'Olympus' }] },
        { x: 430, under: 44, scale: 1.45, pieces: [{ name: 'Pillars' }] },
        { x: -150, under: 128, scale: 1, patch: { index: 0, rx: 330, ry: 30 }, pieces: [] },
        { x: 130, under: 118, scale: 1.3, pieces: [{ name: 'Rover' }] },
        { x: 250, under: 250, scale: 1, patch: { index: 1, rx: 300, ry: 34 }, pieces: [] },
        { x: 330, under: 168, scale: 1, patch: { index: 3, rx: 92, ry: 14 }, pieces: [] },
        { x: -430, under: 214, scale: 1, patch: { index: 4, rx: 96, ry: 15 }, pieces: [] },
        { x: -240, under: 320, scale: 1, patch: { index: 2, rx: 150, ry: 20 }, pieces: [] },
      ],
      phone: [
        { x: -98, under: 24, scale: 0.95, pieces: [{ name: 'Olympus' }] },
        { x: 124, under: 34, scale: 0.85, pieces: [{ name: 'Pillars' }] },
        { x: -60, under: 112, scale: 1, patch: { index: 0, rx: 130, ry: 20 }, pieces: [] },
        { x: 44, under: 92, scale: 0.85, pieces: [{ name: 'Rover' }] },
        { x: 70, under: 226, scale: 1, patch: { index: 1, rx: 130, ry: 24 }, pieces: [] },
        { x: 120, under: 152, scale: 1, patch: { index: 3, rx: 44, ry: 9 }, pieces: [] },
        { x: -110, under: 196, scale: 1, patch: { index: 4, rx: 44, ry: 9 }, pieces: [] },
        { x: -60, under: 276, scale: 1, patch: { index: 2, rx: 70, ry: 12 }, pieces: [] },
      ],
    },
  },
  jupiter: {
    roll: 6,
    tilted: -6,
    stripes: [[-30, 122, 'band'], [-22, 158, 'base'], [-14, 196, 'light'], [-6, 230, 'base'], [-1, 258, 'band'], [8, 312, 'base'], [14, 346, 'light'], [20, 380, 'base'], [25, 412, 'band'], [32, 460, 'base']],
    spots: {
      wide: [
        { x: -440, under: 30, scale: 1.7, pieces: [{ name: 'IceHills' }] },
        { x: 440, under: 36, scale: 1.55, pieces: [{ name: 'Crystals' }] },
        { x: -226, under: 76, scale: 1.15, pieces: [{ name: 'BentTree' }] },
        { x: 190, under: 96, scale: 1.35, pieces: [{ name: 'Tornado' }] },
        { x: -60, under: 288, scale: 1, patch: { index: 0, rx: 190, ry: 26 }, pieces: [] },
      ],
      phone: [
        { x: -112, under: 22, scale: 0.9, pieces: [{ name: 'IceHills' }] },
        { x: 122, under: 28, scale: 0.85, pieces: [{ name: 'Crystals' }] },
        { x: 30, under: 72, scale: 0.8, pieces: [{ name: 'Tornado' }] },
        { x: -40, under: 260, scale: 1, patch: { index: 0, rx: 90, ry: 18 }, pieces: [] },
      ],
    },
  },
}
