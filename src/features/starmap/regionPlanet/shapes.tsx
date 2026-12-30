/*
 * What the constellations' own planets are drawn with. A planet is a disc of
 * radius 40 round 0,0; what reaches past it is clipped (`RegionPlanetGlyph`).
 */
import type { ReactNode } from 'react'

/** Clouds, snow and paper white. */
export const ICE = 'var(--planet-ice)'

const round = (n: number) => +n.toFixed(1)
/** 0 to n - 1. */
export const range = (n: number) => [...Array(n).keys()]
/** The point `r` away from x,y at `angle` degrees, clockwise from the right. */
export const polar = (x: number, y: number, r: number, angle: number): [number, number] => {
  const a = (angle * Math.PI) / 180
  return [round(x + r * Math.cos(a)), round(y + r * Math.sin(a))]
}

type Filled = { fill: string }
type Stroked = { stroke: string; width: number }

/** A stripe all the way across, from `y` down. */
export function Band({ y, h, fill }: Filled & { y: number; h: number }) {
  return <rect x={-46} y={y} width={92} height={h} fill={fill} />
}

/** A stripe that swings `swing` up and down every `length`. */
export function Wave({ y, h, swing, length, shift = 0, fill }: Filled & { y: number; h: number; swing: number; length: number; shift?: number }) {
  const top = range(47).map((i) => -46 + 2 * i).map((x) => [x, y + swing * Math.sin(((x + shift) / length) * 2 * Math.PI)])
  const bottom = top.map(([x, at]) => [x, at + h]).reverse()
  return <path d={`M${[...top, ...bottom].map(([x, at]) => `${x},${round(at)}`).join('L')}Z`} fill={fill} />
}

/** A filled circle, or an ellipse when `ry` is given; `turn` in degrees. */
export function Spot({ x, y, r, ry = r, turn, fill }: Filled & { x: number; y: number; r: number; ry?: number; turn?: number }) {
  return <ellipse cx={x} cy={y} rx={r} ry={ry} fill={fill} transform={turn ? `rotate(${turn} ${x} ${y})` : undefined} />
}

/** The outline of one. */
export function Loop({ x = 0, y = 0, r, ry = r, turn, stroke, width }: Stroked & { x?: number; y?: number; r: number; ry?: number; turn?: number }) {
  return <ellipse cx={x} cy={y} rx={r} ry={ry} fill="none" stroke={stroke} strokeWidth={width} transform={turn ? `rotate(${turn} ${x} ${y})` : undefined} />
}

export function Crater({ x, y, r, rim, pit }: { x: number; y: number; r: number; rim: string; pit: string }) {
  return (
    <>
      <Spot x={x} y={y} r={r} fill={rim} />
      <Spot x={x + r * 0.14} y={y + r * 0.16} r={r * 0.74} fill={pit} />
    </>
  )
}

/** A line with round ends; `dots`: dotted, one every so many units. */
export function Line({ d, stroke, width, dots }: Stroked & { d: string; dots?: number }) {
  return <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dots ? `0.1 ${dots}` : undefined} />
}

/** A bar with round ends, from its upper left corner. */
export function Pill({ x, y, w, h, fill }: Filled & { x: number; y: number; w: number; h: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />
}

/** Turned round the middle of the planet. */
export function Turn({ by, children }: { by: number; children: ReactNode }) {
  return <g transform={`rotate(${by})`}>{children}</g>
}
