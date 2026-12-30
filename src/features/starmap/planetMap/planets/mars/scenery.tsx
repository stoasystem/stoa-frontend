/*
 * The things on Mars's islands (stoa-frontend#859): its giant mountain, a
 * canyon with a rope bridge, a base under glass, a rover, a radio dish. The
 * map and the page inside draw the same ones. Each stands on its foot at
 * (0, 0), some 100 units high; colours are names in `colours.css`.
 */
import type { ReactNode } from 'react'
import { isle } from '@/features/starmap/planetMap/art/tone'

/** So high above the ground that clouds lie round it; its crater is empty. */
export function Olympus() {
  return (
    <>
      <path d="M-134 0L-124 -14C-104 -30 -80 -66 -58 -84Q0 -92 58 -84C80 -66 104 -30 124 -14L134 0Q0 30 -134 0Z" fill={isle('mount')} />
      <path d="M26 -86L58 -84C80 -66 104 -30 124 -14L134 0Q92 11 46 14C66 -16 38 -50 26 -86Z" fill={isle('mount-shade')} />
      <path d="M-134 0L-124 -14Q0 14 52 0L46 14Q-60 16 -134 0Z" fill={isle('mount-foot')} />
      <path d="M-56 -66C-64 -52 -76 -40 -86 -28M-28 -62C-32 -44 -42 -32 -44 -18M4 -62C8 -46 2 -32 8 -18" stroke={isle('mount-shade')} strokeWidth="5" strokeLinecap="round" fill="none" />
      <ellipse cy="-85" rx="60" ry="16" fill={isle('mount-rim')} />
      <ellipse cy="-83" rx="50" ry="11.5" fill={isle('mount-hole')} />
      <path d="M6 -72C30 -72 50 -77 50 -83C50 -88 40 -92 24 -93.5C40 -87 32 -76 6 -72Z" fill={isle('mount')} />
      <Cloud x={-88} y={-34} scale={1} />
      <Cloud x={74} y={-20} scale={0.85} />
    </>
  )
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-30 8a9 9 0 0 1 2 -17a14 14 0 0 1 25 -6a12 12 0 0 1 20 6a9 9 0 0 1 13 17Z" fill={isle('mist')} />
      <path d="M-30 8a9 9 0 0 1 -7 -9Q-4 5 37 -3a9 9 0 0 1 -7 11Z" fill={isle('mist-shade')} />
    </g>
  )
}

/** Two cliffs, the gorge between them and the bridge over it. */
export function Canyon() {
  return (
    <>
      <path d="M-50 -78L-20 -70L14 -74L48 -80V-4Q0 6 -50 -4Z" fill={isle('gorge')} />
      <path d="M-50 -44L-10 -38L48 -46V-34L-10 -26L-50 -32Z" fill={isle('gorge-layer')} />

      <path d="M-122 -66L-94 -58L-66 -62L-64 -18L-58 14Q-98 18 -132 4L-126 -26Z" fill={isle('cliff')} />
      <path d="M-66 -62L-40 -72L-38 -30L-28 2L-58 14L-64 -18Z" fill={isle('cliff-shade')} />
      <path d="M-123 -52L-94 -44L-65.5 -48V-36L-94 -32L-124.5 -40ZM-127 -20L-94 -12L-63 -14L-61 -3L-94 0L-129 -8Z" fill={isle('cliff-layer')} />
      <path d="M-122 -66L-112 -84L-72 -92L-44 -86L-40 -72L-66 -62L-94 -58Z" fill={isle('cliff-top')} />

      <path d="M42 -74L68 -62L92 -64L94 -20L102 12Q60 20 28 6L40 -28Z" fill={isle('cliff')} />
      <path d="M92 -64L120 -76L122 -32L134 0L102 12L94 -20Z" fill={isle('cliff-shade')} />
      <path d="M41.5 -58L68 -46L92.4 -48V-36L68 -34L41 -46ZM38 -22L68 -10L95 -14L98 -3L68 2L33.5 -9Z" fill={isle('cliff-layer')} />
      <path d="M42 -74L46 -88L82 -96L112 -90L120 -76L92 -64L68 -62Z" fill={isle('cliff-top')} />

      <g strokeLinecap="round" fill="none">
        <path d="M-46 -98Q2 -62 50 -100" stroke={isle('rope-far')} strokeWidth="3" />
        <path d="M-48 -72Q2 -34 52 -74" stroke={isle('plank-shade')} strokeWidth="17" strokeLinecap="butt" />
        <path d="M-48 -75Q2 -37 52 -77" stroke={isle('plank')} strokeWidth="14" strokeLinecap="butt" strokeDasharray="8 2.5" />
        <path d="M-30 -79V-55M-8 -70V-46M14 -70V-46M36 -82V-58" stroke={isle('rope')} strokeWidth="2.5" />
        <path d="M-50 -92Q2 -48 54 -94" stroke={isle('rope')} strokeWidth="3.5" />
        <path d="M-50 -100V-66M54 -102V-68" stroke={isle('post')} strokeWidth="7" />
      </g>
    </>
  )
}

