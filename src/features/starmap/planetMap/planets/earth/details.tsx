/* What Earth's islands have of their own from inside (stoa-frontend#859), by land: see `chapter/island/landDetails.ts`. */
import { ink } from '@/features/chapter/island/drawings'
import type { LandDetails } from '@/features/chapter/island/landDetails'

const Shade = ({ x = 5, rx = 29 }: { x?: number; rx?: number }) => <ellipse cx={x} cy="4" rx={rx} ry={Math.max(6, rx * 0.15)} fill={ink('foot')} />

/* The larger ones, in place of the arch, the pool and the crystals. */

/** Logs, sawn and stacked. */
const Woodpile = () => (
  <>
    <Shade x={14} rx={72} />
    {[[-42, -14], [-10, -14], [22, -14], [-26, -41], [6, -41], [-10, -68]].map(([x, y]) => (
      <g key={`${x} ${y}`}>
        <path d={`M${x} ${y - 16}H${x + 38}A16 16 0 0 1 ${x + 38} ${y + 16}H${x}Z`} fill={ink('bark')} />
        <circle cx={x} cy={y} r="16" fill={ink('log')} />
        <circle cx={x} cy={y} r="9" stroke={ink('log-shade')} strokeWidth="3" fill="none" />
      </g>
    ))}
  </>
)

const Campfire = () => (
  <>
    <Shade x={8} rx={48} />
    <path d="M-24 -10C-34 -40 -10 -48 -8 -78C10 -64 12 -52 14 -44Q20 -48 20 -58C36 -40 38 -20 26 -8Q0 2 -24 -10Z" fill={ink('stripe')} />
    <path d="M-12 -10C-16 -28 -2 -34 0 -50C14 -38 20 -22 12 -8Q0 -3 -12 -10Z" fill={ink('beak')} />
    <path d="M-34 -12L34 4M34 -12L-34 4" stroke={ink('bark')} strokeWidth="11" strokeLinecap="round" />
    <g fill={ink('rock')}>
      <ellipse cx="-42" cy="4" rx="10" ry="7" />
      <ellipse cx="-20" cy="11" rx="11" ry="7" />
      <ellipse cx="4" cy="13" rx="11" ry="7" />
      <ellipse cx="28" cy="10" rx="11" ry="7" />
      <ellipse cx="47" cy="3" rx="10" ry="7" />
    </g>
  </>
)

/** A rowing boat pulled up on the sand, its oar over the side. */
const RowingBoat = () => (
  <>
    <Shade x={10} rx={76} />
    <path d="M-80 -44Q0 -26 80 -48C76 -14 60 4 36 6H-38C-62 4 -76 -16 -80 -44Z" fill={ink('stripe')} />
    <path d="M80 -48C76 -14 60 4 36 6H4C40 0 58 -18 62 -42Z" fill={ink('stripe-shade')} />
    <path d="M-80 -44Q0 -62 80 -48Q0 -26 -80 -44Z" fill={ink('log-shade')} />
    <path d="M-34 -50L-26 -37M20 -52L28 -38" stroke={ink('log')} strokeWidth="9" />
    <path d="M-80 -44Q0 -26 80 -48" stroke={ink('canvas')} strokeWidth="7" strokeLinecap="round" fill="none" />
    <path d="M-8 -66L42 -8" stroke={ink('pole')} strokeWidth="5" strokeLinecap="round" />
    <path d="M34 -20L46 -16Q58 0 54 8Q42 8 32 -8Z" fill={ink('log')} />
  </>
)

