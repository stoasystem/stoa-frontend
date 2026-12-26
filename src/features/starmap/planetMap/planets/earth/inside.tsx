/* What runs along the back of Earth's islands from inside (stoa-frontend#859): the same things as on the map. */
import type { ReactNode } from 'react'
import { SATURN_INSIDE, type InsideProps } from '@/features/chapter/island/Landforms'
import type { EARTH_KINDS } from '@/features/starmap/planetMap/planets/earth/kinds'
import { At, Fir, Hut, Igloo, Palm, Parasol, Penguin, RoundTree, Waterfall, Windmill } from '@/features/starmap/planetMap/planets/earth/scenery'

type Drawing = () => ReactNode
/** One thing of a group: where from the middle of its spot, in units of the drawings, and how large. */
type Piece = readonly [Drawing, x: number, y: number, scale: number]

/** What stands at each place along the back: a wide island has four, a phone's the first two. `tall`: how many units the place is high. */
const along = (tall: number, groups: readonly (readonly Piece[])[]) =>
  function Along({ geometry: { landforms } }: InsideProps) {
    return landforms
      .map((spot, i) => ({ ...spot, pieces: groups[i] }))
      .sort((a, b) => a.y - b.y)
      .map(({ x, y, w, h, pieces }) => (
        <At key={x} x={x} y={y} scale={Math.min(h / tall, w / 100)}>
          {pieces.map(([Piece, dx, dy, scale]) => <At key={`${dx} ${dy}`} x={dx} y={dy} scale={scale}><Piece /></At>)}
        </At>
      ))
  }

export const EARTH_INSIDE: Record<(typeof EARTH_KINDS)[number] | 'moon', (props: InsideProps) => ReactNode> = {
  forest: along(96, [
    [[RoundTree, -88, -12, 1], [Fir, -46, -20, 1.1], [Fir, 60, -14, 1.1], [Hut, 0, 10, 1.15], [Fir, -72, 16, 1]],
    [[Fir, -34, -4, 1], [RoundTree, 0, 0, 1], [Fir, 34, 4, 0.9]],
    [[Fir, -60, -8, 1.15], [RoundTree, -22, -12, 1.1], [Fir, 20, -6, 1.2], [RoundTree, 58, 0, 1], [Fir, -36, 16, 0.9]],
    [[RoundTree, -22, 0, 1], [Fir, 18, 4, 1.1]],
  ]),
  beach: along(104, [
    [[Palm, -66, 0, 1.1], [Parasol, 0, 10, 1.05]],
    [[Palm, 0, 0, 1.1]],
    [[Palm, -44, -8, 1], [Palm, 10, 8, 1.15]],
    [[Palm, 0, 0, 1.2]],
  ]),
  waterfall: along(100, [
    [[Fir, -104, 4, 0.9], [Waterfall, 0, 0, 1], [RoundTree, 108, 12, 0.7]],
    [[Fir, -20, 0, 1], [RoundTree, 18, 4, 0.9]],
    [[Waterfall, 0, 0, 0.95], [Fir, -100, 10, 0.8]],
    [[Fir, 0, 0, 1.2]],
  ]),
  windmill: along(118, [
    [[RoundTree, -74, -4, 0.8], [Windmill, 0, 0, 1.05], [RoundTree, 76, 8, 0.6]],
    [[RoundTree, 0, 0, 1]],
    [[Windmill, 0, 0, 1], [RoundTree, -70, 6, 0.7]],
    [[RoundTree, 0, 0, 1.1]],
  ]),
  polar: along(90, [
    [[Igloo, -30, 0, 1.15], [Penguin, 74, 14, 0.9]],
    [[Penguin, -26, 0, 1], [Penguin, 26, 6, 0.8]],
    [[Igloo, 0, 0, 1], [Penguin, -86, 10, 0.9]],
    [[Penguin, 0, 0, 1.1]],
  ]),
  moon: SATURN_INSIDE.moon,
}
