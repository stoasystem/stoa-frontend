/* Earth's islands on its map (stoa-frontend#859), one drawing for each of `kinds.ts` and the moon. Colours are names in `colours.css`. */
import { useId, type CSSProperties, type ReactNode } from 'react'
import { Island } from '@/features/starmap/islands/Island'
import { moved, outline, polygon, type Vertex } from '@/features/starmap/islands/shape'
import { SATURN_ON_MAP } from '@/features/starmap/planetMap/art/Landforms'
import { isle } from '@/features/starmap/planetMap/art/tone'
import type { EARTH_KINDS } from '@/features/starmap/planetMap/planets/earth/kinds'
import { At, Fir, Hut, Igloo, Palm, Parasol, Penguin, RoundTree, Waterfall, Windmill } from '@/features/starmap/planetMap/planets/earth/scenery'

type Kind = (typeof EARTH_KINDS)[number]

/** The raised ground of one kind: `flat` lies on it, `children` stand on it. What it is known by keeps clear of Murmi, who stands to the right (`REACH.murmi`). */
function Ground({ kind, top, flat, children }: { kind: Kind; top: readonly Vertex[]; flat?: ReactNode; children: ReactNode }) {
  const colours = { rim: isle(`${kind}-rim`), top: isle(`${kind}-top`), wall: isle(`${kind}-wall`), wallLayer: isle(`${kind}-layer`), wallShade: isle(`${kind}-shade`), shadow: isle('cast') }
  return (
    <g style={{ '--isle-foot': isle(`${kind}-foot`) } as CSSProperties}>
      <Island top={top} depth={46} colours={colours}>{flat}</Island>
      {children}
    </g>
  )
}

const forestTop = outline(148, 78, [[2, 0.03, 1.4], [3, 0.03, 0.2], [5, 0.02, 1]])

function Forest() {
  return (
    <Ground kind="forest" top={forestTop} flat={<path d="M-10 90C-30 60 -14 44 -22 30H2C6 46 0 62 34 90Z" fill={isle('forest-path')} />}>
      <At x={-52} y={-24} scale={0.86}><Fir /></At>
      <At x={52} y={-26} scale={0.8}><Fir /></At>
      <At x={18} y={-30} scale={0.74}><RoundTree /></At>
      <At x={-92} y={-4} scale={0.86}><RoundTree /></At>
      <At x={88} y={-6} scale={0.84}><RoundTree /></At>
      <At x={-4} y={28} scale={0.96}><Hut /></At>
      <At x={-62} y={26} scale={0.92}><Fir /></At>
      <At x={-98} y={34} scale={0.7}><Fir /></At>
      <At x={110} y={26} scale={0.74}><Fir /></At>
    </Ground>
  )
}

const beachTop = outline(149, 78, [[2, 0.03, 2.3], [3, 0.03, 1.4], [4, 0.025, 0]])
const LAGOON = outline(78, 30, [[2, 0.07, 0.6], [3, 0.09, 2.4]])
const lagoon = { sand: polygon(moved(LAGOON, 1.12, 42, 24)), edge: polygon(moved(LAGOON, 1, 42, 24)), water: polygon(moved(LAGOON, 0.96, 42, 29)), deep: polygon(moved(LAGOON, 0.7, 44, 32)) }

function Beach() {
  const id = useId()
  const flat = (
    <>
      <clipPath id={id}><path d={lagoon.edge} /></clipPath>
      <path d={lagoon.sand} fill={isle('beach-rim')} />
      <path d={lagoon.edge} fill={isle('beach-foot')} />
      <g clipPath={`url(#${id})`}>
        <path d={lagoon.water} fill={isle('lagoon')} />
        <path d={lagoon.deep} fill={isle('lagoon-deep')} />
      </g>
      <g data-idle="ripple" stroke={isle('foam')} strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M2 28q7 -4 14 0t14 0M50 42q7 -4 14 0t14 0" />
      </g>
    </>
  )
  return (
    <Ground kind="beach" top={beachTop} flat={flat}>
      <At x={84} y={8} scale={0.66}><Palm /></At>
      <At x={-8} y={-16} scale={0.66}><Palm /></At>
      <At x={-94} y={16} scale={0.78}><Palm /></At>
      <At x={-68} y={42} scale={0.86}><Parasol /></At>
    </Ground>
  )
}

const waterfallTop = outline(148, 78, [[2, 0.025, 0.4], [3, 0.03, 2.2], [4, 0.025, 1.2]])

function WaterfallIsland() {
  return (
    <Ground kind="waterfall" top={waterfallTop}>
      <At x={-104} y={-2} scale={0.74}><Fir /></At>
      <At x={104} y={0} scale={0.7}><Fir /></At>
      <At x={0} y={12} scale={0.98}><Waterfall /></At>
      <At x={-96} y={36} scale={0.62}><RoundTree /></At>
    </Ground>
  )
}

const windmillTop = outline(148, 78, [[2, 0.03, 2.8], [3, 0.03, 0.9], [4, 0.02, 2]])

function WindmillIsland() {
  const flat = (
    <>
      <path d="M-160 -8C-110 -26 -70 -20 -40 4C-60 34 -110 40 -160 30Z" fill={isle('windmill-field')} />
      <path d="M160 0C100 -6 60 14 40 40C60 60 110 66 160 60Z" fill={isle('windmill-field')} />
      <path d="M-40 90C-34 66 -20 50 -26 30H-6C-4 54 -14 70 6 90Z" fill={isle('windmill-path')} />
    </>
  )
  return (
    <Ground kind="windmill" top={windmillTop} flat={flat}>
      <At x={-90} y={-10} scale={0.6}><RoundTree /></At>
      <At x={92} y={-6} scale={0.66}><RoundTree /></At>
      <At x={-16} y={38} scale={0.95}><Windmill /></At>
      <At x={-100} y={34} scale={0.5}><RoundTree /></At>
    </Ground>
  )
}

const polarTop = outline(147, 77, [[2, 0.03, 0.8], [3, 0.03, 1.8], [5, 0.02, 0.4]])

function Polar() {
  return (
    <Ground kind="polar" top={polarTop} flat={<path d="M-160 40C-90 20 -30 50 40 44C90 40 120 20 160 24V100H-160Z" fill={isle('polar-drift')} />}>
      <At x={-8} y={8} scale={1.08}><Igloo /></At>
      <At x={-98} y={36} scale={0.9}><Penguin /></At>
      <At x={94} y={30} scale={0.66}><Penguin /></At>
    </Ground>
  )
}

export const EARTH_ON_MAP: Record<Kind | 'moon', () => ReactNode> = { forest: Forest, beach: Beach, waterfall: WaterfallIsland, windmill: WindmillIsland, polar: Polar, moon: SATURN_ON_MAP.moon }
