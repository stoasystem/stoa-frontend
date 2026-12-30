/*
 * What tells one of Jupiter's islands from another at a glance
 * (stoa-frontend#859): its great storm as a whirlwind, a fountain out of the
 * ice, tall crystals, a balloon over the clouds, a rainbow. The map and the
 * page inside draw the same ones. Each stands on its foot at (0, 0), some
 * 100 to 140 units high; colours are names in `colours.css`.
 */
import { useId } from 'react'

const tone = (name: string) => `var(--isle-${name})`

/** The whirlwind from the ground up: its middle, its height, half its width. Wide at the top, thin where it touches down, and never straight. */
const TURNS = [[3, 2, 5], [9, -18, 8], [12, -37, 13], [8, -56, 20], [0, -75, 29], [-5, -94, 43], [0, -112, 66]] as const
const side = (turn: 1 | -1) => TURNS.map(([x, y, r]) => [x + turn * r, y])
/** Through the points, going up, each a bend. */
const upTo = (points: number[][]) => points.slice(1, -1).map(([x, y], i) => `Q${x} ${y} ${(x + points[i + 2][0]) / 2} ${(y + points[i + 2][1]) / 2}`).join('') + `L${points[points.length - 1].join(' ')}`
const FUNNEL = [side(-1), side(1)].map((points) => `M3 4L${points[0].join(' ')}${upTo(points)}L0 -112Z`).join('')
/** Wind going round in front, thin at both ends, a little beyond the funnel. */
const gust = (x: number, y: number, r: number, thick: number) => `M${x - r - 7} ${y - 7}Q${x - r * 0.3} ${y + r * 0.42 + thick} ${x + r + 8} ${y - 11}Q${x - r * 0.1} ${y + r * 0.42 - thick} ${x - r - 7} ${y - 7}Z`

export function Tornado() {
  return (
    <>
      <ellipse cx="6" cy="4" rx="48" ry="11" fill={tone('dust-shade')} />
      <path d={FUNNEL} fill={tone('twist')} />
      {TURNS.slice(1, -1).map(([x, y, r], i) => (
        <g key={y}>
          <path d={gust(x, y + 9, r, 5 + r * 0.14)} fill={tone('twist-shade')} />
          <path d={gust(x, y + 1, r + 2, 4 + r * 0.12)} fill={tone(i % 2 ? 'twist-light' : 'twist-pale')} />
        </g>
      ))}
      <g transform="translate(0 -112) rotate(-3)">
        <ellipse rx="67" ry="14" fill={tone('twist-light')} />
        <ellipse cx="1" cy="1.5" rx="57" ry="9.5" fill={tone('twist-shade')} />
        <path d="M-44 2C-24 10 38 8 38 0C38 -6 -16 -6 -16 0C-16 4 10 4 18 1" stroke={tone('twist')} strokeWidth="4" strokeLinecap="round" fill="none" />
      </g>
      <g fill={tone('dust')}>
        <circle cx="-26" cy="-1" r="12" />
        <circle cx="-9" cy="3" r="10" />
        <circle cx="18" cy="3" r="11" />
        <circle cx="36" cy="0" r="10" />
        <rect x="-42" y="0" width="92" height="13" rx="6.5" />
      </g>
      <g fill={tone('twist-shade')}>
        <path d="M-40 -52l10 -4l4 8l-8 5Z" />
        <path d="M46 -48l8 -3l4 7l-7 4Z" />
        <path d="M-24 -27l6 -3l3 6l-6 2Z" />
      </g>
    </>
  )
}

export function Geyser() {
  return (
    <>
      <path d="M-54 5C-36 0 -28 -18 -17 -24H17C28 -18 36 0 54 5Q0 24 -54 5Z" fill={tone('ice')} />
      <path d="M4 -24H17C28 -18 36 0 54 5Q36 12 12 14Q22 -6 4 -24Z" fill={tone('ice-shade')} />
      <ellipse cy="-24" rx="17" ry="5.5" fill={tone('jet-shade')} />
      <g fill="none" strokeLinecap="round">
        <path d="M5 -92C22 -122 54 -102 56 -56M4 -88C14 -104 32 -92 33 -58" stroke={tone('jet-shade')} strokeWidth="9" />
        <path d="M-5 -92C-22 -122 -54 -102 -56 -56M-4 -88C-14 -104 -32 -92 -33 -58" stroke={tone('jet')} strokeWidth="9" />
      </g>
      <path d="M-11 -23C-8 -56 -10 -78 -17 -104H17C10 -78 8 -56 11 -23Q0 -18 -11 -23Z" fill={tone('jet')} />
      <path d="M2 -21C4 -56 5 -78 8 -104H17C10 -78 8 -56 11 -23Q7 -21 2 -21Z" fill={tone('jet-shade')} />
      <path d="M-4 -30C-3 -60 -4 -80 -8 -100" stroke={tone('foam')} strokeWidth="4" strokeLinecap="round" fill="none" />
      <g fill={tone('foam')}>
        <circle cx="-17" cy="-108" r="12" />
        <circle cy="-117" r="15" />
        <circle cx="17" cy="-108" r="12" />
        <circle cy="-104" r="11" />
        <circle cx="-56" cy="-42" r="4.5" />
        <circle cx="-34" cy="-43" r="4" />
        <circle cx="56" cy="-42" r="4.5" />
        <circle cx="34" cy="-43" r="4" />
        <circle cx="-44" cy="-26" r="3.5" />
        <circle cx="45" cy="-26" r="3.5" />
      </g>
    </>
  )
}

