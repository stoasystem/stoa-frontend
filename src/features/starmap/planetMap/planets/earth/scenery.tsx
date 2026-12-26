/*
 * The things that tell Earth's islands apart (stoa-frontend#859): trees and a
 * hut, a palm and a parasol, a waterfall, a windmill, an igloo and a penguin.
 * The map and the page inside draw the same ones. Each stands on its foot at
 * (0, 0), some 100 units high; colours are names in `colours.css`.
 */
import type { ReactNode } from 'react'
import { moved, outline, polygon } from '@/features/starmap/islands/shape'

const tone = (name: string) => `var(--isle-${name})`

export function At({ x, y, scale = 1, children }: { x: number; y: number; scale?: number; children: ReactNode }) {
  return <g transform={`translate(${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}) scale(${Math.round(scale * 1000) / 1000})`}>{children}</g>
}

/** Its shadow on the ground, to the right as all light comes from the left. */
const Foot = ({ rx, x = rx * 0.35 }: { rx: number; x?: number }) => <ellipse cx={x} cy="1" rx={rx} ry={rx * 0.26} fill={tone('foot')} />

export function Fir() {
  return (
    <>
      <Foot rx={24} />
      <path d="M-5 -12H5V2H-5Z" fill={tone('bark')} />
      {[[-8, 27], [-29, 22], [-49, 16]].map(([y, w]) => (
        <g key={y}>
          <path d={`M${-w} ${y}L0 ${y - 32}V${y + 4}Z`} fill={tone('fir')} />
          <path d={`M${w} ${y}L0 ${y - 32}V${y + 4}Z`} fill={tone('fir-shade')} />
        </g>
      ))}
    </>
  )
}

export function RoundTree() {
  return (
    <>
      <Foot rx={26} />
      <path d="M-5 -34H5V2H-5Z" fill={tone('bark')} />
      <g fill={tone('leaf-shade')}>
        <circle cy="-60" r="27" />
        <circle cx="-18" cy="-44" r="17" />
        <circle cx="19" cy="-44" r="17" />
        <circle cy="-40" r="14" />
      </g>
      <g fill={tone('leaf')}>
        <circle cx="-5" cy="-63" r="22" />
        <circle cx="-20" cy="-46" r="13" />
        <circle cx="4" cy="-48" r="13" />
      </g>
    </>
  )
}

/** A log hut: its gable to the front, its long side in the shade. */
export function Hut() {
  return (
    <>
      <Foot rx={48} x={14} />
      <path d="M20 -78H31V-46H20Z" fill={tone('chimney')} />
      <path d="M8 5V-32L46 -36V-4Z" fill={tone('log-shade')} />
      <path d="M-36 4V-28L-14 -56L8 -28V5Z" fill={tone('log')} />
      <path d="M-36 -18H8M-36 -7H8M-30 -30H2" stroke={tone('log-shade')} strokeWidth="2.5" />
      <path d="M-22 5V-20H-6V5Z" fill={tone('door')} />
      <path d="M20 -26L35 -27.500V-13L20 -11.500Z" fill={tone('pane')} />
      <path d="M-15 -66L32 -68L54 -32L10 -26Z" fill={tone('roof')} />
      <path d="M-15 -66L-45 -25L-38 -20L-14 -52L7 -21L14 -26Z" fill={tone('roof-shade')} />
    </>
  )
}

const FRONDS = [
  'M18 -80Q-6 -110 -38 -88Q-10 -92 18 -74Z',
  'M18 -80Q44 -112 74 -88Q46 -92 18 -74Z',
  'M20 -80Q6 -118 -18 -116Q6 -104 14 -76Z',
  'M16 -80Q34 -118 56 -112Q34 -102 24 -76Z',
]
const NEAR_FRONDS = ['M18 -82Q-22 -90 -32 -52Q-12 -76 20 -72Z', 'M18 -82Q58 -90 68 -52Q48 -76 16 -72Z', 'M12 -78Q-2 -64 4 -42Q12 -62 24 -74Z', 'M14 -76Q38 -66 38 -44Q26 -62 12 -72Z']

