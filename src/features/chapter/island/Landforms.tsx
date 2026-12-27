/*
 * What runs along the back of an island and tells which of the six it is
 * (stoa-frontend#859): the same landform it has on the map, at the places
 * where the dunes stand in the approved picture.
 */
import { useId, type ReactNode } from 'react'
import { At, ink } from '@/features/chapter/island/drawings'
import type { IslandGeometry } from '@/features/chapter/island/geometry'
import { Cabin, FairCloud, HotSpring, StiltHut } from '@/features/chapter/island/saturnDetails'
import { Boat, Cactus, Pine, RainCloud, SnowPeak, Volcano } from '@/features/starmap/islands/scenery'
import { moved, outline, polygon, type Vertex } from '@/features/starmap/islands/shape'

type Spot = IslandGeometry['landforms'][number]

function Dune({ x, y, w, h }: Spot) {
  return (
    <>
      <path d={`M${x - w} ${y}C${x - w * 0.55} ${y - h * 0.15} ${x - w * 0.35} ${y - h} ${x} ${y - h}C${x + w * 0.3} ${y - h} ${x + w * 0.55} ${y - h * 0.2} ${x + w} ${y}C${x + w * 0.4} ${y + h * 0.28} ${x - w * 0.5} ${y + h * 0.28} ${x - w} ${y}Z`} fill={ink('form')} />
      <path d={`M${x} ${y - h}C${x + w * 0.3} ${y - h} ${x + w * 0.55} ${y - h * 0.2} ${x + w} ${y}C${x + w * 0.6} ${y + h * 0.17} ${x + w * 0.25} ${y + h * 0.22} ${x - w * 0.05} ${y + h * 0.21}C${x + w * 0.22} ${y - h * 0.1} ${x - w * 0.24} ${y - h * 0.45} ${x} ${y - h}Z`} fill={ink('form-shade')} />
    </>
  )
}

/** A mountain under snow, a fir at its foot. */
function Mountain({ x, y, w, h }: Spot) {
  return (
    <>
      <At x={x} y={y} scale={Math.min(w / 78, h / 88)}><SnowPeak /></At>
      <At x={x - w * 0.62} y={y + h * 0.16} scale={h / 170}><Pine /></At>
    </>
  )
}

/** The sea come in over the back edge, an islet in it. */
function Bay({ spot: { x, y, w, h }, top, id }: { spot: Spot; top: number; id: string }) {
  const bay = moved(outline(w * 1.45, h * 0.8, [[2, 0.07, 0.6], [3, 0.09, 2.4], [4, 0.04, 1]]), 1, x, Math.min(y - h * 0.3, top + h * 0.75))
  const middle = Math.min(y - h * 0.3, top + h * 0.75)
  const about = (scale: number, dy: number) => polygon(bay.map(([a, b]): Vertex => [x + (a - x) * scale, middle + (b - middle) * scale + dy]))
  const islet = outline(h * 0.24, h * 0.1, [[2, 0.12, 0]])
  return (
    <>
      <clipPath id={id}><path d={polygon(bay)} /></clipPath>
      <path d={about(1.07, 2)} fill={ink('rim')} />
      <path d={polygon(bay)} fill={ink('pool-wall')} />
      <g clipPath={`url(#${id})`}>
        <path d={about(1, h * 0.11)} fill={ink('water-light')} />
        <path d={about(0.9, h * 0.12)} fill={ink('water')} />
        <path d={about(0.64, h * 0.14)} fill={ink('water-deep')} />
        <g data-isle-drift="" stroke={ink('water-line')} strokeWidth={Math.max(2.5, h * 0.034)} fill="none" strokeLinecap="round">
          <path d={`M${x - w * 0.8} ${middle + h * 0.1}q${w * 0.07} ${-h * 0.05} ${w * 0.14} 0t${w * 0.14} 0`} />
          <path d={`M${x - w * 0.1} ${middle + h * 0.42}q${w * 0.07} ${-h * 0.05} ${w * 0.14} 0t${w * 0.14} 0`} />
        </g>
      </g>
      <path d={polygon(moved(islet, 1.12, x + w * 0.45, middle + h * 0.1))} fill={ink('water-light')} />
      <path d={polygon(moved(islet, 1, x + w * 0.45, middle + h * 0.07))} fill={ink('pool-wall')} />
      <path d={polygon(moved(islet, 1, x + w * 0.45, middle))} fill={ink('rim')} />
      <At x={x - w * 0.3} y={middle + h * 0.28} scale={h / 120}><Boat /></At>
    </>
  )
}

