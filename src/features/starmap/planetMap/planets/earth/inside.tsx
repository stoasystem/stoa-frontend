/*
 * What runs along the back of Earth's islands from inside (stoa-frontend#859):
 * at the first place what the island is known by on the map, at the others
 * something else that belongs with it. Nothing stands there twice.
 */
import type { ReactNode } from 'react'
import { SATURN_INSIDE, type InsideProps } from '@/features/chapter/island/Landforms'
import type { EARTH_KINDS } from '@/features/starmap/planetMap/planets/earth/kinds'
import { Barn, BeachHut, Bear, Icebergs, Lander, RopeBridge, Surfboards, Treehouse } from '@/features/starmap/planetMap/planets/earth/back'
import { At, Fir, Hut, Igloo, Palm, Parasol, Penguin, RoundTree, Waterfall, Windmill } from '@/features/starmap/planetMap/planets/earth/scenery'

type Drawing = () => ReactNode
/** One thing of a group: where from the middle of its spot (at all but the first, away from the first), in units of the drawings, and how large. */
type Piece = readonly [Drawing, x: number, y: number, scale: number]

/** What stands at each place along the back: a wide island has four, the last of them close behind the third and left open, a phone's two, the second narrow. `tall`: how many units the place is high. */
const along = (tall: number, groups: readonly (readonly Piece[])[], phone = groups[1]) =>
  function Along({ geometry: { landforms } }: InsideProps) {
    return landforms
      .map((spot, i) => ({ ...spot, pieces: landforms.length < 3 && i === 1 ? phone : (groups[i] ?? []), away: Math.sign(spot.x - landforms[0].x) || 1 }))
      .sort((a, b) => a.y - b.y)
      .map(({ x, y, w, h, pieces, away }) => (
        <At key={x} x={x} y={y} scale={Math.min(h / tall, w / 100)}>
          {pieces.map(([Piece, dx, dy, scale]) => <At key={`${dx} ${dy}`} x={dx * away} y={dy} scale={scale}><Piece /></At>)}
        </At>
      ))
  }

const Craters = SATURN_INSIDE.moon
/** Its craters, and at the third place who came to see them. */
function Moon({ geometry, clip }: InsideProps) {
  const [first, second, third] = geometry.landforms
  const { x, y, w, h } = third ?? second
  return (
    <>
      <Craters geometry={{ ...geometry, landforms: third ? [first, second] : [first] }} clip={clip} />
      <At x={x} y={y} scale={Math.min(w / (third ? 66 : 44), h / 116)}><Lander /></At>
    </>
  )
}

export const EARTH_INSIDE: Record<(typeof EARTH_KINDS)[number] | 'moon', (props: InsideProps) => ReactNode> = {
  forest: along(96, [
    [[RoundTree, -88, -12, 1], [Fir, -46, -20, 1.1], [Fir, 60, -14, 1.1], [Hut, 0, 10, 1.15], [Fir, -72, 16, 1]],
    [[Fir, -18, -4, 1.1], [Fir, 20, 4, 0.9]],
    [[Treehouse, 0, 0, 0.95]],
  ], [[Treehouse, 10, 0, 1.1]]),
  beach: along(104, [
    [[Palm, -66, 0, 1.1], [Parasol, 0, 10, 1.05]],
    [[Surfboards, 0, 0, 1.1]],
    [[BeachHut, 0, 0, 1.1]],
  ]),
  waterfall: along(100, [
    [[Fir, -104, 4, 0.9], [Waterfall, 0, 0, 1], [RoundTree, 108, 12, 0.7]],
    [],
    [[RopeBridge, 0, 0, 1.15]],
  ], [[RopeBridge, 34, -2, 0.95]]),
  windmill: along(118, [
    [[RoundTree, -74, -4, 0.8], [Windmill, 0, 0, 1.05], [RoundTree, 76, 8, 0.6]],
    [],
    [[Barn, 0, 0, 1.15]],
  ], [[Barn, 14, 0, 1.45]]),
  polar: along(90, [
    [[Igloo, -30, 0, 1.15], [Penguin, 74, 14, 0.9]],
    [[Icebergs, 34, -6, 0.95]],
    [[Bear, -16, 0, 0.92]],
  ]),
  moon: Moon,
}
