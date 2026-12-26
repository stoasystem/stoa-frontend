/*
 * The six landforms of Saturn's map (stoa-frontend#859): raised islands, each
 * with something on it that anyone knows at a glance, in flat fills with crisp edges, lit from the upper left. Each stands
 * round (0, 0), some 300 units wide. The colours are names (`planetMap.css`),
 * so an island not begun yet is the same drawing in greys.
 *
 * What moves on its own is marked `data-idle`; what moves it is `src/motion`.
 */
import { memo, useId, type ReactNode } from 'react'
import { Island, type IslandColours } from '@/features/starmap/islands/Island'
import { Boat, Cactus, Pine, RainCloud, SnowPeak, Volcano } from '@/features/starmap/islands/scenery'
import { moved, outline, polygon } from '@/features/starmap/islands/shape'
import { isle } from '@/features/starmap/planetMap/art/tone'
import type { LandformKind } from '@/features/starmap/planetMap/landforms'

const DEPTH = 46

const coloursOf = (kind: string): IslandColours => ({
  rim: isle(`${kind}-rim`),
  top: isle(`${kind}-top`),
  wall: isle(`${kind}-wall`),
  wallLayer: isle(`${kind}-layer`),
  wallShade: isle(`${kind}-shade`),
  shadow: isle('cast'),
})

/** Drawn once: the same points for every island of a kind. */
const once = <T,>(make: () => T) => {
  let made: T | undefined
  return () => (made ??= make())
}

const n = (value: number) => Math.round(value * 10) / 10

function Stroke({ d, colour, width }: { d: string; colour: string; width: number }) {
  return <path d={d} fill="none" stroke={isle(colour)} strokeWidth={width} strokeLinecap="round" />
}

function At({ x, y, scale, children }: { x: number; y: number; scale: number; children: ReactNode }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>{children}</g>
}

const iceTop = once(() => outline(146, 77, [[2, 0.03, 1], [3, 0.035, 0.4], [5, 0.025, 2]]))

/** Snowy mountains, a few firs before them. */
function Ice() {
  return (
    <>
      <Island top={iceTop()} depth={DEPTH} colours={coloursOf('ice')}>
        <path d="M30 90L160 -10L160 90Z" fill={isle('ice-dusk')} />
      </Island>
      <At x={52} y={-18} scale={0.72}><SnowPeak /></At>
      <At x={-88} y={-4} scale={0.66}><SnowPeak /></At>
      <At x={-20} y={4} scale={0.98}><SnowPeak /></At>
      <At x={-104} y={30} scale={0.62}><Pine /></At>
      <At x={-76} y={42} scale={0.72}><Pine /></At>
      <At x={24} y={44} scale={0.6}><Pine /></At>
    </>
  )
}

const seaShapes = once(() => {
  const hole = outline(108, 50, [[2, 0.07, 0.6], [3, 0.11, 2.4], [4, 0.05, 1]])
  const islet = outline(22, 9, [[2, 0.12, 0]])
  return {
    top: outline(148, 78, [[2, 0.025, 2], [3, 0.03, 1.2], [4, 0.03, 0]]),
    beach: polygon(moved(hole, 1.09, 0, 2)),
    hole: polygon(hole),
    shallow: polygon(moved(hole, 1, 0, 11)),
    water: polygon(moved(hole, 0.9, 2, 12)),
    deep: polygon(moved(hole, 0.66, 8, 13)),
    islet: [polygon(moved(islet, 1.12, 42, 4)), polygon(moved(islet, 1, 42, 2)), polygon(moved(islet, 1, 42, -3))],
  }
})

function Sea() {
  const id = useId()
  const shape = seaShapes()
  return (
    <>
      <Island top={shape.top} depth={DEPTH} colours={coloursOf('sea')}>
      <clipPath id={id}><path d={shape.hole} /></clipPath>
      <path d={shape.beach} fill={isle('sea-beach')} />
      <path d={shape.hole} fill={isle('sea-shore')} />
      <g clipPath={`url(#${id})`}>
        <path d={shape.shallow} fill={isle('sea-shallow')} />
        <path d={shape.water} fill={isle('sea-water')} />
        <path d={shape.deep} fill={isle('sea-deep')} />
        <g data-idle="ripple">
          <Stroke d="M-62 4q9 -5 18 0t18 0" colour="sea-wave" width={3} />
          <Stroke d="M22 34q8 -4 16 0t16 0" colour="sea-wave" width={3} />
          <Stroke d="M-20 26q6 -3 12 0" colour="sea-wave" width={3} />
        </g>
      </g>
      <path d={shape.islet[0]} fill={isle('sea-shallow')} />
      <path d={shape.islet[1]} fill={isle('sea-shore')} />
      <path d={shape.islet[2]} fill={isle('sea-beach')} />
      </Island>
      <At x={-34} y={16} scale={0.94}><Boat /></At>
    </>
  )
}

