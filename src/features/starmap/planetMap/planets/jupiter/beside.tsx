/*
 * What stands along the back of Jupiter's islands from inside, beside the one
 * big thing each has (stoa-frontend#859): different on every island, and never
 * the big one again. Foot at (0, 0), some 90 to 130 units high.
 */
import { ink } from '@/features/chapter/island/drawings'

export const Shade = ({ x = 4, rx = 30, ry = 6 }: { x?: number; rx?: number; ry?: number }) => <ellipse cx={x} cy="4" rx={rx} ry={ry} fill={ink('shade')} />

/** A weather station: a mast with a windsock blown out flat, and its white box. */
export const WeatherMast = () => (
  <>
    <Shade x={14} rx={58} ry={9} />
    <path d="M0 2V-124" stroke={ink('hull-shade')} strokeWidth="7" strokeLinecap="round" />
    <path d="M0 -122L20 -128V-94L0 -98Z" fill={ink('fin')} />
    <path d="M20 -128L38 -125V-97L20 -94Z" fill={ink('sail')} />
    <path d="M38 -125L56 -121V-101L38 -97Z" fill={ink('fin')} />
    <path d="M56 -121L78 -117L76 -106L56 -101Z" fill={ink('sail')} />
    <path d="M0 -106L20 -102V-94L0 -98ZM38 -105L56 -106V-101L38 -97Z" fill={ink('fin-shade')} />
    <path d="M-22 -66H22" stroke={ink('hull-shade')} strokeWidth="5" />
    <circle cx="-24" cy="-66" r="8" fill={ink('silk')} />
    <circle cx="24" cy="-66" r="8" fill={ink('silk')} />
    <path d="M30 2V-18M58 2V-18" stroke={ink('trunk')} strokeWidth="5" strokeLinecap="round" />
    <path d="M24 -48H64V-14H24Z" fill={ink('sail')} />
    <path d="M52 -48H64V-14H52Z" fill={ink('sail-shade')} />
    <path d="M30 -38H48M30 -30H48M30 -22H48" stroke={ink('sail-shade')} strokeWidth="4" />
    <path d="M20 -48L44 -60L68 -48Z" fill={ink('fin')} />
  </>
)

/** A shed the wind has pushed over to one side, a board of its roof coming off. */
export const LeaningShed = () => (
  <>
    <Shade x={10} rx={62} ry={9} />
    <path d="M-44 2L-30 -52L32 -48L28 4Z" fill={ink('basket')} />
    <path d="M28 4L32 -48L60 -50L56 -4Z" fill={ink('basket-shade')} />
    <path d="M-30 2L-17 -51M-12 3L-2 -50M10 4L16 -49" stroke={ink('basket-shade')} strokeWidth="3" />
    <path d="M-12 3L-6 -30L12 -29L9 4Z" fill={ink('trunk')} />
    <path d="M-42 -50L-6 -86L42 -80L36 -44Z" fill={ink('silk')} />
    <path d="M36 -44L42 -80L70 -52L60 -46L46 -62Z" fill={ink('silk-dusk')} />
    <path d="M-4 -92L32 -108L37 -100L2 -84Z" fill={ink('silk')} />
  </>
)

/** A tree bent over by the wind, its crown blown out behind it. */
export const BentTree = () => (
  <>
    <Shade x={14} rx={44} ry={8} />
    <path d="M-12 4C-8 -34 4 -56 28 -72L36 -64C16 -48 8 -28 8 4Z" fill={ink('trunk')} />
    <path d="M-2 -66C-6 -92 24 -112 48 -102C72 -108 104 -92 108 -72C92 -78 88 -66 72 -62C54 -46 6 -44 -2 -66Z" fill={ink('pine')} />
    <path d="M20 -52C48 -54 62 -74 108 -72C92 -78 88 -66 72 -62C58 -50 36 -46 20 -52Z" fill={ink('pine-shade')} />
  </>
)

/** Hills of ice, the light on their left. */
export const IceHills = () => (
  <>
    <Shade x={8} rx={88} ry={9} />
    <path d="M-84 4L-52 -44L-34 -34L-6 -84L22 -48L36 -56L84 4Q0 14 -84 4Z" fill={ink('ice')} />
    <path d="M-52 -44L-34 -34L-46 5L-24 8ZM-6 -84L22 -48L36 -56L84 4Q48 10 8 9L22 -22Z" fill={ink('ice-shade')} />
    <path d="M-52 -44L-34 -34L-40 -14L-54 -24ZM-6 -84L22 -48L10 -40L0 -52L-14 -40L-22 -56Z" fill={ink('foam')} />
  </>
)