export function Palm() {
  return (
    <>
      <Foot rx={24} />
      <path d="M-8 2C-7 -30 0 -56 13 -78L23 -75C13 -52 7 -28 8 2Q0 5 -8 2Z" fill={tone('palm-bark')} />
      <path d="M-7 -12L7 -9M-5 -28L8 -24M-1 -44L11 -39M5 -59L16 -54" stroke={tone('palm-bark-shade')} strokeWidth="3" strokeLinecap="round" />
      {FRONDS.map((d) => <path key={d} d={d} fill={tone('palm-shade')} />)}
      {NEAR_FRONDS.map((d) => <path key={d} d={d} fill={tone('palm')} />)}
      <circle cx="13" cy="-72" r="5.5" fill={tone('palm-bark-shade')} />
      <circle cx="23" cy="-71" r="5.5" fill={tone('palm-bark-shade')} />
    </>
  )
}

const RIBS = [[-50, -48], [-31, -43], [-11, -41], [11, -41], [31, -43], [50, -48]] as const
const rib = (x: number) => `${x * 0.92} ${-80 + Math.abs(x) * 0.12}`

/** Striped, a towel in its shade. */
export function Parasol() {
  return (
    <>
      <path d="M-4 6L44 0L62 14L12 21Z" fill={tone('towel')} />
      <path d="M6 5L18 20M18 3L31 18M31 2L46 16" stroke={tone('towel-stripe')} strokeWidth="4" />
      <g transform="rotate(-10)">
        <path d="M-2.5 -86H2.500V2H-2.500Z" fill={tone('pole')} />
        {RIBS.slice(1).map(([x, y], i) => {
          const [from, low] = RIBS[i]
          return <path key={x} d={`M0 -90Q${rib(from)} ${from} ${low}Q${(from + x) / 2} ${(low + y) / 2 - 7} ${x} ${y}Q${rib(x)} 0 -90Z`} fill={tone(`${i % 2 ? 'canvas' : 'stripe'}${i > 2 ? '-shade' : ''}`)} />
        })}
        <circle cy="-91" r="4" fill={tone('pole')} />
      </g>
    </>
  )
}

const POOL = outline(74, 21, [[2, 0.05, 1], [3, 0.05, 0.4]])
const pool = [1.13, 1, 0.8].map((scale) => polygon(moved(POOL, scale)))

/** A green rock; from its top a river falls into the pool before it. */
export function Waterfall() {
  return (
    <>
      <path d="M-96 6C-92 -26 -88 -52 -76 -76Q-40 -92 0 -92Q50 -92 72 -70C84 -48 90 -24 98 6Q50 18 0 18Q-50 18 -96 6Z" fill={tone('cliff')} />
      <path d="M36 -90Q62 -84 72 -70C84 -48 90 -24 98 6Q70 14 40 16L52 -22L36 -52Z" fill={tone('cliff-shade')} />
      <path d="M-78 -40L-52 -46L-44 -28M-84 -12L-58 -16L-50 0M58 -52L68 -36M66 -12L78 -20" stroke={tone('cliff-line')} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-82 -66C-80 -92 -40 -104 0 -104C48 -104 80 -90 80 -62Q72 -50 64 -62Q54 -46 44 -62Q34 -54 28 -64H-28Q-36 -50 -46 -62Q-56 -46 -66 -62Q-76 -52 -82 -66Z" fill={tone('turf')} />
      <path d="M-6 -103Q-10 -90 -26 -80L-30 22H32L28 -80Q14 -90 12 -103Q3 -105 -6 -103Z" fill={tone('stream')} />
      <path d="M5 -104Q6 -90 16 -80L18 22H32L28 -80Q14 -90 12 -103Z" fill={tone('stream-shade')} />
      <path d="M-17 -72V-14M-4 -60V12M9 -76V-24M20 -50V4" stroke={tone('foam')} strokeWidth="5" strokeLinecap="round" />
      <g transform="translate(0 32)">
        <path d={pool[0]} fill={tone('bank')} />
        <path d={pool[1]} fill={tone('stream')} />
        <path d={pool[2]} fill={tone('stream-shade')} />
        <path d="M-46 6q7 -4 14 0t14 0M16 10q7 -4 14 0t14 0" stroke={tone('foam')} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <g fill={tone('foam')}>
        <circle cx="-28" cy="20" r="10" />
        <circle cx="-12" cy="24" r="12" />
        <circle cx="7" cy="23" r="13" />
        <circle cx="25" cy="21" r="11" />
      </g>
    </>
  )
}

