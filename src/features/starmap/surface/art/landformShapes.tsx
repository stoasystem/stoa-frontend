/*
 * The shapes of the landforms, four to a planet, drawn round their foot (0, 16)
 * about 120 units wide. `Landform.tsx` layers and colours them; how far each
 * reaches up is in `themes.ts`, for the geometry.
 */
import type { ReactNode } from 'react'
import type { LandformKind, SurfacePlanet } from '@/features/starmap/surface/themes'
import { Put, Shade, tone } from '@/features/starmap/surface/art/bits'

/** A form that rises from the ground: its lessons are layers from the foot up. */
export type Mound = {
  /** The top of the layers, and where the flag stands on it. */
  top: number
  flagX: number
  body: string
  /** The side away from the light. */
  shade: string
  /** A few strokes of relief. */
  relief: string
  /** Smaller forms behind it, each with its shaded side. */
  behind?: readonly (readonly [body: string, shade: string])[]
  /** The top's own cover (snow, grass), its shaded side, and its colours until the place is learned. */
  cap?: { body: string; shade: string; colours: readonly [string, string] }
  /** An opening at the top: its middle and half width; `lava` when it glows. */
  vent?: { y: number; r: number; lava: boolean }
  /** Hangs in the air. */
  afloat?: boolean
  /** Drawn behind the body, and in front of it. */
  under?: ReactNode
  over?: (learned: boolean) => ReactNode
}

/** A form that lies in the ground: its lessons are rings from the outside in. */
export type Basin = { ring: string; inside: 'lake' | 'ice' | 'pit' | 'storm' }

export type LandformShape = Mound | Basin

/** A small round tree on a landform; golden once the place is learned. */
export function Sprig({ x, y, scale, leaf }: { x: number; y: number; scale: number; leaf: string }) {
  return (
    <Put x={x} y={y} scale={scale}>
      <rect x="-1.2" y="-6" width="2.4" height="7" fill={tone('trunk')} />
      <circle cy="-11" r="7" fill={tone(leaf)} />
      <Shade d="M3 -17.3A7 7 0 1 1 -5.5 -6.6A8.5 8.5 0 0 0 3 -17.3Z" by={0.18} />
    </Put>
  )
}

const leafOf = (learned: boolean, light: boolean) => (learned ? (light ? 'gold-top' : 'gold-mid') : light ? 'leaf-light' : 'leaf')

const EARTH = {
  mons: {
    top: -46,
    flagX: -4,
    behind: [
      ['M-60 16L-38 -16L-30 -9L-14 -32L4 16Z', 'M-38 -16L-30 -9L-24 -18L-14 -32L4 16H-12L-20 0L-30 4Z'],
      ['M12 16L33 -25L40 -14L46 -16L63 16Z', 'M33 -25L40 -14L46 -16L63 16H42L38 0Z'],
    ],
    body: 'M-48 16L-32 -6L-25 -8L-8 -42Q-4 -50 0 -43L7 -28L12 -26L24 -4L31 -2L48 16Z',
    shade: 'M-4 -47Q-1 -47 0 -43L7 -28L12 -26L24 -4L31 -2L48 16H8L14 4L3 -8L9 -20L-2 -31Z',
    cap: {
      body: 'M-4 -47Q-7 -46 -8 -42L-17 -23L-11 -27L-7 -19L-2 -28L3 -20L7 -25L10 -26L7 -28L0 -43Q-1 -47 -4 -47Z',
      shade: 'M-4 -47Q-1 -47 0 -43L7 -28L10 -26L7 -25L3 -20L-2 -28Z',
      colours: ['snow', 'snow-shade'],
    },
    relief: 'M-28 4l6 -8M-20 9l5 -7M-34 11l5 -5',
  },
  collis: {
    top: -26,
    flagX: 4,
    body: 'M-58 16C-54 -6 -38 -24 -16 -26C4 -28 12 -18 18 -11C30 -15 50 -6 58 16Z',
    shade: 'M18 -11C30 -15 50 -6 58 16H24C28 4 25 -5 18 -11Z',
    relief: 'M-40 6q8 -7 16 0M-14 -6q8 -7 16 0M30 4q6 -5 12 0',
    over: (learned) => (
      <>
        <Sprig x={-32} y={-14} scale={0.95} leaf={leafOf(learned, true)} />
        <Sprig x={-20} y={-21} scale={1.15} leaf={leafOf(learned, false)} />
        <Sprig x={36} y={-6} scale={1} leaf={leafOf(learned, false)} />
        <Sprig x={46} y={2} scale={0.75} leaf={leafOf(learned, true)} />
      </>
    ),
  },
  promontorium: {
    top: -33,
    flagX: 8,
    body: 'M-52 16L-47 -6L-43 -24Q-41 -31 -34 -31H10Q18 -31 20 -24L27 -8L41 2L56 16Z',
    shade: 'M10 -31Q18 -31 20 -24L27 -8L41 2L56 16H20L15 -2Z',
    cap: {
      body: 'M-46 -24Q-43 -37 -34 -37H12Q21 -37 24 -23L15 -20L6 -25L-4 -20L-12 -25L-32 -25L-39 -20Z',
      shade: 'M12 -37Q21 -37 24 -23L15 -20L8 -24Z',
      colours: ['moss', 'leaf-light'],
    },
    relief: 'M-38 -8v14M2 -10v12M10 0v10',
    over: (learned) => (
      <>
        <path d="M-22 -30V13" stroke={tone('water')} strokeWidth="12" strokeLinecap="butt" />
        <path d="M-25 -28V12M-19 -28V12" stroke={tone('paper')} strokeWidth="2.4" strokeDasharray="9 7" />
        <ellipse cx="-22" cy="16" rx="15" ry="4.5" fill={tone('paper')} />
        <ellipse cx="-22" cy="17" rx="9" ry="2.5" fill={tone('water')} />
        <Sprig x={-38} y={-30} scale={0.8} leaf={leafOf(learned, false)} />
      </>
    ),
  },
  lacus: { ring: 'M-52 4C-54 -8 -36 -14 -20 -13C-8 -19 14 -18 25 -12C43 -13 56 -4 52 6C52 18 31 23 15 20C1 27 -23 25 -31 18C-45 18 -52 12 -52 4Z', inside: 'lake' },
} satisfies Partial<Record<LandformKind, LandformShape>>

