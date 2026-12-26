/* What runs along the back of Mars's islands from inside (stoa-frontend#859): the same things as on the map. */
import type { ReactNode } from 'react'
import { At } from '@/features/chapter/island/drawings'
import { SATURN_INSIDE, type InsideProps } from '@/features/chapter/island/Landforms'
import { Canyon, Dish, Domes, Dune, Olympus, Rover } from '@/features/starmap/planetMap/planets/mars/scenery'

/** The land's great thing at its first place, a second one, smaller, on the other side where there is room (not on a phone); `w`, `h`: its room at a scale of 1. */
function pair(Thing: () => ReactNode, w: number, h: number, second = 0.7) {
  return function Pair({ geometry: { landforms } }: InsideProps) {
    const [first, , third] = landforms
    return (third ? [first, third] : [first]).map((spot, i) => (
      <At key={i} x={spot.x} y={spot.y} scale={Math.min(spot.w / w, spot.h / h) * (i ? second : 1)}><Thing /></At>
    ))
  }
}

function RoverLand({ geometry: { landforms } }: InsideProps) {
  const [first] = landforms
  return (
    <>
      {landforms.map((spot, i) => <Dune key={i} {...spot} />)}
      <At x={first.x + first.w * 0.2} y={first.y + first.h * 0.24} scale={first.h / 94}><Rover /></At>
    </>
  )
}

export const MARS_INSIDE: Record<string, (props: InsideProps) => ReactNode> = {
  olympus: pair(Olympus, 126, 80, 0.6),
  canyon: pair(Canyon, 122, 84),
  domes: pair(Domes, 118, 72),
  rover: RoverLand,
  dish: pair(Dish, 92, 94),
  moon: SATURN_INSIDE.moon,
}
