/*
 * What runs along the back of Mars's islands from inside (stoa-frontend#859):
 * the same great thing as on the map, and beside it what belongs with it.
 * Nothing stands there twice.
 */
import type { ReactNode } from 'react'
import { At } from '@/features/chapter/island/drawings'
import { SATURN_INSIDE, type InsideProps } from '@/features/chapter/island/Landforms'
import { Antennas, ControlHut, CraterRim, Garage, Hills, Lookout, MoonLander, Pillars, SolarPanels, WaterTank, WeatherStation } from '@/features/starmap/planetMap/planets/mars/camp'
import { Canyon, Dish, Domes, Dune, Olympus, Rover } from '@/features/starmap/planetMap/planets/mars/scenery'

type Spot = InsideProps['geometry']['landforms'][number]
/** `wide`, to each side, and `high`: its room at a scale of 1. `clear`: so much of its room further from the great one. */
type Thing = { draw: () => ReactNode; wide: number; high: number; clear?: number }

const Standing = ({ at: { x, y, w, h }, thing: { draw: Draw, wide, high } }: { at: Spot; thing: Thing }) => <At x={x} y={y} scale={Math.min(w / wide, h / high)}><Draw /></At>

/** The great one, one beside it, and one on the other side; a phone has two places and shows the first two. */
function row(great: Thing, beside: Thing, across: Thing) {
  return function Row({ geometry: { landforms: [first, second, third] } }: InsideProps) {
    const away = Math.sign(second.x - first.x) * second.w * (beside.clear ?? 0)
    return (
      <>
        <Standing at={{ ...second, x: second.x + away }} thing={beside} />
        <Standing at={first} thing={great} />
        {third ? <Standing at={third} thing={across} /> : null}
      </>
    )
  }
}

/** On its dune, which is one of the land's own. */
const RoverOnDune = () => (
  <>
    <Dune x={-20} y={-24} w={130} h={92} />
    <g transform="translate(12 0)"><Rover /></g>
  </>
)

function Moon({ geometry }: InsideProps) {
  const [first, second, third] = geometry.landforms
  const Craters = SATURN_INSIDE.moon
  return (
    <>
      <Craters geometry={{ ...geometry, landforms: [first] }} clip="" />
      <Standing at={third ?? second} thing={{ draw: MoonLander, wide: 66, high: 104 }} />
    </>
  )
}

export const MARS_INSIDE: Record<string, (props: InsideProps) => ReactNode> = {
  olympus: row({ draw: Olympus, wide: 126, high: 80 }, { draw: Hills, wide: 84, high: 62 }, { draw: WeatherStation, wide: 72, high: 104 }),
  canyon: row({ draw: Canyon, wide: 122, high: 84 }, { draw: Pillars, wide: 66, high: 80, clear: 0.32 }, { draw: Lookout, wide: 56, high: 104 }),
  domes: row({ draw: Domes, wide: 118, high: 72 }, { draw: SolarPanels, wide: 100, high: 80 }, { draw: WaterTank, wide: 56, high: 104 }),
  rover: row({ draw: RoverOnDune, wide: 118, high: 98 }, { draw: CraterRim, wide: 100, high: 62 }, { draw: Garage, wide: 72, high: 90 }),
  dish: row({ draw: Dish, wide: 92, high: 94 }, { draw: ControlHut, wide: 78, high: 88 }, { draw: Antennas, wide: 86, high: 74 }),
  moon: Moon,
}