/** A seal on its floe. */
export const Seal = () => (
  <>
    <Shade x={6} rx={76} ry={12} />
    <path d="M-66 -4L-40 -16H46L70 -4L52 10H-50Z" fill={ink('foam')} />
    <path d="M-66 -4L-50 10H52L70 -4L62 12Q0 24 -56 12Z" fill={ink('ice-shade')} />
    <path d="M-42 -44C-44 -66 -14 -70 -8 -50C0 -30 26 -26 44 -14L60 -26L58 -6L36 -4H-22C-40 -6 -36 -28 -42 -44Z" fill={ink('peak-shade')} />
    <path d="M-34 -34C-26 -24 -24 -12 -8 -4H-22C-36 -6 -34 -22 -34 -34Z" fill={ink('ice')} />
    <path d="M-10 -20L8 -4H-14Z" fill={ink('silk-dusk')} />
    <circle cx="-30" cy="-52" r="3.6" fill={ink('silk-dusk')} />
    <circle cx="-43" cy="-46" r="4" fill={ink('silk-dusk')} />
  </>
)

/** Where the people who measure the fountain live: a red half-barrel on short legs, its window lit. */
export const ResearchHut = () => (
  <>
    <Shade x={8} rx={76} ry={10} />
    <path d="M-52 4V-14M-10 6V-14M34 6V-14M62 0V-14" stroke={ink('hull-shade')} strokeWidth="7" strokeLinecap="round" />
    <path d="M44 -66V-112" stroke={ink('hull-shade')} strokeWidth="4" strokeLinecap="round" />
    <path d="M34 -110Q38 -92 56 -96Z" fill={ink('hull')} />
    <path d="M-62 -12V-34C-62 -60 -46 -74 -26 -74H40C58 -74 70 -60 70 -34V-12Z" fill={ink('fin')} />
    <path d="M22 -12V-34C22 -60 32 -74 40 -74C58 -74 70 -60 70 -34V-12Z" fill={ink('fin-shade')} />
    <path d="M-52 -60C-46 -70 -36 -74 -26 -74H40C48 -74 54 -71 59 -67Q30 -60 10 -66Q-22 -56 -52 -60Z" fill={ink('foam')} />
    <circle cx="-38" cy="-38" r="10" fill={ink('bolt')} stroke={ink('hull')} strokeWidth="4" />
    <circle cx="-6" cy="-38" r="10" fill={ink('bolt')} stroke={ink('hull')} strokeWidth="4" />
    <path d="M36 -12V-46H56V-12Z" fill={ink('hull')} />
    <path d="M32 -10H62L68 5H36Z" fill={ink('hull-shade')} />
  </>
)