/** Of glass, on a white ring, with what grows in it. */
function Dome({ x, y, r, children }: { x: number; y: number; r: number; children: ReactNode }) {
  const low = r * 0.27
  const glass = `M${-r} 0A${r} ${r} 0 0 1 ${r} 0A${r} ${low} 0 0 1 ${-r} 0Z`
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${-r - 6} 0V7A${r + 6} ${low + 4} 0 0 0 ${r + 6} 7V0Z`} fill={isle('hull-dim')} />
      <ellipse rx={r + 6} ry={low + 4} fill={isle('hull')} />
      <path d={glass} fill={isle('dome')} />
      <ellipse rx={r - 3} ry={low - 2} fill={isle('soil')} />
      {children}
      <path d={`M${r * 0.35} ${-r * 0.935}A${r} ${r} 0 0 1 ${r} 0A${r} ${low} 0 0 1 ${r * 0.5} ${low * 0.86}Q${r * 0.95} ${-r * 0.45} ${r * 0.35} ${-r * 0.935}Z`} fill={isle('dome-shade')} opacity=".6" />
      <path d={`M${-r * 0.82} ${-r * 0.3}Q${-r * 0.72} ${-r * 0.68} ${-r * 0.36} ${-r * 0.84}`} stroke={isle('dome-glint')} strokeWidth={r * 0.1} strokeLinecap="round" fill="none" />
      <path d={glass} stroke={isle('dome-glint')} strokeWidth="2.5" fill="none" />
    </g>
  )
}

function Tree({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-3 -16H3V2H-3Z" fill={isle('stalk')} />
      <circle cy="-26" r="15" fill={isle('leaf')} />
      <path d="M6 -40A15 15 0 0 1 -8 -13A17 17 0 0 0 6 -40Z" fill={isle('leaf-shade')} />
    </g>
  )
}

function Sprout({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0C-4 -12 -14 -18 -22 -16C-20 -4 -10 2 0 0Z" fill={isle('leaf')} />
      <path d="M0 0C4 -12 14 -18 22 -16C20 -4 10 2 0 0Z" fill={isle('leaf-shade')} />
      <path d="M0 0C-8 -10 -6 -22 0 -28C6 -22 8 -10 0 0Z" fill={isle('leaf')} />
    </g>
  )
}

/** Where people live: two glasshouses, a passage between them, a door. */
export function Domes() {
  return (
    <>
      <path d="M-60 -10H-20V8H-60Z" fill={isle('hull-dim')} />
      <path d="M-60 -16H-20V-4H-60Z" fill={isle('hull')} />
      <Dome x={18} y={-10} r={62}>
        <Tree x={-26} y={4} scale={1.15} />
        <Tree x={20} y={0} scale={1.4} />
        <Sprout x={-2} y={11} scale={0.8} />
      </Dome>
      <Dome x={-76} y={6} r={36}>
        <Sprout x={-13} y={3} scale={0.8} />
        <Sprout x={13} y={5} scale={0.95} />
      </Dome>
      <path d="M2 18V-4A16 16 0 0 1 34 -4V18Z" fill={isle('hull')} />
      <path d="M8 18V-3A10 10 0 0 1 28 -3V18Z" fill={isle('door')} />
      <path d="M18 -13V18" stroke={isle('hull')} strokeWidth="2.5" />
    </>
  )
}

const WHEELS = [-42, 0, 42] as const

/** Six wheels, a solar deck, an arm, and a camera that looks at whoever comes. */
export function Rover() {
  return (
    <>
      <path d="M-62 2Q0 12 74 2Q40 -10 0 -10T-62 2Z" fill={isle('track')} />
      {WHEELS.map((x) => <circle key={x} cx={x + 10} cy="-17" r="13" fill={isle('tyre-far')} />)}
      <path d="M46 -38L66 -50L78 -26" stroke={isle('hull-dim')} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M71 -26H85L82 -16H74Z" fill={isle('fin')} />
      <path d="M-50 -48H48L44 -26H-44Z" fill={isle('hull')} />
      <path d="M-47.3 -34H45.5L44 -26H-44Z" fill={isle('hull-dim')} />
      <path d="M-30 -42H-10V-37H-30Z" fill={isle('fin')} />
      <path d="M-62 -48L-48 -62H28L44 -48Z" fill={isle('panel')} />
      <path d="M-62 -48H44V-44H-62Z" fill={isle('panel-shade')} />
      <path d="M-36 -48L-26 -62M-9 -48L-3 -62M18 -48L18 -62M-55 -55H36" stroke={isle('panel-line')} strokeWidth="2" />
      <path d="M-42 -13L-20 -28L0 -13M-20 -28L42 -13" stroke={isle('strut')} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {WHEELS.map((x) => (
        <g key={x}>
          <circle cx={x} cy="-13" r="15" fill={isle('tyre')} />
          <circle cx={x} cy="-13" r="7.5" fill={isle('hull-dim')} />
          <circle cx={x} cy="-13" r="3" fill={isle('tyre')} />
        </g>
      ))}
      <path d="M27 -84H34V-52H27Z" fill={isle('hull-dim')} />
      <rect x="6" y="-104" width="50" height="26" rx="8" fill={isle('hull')} />
      <path d="M6 -90V-86A8 8 0 0 0 14 -78H48A8 8 0 0 0 56 -86V-90Q52 -84 44 -84H18Q10 -84 6 -90Z" fill={isle('hull-dim')} />
      {[20, 42].map((x) => (
        <g key={x}>
          <circle cx={x} cy="-92" r="8" fill={isle('lens')} />
          <circle cx={x - 2.5} cy="-94.5" r="2.6" fill={isle('dome-glint')} />
        </g>
      ))}
    </>
  )
}

/** On a table mountain, turned to the sky. */
export function Dish() {
  return (
    <>
      <path d="M-76 -40L-40 -31L4 -29L6 -6L12 20Q-54 20 -100 4L-80 -14Z" fill={isle('cliff')} />
      <path d="M4 -29L50 -33L78 -42L82 -16L102 2Q64 18 12 20L6 -6Z" fill={isle('cliff-shade')} />
      <path d="M-77 -30L-40 -21L4.5 -19L5.5 -9L-40 -11L-79 -20ZM-90 -5L-40 5L8 6L10.5 14Q-50 13 -98 2Z" fill={isle('cliff-layer')} />
      <path d="M-76 -40L-58 -53L-10 -59L46 -57L78 -42L50 -33L4 -29L-40 -31Z" fill={isle('cliff-top')} />
      <path d="M-14 -44L-7 -76H9L18 -44Q2 -38 -14 -44Z" fill={isle('hull-dim')} />
      <path d="M-14 -44L-7 -76H1L3 -40.5Q-6 -41 -14 -44Z" fill={isle('strut')} />
      <g transform="translate(-2 -88) rotate(-32)">
        <path d="M-50 0C-46 26 -20 34 0 34S46 26 50 0Z" fill={isle('hull-dim')} />
        <path d="M8 34C28 33 46 24 50 0H26C26 14 20 28 8 34Z" fill={isle('strut')} />
        <ellipse rx="50" ry="19" fill={isle('hull')} />
        <ellipse cy="1.5" rx="43" ry="14.5" fill={isle('bowl')} />
        <path d="M-43 1.5A43 14.5 0 0 0 43 1.5A43 9 0 0 1 -43 1.5Z" fill={isle('bowl-light')} />
        <path d="M-34 -6L0 -38L34 -6M0 -38V14" stroke={isle('hull')} strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <circle cy="-39" r="7" fill={isle('fin')} />
      </g>
    </>
  )
}

/** A dune, its far side in the shade: `w` to each side of (0, 0), `h` high. */
export function Dune({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${w / 100} ${h / 100})`}>
      <path d="M-100 0C-55 -15 -35 -100 0 -100C30 -100 55 -20 100 0C40 28 -50 28 -100 0Z" fill={isle('sand')} />
      <path d="M0 -100C30 -100 55 -20 100 0C60 17 25 22 -5 21C22 -10 -24 -45 0 -100Z" fill={isle('sand-shade')} />
    </g>
  )
}
