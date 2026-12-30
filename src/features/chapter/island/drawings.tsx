/*
 * What stands on an island (stoa-frontend#859), as flat drawings round their
 * own foot at (0, 0). Colours are the land's names in island.css, so one
 * drawing serves all six.
 */
import type { ReactNode } from 'react'
import { moved, outline, polygon, type Wave } from '@/features/starmap/islands/shape'

export const ink = (name: string) => `var(--isle-${name})`

export function At({ x, y, scale = 1, children }: { x: number; y: number; scale?: number; children: ReactNode }) {
  return <g transform={`translate(${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}) scale(${Math.round(scale * 1000) / 1000})`}>{children}</g>
}

/** A flat stone to stand on: gold once done, cream now, the land's own colour ahead. */
export function Stone({ look }: { look: 'done' | 'now' | 'next' }) {
  return (
    <>
      <path d="M-62 8a62 26 0 0 0 124 0v12a62 26 0 0 1 -124 0Z" fill={ink(`${look}-side`)} />
      <ellipse cy="8" rx="62" ry="26" fill={ink(`${look}-rim`)} />
      <ellipse cy="10" rx="50" ry="19" fill={ink(`${look}-top`)} />
    </>
  )
}

export function Shard({ x, y, height: h, width: w }: { x: number; y: number; height: number; width: number }) {
  return (
    <>
      <path d={`M${x - w} ${y}L${x - w * 0.55} ${y - h * 0.72}L${x} ${y - h}L${x} ${y + 4}Z`} fill={ink('crystal')} />
      <path d={`M${x} ${y - h}L${x + w * 0.7} ${y - h * 0.62}L${x + w} ${y}L${x} ${y + 4}Z`} fill={ink('crystal-shade')} />
      <path d={`M${x - w * 0.55} ${y - h * 0.72}L${x} ${y - h}L${x + w * 0.7} ${y - h * 0.62}L${x + w * 0.05} ${y - h * 0.55}Z`} fill={ink('crystal-light')} />
    </>
  )
}

function Arch() {
  return (
    <>
      <path d="M-70 6C-82 -40 -70 -104 -14 -112C46 -118 78 -74 74 8L36 12C40 -30 26 -66 -8 -64C-36 -62 -40 -28 -34 10Z" fill={ink('rock')} />
      <path d="M-14 -112C46 -118 78 -74 74 8L36 12C40 -30 26 -66 -8 -64C22 -76 40 -92 -14 -112Z" fill={ink('rock-shade')} />
      <path d="M-62 -50q14 -6 26 0M-66 -24q16 -5 30 0" stroke={ink('rock-line')} strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  )
}

const SHORE: readonly Wave[] = [[2, 0.05, 1], [3, 0.06, 0]]
const shore = polygon(outline(88, 34, SHORE))
const basin = outline(74, 26, SHORE)
const water = [polygon(basin), polygon(moved(basin, 0.95, 0, 5)), polygon(moved(basin, 0.74, 0, 6))]

function Pool() {
  return (
    <>
      <path d={shore} fill={ink('pool-rim')} />
      <path d={water[0]} fill={ink('pool-wall')} />
      <path d={water[1]} fill={ink('water-light')} />
      <path d={water[2]} fill={ink('water')} />
      <g data-isle-drift="">
        <path d="M-26 4q8 -4 16 0t16 0" stroke={ink('water-line')} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </>
  )
}

function Crystals() {
  return (
    <>
      <Shard x={-30} y={0} height={84} width={22} />
      <Shard x={20} y={6} height={110} width={26} />
      <Shard x={58} y={14} height={54} width={18} />
    </>
  )
}

const LANDMARKS = { arch: Arch, pool: Pool, crystals: Crystals }
export function LandmarkDrawing({ kind }: { kind: keyof typeof LANDMARKS }) {
  const Drawing = LANDMARKS[kind]
  return <Drawing />
}

/** Standing on its fins, its shadow beside it. */
export function Rocket() {
  return (
    <>
      <ellipse cx="18" cy="66" rx="58" ry="15" fill={ink('shade')} />
      <g transform="rotate(-90)">
        <path d="M-34 -12L-54 -28L-20 -17Z" fill={ink('fin')} />
        <path d="M-34 12L-54 28L-20 17Z" fill={ink('fin-shade')} />
        <path d="M-52 -10C-20 -26 26 -20 52 0C26 20 -20 26 -52 10Z" fill={ink('hull')} />
        <path d="M-52 10C-20 26 26 20 52 0C20 8 -20 10 -52 4Z" fill={ink('hull-shade')} />
        <path d="M28 -12.5C38 -9 46 -4 52 0C46 4 38 9 28 12.5Z" fill={ink('nose')} />
        <circle cx="4" cy="-3" r="9.5" fill={ink('hull-shade')} />
        <circle cx="4" cy="-3" r="6.5" fill={ink('window')} />
        <path d="M0 -6a5 5 0 0 1 6 -2" stroke={ink('window-light')} strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    </>
  )
}