const volcanoTop = once(() => outline(148, 78, [[2, 0.03, 2.2], [3, 0.04, 0.8], [4, 0.025, 1.6]]))

function VolcanoIsland() {
  return (
    <>
      <Island top={volcanoTop()} depth={DEPTH} colours={coloursOf('volcano')} />
      <At x={-26} y={14} scale={1.02}><Volcano /></At>
    </>
  )
}

function Dune({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <>
      <path
        d={`M${x - w} ${y}C${x - w * 0.55} ${y - h * 0.15} ${x - w * 0.35} ${y - h} ${x} ${y - h}C${x + w * 0.3} ${y - h} ${x + w * 0.55} ${y - h * 0.2} ${x + w} ${y}C${x + w * 0.4} ${y + h * 0.28} ${x - w * 0.5} ${y + h * 0.28} ${x - w} ${y}Z`}
        fill={isle('dunes-lit')}
      />
      <path
        d={`M${x} ${y - h}C${x + w * 0.3} ${y - h} ${x + w * 0.55} ${y - h * 0.2} ${x + w} ${y}C${x + w * 0.6} ${y + h * 0.17} ${x + w * 0.25} ${y + h * 0.22} ${x - w * 0.05} ${y + h * 0.21}C${x + w * 0.22} ${y - h * 0.1} ${x - w * 0.24} ${y - h * 0.45} ${x} ${y - h}Z`}
        fill={isle('dunes-dim')}
      />
    </>
  )
}

const dunesTop = once(() => outline(150, 79, [[2, 0.03, 0.5], [3, 0.03, 2.8], [4, 0.03, 1]]))

function Dunes() {
  return (
    <>
      <Island top={dunesTop()} depth={DEPTH} colours={coloursOf('dunes')}>
        <Stroke d="M-120 32q30 -12 60 0t60 0" colour="dunes-lit" width={4} />
        <Stroke d="M-70 54q26 -10 52 0t52 0" colour="dunes-lit" width={4} />
      </Island>
      <Dune x={-48} y={-28} w={78} h={58} />
      <Dune x={38} y={-22} w={60} h={38} />
      <Dune x={-70} y={14} w={56} h={34} />
      <At x={8} y={44} scale={0.78}><Cactus /></At>
    </>
  )
}

const cloudTop = once(() => outline(144, 75, [[2, 0.025, 2.4], [3, 0.035, 0], [5, 0.03, 1]]))
function CloudIsland() {
  return (
    <>
      <Island top={cloudTop()} depth={DEPTH} colours={coloursOf('cloud')} />
      <At x={-8} y={30} scale={0.88}><RainCloud lit={isle('cloud-lit')} dim={isle('cloud-dim')} idle="drift" /></At>
    </>
  )
}

const CRATERS = [[-22, -20, 17], [20, 12, 12], [-26, 26, 9], [16, -34, 7], [-4, 48, 6]] as const

function Moon() {
  const id = useId()
  return (
    <>
      <clipPath id={id}><circle r="66" /></clipPath>
      <circle r="66" fill={isle('moon')} />
      <g clipPath={`url(#${id})`}>
        {CRATERS.map(([x, y, r]) => (
          <g key={`${x} ${y}`}>
            <circle cx={x} cy={y} r={r} fill={isle('moon-crater')} />
            <path d={`M${x - r} ${y}a${r} ${r} 0 0 0 ${2 * r} 0a${r} ${n(r * 0.62)} 0 0 1 ${-2 * r} 0Z`} fill={isle('moon-rim')} />
          </g>
        ))}
        <path d="M-66 0a66 66 0 1 0 132 0a66 66 0 1 0 -132 0ZM-90 -20a70 70 0 1 0 140 0a70 70 0 1 0 -140 0Z" fillRule="evenodd" fill={isle('night')} opacity=".38" />
      </g>
    </>
  )
}

const DRAWINGS: Record<LandformKind, () => ReactNode> = { ice: Ice, sea: Sea, volcano: VolcanoIsland, dunes: Dunes, cloud: CloudIsland, moon: Moon }

export const Landform = memo(function Landform({ kind }: { kind: LandformKind }) {
  const Drawing = DRAWINGS[kind]
  return <Drawing />
})
