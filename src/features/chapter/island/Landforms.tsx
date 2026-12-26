/*
 * What runs along the back of an island and tells which of the six it is
 * (stoa-frontend#859): the same landform it has on the map, at the places
 * where the dunes stand in the approved picture.
 */
import { useId, type ReactNode } from 'react'
import { ink, Shard } from '@/features/chapter/island/drawings'
import type { IslandGeometry } from '@/features/chapter/island/geometry'
import type { Land } from '@/features/chapter/island/lands'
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

/** Splinters of ice between the rifts. */
function Splinters({ x, y, w, h }: Spot) {
  return (
    <>
      <Shard x={x - w * 0.24} y={y + h * 0.1} height={h * 0.62} width={h * 0.17} />
      <Shard x={x + w * 0.08} y={y + h * 0.16} height={h * 0.98} width={h * 0.24} />
      <Shard x={x + w * 0.38} y={y + h * 0.2} height={h * 0.46} width={h * 0.15} />
    </>
  )
}

/** A crack from the back edge that runs out towards the way. */
function Rift({ x, top, length, width }: { x: number; top: number; length: number; width: number }) {
  const line = [[0, -0.1], [0.9, 0.18], [-0.5, 0.42], [0.8, 0.66], [0.1, 0.86], [0.5, 1]].map(([across, down]): Vertex => [x + across * width * 1.5, top + down * length])
  const wide = (i: number) => width * (1 - i / (line.length - 1))
  const strip = (left: number, right: number) => polygon([...line.map(([a, b], i): Vertex => [a - wide(i) * left, b]), ...line.map(([a, b], i): Vertex => [a + wide(i) * right, b]).reverse()])
  return (
    <>
      <path d={strip(1, 1)} fill={ink('form')} />
      <path d={strip(0.45, 1)} fill={ink('form-shade')} />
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
    </>
  )
}

/** A six-sided storm, seen from the side: an outline with its corners rounded off. */
function hexagon(r: number, squash: number): Vertex[] {
  const corners = [0, 1, 2, 3, 4, 5].map((i): Vertex => [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r * squash])
  return corners.flatMap((p, i) => {
    const towards = (q: Vertex): Vertex => [p[0] + (q[0] - p[0]) * 0.16, p[1] + (q[1] - p[1]) * 0.16]
    const [from, to] = [towards(corners[(i + 5) % 6]), towards(corners[(i + 1) % 6])]
    return Array.from({ length: 7 }, (_, j): Vertex => {
      const t = j / 6
      const at = (axis: 0 | 1) => (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * p[axis] + t * t * to[axis]
      return [at(0), at(1)]
    })
  })
}

function arm(start: number, wide: number): string {
  const steps = Array.from({ length: 27 }, (_, i) => i / 26)
  const at = (t: number, off: number): Vertex => [Math.cos(start - t * 3.3 + off) * (18 + 140 * t ** 1.15), Math.sin(start - t * 3.3 + off) * (18 + 140 * t ** 1.15)]
  return polygon([...steps.map((t) => at(t, 0)), ...steps.map((t) => at(t, wide * (0.35 + 0.65 * t))).reverse()])
}
const TURNS = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3)
const STORM = { rim: polygon(hexagon(134, 0.62)), pit: polygon(hexagon(126, 0.62)), floor: polygon(moved(hexagon(126, 0.62), 1, 0, 9)), eye: polygon(moved(hexagon(40, 0.62), 1, 0, 4)), deep: polygon(moved(hexagon(26, 0.62), 1, 0, 5)) }
const ARMS = { light: TURNS.map((turn) => arm(turn, 0.5)), dark: TURNS.map((turn) => arm(turn + 0.5, 0.16)) }

function Storm({ spot: { x, y, w, h }, share, id }: { spot: Spot; share: number; id: string }) {
  const scale = Math.min(w / 134, h / 88) * share
  return (
    <g transform={`translate(${x} ${y - 48 * scale}) scale(${scale})`}>
      <clipPath id={id}><path d={STORM.pit} /></clipPath>
      <path d={STORM.rim} fill={ink('rim')} />
      <path d={STORM.pit} fill={ink('pool-wall')} />
      <g clipPath={`url(#${id})`}>
        <path d={STORM.floor} fill={ink('form')} />
        <g transform="scale(1 .62)">
          {ARMS.light.map((d) => <path key={d} d={d} fill={ink('form-light')} />)}
          {ARMS.dark.map((d) => <path key={d} d={d} fill={ink('form-shade')} />)}
        </g>
        <path d={STORM.eye} fill={ink('water')} />
        <path d={STORM.deep} fill={ink('water-deep')} />
      </g>
    </g>
  )
}

const PUFFS = [[-78, -14, 34], [-38, -40, 42], [14, -46, 46], [62, -24, 36], [94, 0, 24], [-104, 4, 22], [30, -6, 34], [-30, 0, 36]] as const

function Cloud({ spot: { x, y, w, h }, id }: { spot: Spot; id: string }) {
  const scale = Math.min(w / 124, h / 96)
  const body = (
    <>
      {PUFFS.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy} r={r} />)}
      <rect x="-126" y="-8" width="244" height="36" rx="18" />
    </>
  )
  return (
    <g transform={`translate(${x} ${y - 14 * scale}) scale(${scale})`}>
      <clipPath id={id}>{body}</clipPath>
      <g fill={ink('form-shade')}>{body}</g>
      <g clipPath={`url(#${id})`}>
        <g fill={ink('form')} transform="translate(-9 -11)">{body}</g>
        <path d="M-56 -10a19 19 0 1 1 19 19a11 11 0 1 1 9 -17M20 -26a17 17 0 1 1 15 17" stroke={ink('form-shade')} strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
    </g>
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

/** `clip`: the id of the land's own outline, for what comes in over its edge. */
export function Landforms({ land, geometry, clip }: { land: Land; geometry: IslandGeometry; clip: string }) {
  const id = useId()
  const spots = geometry.landforms
  const { back } = geometry
  const [first, second, third, fourth] = spots
  const on = (children: ReactNode) => <g clipPath={`url(#${clip})`}>{children}</g>
  const each = (draw: (spot: Spot, i: number) => ReactNode) => spots.map((spot, i) => <g key={i}>{draw(spot, i)}</g>)
  switch (land) {
    case 'dunes':
      return each((spot) => <Dune {...spot} />)
    case 'ice': {
      const length = back.y1 - back.y0
      const between = [first.x - first.w * 0.86, (first.x + second.x) / 2 + first.w * 0.12, ...(third && fourth ? [(second.x + third.x) / 2, (third.x + fourth.x) / 2 + third.w * 0.18] : [second.x + second.w * 0.95])]
      return (
        <>
          {on(between.map((x, i) => <Rift key={x} x={x} top={back.y0} length={length * (i % 2 ? 0.7 : 0.95)} width={geometry.phone ? 7 : first.h * 0.13} />))}
          {each((spot) => <Splinters {...spot} />)}
        </>
      )
    }
    case 'sea':
      return on([first, third].filter(Boolean).map((spot, i) => <Bay key={i} spot={spot} top={back.y0} id={`${id}bay${i}`} />))
    case 'storm':
      return [first, third ?? second].map((spot, i) => <Storm key={i} spot={spot} share={geometry.phone ? 0.78 : 0.88} id={`${id}storm${i}`} />)
    case 'cloud':
      return each((spot, i) => <Cloud spot={spot} id={`${id}cloud${i}`} />)
    case 'moon':
      return each((spot) => <Crater {...spot} />)
  }
}