/** A mine cart on its rails, full of what was dug. */
export const MineCart = () => (
  <>
    <path d="M-86 12L-66 -2M-52 14L-36 -2M-18 15L-4 -2M18 15L30 -2M54 13L64 -2" stroke={ink('trunk')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-94 8H88M-78 0H94" stroke={ink('hull-shade')} strokeWidth="4" strokeLinecap="round" />
    <path d="M-34 -46L-28 -78L-14 -84L-4 -46Z" fill={ink('gem-light')} />
    <path d="M-14 -84L-6 -70L-4 -46H-20Z" fill={ink('gem')} />
    <path d="M-6 -46L4 -72L20 -66L22 -46Z" fill={ink('bow-5')} />
    <path d="M16 -46L26 -86L40 -74L42 -46Z" fill={ink('gem')} />
    <path d="M26 -86L40 -74L42 -46H30Z" fill={ink('gem-shade')} />
    <path d="M-56 -52H56L42 -8H-42Z" fill={ink('basket')} />
    <path d="M22 -52H56L42 -8H16Z" fill={ink('basket-shade')} />
    <path d="M-60 -52H60" stroke={ink('hull-shade')} strokeWidth="8" strokeLinecap="round" />
    <path d="M-38 -28H38" stroke={ink('hull-shade')} strokeWidth="5" />
    <g fill={ink('silk-dusk')} stroke={ink('hull-shade')} strokeWidth="5">
      <circle cx="-26" cy="-4" r="11" />
      <circle cx="26" cy="-4" r="11" />
    </g>
  </>
)

/** The way into the mine, propped with timber, a light inside. */
export const CaveMouth = () => (
  <>
    <Shade x={8} rx={88} ry={11} />
    <path d="M-82 5L-72 -40L-44 -66L-30 -96L14 -108L50 -84L66 -46L86 4Q0 16 -82 5Z" fill={ink('rock')} />
    <path d="M14 -108L50 -84L66 -46L86 4Q62 10 36 11L44 -40L20 -70Z" fill={ink('rock-shade')} />
    <path d="M-60 -36L-42 -50M-22 -86L2 -92" stroke={ink('rock-line')} strokeWidth="5" strokeLinecap="round" />
    <path d="M-34 9V-46Q-2 -72 32 -46V10Z" fill={ink('gem-shade')} />
    <path d="M-22 10V-30Q0 -52 20 -30V10Z" fill={ink('nose')} />
    <path d="M-11 10V-20Q0 -34 10 -20V10Z" fill={ink('bolt')} />
    <path d="M-36 10V-50M34 10V-50" stroke={ink('trunk')} strokeWidth="10" />
    <path d="M-48 -52H46" stroke={ink('trunk')} strokeWidth="12" strokeLinecap="round" />
  </>
)

/** Airship tied by its nose to the top of a mast. */
export const Airship = () => (
  <>
    <Shade x={12} rx={70} ry={8} />
    <path d="M-66 4L-58 -104L-50 4M-64 -24H-52M-62 -52H-54M-60 -78H-56" stroke={ink('basket-shade')} strokeWidth="4.5" strokeLinecap="round" fill="none" />
    <path d="M66 -96L96 -120L92 -84L96 -50L66 -72Z" fill={ink('silk')} />
    <path d="M64 -84L92 -84L96 -50L66 -72Z" fill={ink('silk-dusk')} />
    <path d="M-52 -84C-36 -116 0 -122 24 -120C54 -118 78 -98 84 -84C78 -68 54 -50 24 -48C0 -46 -36 -52 -52 -84Z" fill={ink('bow-2')} />
    <path d="M-52 -84C-34 -98 0 -100 24 -100C52 -100 74 -92 84 -84C74 -76 52 -70 24 -70C0 -70 -34 -72 -52 -84Z" fill={ink('silk-pale')} />
    <path d="M-52 -84C-30 -68 54 -58 84 -84C78 -68 54 -50 24 -48C0 -46 -36 -52 -52 -84Z" fill={ink('bow-1')} />
    <path d="M-6 -48H38L32 -30H2Z" fill={ink('basket')} />
    <path d="M8 -43H14V-37H8ZM20 -43H26V-37H20Z" fill={ink('bolt')} />
  </>
)

/** A kite in the air, its string down to a peg. */
export const Kite = () => (
  <>
    <Shade x={-40} rx={18} ry={5} />
    <path d="M-42 3C-30 -40 -14 -58 12 -74" stroke={ink('basket-shade')} strokeWidth="3" fill="none" />
    <path d="M-48 4L-40 -8L-34 5Z" fill={ink('trunk')} />
    <path d="M24 -122L52 -86L8 -46L-12 -94Z" fill={ink('bow-1')} />
    <path d="M24 -122L52 -86L12 -78Z" fill={ink('bow-5')} />
    <path d="M12 -78L52 -86L8 -46Z" fill={ink('silk-dusk')} />
    <path d="M24 -122L12 -78L-12 -94Z" fill={ink('silk-pale')} />
    <path d="M8 -46C24 -36 0 -26 18 -14C30 -6 20 0 28 0" stroke={ink('basket-shade')} strokeWidth="3" fill="none" />
    <path d="M4 -34L22 -26V-36L4 -24ZM10 -18L28 -8V-19L10 -7Z" fill={ink('bow-2')} />
  </>
)

/** A cloud to climb by a ladder and leave by a slide. */
export const SlideCloud = () => (
  <>
    <Shade x={16} rx={86} ry={10} />
    <path d="M-52 4V-60M-28 4V-60M-52 -8H-28M-52 -24H-28M-52 -40H-28" stroke={ink('basket')} strokeWidth="6" strokeLinecap="round" />
    <path d="M6 -56C38 -50 46 -4 96 -4V6C36 8 26 -36 -8 -44Z" fill={ink('bow-1')} />
    <path d="M6 -62C40 -56 50 -12 96 -10V-3C44 -4 36 -48 0 -54Z" fill={ink('bow-2')} />
    <path d="M-66 -48C-88 -50 -86 -78 -62 -78C-58 -106 -22 -112 -8 -94C14 -108 40 -92 34 -70C52 -66 48 -46 30 -46Z" fill={ink('puff-shade')} />
    <path d="M-68 -56C-84 -60 -80 -80 -62 -80C-58 -106 -24 -112 -10 -96C10 -108 32 -94 28 -74C42 -72 42 -58 30 -56Z" fill={ink('puff')} />
  </>
)

/** Two round trees. */
export const RoundTrees = () => (
  <>
    <Shade x={8} rx={52} ry={8} />
    <path d="M-14 4V-34M30 6V-20" stroke={ink('trunk')} strokeWidth="8" strokeLinecap="round" />
    <circle cx="-14" cy="-58" r="34" fill={ink('pine')} />
    <path d="M-2 -90a34 34 0 0 1 -10 66C10 -40 12 -68 -2 -90Z" fill={ink('pine-shade')} />
    <circle cx="30" cy="-34" r="22" fill={ink('bow-4')} />
    <path d="M38 -54.5a22 22 0 0 1 -6 42.5C44 -24 46 -40 38 -54.5Z" fill={ink('pine')} />
  </>
)

/** Hills the wind never wore down: there is none. */
export const MoonHills = () => (
  <>
    <path d="M-92 5C-74 -8 -66 -46 -40 -48C-20 -50 -14 -28 2 -30C18 -32 24 -72 46 -70C68 -68 76 -14 96 4Q0 16 -92 5Z" fill={ink('form')} />
    <path d="M46 -70C68 -68 76 -14 96 4Q54 12 10 11C44 0 56 -36 46 -70ZM-40 -48C-20 -50 -14 -28 2 -30C-2 -14 -14 2 -40 9C-22 -10 -26 -34 -40 -48Z" fill={ink('rock-shade')} />
  </>
)

/** A house on the moon: a round roof, lit windows, a way in. */
export const MoonBase = () => (
  <>
    <Shade x={12} rx={92} ry={12} />
    <path d="M-14 -84V-112" stroke={ink('hull-shade')} strokeWidth="5" strokeLinecap="round" />
    <circle cx="-14" cy="-114" r="6" fill={ink('fin')} />
    <path d="M-76 4C-78 -54 -48 -86 -14 -86C20 -86 50 -54 48 4Q-14 14 -76 4Z" fill={ink('hull')} />
    <path d="M-2 -85C28 -82 50 -52 48 4Q32 9 10 9C32 -20 24 -62 -2 -85Z" fill={ink('hull-shade')} />
    <path d="M-76 -6Q-14 6 48 -6V4Q-14 14 -76 4Z" fill={ink('fin')} />
    <circle cx="-46" cy="-36" r="12" fill={ink('window')} />
    <circle cx="-12" cy="-40" r="14" fill={ink('window')} />
    <path d="M-52 -40Q-46 -46 -40 -42M-20 -44Q-12 -52 -4 -47" stroke={ink('window-light')} strokeWidth="4" strokeLinecap="round" fill="none" />
    <path d="M22 6V-22C22 -40 34 -46 48 -46H70C84 -46 92 -38 92 -22V4Q56 12 22 6Z" fill={ink('hull-shade')} />
    <path d="M56 7V-22C56 -38 64 -46 74 -46C86 -46 92 -36 92 -22V4Q76 8 56 7Z" fill={ink('hull')} />
    <path d="M64 7V-18Q74 -34 85 -18V5Z" fill={ink('silk-dusk')} />
  </>
)

/** Panels turned to the sun. */
export const SolarPanels = () => (
  <>
    <Shade x={6} rx={66} ry={8} />
    <path d="M-32 4V-26M36 4V-26" stroke={ink('hull-shade')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-68 -18L-52 -66H-2L-10 -18ZM4 -18L12 -66H62L70 -18Z" fill={ink('window')} stroke={ink('hull')} strokeWidth="5" strokeLinejoin="round" />
    <path d="M-60 -42H-6M-40 -18L-28 -66M8 -42H66M37 -18V-66" stroke={ink('window-light')} strokeWidth="3" />
  </>
)