const DeckChair = () => (
  <>
    <Shade x={14} rx={50} />
    <path d="M-34 -88L42 2M52 -34L-14 4" stroke={ink('pole')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-44 -84L-14 -94Q2 -48 66 -38L46 -24Q-22 -34 -44 -84Z" fill={ink('canvas')} />
    <path d="M-34 -87L-25 -90Q-6 -44 59 -34L53 -29Q-14 -40 -34 -87Z" fill={ink('towel')} />
    <path d="M-24 -84L52 6" stroke={ink('pole')} strokeWidth="6" strokeLinecap="round" />
  </>
)

/** Lily pads, one in flower. */
const LilyPond = () => (
  <>
    <ellipse rx="92" ry="35" fill={ink('pool-rim')} />
    <ellipse cy="1" rx="82" ry="29" fill={ink('pool-wall')} />
    <ellipse cy="5" rx="78" ry="24" fill={ink('stream')} />
    <ellipse cy="7" rx="62" ry="17" fill={ink('stream-shade')} />
    <g fill={ink('fir')}>
      <path d="M-40 4L-18 2A22 8 0 1 0 -30 10Z" />
      <path d="M8 14L28 8A20 7 0 1 0 26 17Z" />
      <path d="M34 -6L50 -11A17 6 0 1 0 50 -2Z" />
    </g>
    <path d="M-52 2Q-56 -8 -48 -12Q-44 -10 -42 -4Q-42 -16 -36 -18Q-30 -14 -30 -4Q-28 -12 -22 -12Q-18 -6 -24 2Q-38 8 -52 2Z" fill={ink('petal')} />
    <path d="M-42 2Q-44 -10 -36 -18Q-28 -10 -32 2Z" fill={ink('canvas')} />
  </>
)

/** A canoe on the bank, a paddle leaning on it. */
const Canoe = () => (
  <>
    <Shade x={12} rx={62} />
    <path d="M-54 -46Q-46 -32 -30 -28H50Q66 -32 76 -50C78 -18 62 4 40 6H-20C-42 4 -56 -18 -54 -46Z" fill={ink('log')} />
    <path d="M76 -50C78 -18 62 4 40 6H14C48 2 60 -14 60 -34Q70 -40 76 -50Z" fill={ink('log-shade')} />
    <path d="M-52 -34Q-40 -24 -28 -22H48Q64 -24 75 -36" stroke={ink('canvas')} strokeWidth="5" fill="none" />
    <path d="M-2 -76L22 0" stroke={ink('pole')} strokeWidth="5" strokeLinecap="round" />
    <path d="M-14 -102Q2 -108 6 -76Q2 -70 -5 -72Q-20 -92 -14 -102Z" fill={ink('stripe')} />
  </>
)

/** Its big wheel behind, its small one in front. */
const Tractor = () => (
  <>
    <Shade x={8} rx={78} />
    <path d="M-52 -56V-104H16V-56" stroke={ink('coat')} strokeWidth="6" fill="none" />
    <path d="M-60 -108H24V-98H-60Z" fill={ink('stripe-shade')} />
    <path d="M-46 -98H12V-56H-46Z" fill={ink('pane')} />
    <path d="M52 -58V-88" stroke={ink('coat')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-62 -58H8L14 -64H66Q74 -62 74 -52V-22H-62Z" fill={ink('stripe')} />
    <path d="M-62 -34H74V-22H-62Z" fill={ink('stripe-shade')} />
    <path d="M56 -52H66M56 -44H66" stroke={ink('stripe-shade')} strokeWidth="4" strokeLinecap="round" />
    <circle cx="-32" cy="-30" r="35" fill={ink('coat')} />
    <circle cx="-32" cy="-30" r="19" fill={ink('canvas')} />
    <circle cx="-32" cy="-30" r="7" fill={ink('spar')} />
    <circle cx="52" cy="-15" r="21" fill={ink('coat')} />
    <circle cx="52" cy="-15" r="10" fill={ink('canvas')} />
  </>
)

const ROWS = [[-20, 60, 'petal'], [-2, 76, 'stripe'], [18, 66, 'canvas']] as const

/** Tulips in their rows. */
const TulipField = () => (
  <>
    <ellipse cy="4" rx="93" ry="34" fill={ink('log-shade')} />
    {ROWS.map(([y, half, colour]) => (
      <g key={y}>
        <path d={`M${-half} ${y + 8}H${half}`} stroke={ink('fir')} strokeWidth="9" strokeLinecap="round" />
        {Array.from({ length: 7 }, (_, i) => -half + (i * half) / 3).map((x) => (
          <path key={x} d={`M${x - 6} ${y - 9}l3.5 4l2.5 -5l2.5 5l3.5 -4q2 13 -6 13q-8 0 -6 -13Z`} fill={ink(colour)} />
        ))}
      </g>
    ))}
  </>
)

const Cow = () => (
  <>
    <Shade x={14} rx={56} />
    <path d="M0 -30H12V2H0ZM44 -30H56V2H44Z" fill={ink('canvas-shade')} />
    <path d="M66 -58Q78 -48 72 -22" stroke={ink('canvas-shade')} strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M-16 -66H56Q68 -64 68 -50V4H54V-20H4V4H-10V-24Q-20 -36 -16 -66Z" fill={ink('canvas')} />
    <path d="M4 -66H30Q34 -46 18 -44Q2 -46 4 -66ZM46 -44Q60 -50 68 -42V-20H56Q42 -28 46 -44Z" fill={ink('coat')} />
    <path d="M-48 -78Q-50 -90 -42 -92M-18 -78Q-14 -90 -22 -92" stroke={ink('mill-shade')} strokeWidth="6" strokeLinecap="round" fill="none" />
    <path d="M-50 -74L-62 -70Q-58 -60 -48 -64ZM-16 -74L-4 -70Q-8 -60 -18 -64Z" fill={ink('coat')} />
    <path d="M-50 -80H-16Q-14 -56 -20 -42H-46Q-52 -56 -50 -80Z" fill={ink('canvas')} />
    <path d="M-50 -80H-34Q-34 -62 -49 -60Q-51 -70 -50 -80Z" fill={ink('coat')} />
    <ellipse cx="-33" cy="-44" rx="17" ry="11" fill={ink('petal')} />
    <circle cx="-39" cy="-45" r="2.5" fill={ink('door')} />
    <circle cx="-27" cy="-45" r="2.5" fill={ink('door')} />
    <circle cx="-42" cy="-65" r="3" fill={ink('canvas')} />
    <circle cx="-24" cy="-65" r="3" fill={ink('coat')} />
  </>
)

/** A sledge with what is needed for a night outside. */
const Sledge = () => (
  <>
    <Shade x={6} rx={76} />
    <path d="M-72 0H58Q80 -2 76 -26" stroke={ink('pole')} strokeWidth="7" strokeLinecap="round" fill="none" />
    <path d="M-48 0V-20M0 0V-20M44 0V-20" stroke={ink('pole')} strokeWidth="6" />
    <path d="M-68 -28H66V-19H-68Z" fill={ink('log')} />
    <path d="M-62 -28V-66H-14V-28Z" fill={ink('log-shade')} />
    <path d="M-62 -48H-14M-38 -66V-28" stroke={ink('canvas-shade')} strokeWidth="4" />
    <path d="M-8 -28V-54Q-8 -62 2 -62H46Q56 -60 56 -46V-28Z" fill={ink('stripe')} />
    <path d="M34 -62H46Q56 -60 56 -46V-28H40Q46 -46 34 -62Z" fill={ink('stripe-shade')} />
    <path d="M8 -62V-28M26 -62V-28" stroke={ink('canvas')} strokeWidth="4" />
    <path d="M-58 -80a10 10 0 0 1 0 -14H-20a10 10 0 0 1 0 28H-52Q-60 -70 -58 -80Z" fill={ink('towel')} />
    <circle cx="-54" cy="-80" r="14" fill={ink('stream-shade')} />
    <circle cx="-54" cy="-80" r="7" stroke={ink('canvas')} strokeWidth="3" fill="none" />
  </>
)

/** A hole in the ice, floes in it and a line to fish with. */
const FishingHole = () => (
  <>
    <ellipse rx="92" ry="35" fill={ink('pool-rim')} />
    <ellipse cy="1" rx="80" ry="28" fill={ink('pool-wall')} />
    <ellipse cy="5" rx="75" ry="23" fill={ink('stream-shade')} />
    <path d="M-62 4L-46 -6L-18 -4L-12 6L-32 14L-54 12Z" fill={ink('pool-wall')} />
    <path d="M-62 0L-46 -10L-18 -8L-12 2L-32 10L-54 8Z" fill={ink('block')} />
    <path d="M16 16L30 8L52 10L48 20L28 23Z" fill={ink('block')} />
    <path d="M12 0q8 -4 16 0t16 0" stroke={ink('stream')} strokeWidth="4" strokeLinecap="round" fill="none" />
  </>
)

/** To drive over the moon in: two seats, a dish. */
const Buggy = () => (
  <>
    <Shade x={8} rx={76} />
    <path d="M50 -44V-84" stroke={ink('hull-shade')} strokeWidth="5" />
    <path d="M30 -106Q50 -76 74 -98Z" fill={ink('hull')} />
    <path d="M-36 -40L-48 -80H-34L-22 -48H-2V-38ZM4 -40L-6 -76H6L16 -48H32V-38Z" fill={ink('stripe')} />
    <path d="M-70 -42H72L62 -24H-60Z" fill={ink('hull')} />
    <path d="M-65 -33H67L62 -24H-60Z" fill={ink('hull-shade')} />
    {[-46, 48].map((x) => (
      <g key={x}>
        <circle cx={x} cy="-18" r="24" fill={ink('coat')} />
        <circle cx={x} cy="-18" r="12" fill={ink('rock')} />
      </g>
    ))}
  </>
)

/** Where one can see how deep it goes: a small crater in a large one. */
const TwinCraters = () => (
  <>
    <ellipse cx="-18" rx="74" ry="30" fill={ink('form')} />
    <ellipse cx="-18" cy="1" rx="63" ry="23" fill={ink('form-shade')} />
    <path d="M-81 1a63 23 0 0 0 126 0a63 15 0 0 1 -126 0Z" fill={ink('form-light')} />
    <ellipse cx="60" cy="14" rx="33" ry="15" fill={ink('form')} />
    <ellipse cx="60" cy="15" rx="26" ry="10" fill={ink('form-shade')} />
  </>
)

const Telescope = () => (
  <>
    <Shade x={8} rx={46} />
    <path d="M4 -52L-24 4M4 -52L36 4M4 -52L6 8" stroke={ink('coat')} strokeWidth="6" strokeLinecap="round" />
    <g transform="translate(4 -58) rotate(-32)">
      <path d="M-44 -8H8V8H-44Z" fill={ink('hull-shade')} />
      <path d="M4 -13H52V13H4Z" fill={ink('hull')} />
      <path d="M4 3H52V13H4Z" fill={ink('hull-shade')} />
      <path d="M48 -16H58V16H48Z" fill={ink('stripe')} />
      <path d="M-50 -6H-42V6H-50Z" fill={ink('coat')} />
    </g>
  </>
)

/* The small ones: no larger than -34..34 and 58 high. */

const Mushroom = () => (
  <>
    <Shade rx={24} />
    <path d="M-9 4Q-5 -12 -8 -24H10Q6 -10 12 4Q2 8 -9 4Z" fill={ink('canvas')} />
    <path d="M-28 -20Q-24 -50 2 -50Q28 -50 30 -20Q2 -10 -28 -20Z" fill={ink('stripe')} />
    <path d="M8 -50Q28 -46 30 -20Q22 -17 13 -16Q22 -34 8 -50Z" fill={ink('stripe-shade')} />
    <circle cx="-12" cy="-31" r="5" fill={ink('canvas')} />
    <circle cx="4" cy="-40" r="4" fill={ink('canvas')} />
    <circle cx="8" cy="-24" r="4" fill={ink('canvas')} />
  </>
)
const Stump = () => (
  <>
    <Shade />
    <path d="M-20 -26H20Q19 -8 31 3Q16 5 12 9Q2 4 -6 9Q-14 4 -30 4Q-20 -8 -20 -26Z" fill={ink('bark')} />
    <ellipse cy="-26" rx="20" ry="8" fill={ink('log')} />
    <ellipse cy="-26" rx="11" ry="4" stroke={ink('log-shade')} strokeWidth="2.5" fill="none" />
    <path d="M16 -14Q24 -30 34 -30Q34 -16 18 -10Z" fill={ink('leaf')} />
  </>
)
const Hedgehog = () => (
  <>
    <Shade />
    <path d="M12 3L16 -36L6 -30L2 -42L-6 -32L-14 -38L-16 -26L-27 -26L-23 -15L-33 -10L-25 -4L-28 4Z" fill={ink('bark')} />
    <path d="M6 4Q-2 -14 10 -24Q22 -22 34 -5Q30 4 20 5Z" fill={ink('mill-shade')} />
    <circle cx="34" cy="-6" r="3.5" fill={ink('coat')} />
    <circle cx="19" cy="-13" r="2.8" fill={ink('coat')} />
    <path d="M-14 5H-6M12 6H20" stroke={ink('door')} strokeWidth="5" strokeLinecap="round" />
  </>
)
const Flowers = () => (
  <>
    <path d="M-16 4Q-20 -12 -18 -24M2 6V-40M18 4Q22 -8 20 -20" stroke={ink('fir-shade')} strokeWidth="4" strokeLinecap="round" fill="none" />
    <path d="M2 4Q-18 2 -22 -8Q-4 -10 2 4ZM2 4Q20 0 26 -10Q8 -10 2 4Z" fill={ink('fir')} />
    {[[-18, -28], [2, -44], [20, -24]].map(([x, y]) => (
      <g key={x} fill={ink('canvas')}>
        {[0, 72, 144, 216, 288].map((turn) => <circle key={turn} cx={x} cy={y - 7} r="5.5" transform={`rotate(${turn} ${x} ${y})`} />)}
        <circle cx={x} cy={y} r="4.5" fill={ink('beak')} />
      </g>
    ))}
  </>
)

const Shell = () => (
  <>
    <Shade rx={24} />
    <path d="M-8 2L-28 -20Q-24 -42 2 -44Q28 -42 32 -20L12 2Z" fill={ink('petal')} />
    <path d="M2 0V-42M-3 0L-15 -36M7 0L19 -36M-6 0L-25 -24M10 0L29 -24" stroke={ink('canvas')} strokeWidth="3" strokeLinecap="round" />
    <path d="M-12 0H16V7H-12Z" fill={ink('petal-shade')} />
  </>
)
/** Two halves of it, a straw in the one. */
const Coconut = () => (
  <>
    <Shade />
    <circle cx="16" cy="-14" r="17" fill={ink('palm-bark-shade')} />
    <circle cx="11" cy="-19" r="2.3" fill={ink('door')} />
    <circle cx="19" cy="-21" r="2.3" fill={ink('door')} />
    <circle cx="16" cy="-14" r="2.3" fill={ink('door')} />
    <path d="M-10 -22L0 -52L10 -54" stroke={ink('stripe')} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <path d="M-32 -20H6Q6 6 -13 6Q-32 6 -32 -20Z" fill={ink('palm-bark')} />
    <ellipse cx="-13" cy="-20" rx="19" ry="7.5" fill={ink('canvas')} />
    <ellipse cx="-13" cy="-19" rx="13" ry="4.5" fill={ink('pane')} />
  </>
)
const Turtle = () => (
  <>
    <Shade />
    <path d="M-20 -6L-32 4L-22 6L-12 0ZM12 -4L20 7L10 7L2 0Z" fill={ink('palm')} />
    <path d="M14 -12Q16 -28 27 -27Q36 -24 33 -14Q28 -6 14 -4Z" fill={ink('palm')} />
    <circle cx="27" cy="-20" r="2.5" fill={ink('coat')} />
    <path d="M-26 -4Q-24 -34 -4 -34Q16 -34 19 -4Q-4 3 -26 -4Z" fill={ink('lagoon-deep')} />
    <path d="M-12 -31L-8 -18L-16 -5M4 -32L0 -18L8 -5M-8 -18H0M-22 -16L-8 -18M0 -18L16 -18" stroke={ink('lagoon')} strokeWidth="3" strokeLinejoin="round" fill="none" />
  </>
)
const SwimRing = () => (
  <>
    <Shade />
    <ellipse cy="-14" rx="24" ry="11" stroke={ink('stripe-shade')} strokeWidth="16" fill="none" />
    <ellipse cy="-18" rx="24" ry="11" stroke={ink('canvas')} strokeWidth="16" fill="none" />
    <ellipse cy="-18" rx="24" ry="11" stroke={ink('stripe')} strokeWidth="16" strokeDasharray="19 19" fill="none" />
  </>
)

/** On its leaf. */
const Frog = () => (
  <>
    <ellipse cx="2" cy="4" rx="32" ry="8" fill={ink('fir')} />
    <path d="M-22 2Q-34 -12 -20 -18L-10 2ZM22 2Q34 -12 20 -18L10 2Z" fill={ink('palm-shade')} />
    <path d="M-20 -22Q-20 4 0 4Q20 4 20 -22Q0 -36 -20 -22Z" fill={ink('frog')} />
    <circle cx="-12" cy="-32" r="9" fill={ink('frog')} />
    <circle cx="12" cy="-32" r="9" fill={ink('frog')} />
    <circle cx="-12" cy="-33" r="5.5" fill={ink('canvas')} />
    <circle cx="12" cy="-33" r="5.5" fill={ink('canvas')} />
    <circle cx="-11" cy="-33" r="2.8" fill={ink('coat')} />
    <circle cx="13" cy="-33" r="2.8" fill={ink('coat')} />
    <path d="M-12 -17Q0 -7 12 -17" stroke={ink('palm-shade')} strokeWidth="3" strokeLinecap="round" fill="none" />
  </>
)
const Fern = () => (
  <>
    <Shade rx={24} />
    <path d="M0 4Q-10 -26 -34 -26Q-26 -4 0 4ZM0 4Q10 -28 34 -24Q28 -2 0 4Z" fill={ink('fir')} />
    <path d="M0 4Q-20 -30 -14 -54Q4 -34 0 4Z" fill={ink('leaf-shade')} />
    <path d="M0 4Q-4 -34 14 -52Q24 -28 0 4Z" fill={ink('fir-shade')} />
  </>
)
const MossyStones = () => (
  <>
    <Shade />
    <path d="M-31 4C-32 -14 -22 -28 -8 -27C8 -26 14 -10 13 5Z" fill={ink('cliff')} />
    <path d="M-2 -26C10 -22 14 -8 13 5H0C6 -8 4 -18 -2 -26Z" fill={ink('cliff-shade')} />
    <path d="M-30 -10Q-24 -31 -7 -31Q8 -30 13 -12Q6 -8 1 -16Q-4 -8 -11 -16Q-20 -4 -30 -10Z" fill={ink('leaf-shade')} />
    <path d="M10 6C10 -6 17 -12 23 -11C31 -10 34 -2 33 6Z" fill={ink('cliff')} />
  </>
)
const Duck = () => (
  <>
    <ellipse cx="2" cy="1" rx="32" ry="9" fill={ink('stream')} />
    <path d="M-30 -20Q-20 -16 -8 -18Q4 -20 6 -30H22Q26 -2 4 0Q-26 2 -30 -20Z" fill={ink('canvas')} />
    <path d="M-20 -13Q-6 -18 4 -13Q0 -4 -10 -5Q-18 -6 -20 -13Z" fill={ink('canvas-shade')} />
    <circle cx="13" cy="-36" r="11" fill={ink('canvas')} />
    <path d="M22 -40L34 -34L22 -31Z" fill={ink('beak')} />
    <circle cx="16" cy="-39" r="2.5" fill={ink('coat')} />
  </>
)

const Sheep = () => (
  <>
    <Shade />
    <path d="M-12 -8V4M-2 -8V4M12 -8V4" stroke={ink('coat')} strokeWidth="5" strokeLinecap="round" />
    <g fill={ink('canvas-shade')}>
      <circle cx="-14" cy="-16" r="13" />
      <circle cx="14" cy="-16" r="13" />
      <circle cy="-13" r="12" />
    </g>
    <g fill={ink('canvas')}>
      <circle cx="-14" cy="-23" r="12" />
      <circle cx="1" cy="-29" r="14" />
      <circle cx="14" cy="-22" r="12" />
    </g>
    <path d="M-34 -30Q-26 -36 -18 -31Q-14 -12 -23 -9Q-32 -10 -30 -24Z" fill={ink('coat')} />
    <circle cx="-25" cy="-24" r="2.5" fill={ink('canvas')} />
  </>
)
const HayBale = () => (
  <>
    <Shade />
    <path d="M-10 -42H16Q34 -38 34 -18Q34 2 16 4H-10Z" fill={ink('hay-shade')} />
    <circle cx="-10" cy="-19" r="23" fill={ink('hay')} />
    <path d="M-10 -19q4 -5 7 1q1 9 -8 9q-11 -1 -10 -12q3 -11 14 -10q13 3 12 16" stroke={ink('hay-shade')} strokeWidth="3" strokeLinecap="round" fill="none" />
  </>
)
const Hen = () => (
  <>
    <Shade rx={24} />
    <path d="M-4 -4V4M6 -4V4" stroke={ink('beak')} strokeWidth="4" strokeLinecap="round" />
    <path d="M30 -40Q34 -6 6 -3Q-22 -2 -22 -26Q-24 -46 -12 -46Q-2 -46 0 -30Q18 -26 30 -40Z" fill={ink('log')} />
    <path d="M0 -20Q14 -24 20 -18Q14 -8 4 -10Z" fill={ink('log-shade')} />
    <path d="M-20 -44Q-22 -54 -15 -51Q-12 -57 -8 -51Q-2 -53 -4 -44ZM-22 -32Q-28 -24 -22 -22Q-17 -24 -19 -31Z" fill={ink('stripe')} />
    <path d="M-21 -40L-32 -35L-21 -32Z" fill={ink('beak')} />
    <circle cx="-14" cy="-39" r="2.5" fill={ink('coat')} />
  </>
)
const Apples = () => (
  <>
    <Shade />
    <path d="M-22 -26Q0 -62 22 -26" stroke={ink('log-shade')} strokeWidth="4" fill="none" />
    <g fill={ink('stripe')}>
      <circle cx="-13" cy="-27" r="9" />
      <circle cx="13" cy="-27" r="9" />
      <circle cy="-31" r="10" />
    </g>
    <path d="M1 -40Q4 -48 12 -46Q10 -39 1 -40Z" fill={ink('fir')} />
    <path d="M-26 -24H26L20 5Q0 10 -20 5Z" fill={ink('log')} />
    <path d="M-24 -14H24M-22 -4H22" stroke={ink('log-shade')} strokeWidth="3" />
  </>
)

const FishBucket = () => (
  <>
    <Shade />
    <g fill={ink('stream-shade')}>
      <path d="M-14 -24Q-20 -42 -10 -52L-18 -58L-4 -57L6 -56L-2 -50Q6 -40 -2 -24Z" />
      <path d="M4 -24Q4 -36 14 -42L12 -50L22 -44L30 -38L21 -37Q20 -28 14 -24Z" />
    </g>
    <path d="M-22 -28H22L17 4Q0 9 -17 4Z" fill={ink('stripe')} />
    <path d="M8 -28H22L17 4Q10 7 4 7Z" fill={ink('stripe-shade')} />
    <path d="M-22 -28H22" stroke={ink('block')} strokeWidth="5" strokeLinecap="round" />
  </>
)
const Snowballs = () => (
  <>
    <Shade />
    {[[-18, -8], [2, -7], [21, -8], [-8, -23], [12, -23], [2, -38]].map(([x, y]) => (
      <g key={`${x} ${y}`}>
        <circle cx={x} cy={y} r="11.5" fill={ink('block-shade')} />
        <circle cx={x - 2} cy={y - 2} r="9" fill={ink('block')} />
      </g>
    ))}
  </>
)
const Seal = () => (
  <>
    <Shade />
    <path d="M-32 2Q-34 -8 -24 -8Q-14 -8 -6 -26Q-8 -46 10 -48Q26 -46 25 -28Q26 -6 18 4Q-10 8 -32 2Z" fill={ink('cliff')} />
    <path d="M25 -28Q26 -6 18 4H2Q18 -8 16 -24Z" fill={ink('cliff-shade')} />
    <path d="M10 -6L26 6H8Z" fill={ink('cliff-shade')} />
    <ellipse cx="12" cy="-28" rx="8" ry="5.5" fill={ink('belly')} />
    <circle cx="12" cy="-31" r="3" fill={ink('coat')} />
    <circle cx="3" cy="-36" r="2.8" fill={ink('coat')} />
    <circle cx="20" cy="-36" r="2.8" fill={ink('coat')} />
  </>
)
const IceBlocks = () => (
  <>
    <Shade />
    <path d="M-30 -22L-16 -28L6 -24V2L-8 7L-30 2Z" fill={ink('stream')} />
    <path d="M-8 -17L6 -24V2L-8 7Z" fill={ink('crystal-shade')} />
    <path d="M-30 -22L-16 -28L6 -24L-8 -17Z" fill={ink('block')} />
    <path d="M10 -10L20 -15L32 -11V3L22 7L10 4Z" fill={ink('stream')} />
    <path d="M10 -10L20 -15L32 -11L22 -6Z" fill={ink('block')} />
  </>
)

const Footprints = () => (
  <g fill={ink('form-shade')}>
    {[[-24, 4], [-8, -10], [8, 2], [24, -13]].map(([x, y]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(62) scale(1 .8)`}>
        <ellipse cy="-5" rx="6" ry="8" />
        <ellipse cy="8" rx="4.5" ry="4.5" />
      </g>
    ))}
  </g>
)
const MoonRocks = () => (
  <>
    <Shade />
    <path d="M-31 4L-26 -18L-10 -30L8 -20L14 5Q-8 9 -31 4Z" fill={ink('rock')} />
    <path d="M-10 -30L8 -20L14 5Q6 7 -4 7L0 -12Z" fill={ink('rock-shade')} />
    <path d="M14 6L18 -8L28 -11L34 4Q24 9 14 6Z" fill={ink('rock')} />
  </>
)
const Flag = () => (
  <>
    <Shade rx={18} />
    <path d="M-14 4V-54" stroke={ink('hull')} strokeWidth="4.5" strokeLinecap="round" />
    <path d="M-12 -54Q0 -60 12 -54T34 -54V-28Q22 -22 11 -28T-12 -28Z" fill={ink('towel')} />
    <circle cx="11" cy="-41" r="7" fill={ink('canvas')} />
  </>
)
const Helmet = () => (
  <>
    <Shade rx={26} />
    <path d="M-22 -2H22V5Q0 11 -22 5Z" fill={ink('hull-shade')} />
    <circle cy="-24" r="25" fill={ink('hull')} />
    <path d="M10 -47A25 25 0 0 1 14 -3Q22 -26 10 -47Z" fill={ink('hull-shade')} />
    <path d="M-20 -26Q-18 -40 -2 -40Q14 -40 16 -26Q14 -10 -2 -10Q-18 -10 -20 -26Z" fill={ink('window')} />
    <path d="M-13 -28Q-11 -34 -4 -34" stroke={ink('window-light')} strokeWidth="3.5" strokeLinecap="round" fill="none" />
  </>
)

export const EARTH_DETAILS: Partial<Record<string, LandDetails>> = {
  forest: { landmarks: { arch: Woodpile, crystals: Campfire }, small: [Mushroom, Hedgehog, Stump, Flowers] },
  beach: { landmarks: { arch: RowingBoat, crystals: DeckChair }, small: [Turtle, Shell, SwimRing, Coconut] },
  waterfall: { landmarks: { pool: LilyPond, crystals: Canoe }, small: [Frog, Fern, Duck, MossyStones] },
  windmill: { landmarks: { arch: Tractor, pool: TulipField, crystals: Cow }, small: [Sheep, HayBale, Hen, Apples] },
  polar: { landmarks: { arch: Sledge, pool: FishingHole }, small: [Seal, Snowballs, FishBucket, IceBlocks] },
  moon: { landmarks: { arch: Buggy, pool: TwinCraters, crystals: Telescope }, small: [Footprints, MoonRocks, Flag, Helmet] },
}
