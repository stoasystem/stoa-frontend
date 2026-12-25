/* The planet's edge against the sky: a wide circle, and the ranges that stand on it. */
import { THEMES, type SurfacePlanet } from '@/features/starmap/surface/themes'

export type Horizon = { x: number; y: number; r: number }

/** The circle whose top is at `top` and which has come down by `sag` at the canvas's sides. */
export function horizonOf(width: number, top: number, sag: number): Horizon {
  const r = (width * width * 0.25 + sag * sag) / (2 * sag)
  return { x: width / 2, y: top + r, r }
}

export const horizonAt = ({ x: cx, y: cy, r }: Horizon, x: number) => cy - Math.sqrt(r * r - (x - cx) ** 2)

export function ridgePath({ x: cx, y: cy, r }: Horizon, planet: SurfacePlanet, width: number, height: number, amplitude: number, phase: number, grain: number): string {
  const cut = THEMES[planet].ridge
  let d = ''
  for (let x = -20; x <= width + 20; x += grain < 1 ? 5 : 8) {
    const rolling = (Math.sin(x / 61 / grain + phase) + Math.sin(x / 23 / grain + phase * 2.3) * 0.6 + Math.sin(x / 11 / grain + phase * 4) * 0.28) * 0.5 + 0.35
    const rise = cut === 'stepped' ? Math.round(rolling * 2.4) / 2.4 : cut === 'puffy' ? Math.abs(Math.sin(x / (26 * grain) + phase)) * 0.55 + rolling * 0.4 : rolling
    const top = cy - Math.sqrt((r + Math.max(-4, rise * amplitude)) ** 2 - (x - cx) ** 2)
    d += `${d ? 'L' : 'M'}${x} ${Math.round(top * 10) / 10}`
  }
  return `${d}V${height}H-20Z`
}