export function Windmill() {
  return (
    <>
      <Foot rx={40} />
      <path d="M-30 2L-18 -76H18L30 2Q0 11 -30 2Z" fill={tone('mill')} />
      <path d="M6 -76H18L30 2Q20 6 8 7Z" fill={tone('mill-shade')} />
      <path d="M-9 6V-14Q-9 -23 0 -23Q9 -23 9 -14V6Q0 7 -9 6Z" fill={tone('door')} />
      <path d="M-23 -72Q-22 -102 0 -104Q22 -102 23 -72Q0 -66 -23 -72Z" fill={tone('roof')} />
      <path d="M4 -104Q22 -102 23 -72Q14 -69.5 6 -69Q12 -90 4 -104Z" fill={tone('roof-shade')} />
      {[24, 114, 204, 294].map((turn) => (
        <g key={turn} transform={`translate(0 -80) rotate(${turn})`}>
          <path d="M1 -16H19V-62H1Z" fill={tone('canvas')} stroke={tone('spar')} strokeWidth="3" />
          <path d="M1 -31H19M1 -46H19M10 -16V-62" stroke={tone('spar')} strokeWidth="2" />
          <path d="M0 0V-64" stroke={tone('spar')} strokeWidth="5" strokeLinecap="round" />
        </g>
      ))}
      <circle cy="-80" r="6.5" fill={tone('spar')} />
    </>
  )
}

/** Built of blocks, its way in to the front. */
export function Igloo() {
  return (
    <>
      <Foot rx={76} x={16} />
      <path d="M-68 2C-68 -48 -40 -76 0 -76C40 -76 68 -48 68 2Q0 18 -68 2Z" fill={tone('block')} />
      <path d="M20 -73C50 -64 68 -40 68 2Q46 8 22 9.500C44 -14 44 -46 20 -73Z" fill={tone('block-shade')} />
      <path d="M-66 -20Q0 -8 66 -20M-55 -46Q0 -36 55 -46M-30 -69Q0 -63 30 -69M-20 -42V-65M14 -42V-65M-44 -18L-40 -42M36 -16L34 -42M54 3V-18" stroke={tone('block-line')} strokeWidth="3" fill="none" />
      <path d="M-42 13V-12C-42 -30 -30 -40 -12 -40C6 -40 18 -30 18 -12V13Q-12 19 -42 13Z" fill={tone('block-shade')} />
      <path d="M-46 14V-10C-46 -30 -34 -40 -17 -40C0 -40 12 -30 12 -10V14Q-17 20 -46 14Z" fill={tone('block')} stroke={tone('block-line')} strokeWidth="3" />
      <path d="M-34 15V-8C-34 -21 -27 -28 -17 -28C-7 -28 0 -21 0 -8V15Q-17 19 -34 15Z" fill={tone('way-in')} />
    </>
  )
}

export function Penguin() {
  return (
    <>
      <Foot rx={24} />
      <ellipse cx="-9" cy="2" rx="9" ry="4.5" fill={tone('beak')} />
      <ellipse cx="9" cy="2" rx="9" ry="4.5" fill={tone('beak')} />
      <path d="M-18 -44Q-36 -28 -31 -10Q-22 -14 -17 -26ZM18 -44Q36 -28 31 -10Q22 -14 17 -26Z" fill={tone('coat')} />
      <path d="M0 -76C15 -76 20 -65 20 -52C25 -40 27 -26 25 -15C23 -3 12 1 0 1C-12 1 -23 -3 -25 -15C-27 -26 -25 -40 -20 -52C-20 -65 -15 -76 0 -76Z" fill={tone('coat')} />
      <path d="M0 -45C13 -45 18 -30 17 -17C16 -6 9 -2 0 -2C-9 -2 -16 -6 -17 -17C-18 -30 -13 -45 0 -45Z" fill={tone('belly')} />
      <circle cx="-7" cy="-56" r="8.5" fill={tone('belly')} />
      <circle cx="7" cy="-56" r="8.5" fill={tone('belly')} />
      <circle cx="-6" cy="-58" r="3" fill={tone('coat')} />
      <circle cx="6" cy="-58" r="3" fill={tone('coat')} />
      <path d="M-6 -53H6L0 -44Z" fill={tone('beak')} />
    </>
  )
}
