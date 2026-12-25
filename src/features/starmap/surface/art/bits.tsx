/* Small shapes several drawings are made of. Every one stands on its own (0, 0), its foot. */
import type { ReactNode } from 'react'

/** A colour of the ground, by its name in `surface.css`. */
export const tone = (name: string) => `var(--ground-${name})`

/** A dark overlay on the side away from the light: one hard edge, no blur. */
export function Shade({ d, by = 0.2 }: { d: string; by?: number }) {
  return <path d={d} fill={tone('shade')} opacity={by} />
}

export function Put({ x = 0, y = 0, scale = 1, turn, children }: { x?: number; y?: number; scale?: number; turn?: number; children: ReactNode }) {
  return <g transform={`translate(${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10})${turn ? ` rotate(${turn})` : ''}${scale === 1 ? '' : ` scale(${Math.round(scale * 100) / 100})`}`}>{children}</g>
}

type At = { x: number; y: number; scale?: number }

export function Rock({ x, y, scale, face, shade }: At & { face: string; shade: string }) {
  return (
    <Put x={x} y={y} scale={scale}>
      <path d="M-9 4L-7 -4L-1 -8L6 -5L9 4Z" fill={tone(face)} />
      <path d="M-1 -8L6 -5L9 4H1Z" fill={tone(shade)} />
    </Put>
  )
}

export function Crystal({ x, y, scale, turn, face, shade }: At & { turn?: number; face: string; shade: string }) {
  return (
    <Put x={x} y={y} scale={scale} turn={turn}>
      <path d="M-4 0L-5 -13L0 -21L5 -13L4 0Z" fill={tone(face)} />
      <path d="M0 -21L5 -13L4 0H1Z" fill={tone(shade)} />
    </Put>
  )
}

/** A round tree. */
export function Tree({ x, y, scale, leaf }: At & { leaf: string }) {
  return (
    <Put x={x} y={y} scale={scale}>
      <rect x="-1.6" y="-8" width="3.2" height="9" fill={tone('trunk')} />
      <circle cy="-15" r="9.5" fill={tone(leaf)} />
      <Shade d="M4 -23.6A9.5 9.5 0 1 1 -7.5 -9.2A11.5 11.5 0 0 0 4 -23.6Z" />
    </Put>
  )
}

export function Pine({ x, y, scale, leaf }: At & { leaf: string }) {
  return (
    <Put x={x} y={y} scale={scale}>
      <rect x="-1.6" y="-5" width="3.2" height="6" fill={tone('trunk')} />
      <path d="M0 -33L7 -20H4L10 -11H6L12 -3H-12L-6 -11H-10L-4 -20H-7Z" fill={tone(leaf)} />
      <Shade d="M0 -33L7 -20H4L10 -11H6L12 -3H2Z" />
    </Put>
  )
}

export function Cloud({ face = 'cloud', shade = 'cloud-shade' }: { face?: string; shade?: string | null }) {
  return (
    <>
      <g fill={tone(face)}>
        <rect x="-46" y="0" width="92" height="17" rx="8.5" />
        <rect x="-22" y="-13" width="56" height="17" rx="8.5" />
        <rect x="-64" y="13" width="66" height="13" rx="6.5" />
      </g>
      {shade ? <path d="M-1 14H39M-55.5 23.5H-6.5M6 -1H28" stroke={tone(shade)} strokeWidth="5" /> : null}
    </>
  )
}
