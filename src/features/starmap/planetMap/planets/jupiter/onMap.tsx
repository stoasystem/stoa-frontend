/* Jupiter's islands on its map (stoa-frontend#859), one drawing for each of `kinds.ts` and the moon: raised, lit from the upper left, round (0, 0), some 300 units wide. */
import { useId, type ReactNode } from 'react'
import { Island } from '@/features/starmap/islands/Island'
import { moved, outline, polygon, type Vertex } from '@/features/starmap/islands/shape'
import { isle } from '@/features/starmap/planetMap/art/tone'
import type { JUPITER_KINDS } from '@/features/starmap/planetMap/planets/jupiter/kinds'
import { Balloon, Cloud, Crystals, Geyser, IceBlock, Rainbow, Tornado } from '@/features/starmap/planetMap/planets/jupiter/scenery'

type Kind = (typeof JUPITER_KINDS)[number]

const DEPTH = 46

/** Drawn once: the same points for every island of a kind. */
const TOPS: Record<Kind, readonly Vertex[]> = {
  tornado: outline(148, 78, [[2, 0.03, 2.2], [3, 0.03, 0.4], [4, 0.025, 1]]),
  geyser: outline(146, 77, [[2, 0.03, 0.8], [3, 0.03, 2], [5, 0.025, 0.6]]),
  crystals: outline(147, 77, [[2, 0.025, 1.4], [3, 0.035, 1], [5, 0.02, 2]]),
  balloon: outline(148, 78, [[2, 0.03, 0.2], [3, 0.03, 2.6], [4, 0.03, 2]]),
  rainbow: outline(150, 78, [[2, 0.02, 2.6], [3, 0.03, 1.6], [4, 0.025, 0.4]]),
}

function Ground({ kind, children }: { kind: Kind; children?: ReactNode }) {
  const colour = (part: string) => isle(`${kind}-${part}`)
  return (
    <Island top={TOPS[kind]} depth={DEPTH} colours={{ rim: colour('rim'), top: colour('top'), wall: colour('wall'), wallLayer: colour('layer'), wallShade: colour('shade'), shadow: isle('cast') }}>
      {children}
    </Island>
  )
}

function At({ x, y, scale, children }: { x: number; y: number; scale: number; children: ReactNode }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>{children}</g>
}

function Mark({ d, kind }: { d: string; kind: Kind }) {
  return <path d={d} fill="none" stroke={isle(`${kind}-mark`)} strokeWidth="5" strokeLinecap="round" />
}

function TornadoIsland() {
  return (
    <>
      <Ground kind="tornado">
        <Mark kind="tornado" d="M-104 34C-70 62 44 66 84 34M-112 6C-108 -10 -92 -24 -74 -32M-52 60q24 6 48 5" />
      </Ground>
      <At x={-22} y={34} scale={1.02}><Tornado /></At>
    </>
  )
}

function GeyserIsland() {
  return (
    <>
      <Ground kind="geyser">
        <path d={polygon(moved(outline(86, 32, [[2, 0.05, 1], [3, 0.06, 0]]), 1, -20, 34))} fill={isle('geyser-mark')} />
      </Ground>
      <At x={-104} y={6} scale={0.84}><IceBlock /></At>
      <At x={-20} y={34} scale={0.98}><Geyser /></At>
      <At x={74} y={44} scale={0.72}><IceBlock /></At>
    </>
  )
}

function CrystalIsland() {
  return (
    <>
      <Ground kind="crystals">
        <Mark kind="crystals" d="M-112 28q18 -8 36 0M44 54q18 -8 36 0" />
      </Ground>
      <At x={-22} y={32} scale={0.98}><Crystals /></At>
    </>
  )
}

function BalloonIsland() {
  return (
    <>
      <Ground kind="balloon" />
      <At x={-84} y={12} scale={0.78}><Cloud /></At>
      <At x={66} y={-4} scale={0.84}><Cloud /></At>
      <At x={-14} y={42} scale={0.94}><Balloon /></At>
      <At x={-52} y={50} scale={0.6}><Cloud /></At>
      <At x={56} y={44} scale={0.5}><Cloud /></At>
    </>
  )
}

function RainbowIsland() {
  return (
    <>
      <Ground kind="rainbow">
        <Mark kind="rainbow" d="M-34 58q18 -8 36 0M30 40q14 -6 28 0" />
      </Ground>
      <At x={-6} y={24} scale={1}><Rainbow /></At>
    </>
  )
}

/** Ganymede's old dark ground, and the craters in it. */
const PATCHES = [
  polygon(moved(outline(34, 25, [[2, 0.1, 1], [3, 0.12, 0], [5, 0.05, 2]]), 1, -24, -22)),
  polygon(moved(outline(27, 19, [[2, 0.12, 2], [3, 0.1, 1], [4, 0.06, 0]]), 1, 26, 26)),
]
const CRATERS = [[-30, -24, 14], [22, 20, 10], [18, -40, 6], [-30, 24, 7], [38, -8, 5], [0, 50, 6]] as const

function Moon() {
  const id = useId()
  return (
    <>
      <clipPath id={id}><circle r="66" /></clipPath>
      <circle r="66" fill={isle('moon')} />
      <g clipPath={`url(#${id})`}>
        {PATCHES.map((d) => <path key={d} d={d} fill={isle('moon-patch')} />)}
        {CRATERS.map(([x, y, r]) => (
          <g key={`${x} ${y}`}>
            <circle cx={x} cy={y} r={r} fill={isle('moon-crater')} />
            <path d={`M${x - r} ${y}a${r} ${r} 0 0 0 ${2 * r} 0a${r} ${r * 0.6} 0 0 1 ${-2 * r} 0Z`} fill={isle('moon-rim')} />
          </g>
        ))}
        <path d="M-66 0a66 66 0 1 0 132 0a66 66 0 1 0 -132 0ZM-90 -20a70 70 0 1 0 140 0a70 70 0 1 0 -140 0Z" fillRule="evenodd" fill={isle('night')} opacity=".38" />
      </g>
    </>
  )
}

export const JUPITER_ON_MAP: Record<Kind | 'moon', () => ReactNode> = {
  tornado: TornadoIsland,
  geyser: GeyserIsland,
  crystals: CrystalIsland,
  balloon: BalloonIsland,
  rainbow: RainbowIsland,
  moon: Moon,
}