const SATURN = {
  mons: {
    top: -58,
    flagX: -2,
    body: 'M-36 16L-44 -4L-33 -23L-21 -7L-15 -40L-2 -60L11 -40L15 -10L27 -30L41 -8L36 16Z',
    shade: 'M-33 -23L-21 -7L-19 16H-29ZM-2 -60L11 -40L15 -10L14 16H2ZM27 -30L41 -8L36 16H28Z',
    relief: 'M-10 -36V6M20 -12V10M-38 -2V10',
  },
  arcus: {
    top: -44,
    flagX: -4,
    under: (
      <>
        <path d="M-27 17V0C-27 -16 -15 -22 0 -22S27 -16 27 0V17Z" fill={tone('peak')} />
        <path d="M-27 17V0C-27 -16 -15 -22 0 -22S27 -16 27 0C18 -9 -14 -10 -14 17Z" fill={tone('hill')} />
      </>
    ),
    body: 'M-52 16V-4C-52 -34 -25 -45 0 -45S52 -34 52 -4V16H25V0C25 -14 15 -20 0 -20S-25 -14 -25 0V16Z',
    shade: 'M12 -44C36 -41 52 -28 52 -4V16H25V0C25 -10 19 -17 10 -19.2Z',
    relief: 'M-44 -8h12M-36 -26l10 7M-14 -39l4 12',
  },
  tholus: {
    top: -22,
    flagX: 24,
    // Jets of ice; behind the dome, whose top hides where they start.
    under: (
      <g stroke={tone('snow')} opacity="0.9">
        <path d="M-6 -24Q-8 -38 -13 -54" strokeWidth="5" />
        <path d="M2 -24Q0 -38 0 -49" strokeWidth="4" />
        <path d="M-15 -20Q-17 -36 -21 -44" strokeWidth="3" />
      </g>
    ),
    body: 'M-56 16C-54 -9 -29 -25 0 -25S54 -9 56 16Z',
    shade: 'M12 -24.2C39 -19 55 -4 56 16H26C30 0 24 -15 12 -24.2Z',
    relief: 'M-38 -4Q-22 2 -8 -7M-26 -14Q-10 -8 4 -16M-34 9Q-12 13 8 4',
  },
  lacus: { ring: 'M-54 3L-29 -17H28L54 3L30 23H-28Z', inside: 'ice' },
} satisfies Partial<Record<LandformKind, LandformShape>>

