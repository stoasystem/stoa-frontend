/*
 * What runs along the back of Jupiter's islands from inside
 * (stoa-frontend#859): the one big thing each has on the map, and at the other
 * places what belongs with it. Nothing stands there twice.
 */
import type { ReactNode } from 'react'
import { At, ink } from '@/features/chapter/island/drawings'
import type { IslandGeometry } from '@/features/chapter/island/geometry'
import type { InsideProps } from '@/features/chapter/island/Landforms'
import { outline, polygon } from '@/features/starmap/islands/shape'
import { Airship, BentTree, CaveMouth, IceHills, Kite, LeaningShed, MineCart, MoonBase, MoonHills, ResearchHut, RoundTrees, Seal, SlideCloud, SolarPanels, WeatherMast } from '@/features/starmap/planetMap/planets/jupiter/beside'
import type { JUPITER_KINDS } from '@/features/starmap/planetMap/planets/jupiter/kinds'
import { Balloon, Cloud, Crystals, Geyser, Rainbow, Tornado } from '@/features/starmap/planetMap/planets/jupiter/scenery'

type Spot = IslandGeometry['landforms'][number]

/** At a spot, `high` of its heights tall; `tall`: how tall the drawing is. */
function Stand({ spot: { x, y, h }, tall, high = 1, dx = 0, dy = 0, children }: { spot: Spot; tall: number; high?: number; dx?: number; dy?: number; children: ReactNode }) {
  return <At x={x + dx * h} y={y + dy * h} scale={(h * high) / tall}>{children}</At>
}

/** The big thing first, then what stands beside it; a phone has two spots, a wide screen four, the last two of them for `near` and `far`. */
function back(big: (spot: Spot, phone: boolean) => ReactNode, beside: ReactNode, near: ReactNode, far: ReactNode) {
  return function Back({ geometry: { landforms } }: InsideProps) {
    const [first, second, third, fourth] = landforms
    // Where the rocket has pushed the third one along, there may be no room left for the fourth.
    const roomy = fourth && Math.abs(fourth.x - third.x) > third.w * 0.6
    return (
      <>
        {third ? <Stand spot={second} tall={100} high={1.05}>{near}</Stand> : null}
        {roomy ? <Stand spot={fourth} tall={100} high={1.05}>{far}</Stand> : null}
        <Stand spot={third ?? second} tall={112} high={third ? 1.1 : 1.3}>{beside}</Stand>
        {big(first, !third)}
      </>
    )
  }
}

/** Ganymede's largest crater, in dark old ground, seen a little from the front. */
function Crater({ x, y, w, h }: Spot) {
  const [rx, ry] = [w * 0.6, Math.min(h * 0.4, w * 0.27)]
  return (
    <At x={x} y={y - h * 0.3}>
      <path d={polygon(outline(w * 0.84, h * 0.58, [[2, 0.06, 1], [3, 0.1, 0], [5, 0.04, 2]]))} fill={ink('patch')} />
      <ellipse rx={rx * 1.12} ry={ry * 1.16} fill={ink('form')} />
      <ellipse cy={ry * 0.04} rx={rx} ry={ry} fill={ink('form-shade')} />
      <path d={`M${-rx} ${ry * 0.04}a${rx} ${ry} 0 0 0 ${2 * rx} 0a${rx} ${ry * 0.62} 0 0 1 ${-2 * rx} 0Z`} fill={ink('form-light')} />
    </At>
  )
}

export const JUPITER_INSIDE: Record<(typeof JUPITER_KINDS)[number] | 'moon', (props: InsideProps) => ReactNode> = {
  tornado: back((spot) => <Stand spot={spot} tall={130} high={1.36}><Tornado /></Stand>, <WeatherMast />, <LeaningShed />, <BentTree />),
  geyser: back(
    (spot) => <Stand spot={spot} tall={130} high={1.36}><Geyser /></Stand>,
    <ResearchHut />,
    <IceHills />,
    <Seal />,
  ),
  crystals: back((spot) => <Stand spot={spot} tall={130} high={1.36}><Crystals /></Stand>, <CaveMouth />, <MineCart />, null),
  balloon: back(
    (spot) => (
      <>
        <Stand spot={spot} tall={56} high={0.62} dx={-0.72} dy={-0.12}><Cloud /></Stand>
        <Stand spot={spot} tall={146} high={1.44}><Balloon /></Stand>
        <Stand spot={spot} tall={56} high={0.42} dx={-0.42} dy={0.1}><Cloud /></Stand>
        <Stand spot={spot} tall={56} high={0.36} dx={0.62} dy={0.06}><Cloud /></Stand>
      </>
    ),
    <Airship />,
    <Kite />,
    <Cloud />,
  ),
  rainbow: back((spot, phone) => <Stand spot={spot} tall={104} high={phone ? 1.08 : 1.3} dx={phone ? 0 : 0.35}><Rainbow /></Stand>, <SlideCloud />, null, <RoundTrees />),
  moon: back((spot) => <Crater {...spot} />, <MoonBase />, <MoonHills />, <SolarPanels />),
}
