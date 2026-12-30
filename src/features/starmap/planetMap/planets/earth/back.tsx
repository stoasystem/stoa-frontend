/*
 * What stands along the back of Earth's islands beside the one big thing of
 * each land (stoa-frontend#859): only from inside. Each on its foot at (0, 0),
 * some 100 units high, like `scenery.tsx`; colours are names in `colours.css`.
 */
import { ink } from '@/features/chapter/island/drawings'

const Shade = ({ x = 10, rx }: { x?: number; rx: number }) => <ellipse cx={x} cy="3" rx={rx} ry={rx * 0.17} fill={ink('foot')} />

/** A hut up in a big tree, a ladder to its door. */
export const Treehouse = () => (
  <>
    <Shade x={14} rx={58} />
    <g fill={ink('leaf-shade')}>
      <circle cx="-42" cy="-78" r="30" />
      <circle cx="2" cy="-100" r="36" />
      <circle cx="46" cy="-76" r="31" />
    </g>
    <g fill={ink('leaf')}>
      <circle cx="-46" cy="-84" r="23" />
      <circle cx="-6" cy="-108" r="27" />
      <circle cx="38" cy="-86" r="20" />
    </g>
    <path d="M-16 4Q-8 -20 -10 -50H14Q12 -20 22 4Q2 11 -16 4Z" fill={ink('bark')} />
    <path d="M-44 -44H48V-36H-44Z" fill={ink('log-shade')} />
    <path d="M-30 -44V-74H22V-44Z" fill={ink('log')} />
    <path d="M22 -44V-74H36V-44Z" fill={ink('log-shade')} />
    <path d="M-40 -70L-22 -96H28L44 -70Z" fill={ink('roof')} />
    <path d="M14 -70L28 -96L44 -70Z" fill={ink('roof-shade')} />
    <path d="M-24 -44V-64H-8V-44Z" fill={ink('door')} />
    <path d="M2 -64H16V-52H2Z" fill={ink('pane')} />
    <path d="M-28 5L-24 -40M-12 6L-10 -40M-28 -4H-13M-27 -15H-12M-26 -26H-12" stroke={ink('canvas-shade')} strokeWidth="4" strokeLinecap="round" />
  </>
)

/** Two boards stuck in the sand. */
export const Surfboards = () => (
  <>
    <Shade x={12} rx={36} />
    <g transform="rotate(-7)">
      <path d="M-20 4C-38 -30 -34 -78 -18 -100C-2 -78 2 -30 -14 4Z" fill={ink('towel')} />
      <path d="M-18 -100C-2 -78 2 -30 -14 4H-17Z" fill={ink('stream-shade')} />
      <path d="M-33 -52L-2 -62V-50L-33 -40Z" fill={ink('canvas')} />
    </g>
    <g transform="rotate(8)">
      <path d="M14 6C-2 -24 2 -66 18 -88C34 -66 38 -24 22 6Z" fill={ink('stripe')} />
      <path d="M18 -88C34 -66 38 -24 22 6H18Z" fill={ink('stripe-shade')} />
      <path d="M18 -84V2" stroke={ink('canvas')} strokeWidth="5" />
    </g>
  </>
)

/** A striped hut to change in, a ring to swim with beside its door. */
export const BeachHut = () => (
  <>
    <Shade x={14} rx={56} />
    <path d="M-42 4V-54L-10 -84L22 -54V5Z" fill={ink('canvas')} />
    <path d="M-42 4V-54L-31 -64V4ZM-20 4V-74L-10 -84L-1 -75V4ZM11 5V-64L22 -54V5Z" fill={ink('towel')} />
    <path d="M22 5V-54L52 -56V-3Z" fill={ink('stream-shade')} />
    <path d="M-10 -96L30 -98L62 -58L24 -52Z" fill={ink('stripe')} />
    <path d="M-10 -96L-54 -54L-47 -47L-10 -82L17 -46L25 -53Z" fill={ink('stripe-shade')} />
    <path d="M-23 4V-38Q-10 -48 3 -38V5Z" fill={ink('door')} />
    <circle cx="37" cy="-26" r="9" stroke={ink('canvas')} strokeWidth="6" fill="none" />
  </>
)

/** Two mossy rocks and the bridge of ropes from one to the other. */
export const RopeBridge = () => (
  <>
    <Shade x={8} rx={98} />
    <path d="M-52 -60Q0 -26 52 -60" stroke={ink('pole')} strokeWidth="4" fill="none" />
    <path d="M-52 -42Q0 -8 52 -42" stroke={ink('log-shade')} strokeWidth="9" fill="none" />
    <path d="M-52 -44Q0 -10 52 -44" stroke={ink('log')} strokeWidth="7" strokeDasharray="9 3" fill="none" />
    <path d="M-34 -50V-32M-12 -43V-26M12 -43V-26M34 -50V-32" stroke={ink('pole')} strokeWidth="3" />
    <path d="M-92 4C-90 -18 -88 -36 -78 -46H-52C-46 -30 -44 -12 -42 6Q-66 12 -92 4Z" fill={ink('cliff')} />
    <path d="M-60 -46H-52C-46 -30 -44 -12 -42 6Q-50 8 -60 8Z" fill={ink('cliff-shade')} />
    <path d="M-86 -34C-88 -52 -76 -56 -66 -56C-54 -56 -46 -50 -46 -36Q-54 -30 -59 -38Q-67 -28 -74 -37Q-80 -28 -86 -34Z" fill={ink('turf')} />
    <path d="M42 6C44 -14 48 -36 54 -46H80C88 -34 92 -16 94 4Q68 12 42 6Z" fill={ink('cliff')} />
    <path d="M72 -46H80C88 -34 92 -16 94 4Q84 8 72 8Q80 -20 72 -46Z" fill={ink('cliff-shade')} />
    <path d="M46 -36C46 -52 56 -56 68 -56C80 -56 88 -50 88 -34Q80 -28 74 -38Q67 -28 60 -38Q52 -30 46 -36Z" fill={ink('turf')} />
    <path d="M-52 -44V-66M52 -44V-66" stroke={ink('bark')} strokeWidth="6" strokeLinecap="round" />
  </>
)

