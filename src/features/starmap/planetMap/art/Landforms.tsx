/*
 * The six landforms of Saturn's map (stoa-frontend#859), as approved: raised
 * islands in flat fills with crisp edges, lit from the upper left. Each stands
 * round (0, 0), some 300 units wide. The colours are names (`planetMap.css`),
 * so an island not begun yet is the same drawing in greys.
 *
 * What moves on its own is marked `data-idle`; what moves it is `src/motion`.
 */
import { memo, useId, type ReactNode } from 'react'
import { Island, type IslandColours } from '@/features/starmap/islands/Island'
import { moved, outline, polygon, type Vertex } from '@/features/starmap/islands/shape'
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

/** A closed curve through points. */
function smooth(points: readonly Vertex[]): string {
  const at = (i: number) => points[(i + points.length) % points.length]
  return `M${n(at(0)[0])} ${n(at(0)[1])}${points
    .map((b, i) => {
      const [a, c, e] = [at(i - 1), at(i + 1), at(i + 2)]
      return `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`
    })
    .join('')}Z`
}

function Stroke({ d, colour, width }: { d: string; colour: string; width: number }) {
  return <path d={d} fill="none" stroke={isle(colour)} strokeWidth={width} strokeLinecap="round" />
}

function Shard({ x, y, h, w, small = false }: { x: number; y: number; h: number; w: number; small?: boolean }) {
  const far = small ? '-far' : ''
  return (
    <>
      <path d={`M${x - w} ${y}L${x - w * 0.55} ${y - h * 0.72}L${x} ${y - h}L${x} ${y + 4}Z`} fill={isle(`ice-lit${far}`)} />
      <path d={`M${x} ${y - h}L${x + w * 0.7} ${y - h * 0.62}L${x + w} ${y}L${x} ${y + 4}Z`} fill={isle(`ice-dim${far}`)} />
      <path d={`M${x - w * 0.55} ${y - h * 0.72}L${x} ${y - h}L${x + w * 0.7} ${y - h * 0.62}L${x + w * 0.05} ${y - h * 0.55}Z`} fill={isle(`ice-tip${far}`)} />
    </>
  )
}

const RIFTS = [[-66, 1], [2, 1], [70, 0.9]] as const
const iceShapes = once(() => {
  const crack = (x: number, k: number, left: number, right: number) => {
    const line = ([[-30, -90], [-6, -52], [-26, -14], [10, 24], [-8, 62], [4, 130]] as const).map(([a, b]) => [x + a * k, b] as const)
    const side = (by: number) => line.map(([a, b], i): Vertex => [a + by * (1 - 0.12 * Math.abs(i - 3)), b])
    return smooth([...side(-left), ...side(right).reverse()])
  }
  return {
    top: outline(146, 77, [[2, 0.03, 1], [3, 0.035, 0.4], [5, 0.025, 2]]),
    cracks: RIFTS.map(([x, k]) => [crack(x, k, 11, 11), crack(x, k, 5, 11)] as const),
  }
})

function Ice() {
  const { top, cracks } = iceShapes()
  return (
    <>
      <Island top={top} depth={DEPTH} colours={coloursOf('ice')} wall={[-62, 4, 72].map((x) => <path key={x} d={`M${x - 13} 0L${x + 9} 0L${x + 6} 200L${x - 9} 200Z`} fill={isle('ice-rift')} />)}>
        <path d="M-160 20L-60 -90L-160 -90Z" fill={isle('ice-bright')} />
        <path d="M30 90L160 -10L160 90Z" fill={isle('ice-dusk')} />
        {cracks.map(([bank, deep]) => (
          <g key={bank}>
            <path d={bank} fill={isle('ice-bank')} />
            <path d={deep} fill={isle('ice-rift')} />
          </g>
        ))}
      </Island>
      <Shard x={-118} y={6} h={44} w={14} />
      <Shard x={-97} y={20} h={25} w={10} small />
      <Shard x={114} y={8} h={30} w={12} />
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
  )
}

