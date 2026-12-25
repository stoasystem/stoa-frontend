/*
 * What stands about on each planet's land, between its places. Decorative; the
 * geometry deals the drawings out in turn (`SCENERY_COUNT` in surfaceGeometry.ts).
 */
import type { ReactNode } from 'react'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'
import { Cloud, Crystal, Pine, Put, Rock, Shade, tone, Tree } from '@/features/starmap/surface/art/bits'

const rocks = (face: string, shade: string, small: [string, string]) => (
  <>
    <Rock x={-8} y={0} scale={1.15} face={face} shade={shade} />
    <Rock x={9} y={2} scale={0.72} face={face} shade={shade} />
    <Rock x={1} y={5} scale={0.5} face={small[0]} shade={small[1]} />
  </>
)

const crater = (rx: number) => (
  <>
    <ellipse cy="2" rx={rx} ry="10" fill={tone('hill')} />
    <ellipse rx={rx} ry="9.5" fill={tone('beach')} />
    <ellipse cy="1" rx="16.5" ry="6.8" fill={tone('crater')} />
    <Shade d="M-16.5 1A16.5 6.8 0 0 1 16.5 1A17.5 5 0 0 0 -16.5 1Z" by={0.27} />
  </>
)

const FLOWERS = ['metal', 'beach', 'crystal', 'metal', 'beach']

export const SCENERY: Record<SurfacePlanet, readonly ReactNode[]> = {
  saturn: [
    crater(21),
    <>
      <path d="M-20 3V-10Q-20 -25 -4 -25H4Q20 -25 20 -8V3H9V-7Q9 -14 1 -14Q-8 -14 -8 -5V3Z" fill={tone('hill')} />
      <Shade d="M4 -25Q20 -25 20 -8V3H9V-7Q9 -12 5 -13.5Z" />
      <path d="M-20 -8h9M-17 -17h12" stroke={tone('beach')} strokeWidth="1.8" />
    </>,
    <>
      <Crystal x={-8} y={1} scale={0.85} turn={-16} face="crystal" shade="crystal-shade" />
      <Crystal x={1} y={2} scale={1.15} turn={2} face="crystal" shade="crystal-shade" />
      <Crystal x={9} y={2} scale={0.7} turn={18} face="crystal" shade="crystal-shade" />
    </>,
    rocks('hill', 'hill-shade', ['beach', 'hill']),
    <>
      <path d="M-18 2A18 18 0 0 1 18 2Z" fill={tone('hill')} />
      <Shade d="M5 -15.3A18 18 0 0 1 18 2H4A26 26 0 0 0 5 -15.3Z" />
      <path d="M-12 -6a13 13 0 0 1 8 -6" stroke={tone('beach')} strokeWidth="2" />
    </>,
    <>
      <path d="M-9 0A9 4 0 0 1 9 0A9 4 0 0 1 -9 0ZM9 4A5 2.3 0 0 1 19 4A5 2.3 0 0 1 9 4Z" fill={tone('crater')} />
      <Shade d="M-9 0A9 4 0 0 1 9 0A10 3 0 0 0 -9 0ZM9 4A5 2.3 0 0 1 19 4A5.5 1.7 0 0 0 9 4Z" by={0.25} />
    </>,
  ],
  earth: [
    <>
      <Pine x={-13} y={-1} scale={0.85} leaf="leaf" />
      <Pine x={11} y={0} scale={0.8} leaf="pine" />
      <Pine x={0} y={4} scale={1.05} leaf="pine" />
    </>,
    <>
      <Tree x={-11} y={0} scale={0.9} leaf="leaf" />
      <Tree x={9} y={1} scale={1.05} leaf="leaf-light" />
      <Tree x={-1} y={5} scale={0.75} leaf="leaf" />
    </>,
    <>
      <path d="M-24 2A24 18 0 0 1 24 2Z" fill={tone('hill')} />
      <Shade d="M6 -15.5A24 18 0 0 1 24 2H8A26 26 0 0 0 6 -15.5Z" by={0.16} />
      <Tree x={-6} y={-14} scale={0.5} leaf="leaf" />
    </>,
    rocks('stone', 'stone-shade', ['stone', 'stone-shade']),
    <>
      {FLOWERS.map((colour, i) => (
        <circle key={i} cx={-14 + i * 7} cy={i % 2 ? -3 : 2} r="2.4" fill={tone(colour)} />
      ))}
    </>,
  ],
  mars: [
    crater(22),
    <>
      <path d="M-15 3L-12 -14L-16 -22Q-16 -27 -8 -27T0 -22L-4 -14L0 3ZM4 3L7 -7L4 -12Q4 -16 10 -16T16 -12L13 -7L17 3Z" fill={tone('hill')} />
      <Shade d="M-7 -27Q0 -26 0 -22L-4 -14L0 3H-7ZM10 -16Q16 -15 16 -12L13 -7L17 3H10Z" />
    </>,
    // A dust devil.
    <g stroke={tone('beach')} opacity="0.85">
      <path d="M-3 3Q4 0 -1 -5T3 -13T-3 -21T5 -30" strokeWidth="5" />
      <path d="M-9 -30Q3 -36 15 -30M-7 -22Q2 -27 10 -22M-5 -14Q1 -18 8 -14" strokeWidth="3" />
    </g>,
    rocks('hill', 'hill-shade', ['beach', 'hill']),
    <path d="M-24 0q12 -9 24 0t24 0M-18 7q10 -7 20 0t20 0M-10 -7q8 -6 16 0t16 0" stroke={tone('hill')} strokeWidth="2.6" />,
  ],
  jupiter: [
    <path d="M-18 -4C-16 -13 14 -15 17 -5C18 3 -8 5 -9 -3C-9 -8 6 -8 7 -4" stroke={tone('hill')} strokeWidth="3" />,
    <Put y={-8} scale={0.42}>
      <Cloud />
    </Put>,
    // A stone afloat over its shadow.
    <>
      <path d="M-12 -18L-5 -25H6L13 -17L2 -3Z" fill={tone('rock-top')} />
      <path d="M2 -25H6L13 -17L2 -3Z" fill={tone('rock-mid')} />
      <ellipse cx="2" cy="4" rx="10" ry="3" fill={tone('shade')} opacity="0.14" />
    </>,
    <>
      <path d="M-22 3C-26 -7 -15 -13 -9 -9C-6 -20 10 -19 11 -8C20 -12 27 -2 21 3Z" fill={tone('paper')} />
      <path d="M11 -8C20 -12 27 -2 21 3H4C12 0 14 -4 11 -8Z" fill={tone('hill')} />
    </>,
  ],
}

/** What an archipelago's sandbars carry; the last of the four is bare. */
export function Sandbar({ art, planet }: { art: number; planet: SurfacePlanet }) {
  const bare = art === 3
  const w = bare ? 20 : 16
  return (
    <>
      <ellipse cx="3" cy="7" rx={w + 3} ry="7" fill={tone('shade')} opacity="0.16" />
      <ellipse cy="2" rx={w + 6} ry="9.5" fill={tone('lagoon-shelf')} />
      <ellipse cy="2" rx={w} ry="6.5" fill={tone('beach')} />
      {bare ? null : <ellipse rx={w - 5} ry="4.5" fill={tone('mid')} />}
      {bare ? null : <Put scale={0.62}>{SCENERY[planet][art + 1]}</Put>}
    </>
  )
}