/** Seen a little from the front, like everything that lies on the ground. */
function Crater({ x, y, w, h }: Spot) {
  const [rx, ry] = [w * 0.68, Math.min(h * 0.42, w * 0.3)]
  const cy = y - h * 0.3
  return (
    <>
      <ellipse cx={x} cy={cy} rx={rx * 1.12} ry={ry * 1.16} fill={ink('form')} />
      <ellipse cx={x} cy={cy + ry * 0.04} rx={rx} ry={ry} fill={ink('form-shade')} />
      <path d={`M${x - rx} ${cy + ry * 0.04}a${rx} ${ry} 0 0 0 ${2 * rx} 0a${rx} ${ry * 0.62} 0 0 1 ${-2 * rx} 0Z`} fill={ink('form-light')} />
    </>
  )
}

/** What a land draws along its back. `clip`: the id of the land's own outline, for what comes in over its edge. */
export type InsideProps = { geometry: IslandGeometry; clip: string }

const each = (draw: (spot: Spot, i: number) => ReactNode) =>
  function Each({ geometry }: InsideProps) {
    return geometry.landforms.map((spot, i) => <g key={i}>{draw(spot, i)}</g>)
  }

function Dunes({ geometry: { landforms } }: InsideProps) {
  const [first, second] = landforms
  return (
    <>
      {landforms.map((spot, i) => <Dune key={i} {...spot} />)}
      <At x={(first.x + second.x) / 2 + first.w * 0.35} y={first.y + first.h * 0.1} scale={first.h / 130}><Cactus /></At>
    </>
  )
}

/** One big thing, and at the other places what belongs with it: nothing stands there twice. On a phone there are two places. */
function Peaks({ geometry: { landforms } }: InsideProps) {
  const [first, second, third] = landforms
  return (
    <>
      <Mountain {...first} />
      {third ? <Mountain {...second} /> : null}
      <Standing at={third ?? second} wide={62} high={86}><Cabin /></Standing>
    </>
  )
}

function Standing({ at: { x, y, w, h }, wide, high, children }: { at: Spot; wide: number; high: number; children: ReactNode }) {
  return <At x={x} y={y} scale={Math.min(w / wide, h / high)}>{children}</At>
}

function Shore({ geometry: { landforms, back }, clip }: InsideProps) {
  const id = useId()
  const [first, second, third] = landforms
  return (
    <>
      <g clipPath={`url(#${clip})`}><Bay spot={first} top={back.y0} id={`${id}bay`} /></g>
      <Standing at={third ?? second} wide={62} high={92}><StiltHut /></Standing>
    </>
  )
}

function Fire({ geometry: { landforms } }: InsideProps) {
  const [first, second, third] = landforms
  return (
    <>
      <Standing at={first} wide={100} high={96}><Volcano /></Standing>
      <Standing at={third ?? second} wide={96} high={100}><HotSpring /></Standing>
    </>
  )
}

function Weather({ geometry: { landforms } }: InsideProps) {
  const [first, ...others] = landforms
  return (
    <>
      <Standing at={first} wide={116} high={150}><RainCloud lit={ink('form')} dim={ink('form-shade')} /></Standing>
      {others.map((spot, i) => <Standing key={i} at={spot} wide={96} high={92}><FairCloud /></Standing>)}
    </>
  )
}

export const SATURN_INSIDE: Record<string, (props: InsideProps) => ReactNode> = {
  dunes: Dunes,
  ice: Peaks,
  sea: Shore,
  volcano: Fire,
  cloud: Weather,
  moon: each((spot) => <Crater {...spot} />),
}