const stormShapes = once(() => {
  const hexagon = (r: number): Vertex[] => {
    const corners = Array.from({ length: 6 }, (_, i): Vertex => [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r * 0.62])
    return corners.flatMap((p, i) => {
      const toward = (q: Vertex): Vertex => [p[0] + (q[0] - p[0]) * 0.16, p[1] + (q[1] - p[1]) * 0.16]
      const [start, end] = [toward(corners[(i + 5) % 6]), toward(corners[(i + 1) % 6])]
      return Array.from({ length: 7 }, (_, j): Vertex => {
        const t = j / 6
        const at = (k: 0 | 1) => (1 - t) ** 2 * start[k] + 2 * t * (1 - t) * p[k] + t * t * end[k]
        return [at(0), at(1)]
      })
    })
  }
  const arm = (from: number, wide: number) => {
    const edge = (further: (t: number) => number) =>
      Array.from({ length: 27 }, (_, i): Vertex => {
        const t = i / 26
        const [r, a] = [18 + 140 * t ** 1.15, from - t * 3.3 + further(t)]
        return [Math.cos(a) * r, Math.sin(a) * r]
      })
    return polygon([...edge(() => 0), ...edge((t) => wide * (0.35 + 0.65 * t)).reverse()])
  }
  const turns = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3)
  return {
    top: hexagon(150),
    wall: polygon(hexagon(126)),
    floor: polygon(moved(hexagon(126), 1, 0, 9)),
    light: turns.map((turn) => arm(turn, 0.5)),
    dark: turns.map((turn) => arm(turn + 0.5, 0.16)),
    eye: polygon(moved(hexagon(40), 1, 0, 4)),
    deep: polygon(moved(hexagon(26), 1, 0, 5)),
  }
})

function Storm() {
  const id = useId()
  const shape = stormShapes()
  return (
    <Island top={shape.top} depth={DEPTH} colours={coloursOf('storm')}>
      <clipPath id={id}><path d={shape.wall} /></clipPath>
      <path d={shape.wall} fill={isle('storm-pit')} />
      <g clipPath={`url(#${id})`}>
        <path d={shape.floor} fill={isle('storm-floor')} />
        <g transform="scale(1 .62)">
          <g data-idle="storm">
            {shape.light.map((d) => <path key={d} d={d} fill={isle('storm-light')} />)}
            {shape.dark.map((d) => <path key={d} d={d} fill={isle('storm-dark')} />)}
          </g>
        </g>
        <path d={shape.eye} fill={isle('sea-water')} />
        <path d={shape.deep} fill={isle('sea-deep')} />
      </g>
    </Island>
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
    </>
  )
}

const cloudTop = once(() => outline(144, 75, [[2, 0.025, 2.4], [3, 0.035, 0], [5, 0.03, 1]]))
const PUFFS = (
  <>
    {[[-78, -14, 34], [-38, -40, 42], [14, -46, 46], [62, -24, 36], [94, 0, 24], [-104, 4, 22], [30, -6, 34], [-30, 0, 36]].map(([x, y, r]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r={r} />
    ))}
    <rect x="-126" y="-8" width="244" height="36" rx="18" />
  </>
)

function CloudIsland() {
  const id = useId()
  return (
    <>
      <Island top={cloudTop()} depth={DEPTH} colours={coloursOf('cloud')} />
      <g data-idle="drift">
        <clipPath id={id}>{PUFFS}</clipPath>
        <g fill={isle('cloud-dim')}>{PUFFS}</g>
        <g clipPath={`url(#${id})`}>
          <g fill={isle('cloud-lit')} transform="translate(-9 -11)">{PUFFS}</g>
          <Stroke d="M-56 -10a19 19 0 1 1 19 19a11 11 0 1 1 9 -17" colour="cloud-dim" width={5} />
          <Stroke d="M20 -26a17 17 0 1 1 15 17" colour="cloud-dim" width={5} />
        </g>
      </g>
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

const DRAWINGS: Record<LandformKind, () => ReactNode> = { ice: Ice, sea: Sea, storm: Storm, dunes: Dunes, cloud: CloudIsland, moon: Moon }

export const Landform = memo(function Landform({ kind }: { kind: LandformKind }) {
  const Drawing = DRAWINGS[kind]
  return <Drawing />
})
