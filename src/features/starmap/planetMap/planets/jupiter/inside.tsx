/* What runs along the back of Jupiter's islands from inside (stoa-frontend#859): the same things as on the map. */
import type { ReactNode } from 'react'
import { At, ink } from '@/features/chapter/island/drawings'
import type { IslandGeometry } from '@/features/chapter/island/geometry'
import type { InsideProps } from '@/features/chapter/island/Landforms'
import { outline, polygon } from '@/features/starmap/islands/shape'
import type { JUPITER_KINDS } from '@/features/starmap/planetMap/planets/jupiter/kinds'
import { Balloon, Cloud, Crystals, Geyser, IceBlock, Rainbow, Tornado } from '@/features/starmap/planetMap/planets/jupiter/scenery'

type Spot = IslandGeometry['landforms'][number]

/** At a spot, `high` of its heights tall; `tall`: how tall the drawing is. */
function Stand({ spot: { x, y, h }, tall, high = 1, dx = 0, dy = 0, children }: { spot: Spot; tall: number; high?: number; dx?: number; dy?: number; children: ReactNode }) {
  return <At x={x + dx * h} y={y + dy * h} scale={(h * high) / tall}>{children}</At>
}

/** The large one, the other one further off, and what is left for small things: a phone has two spots, a wide screen four. */
function places({ geometry: { landforms } }: InsideProps) {
  const [first, second, third, fourth] = landforms
  return { first, other: third ?? second, small: third ? [second, fourth] : [] }
}

function Tornadoes(props: InsideProps) {
  const { first, other } = places(props)
  return (
    <>
      <Stand spot={other} tall={130} high={1.05}><Tornado /></Stand>
      <Stand spot={first} tall={130} high={1.36}><Tornado /></Stand>
    </>
  )
}

function Geysers(props: InsideProps) {
  const { first, other, small } = places(props)
  return (
    <>
      {small.map((spot) => <Stand key={spot.x} spot={spot} tall={40} high={0.7}><IceBlock /></Stand>)}
      <Stand spot={other} tall={130} high={1.05}><Geyser /></Stand>
      <Stand spot={first} tall={130} high={1.36}><Geyser /></Stand>
      <Stand spot={first} tall={40} high={0.36} dx={0.78} dy={0.1}><IceBlock /></Stand>
    </>
  )
}

function CrystalClusters(props: InsideProps) {
  const { first, other, small } = places(props)
  return (
    <>
      {small.map((spot) => <Stand key={spot.x} spot={spot} tall={130} high={0.95}><Crystals /></Stand>)}
      <Stand spot={other} tall={130} high={1.1}><Crystals /></Stand>
      <Stand spot={first} tall={130} high={1.36}><Crystals /></Stand>
    </>
  )
}

function Balloons(props: InsideProps) {
  const { first, other, small } = places(props)
  return (
    <>
      {small.map((spot) => <Stand key={spot.x} spot={spot} tall={56} high={0.8}><Cloud /></Stand>)}
      <Stand spot={first} tall={56} high={0.62} dx={-0.72} dy={-0.12}><Cloud /></Stand>
      <Stand spot={other} tall={56} high={0.6} dx={0.5}><Cloud /></Stand>
      <Stand spot={other} tall={146} high={1.2}><Balloon /></Stand>
      <Stand spot={first} tall={146} high={1.44}><Balloon /></Stand>
      <Stand spot={first} tall={56} high={0.42} dx={-0.42} dy={0.1}><Cloud /></Stand>
      <Stand spot={first} tall={56} high={0.36} dx={0.62} dy={0.06}><Cloud /></Stand>
    </>
  )
}

function Bow(props: InsideProps) {
  const { first, other, small } = places(props)
  return (
    <>
      <Stand spot={first} tall={104} high={1.3} dx={0.5}><Rainbow /></Stand>
      {small.length ? <Stand spot={other} tall={56} high={0.7}><Cloud /></Stand> : null}
      {small.slice(1).map((spot) => <Stand key={spot.x} spot={spot} tall={56} high={0.8}><Cloud /></Stand>)}
    </>
  )
}

/** Ganymede: dark old ground first, then the craters in it, seen a little from the front. */
function Craters({ geometry: { landforms } }: InsideProps) {
  return (
    <>
      {landforms.map(({ x, y, w, h }) => <At key={x} x={x} y={y - h * 0.3}><path d={polygon(outline(w * 0.86, h * 0.5, [[2, 0.06, 1], [3, 0.1, 0], [5, 0.04, 2]]))} fill={ink('patch')} /></At>)}
      {landforms.map(({ x, y, w, h }) => {
        const [rx, ry] = [w * 0.5, Math.min(h * 0.32, w * 0.23)]
        return (
          <At key={x} x={x} y={y - h * 0.3}>
            <ellipse rx={rx * 1.12} ry={ry * 1.16} fill={ink('form')} />
            <ellipse cy={ry * 0.04} rx={rx} ry={ry} fill={ink('form-shade')} />
            <path d={`M${-rx} ${ry * 0.04}a${rx} ${ry} 0 0 0 ${2 * rx} 0a${rx} ${ry * 0.62} 0 0 1 ${-2 * rx} 0Z`} fill={ink('form-light')} />
          </At>
        )
      })}
    </>
  )
}

export const JUPITER_INSIDE: Record<(typeof JUPITER_KINDS)[number] | 'moon', (props: InsideProps) => ReactNode> = {
  tornado: Tornadoes,
  geyser: Geysers,
  crystals: CrystalClusters,
  balloon: Balloons,
  rainbow: Bow,
  moon: Craters,
}