/** Red, white boards on its doors, a silo behind it. */
export const Barn = () => (
  <>
    <Shade x={16} rx={70} />
    <path d="M36 0V-84H64V-4Q50 4 36 0Z" fill={ink('chimney')} />
    <path d="M34 -82Q36 -102 50 -102Q64 -102 66 -82Z" fill={ink('cliff-line')} />
    <path d="M8 4V-52L46 -56V-4Z" fill={ink('roof-shade')} />
    <path d="M-56 3V-46L-44 -70L-22 -84L0 -70L12 -46V5Z" fill={ink('stripe')} />
    <path d="M-22 -92L22 -94L42 -78L54 -50L16 -44L4 -74Z" fill={ink('log-shade')} />
    <path d="M-60 -44L-48 -74L-22 -90L4 -74L16 -44" stroke={ink('canvas')} strokeWidth="6" strokeLinejoin="round" fill="none" />
    <path d="M-42 4V-34H-2V5Z" fill={ink('roof-shade')} stroke={ink('canvas')} strokeWidth="4" />
    <path d="M-42 4L-22 -34L-2 5M-22 -34V4" stroke={ink('canvas')} strokeWidth="4" strokeLinejoin="round" fill="none" />
    <path d="M-29 -62H-15V-48H-29Z" fill={ink('door')} />
  </>
)

/** Ice broken off, in the water it swims in. */
export const Icebergs = () => (
  <>
    <ellipse cx="2" cy="2" rx="84" ry="21" fill={ink('rim')} />
    <ellipse cx="2" cy="4" rx="75" ry="16" fill={ink('stream')} />
    <path d="M-58 4L-48 -44L-26 -84L-6 -58L8 -30L16 6Q-20 14 -58 4Z" fill={ink('block')} />
    <path d="M-26 -84L-6 -58L8 -30L16 6Q4 9 -12 9L-20 -34Z" fill={ink('crystal-shade')} />
    <path d="M22 9L28 -26L44 -44L58 -20L66 6Q44 13 22 9Z" fill={ink('block')} />
    <path d="M44 -44L58 -20L66 6Q58 9 48 10L46 -16Z" fill={ink('crystal-shade')} />
    <path d="M-30 14q8 -4 16 0t16 0" stroke={ink('foam')} strokeWidth="3" strokeLinecap="round" fill="none" />
  </>
)

/** A polar bear on its four paws, seen from the side. */
export const Bear = () => (
  <>
    <Shade x={8} rx={64} />
    <path d="M18 -30H38V2H16ZM-30 -30H-10L-12 2H-34Z" fill={ink('block-shade')} />
    <path d="M-62 -30C-64 -58 -40 -72 -14 -70C10 -72 36 -72 48 -50C56 -36 54 -14 56 2H34L30 -20Q8 -14 -16 -20L-22 3H-46L-48 -16Q-60 -16 -62 -30Z" fill={ink('block')} />
    <path d="M48 -50C56 -36 54 -14 56 2H34L30 -20Q8 -14 -16 -20Q30 -24 48 -50Z" fill={ink('block-shade')} opacity=".6" />
    <circle cx="-60" cy="-76" r="8" fill={ink('block-shade')} />
    <circle cx="-34" cy="-78" r="8" fill={ink('block-shade')} />
    <path d="M-28 -62C-28 -76 -38 -80 -48 -80C-62 -80 -70 -70 -70 -60C-82 -58 -84 -44 -74 -41C-54 -36 -28 -38 -28 -62Z" fill={ink('block')} stroke={ink('block-line')} strokeWidth="2.5" />
    <ellipse cx="-78" cy="-54" rx="5.5" ry="4.5" fill={ink('coat')} />
    <circle cx="-61" cy="-62" r="3" fill={ink('coat')} />
    <circle cx="-45" cy="-62" r="3" fill={ink('coat')} />
    <path d="M-74 -46Q-66 -43 -60 -48" stroke={ink('coat')} strokeWidth="2.5" strokeLinecap="round" fill="none" />
  </>
)

/** Come down on its legs. */
export const Lander = () => (
  <>
    <Shade x={12} rx={66} />
    <path d="M-28 -34L-54 0M28 -34L54 0" stroke={ink('hull-shade')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-64 2H-44M44 2H64" stroke={ink('hull')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-14 -26L-20 -8H20L14 -26Z" fill={ink('coat')} />
    <path d="M-42 -26V-50L-32 -58H32L42 -50V-26Z" fill={ink('fin')} />
    <path d="M12 -26V-58H32L42 -50V-26Z" fill={ink('fin-shade')} />
    <path d="M-32 -58L-26 -88L-10 -98H12L28 -88L32 -58Z" fill={ink('hull')} />
    <path d="M10 -58L12 -98L28 -88L32 -58Z" fill={ink('hull-shade')} />
    <path d="M-22 -68L-18 -84L-4 -84V-68Z" fill={ink('window')} />
    <path d="M18 -96V-108" stroke={ink('hull-shade')} strokeWidth="4" />
    <path d="M4 -114Q18 -100 32 -114Z" fill={ink('hull')} />
  </>
)
