/*
 * The things that tell one island from another at a glance (stoa-frontend#859):
 * a snowy mountain, a volcano, a sailing boat, a cactus, a cloud with rain.
 * The map and the page inside draw the same ones. Each stands on its foot at
 * (0, 0), some 100 units high; colours are names in `scenery.css`.
 */
import { useId } from 'react'
import '@/features/starmap/islands/scenery.css'

const tone = (name: string) => `var(--isle-${name})`

export function SnowPeak() {
  return (
    <>
      <path d="M-68 2L-10 -96Q-4 -104 2 -96L16 -58L4 -26L18 9Q-30 14 -68 2Z" fill={tone('peak')} />
      <path d="M2 -96L66 0Q46 10 18 9L4 -26L16 -58Z" fill={tone('peak-shade')} />
      <path d="M-36 -52L-10 -96Q-4 -104 2 -96L16 -58L8 -44L-4 -56L-14 -38L-24 -54Z" fill={tone('snow')} />
      <path d="M2 -96L34 -48L25 -52L20 -36L8 -44L16 -58Z" fill={tone('snow-shade')} />
    </>
  )
}

export function Pine() {
  return (
    <>
      <path d="M-4 -10H4V2H-4Z" fill={tone('trunk')} />
      {[[-8, 20], [-24, 16], [-38, 12]].map(([y, w]) => (
        <g key={y}>
          <path d={`M${-w} ${y}L0 ${y - 24}V${y + 3}Z`} fill={tone('pine')} />
          <path d={`M${w} ${y}L0 ${y - 24}V${y + 3}Z`} fill={tone('pine-shade')} />
        </g>
      ))}
      <path d="M-6 -52L0 -62L6 -52L0 -48Z" fill={tone('snow')} />
    </>
  )
}

export function Volcano() {
  return (
    <>
      <path d="M-98 2C-56 -10 -40 -62 -30 -96H30C40 -62 56 -10 98 2Q0 26 -98 2Z" fill={tone('cone')} />
      <path d="M10 -96H30C40 -62 56 -10 98 2Q64 11 26 13C44 -20 14 -50 10 -96Z" fill={tone('cone-shade')} />
      <ellipse cy="-96" rx="30" ry="10" fill={tone('vent')} />
      <ellipse cy="-94" rx="23" ry="7" fill={tone('lava')} />
      <path d="M-21 -94C-20 -70 -34 -60 -32 -40C-31 -26 -16 -26 -15 -40C-14 -52 -8 -56 -6 -40C-4 -20 -12 -12 -10 0C-8 14 12 13 12 -2C12 -20 6 -28 10 -46C13 -58 20 -72 21 -94Z" fill={tone('lava')} />
      <path d="M-10 -90C-10 -70 -23 -58 -23 -42M4 -88C4 -64 0 -50 2 -34C4 -20 0 -12 1 -2" stroke={tone('lava-light')} strokeWidth="6" strokeLinecap="round" fill="none" />
      <ellipse cy="-94" rx="15" ry="3.5" fill={tone('lava-light')} />
    </>
  )
}

export function Boat() {
  return (
    <>
      <path d="M-2 -76H3V-8H-2Z" fill={tone('trunk')} />
      <path d="M-6 -70Q-12 -34 -38 -18H-6Z" fill={tone('sail-shade')} />
      <path d="M6 -78Q44 -48 42 -18H6Z" fill={tone('sail')} />
      <path d="M-44 -12H48Q40 10 24 12H-24Q-38 8 -44 -12Z" fill={tone('boat')} />
      <path d="M-39 0H43Q36 11 24 12H-24Q-34 9 -39 0Z" fill={tone('boat-shade')} />
    </>
  )
}

export function Cactus() {
  const stem = 'M0 0V-70M-1 -22H-14Q-22 -22 -22 -30V-46M1 -32H14Q22 -32 22 -40V-54'
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={stem} stroke={tone('cactus-shade')} strokeWidth="17" />
      <path d={stem} stroke={tone('cactus')} strokeWidth="11" transform="translate(-2 -1)" />
    </g>
  )
}

const PUFFS = [[-78, -14, 34], [-38, -40, 42], [14, -46, 46], [62, -24, 36], [94, 0, 24], [-104, 4, 22], [30, -6, 34], [-30, 0, 36]] as const
const body = (
  <>
    {PUFFS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
    <rect x="-126" y="-8" width="244" height="36" rx="18" />
  </>
)

/** Hanging over (0, 0), its rain and a flash of lightning coming down to it. `lit`, `dim`: its colours, where it is. */
export function RainCloud({ lit, dim, idle }: { lit: string; dim: string; idle?: 'drift' }) {
  const id = useId()
  return (
    <>
      <g fill="none" stroke={tone('rain')} strokeWidth="7" strokeLinecap="round">
        <path d="M-78 -36l-7 18M-48 -30l-7 18M42 -30l-7 18M74 -36l-7 18M-66 -8l-5 12M54 -6l-5 12" />
      </g>
      <path d="M2 -46L-22 -12H-6L-16 18L20 -20H3L16 -46Z" fill={tone('bolt')} />
      <g data-idle={idle}>
        <g transform="translate(2 -66) scale(.82)">
          <clipPath id={id}>{body}</clipPath>
          <g fill={dim}>{body}</g>
          <g clipPath={`url(#${id})`} fill={lit}>
            <g transform="translate(-9 -11)">{body}</g>
          </g>
        </g>
      </g>
    </>
  )
}