/** A block of ice: a face to the light, one in the shade, snow on it. */
export function IceBlock() {
  return (
    <>
      <path d="M-24 0L-20 -26L4 -18L4 8Z" fill={tone('ice')} />
      <path d="M4 -18L24 -28L26 -2L4 8Z" fill={tone('ice-shade')} />
      <path d="M-20 -26L2 -36L24 -28L4 -18Z" fill={tone('foam')} />
    </>
  )
}

function Gem({ x, y, w, h, lean }: { x: number; y: number; w: number; h: number; lean: number }) {
  const [left, right, front] = [-h * 0.74, -h * 0.79, -h * 0.65]
  return (
    <g transform={`translate(${x} ${y}) rotate(${lean})`}>
      <path d={`M${-w} -2V${left}L${-w * 0.15} ${front}V5Z`} fill={tone('gem')} />
      <path d={`M${-w * 0.15} 5V${front}L${w} ${right}V-1Z`} fill={tone('gem-shade')} />
      <path d={`M${-w} ${left}L${w * 0.1} ${-h}L${-w * 0.15} ${front}Z`} fill={tone('gem-light')} />
      <path d={`M${w * 0.1} ${-h}L${w} ${right}L${-w * 0.15} ${front}Z`} fill={tone('gem')} />
    </g>
  )
}

export function Crystals() {
  return (
    <>
      <ellipse cx="6" cy="4" rx="70" ry="15" fill={tone('gem-foot')} />
      <Gem x={-24} y={-4} w={14} h={92} lean={-19} />
      <Gem x={32} y={-4} w={15} h={98} lean={17} />
      <Gem x={2} y={2} w={20} h={130} lean={-2} />
      <Gem x={-40} y={6} w={11} h={56} lean={-34} />
      <Gem x={48} y={7} w={11} h={54} lean={33} />
      <Gem x={-16} y={11} w={12} h={58} lean={-9} />
      <Gem x={25} y={12} w={11} h={46} lean={10} />
    </>
  )
}

const PUFFS = [[-46, -12, 19], [-18, -28, 27], [18, -22, 23], [46, -10, 17]] as const
const puffs = (
  <>
    {PUFFS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
    <rect x="-68" y="-16" width="134" height="24" rx="12" />
  </>
)

/** Lying on the ground, lit from the upper left. */
export function Cloud() {
  const id = useId()
  return (
    <>
      <clipPath id={id}>{puffs}</clipPath>
      <g fill={tone('puff-shade')}>{puffs}</g>
      <g clipPath={`url(#${id})`} fill={tone('puff')}>
        <g transform="translate(-6 -8)">{puffs}</g>
      </g>
    </>
  )
}

const ENVELOPE = 'M-46 -98A46 46 0 0 1 46 -98C46 -72 20 -56 11 -40H-11C-20 -56 -46 -72 -46 -98Z'

/** Just off the ground, held by its rope. */
export function Balloon() {
  const id = useId()
  return (
    <>
      <clipPath id={id}><path d={ENVELOPE} /></clipPath>
      <path d="M-9 -10Q-22 -2 -27 7" stroke={tone('basket-shade')} strokeWidth="2.5" fill="none" />
      <path d="M-9 -42L-8 -22M9 -42L8 -22" stroke={tone('basket-shade')} strokeWidth="2.5" />
      <path d={ENVELOPE} fill={tone('silk')} />
      <path d="M0 -146C-40 -136 -40 -74 -8 -38H8C40 -74 40 -136 0 -146Z" fill={tone('silk-pale')} />
      <path d="M0 -146C-18 -132 -18 -72 -4 -38H4C18 -72 18 -132 0 -146Z" fill={tone('silk')} />
      <g clipPath={`url(#${id})`}>
        <path d="M12 -150C36 -118 28 -70 0 -36H60V-150Z" fill={tone('silk-dusk')} opacity=".34" />
      </g>
      <path d="M-11 -42H11L9 -36H-9Z" fill={tone('silk-dusk')} />
      <path d="M-12 -23H12L9 -4H-9Z" fill={tone('basket')} />
      <path d="M3 -23H12L9 -4H3Z" fill={tone('basket-shade')} />
      <path d="M-13 -23H13" stroke={tone('basket-shade')} strokeWidth="4" strokeLinecap="round" />
    </>
  )
}

const BOW = [98, 88, 78, 68, 58, 48]

/** From one cloud to the other. */
export function Rainbow() {
  return (
    <>
      {BOW.map((r, i) => <path key={r} d={`M${-r} 0a${r} ${r} 0 0 1 ${2 * r} 0`} stroke={tone(`bow-${i + 1}`)} strokeWidth="10.6" fill="none" />)}
      <g transform="translate(-76 4) scale(.8)"><Cloud /></g>
      <g transform="translate(78 6) scale(.74)"><Cloud /></g>
    </>
  )
}
