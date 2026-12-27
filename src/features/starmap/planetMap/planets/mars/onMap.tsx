/* Mars's islands on its map (stoa-frontend#859), one drawing for each of `kinds.ts` and the moon: Phobos, which is no ball. */
import { useId, type ReactNode } from 'react'
import { Island, type IslandColours } from '@/features/starmap/islands/Island'
import { moved, outline, polygon, type Wave } from '@/features/starmap/islands/shape'
import { isle } from '@/features/starmap/planetMap/art/tone'
import { Canyon, Dish, Domes, Dune, Olympus, Rover } from '@/features/starmap/planetMap/planets/mars/scenery'

const DEPTH = 46

const coloursOf = (kind: string): IslandColours => ({
  rim: isle(`${kind}-rim`),
  top: isle(`${kind}-top`),
  wall: isle(`${kind}-wall`),
  wallLayer: isle(`${kind}-layer`),
  wallShade: isle(`${kind}-shade`),
  shadow: isle('cast'),
})

/** An island of a kind, its outline worked out once; `ground`: what lies on its top. */
function land(kind: string, waves: readonly Wave[], things: ReactNode, ground?: ReactNode) {
  const top = outline(148, 78, waves)
  const colours = coloursOf(kind)
  return () => (
    <>
      <Island top={top} depth={DEPTH} colours={colours}>{ground}</Island>
      {things}
    </>
  )
}

const at = (x: number, y: number, scale: number, thing: ReactNode) => <g transform={`translate(${x} ${y}) scale(${scale})`}>{thing}</g>

const CRATERS = [[-24, -12, 21], [20, -26, 9], [26, 14, 12], [-6, 30, 8], [46, -8, 6]] as const
const potato = outline(66, 53, [[2, 0.05, 0.4], [3, 0.07, 2.2], [5, 0.025, 1]])

function Moon() {
  const id = useId()
  return (
    <g transform="rotate(-14)">
      <clipPath id={id}><path d={polygon(potato)} /></clipPath>
      <path d={polygon(potato)} fill={isle('moon-dim')} />
      <g clipPath={`url(#${id})`}>
        <path d={polygon(moved(potato, 1, -13, -11))} fill={isle('moon')} />
        {CRATERS.map(([x, y, r]) => (
          <g key={x}>
            <ellipse cx={x} cy={y} rx={r} ry={r * 0.86} fill={isle('moon-crater')} />
            <path d={`M${x - r} ${y}a${r} ${r * 0.86} 0 0 0 ${2 * r} 0a${r} ${r * 0.5} 0 0 1 ${-2 * r} 0Z`} fill={isle('moon-rim')} />
          </g>
        ))}
      </g>
    </g>
  )
}

export const MARS_ON_MAP: Record<string, () => ReactNode> = {
  olympus: land('olympus', [[2, 0.03, 2.2], [3, 0.04, 0.8], [4, 0.025, 1.6]], at(-6, 20, 1, <Olympus />)),
  canyon: land('canyon', [[2, 0.025, 2], [3, 0.03, 1.2], [4, 0.03, 0]], at(-6, 26, 0.98, <Canyon />)),
  domes: land('domes', [[2, 0.025, 2.4], [3, 0.035, 0], [5, 0.03, 1]], at(-16, 18, 1, <Domes />)),
  rover: land(
    'rover',
    [[2, 0.03, 0.5], [3, 0.03, 2.8], [4, 0.03, 1]],
    <>
      <Dune x={-70} y={-22} w={70} h={48} />
      <Dune x={54} y={-22} w={78} h={56} />
      {at(-34, 42, 1.08, <Rover />)}
    </>,
    <path d="M-116 26q26 -10 52 0t52 0M-20 62q24 -10 48 0t48 0" fill="none" stroke={isle('sand')} strokeWidth={4} strokeLinecap="round" />,
  ),
  dish: land('dish', [[2, 0.03, 1], [3, 0.035, 0.4], [5, 0.025, 2]], at(-18, 34, 1, <Dish />)),
  moon: Moon,
}