const MARS = {
  mons: {
    top: -26,
    flagX: -13,
    vent: { y: -26, r: 17, lava: false },
    body: 'M-68 16L-64 6L-55 3Q-29 -6 -18 -27H16Q28 -6 55 3L64 6L68 16Z',
    shade: 'M5 -27H16Q28 -6 55 3L64 6L68 16H26Q21 -9 5 -27Z',
    relief: 'M-16 -16Q-24 0 -38 8M-6 -14Q-8 2 -14 12M11 -14Q19 1 33 9',
  },
  mensa: {
    top: -41,
    flagX: -4,
    behind: [['M46 16L49 -8L46 -16Q46 -21 52 -21T58 -16L55 -8L60 16Z', 'M53 -21Q58 -20 58 -16L55 -8L60 16H53Z']],
    body: 'M-56 16L-47 4H-38L-36 -9H-26L-23 -37Q-22 -42 -17 -42H13Q18 -42 19 -37L22 -9H32L35 4H44L54 16Z',
    shade: 'M6 -42H13Q18 -42 19 -37L22 -9H32L35 4H44L54 16H22L17 4L12 -9Z',
    relief: 'M-19 -32h12M-20 -24h22M-22 -16h14M-32 -3h26M-40 9h30',
  },
  crater: { ring: 'M-56 4C-56 -10 -30 -17 0 -17S56 -10 56 4S30 25 0 25S-56 18 -56 4Z', inside: 'pit' },
  vallis: {
    top: -23,
    flagX: -40,
    under: (
      <>
        <path d="M-16 16L-10 -14H16L14 16Z" fill={tone('rock-foot-shade')} />
        <path d="M-3 16Q4 6 1 -2T5 -13" stroke={tone('mid')} strokeWidth="5" />
      </>
    ),
    body: 'M-64 16L-60 -10L-53 -24H-22L-17 -13L-10 -2L-6 16ZM10 16L13 2L20 -10L25 -26H51L59 -12L64 16Z',
    shade: 'M-30 -24H-22L-17 -13L-10 -2L-6 16H-20L-25 -4ZM43 -26H51L59 -12L64 16H47L50 -4Z',
    relief: 'M-52 -15h16M-56 -5h24M-56 6h18M28 -17h12M24 -6h18M20 6h20',
  },
} satisfies Partial<Record<LandformKind, LandformShape>>

const JUPITER = {
  facula: {
    top: -43,
    flagX: 2,
    body: 'M-50 17C-64 15 -62 -4 -47 -4C-50 -19 -33 -27 -22 -20C-25 -41 3 -52 13 -36C28 -43 38 -26 29 -16C45 -21 58 -8 51 2C64 4 62 17 50 17Z',
    shade: 'M13 -36C28 -43 38 -26 29 -16C45 -21 58 -8 51 2C64 4 62 17 50 17H16C28 11 28 -2 17 -5C26 -14 21 -28 13 -36Z',
    relief: 'M-40 4q6 -7 13 -2M-14 -18q6 -8 14 -3',
    over: () => <path d="M-14 4L-24 16H-17L-21 26L-6 13H-13L-6 4Z" fill={tone('bolt')} stroke={tone('road')} strokeWidth="1.2" />,
  },
  macula: { ring: 'M-58 4C-58 -11 -31 -19 0 -19S58 -11 58 4S31 27 0 27S-58 19 -58 4Z', inside: 'storm' },
  mons: {
    top: -46,
    flagX: -8,
    afloat: true,
    behind: [
      ['M-56 -10L-48 -20H-38L-34 -11L-43 6Z', 'M-44 -20H-38L-34 -11L-43 6Z'],
      ['M38 -4L45 -14H55L60 -5L50 13Z', 'M50 -14H55L60 -5L50 13Z'],
    ],
    body: 'M-20 -46H18L31 -31L21 -10L7 12L-2 19L-11 6L-25 -13L-33 -31Z',
    shade: 'M4 -46H18L31 -31L21 -10L7 12L-2 19L3 -10Z',
    relief: 'M-22 -28l8 12M-6 -30l-2 14M-12 -6l5 8',
  },
  patera: {
    top: -20,
    flagX: 26,
    vent: { y: -21, r: 26, lava: true },
    under: (
      <path d="M-3 -22Q-6 -46 -20 -40M0 -22V-50M3 -22Q8 -44 20 -36" stroke={tone('lava')} strokeWidth="4" />
    ),
    body: 'M-60 16L-43 -4L-28 -22H26L41 -4L60 16Z',
    shade: 'M11 -22H26L41 -4L60 16H25Z',
    relief: 'M-32 -10l-10 14M-14 -10l-5 18M4 -10l3 14',
  },
} satisfies Partial<Record<LandformKind, LandformShape>>

export const LANDFORMS: Record<SurfacePlanet, Partial<Record<LandformKind, LandformShape>>> = { earth: EARTH, saturn: SATURN, mars: MARS, jupiter: JUPITER }
