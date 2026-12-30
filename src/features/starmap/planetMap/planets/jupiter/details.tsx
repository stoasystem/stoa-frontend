/* What Jupiter's islands have of their own from inside (stoa-frontend#859), by land: see `chapter/island/landDetails.ts`. */
import { ink } from '@/features/chapter/island/drawings'
import type { LandDetails } from '@/features/chapter/island/landDetails'
import { Shade } from '@/features/starmap/planetMap/planets/jupiter/beside'
import { IceBlock } from '@/features/starmap/planetMap/planets/jupiter/scenery'

/* In place of the arch: up to 168 wide and 116 high. */

const WindTurbine = () => (
  <>
    <Shade x={14} rx={54} ry={9} />
    <path d="M-7 4L-3 -72H5L9 4Z" fill={ink('hull')} />
    <path d="M2 -72H5L9 4H3Z" fill={ink('hull-shade')} />
    <g transform="translate(1 -72)">
      {[12, 132, 252].map((turn) => <path key={turn} transform={`rotate(${turn})`} d="M-3 0C-12 -12 -8 -34 0 -50C6 -34 6 -12 3 0Z" fill={ink('silk')} />)}
      <circle r="7" fill={ink('sail')} />
    </g>
  </>
)
/** Over the shaft: a bucket on a rope, wound up by hand. */
const Winch = () => (
  <>
    <Shade x={10} rx={74} ry={11} />
    <ellipse cy="0" rx="46" ry="14" fill={ink('rock')} />
    <ellipse cy="0" rx="36" ry="9" fill={ink('wall-shade')} />
    <path d="M-62 6L-46 -92M-30 8L-46 -92M62 6L46 -92M30 8L46 -92" stroke={ink('trunk')} strokeWidth="8" strokeLinecap="round" />
    <path d="M-54 -88H64" stroke={ink('basket')} strokeWidth="13" strokeLinecap="round" />
    <path d="M-12 -88H12" stroke={ink('sail-shade')} strokeWidth="18" />
    <path d="M64 -88V-70H76" stroke={ink('hull-shade')} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <path d="M0 -82V-56M-16 -40Q0 -72 16 -40" stroke={ink('sail-shade')} strokeWidth="4" fill="none" />
    <path d="M-18 -42H18L13 -12H-13Z" fill={ink('hull-shade')} />
    <path d="M-10 -42L-4 -54L6 -52L12 -42Z" fill={ink('gem-light')} />
  </>
)
/** Where the flights are sold, under a striped roof. */
const TicketStand = () => (
  <>
    <Shade x={10} rx={62} ry={10} />
    <path d="M-44 4V-84M46 4V-84" stroke={ink('trunk')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-44 -82H46V-34H-44Z" fill={ink('silk-dusk')} />
    <path d="M-50 -40H52V4H-50Z" fill={ink('basket')} />
    <path d="M26 -40H52V4H26Z" fill={ink('basket-shade')} />
    <path d="M-56 -44H58V-34H-56Z" fill={ink('silk-pale')} />
    <path d="M-28 -26H16V-8H-28Z" fill={ink('silk-pale')} />
    <path d="M-20 -17H8" stroke={ink('silk')} strokeWidth="5" strokeLinecap="round" />
    <path d="M-46 -112H48L64 -76Q53 -64 43 -76Q32 -64 22 -76Q11 -64 1 -76Q-10 -64 -20 -76Q-31 -64 -41 -76Q-52 -64 -62 -76Z" fill={ink('silk-pale')} />
    <path d="M-46 -112H-30L-41 -76Q-52 -64 -62 -76ZM-15 -112H1V-76Q-10 -64 -20 -76ZM17 -112H33L43 -76Q32 -64 22 -76Z" fill={ink('silk')} />
  </>
)
/** White light in, all its colours out. */
const Prism = () => (
  <>
    <Shade x={8} rx={54} ry={9} />
    <path d="M-84 -34L-20 -50" stroke={ink('sail')} strokeWidth="7" strokeLinecap="round" />
    {[1, 2, 3, 4, 5, 6].map((n) => <path key={n} d={`M18 ${-61 + n * 3.4}L${88 - n * 3} ${-66 + n * 10}L${85 - n * 3} ${-56 + n * 10}L18 ${-57.6 + n * 3.4}Z`} fill={ink(`bow-${n}`)} />)}
    <path d="M-48 2L0 -100L48 2Q0 12 -48 2Z" fill={ink('ice')} opacity=".9" />
    <path d="M0 -100L48 2Q32 6 14 7Z" fill={ink('ice-shade')} />
    <path d="M-30 -10L-4 -66" stroke={ink('foam')} strokeWidth="6" strokeLinecap="round" />
  </>
)
const Rover = () => (
  <>
    <Shade x={8} rx={82} ry={12} />
    <path d="M-40 -50V-96" stroke={ink('hull-shade')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-58 -112H-22V-92H-58Z" fill={ink('hull')} />
    <circle cx="-49" cy="-102" r="6" fill={ink('window')} />
    <circle cx="-32" cy="-102" r="6" fill={ink('window')} />
    <path d="M-68 -52H60L70 -22H-62Z" fill={ink('hull')} />
    <path d="M30 -52H60L70 -22H36Z" fill={ink('hull-shade')} />
    <path d="M-12 -58L4 -78H74L62 -58Z" fill={ink('window')} />
    <path d="M22 -58L36 -78M42 -58L55 -78" stroke={ink('window-light')} strokeWidth="3" />
    <path d="M-64 -34H66" stroke={ink('fin')} strokeWidth="7" />
    <g fill={ink('silk-dusk')} stroke={ink('hull-shade')} strokeWidth="6">
      <circle cx="-48" cy="-10" r="15" />
      <circle cx="2" cy="-8" r="15" />
      <circle cx="52" cy="-10" r="15" />
    </g>
  </>
)

/* In place of the pool: flat, or low, up to 188 wide. */

/** The wind has been here. */
const BrokenFence = () => (
  <>
    <Shade x={4} rx={86} ry={9} />
    <path d="M-80 -18L-6 -24M-80 -2L-8 -6M20 -4L84 -24" stroke={ink('basket')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-68 6V-36M-40 6V-38M-12 6L-4 -36M34 8L18 -28M66 6L78 -30" stroke={ink('trunk')} strokeWidth="9" strokeLinecap="round" />
    <path d="M14 14L58 8" stroke={ink('basket')} strokeWidth="7" strokeLinecap="round" />
  </>
)
/** A hole cut in the ice, and who lives under it. */
const FishingHole = () => (
  <>
    <ellipse rx="70" ry="25" fill={ink('foam')} />
    <ellipse cy="2" rx="56" ry="18" fill={ink('jet-shade')} />
    <ellipse cy="6" rx="51" ry="13" fill={ink('silk-dusk')} />
    <g transform="translate(-2 -20) rotate(-24)">
      <path d="M20 0L42 -15Q36 0 42 15Z" fill={ink('fin')} />
      <path d="M-8 -12L6 -23L14 -9Z" fill={ink('fin')} />
      <path d="M-32 0C-20 -19 10 -17 26 0C10 17 -20 19 -32 0Z" fill={ink('nose')} />
      <path d="M-32 0C-20 19 10 17 26 0C8 8 -16 8 -32 0Z" fill={ink('hull')} />
      <path d="M-10 -11Q-4 0 -10 11" stroke={ink('fin')} strokeWidth="3" fill="none" />
      <circle cx="-19" cy="-4" r="3.2" fill={ink('silk-dusk')} />
    </g>
    <path d="M-42 9q12 -6 24 0M10 13q12 -6 24 0" stroke={ink('jet')} strokeWidth="4" strokeLinecap="round" fill="none" />
  </>
)
const LandingPad = () => (
  <>
    <ellipse cy="5" rx="92" ry="34" fill={ink('basket-shade')} />
    <ellipse rx="92" ry="34" fill={ink('silk-pale')} />
    <ellipse rx="74" ry="26" fill={ink('silk')} />
    <ellipse rx="54" ry="18.5" fill={ink('silk-pale')} />
    <ellipse rx="33" ry="11" fill={ink('bow-1')} />
  </>
)
/** Old ice, clean and blue, at the bottom of a small crater. */
const IceCrater = () => (
  <>
    <ellipse rx="90" ry="34" fill={ink('form')} />
    <ellipse cy="2" rx="77" ry="27" fill={ink('form-shade')} />
    <ellipse cy="9" rx="66" ry="19" fill={ink('ice-shade')} />
    <ellipse cy="12" rx="56" ry="14" fill={ink('ice')} />
    <path d="M-28 10L-8 4M2 18L26 10" stroke={ink('foam')} strokeWidth="5" strokeLinecap="round" />
  </>
)

/* In place of the crystals: 54 to the left, 78 to the right, 106 high. */

const HayBales = () => (
  <>
    <Shade x={12} rx={66} ry={10} />
    <path d="M-46 2V-34H8V2ZM14 4V-32H66V4ZM-16 -37V-72H38V-37Z" fill={ink('bow-2')} />
    <path d="M-2 2V-34H8V2ZM54 4V-32H66V4ZM26 -37V-72H38V-37Z" fill={ink('basket')} />
    <path d="M-40 -22H-28M-24 -10H-10M20 -20H34M30 -6H46M-10 -60H4M4 -48H20" stroke={ink('dust')} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M-34 2V-34M-6 2V-34M26 4V-32M52 4V-32M-6 -37V-72M24 -37V-72" stroke={ink('trunk')} strokeWidth="3" />
    <path d="M-50 4L-58 -4M70 4L76 -6M-20 -72L-26 -80" stroke={ink('bow-2')} strokeWidth="4" strokeLinecap="round" />
  </>
)
const Igloo = () => (
  <>
    <Shade x={14} rx={70} ry={10} />
    <path d="M-50 4C-50 -44 -26 -70 8 -70C44 -70 68 -44 68 4Q8 14 -50 4Z" fill={ink('foam')} />
    <path d="M20 -69C50 -64 68 -40 68 4Q56 8 40 9C52 -20 44 -52 20 -69Z" fill={ink('ice-shade')} />
    <path d="M-44 -26Q-16 -20 -6 -22M-26 -52Q8 -44 44 -52M-20 -48V-24M10 -46V-34M48 -24L66 -26" stroke={ink('ice-shade')} strokeWidth="4" fill="none" />
    <path d="M-28 9V-16Q-6 -46 18 -16V10Z" fill={ink('ice')} stroke={ink('ice-shade')} strokeWidth="4" />
    <path d="M-17 9V-10Q-5 -28 8 -10V10Z" fill={ink('silk-dusk')} />
  </>
)
/** A round stone, broken open: it was full of them. */
const Geode = () => (
  <>
    <Shade x={12} rx={66} ry={10} />
    <path d="M-50 -34C-50 -70 -22 -88 10 -88C46 -88 70 -66 70 -34C70 -6 44 8 10 8C-24 8 -50 -4 -50 -34Z" fill={ink('rock')} />
    <path d="M30 -86C56 -80 70 -60 70 -34C70 -6 44 8 10 8C50 -8 60 -50 30 -86Z" fill={ink('rock-shade')} />
    <path d="M-36 -36L-26 -62L-2 -74L26 -70L46 -48L48 -24L28 -6L-4 -2L-28 -14Z" fill={ink('pool-rim')} />
    <path d="M-28 -36L-20 -56L0 -66L23 -62L39 -46L40 -27L24 -13L-2 -9L-22 -18Z" fill={ink('gem')} />
    <path d="M-28 -36L-20 -56L-6 -38ZM0 -66L23 -62L8 -42ZM39 -46L40 -27L20 -34ZM-2 -9L-22 -18L-2 -26Z" fill={ink('gem-light')} />
    <path d="M-6 -38L8 -42L20 -34L12 -22L-2 -26Z" fill={ink('gem-shade')} />
  </>
)
const Telescope = () => (
  <>
    <Shade x={8} rx={50} ry={9} />
    <path d="M4 -52L-24 4M4 -52L8 8M4 -52L38 2" stroke={ink('trunk')} strokeWidth="7" strokeLinecap="round" />
    <g transform="translate(4 -60) rotate(-32)">
      <path d="M-46 -9H-20V9H-46Z" fill={ink('basket-shade')} />
      <path d="M-22 -13H22V13H-22Z" fill={ink('silk')} />
      <path d="M-22 3H22V13H-22Z" fill={ink('silk-dusk')} />
      <path d="M20 -18H58V18H20Z" fill={ink('silk-pale')} />
      <path d="M20 6H58V18H20Z" fill={ink('puff-shade')} />
      <ellipse cx="58" rx="6" ry="18" fill={ink('jet')} />
    </g>
  </>
)
const Blossom = ({ x, y, r, colour }: { x: number; y: number; r: number; colour: string }) => (
  <g transform={`translate(${x} ${y})`}>
    {[0, 72, 144, 216, 288].map((turn) => <circle key={turn} cx={Math.round(Math.sin((turn * Math.PI) / 180) * r * 10) / 10} cy={Math.round(-Math.cos((turn * Math.PI) / 180) * r * 10) / 10} r={r * 0.68} fill={ink(colour)} />)}
    <circle r={r * 0.55} fill={ink('puff')} />
  </g>
)
const TallFlowers = () => (
  <>
    <Shade x={10} rx={56} ry={9} />
    <path d="M-24 4Q-32 -28 -28 -52M12 6Q8 -44 14 -78M46 4Q54 -18 52 -36" stroke={ink('pine')} strokeWidth="6" strokeLinecap="round" fill="none" />
    <path d="M10 -8Q-12 -12 -16 -34Q8 -32 10 -8ZM12 -20Q34 -22 38 -46Q14 -42 12 -20Z" fill={ink('pine')} />
    <Blossom x={-28} y={-56} r={14} colour="bow-1" />
    <Blossom x={14} y={-84} r={16} colour="bow-6" />
    <Blossom x={52} y={-40} r={13} colour="bow-2" />
  </>
)
const Dish = () => (
  <>
    <Shade x={8} rx={56} ry={9} />
    <path d="M-22 6L4 -46L34 6Z" fill={ink('hull-shade')} />
    <path d="M-8 6L4 -20L18 6Z" fill={ink('shade')} />
    <path d="M-38 -92C-54 -50 -10 -16 42 -34Z" fill={ink('hull')} />
    <path d="M-20 -46C-6 -28 18 -26 42 -34L20 -48Z" fill={ink('hull-shade')} />
    <path d="M-38 -92L42 -34" stroke={ink('sail')} strokeWidth="6" strokeLinecap="round" />
    <path d="M2 -63L30 -92" stroke={ink('hull-shade')} strokeWidth="5" strokeLinecap="round" />
    <circle cx="32" cy="-94" r="7" fill={ink('fin')} />
  </>
)

/* Small things: 68 wide and 58 high at the most. */

const Pinwheel = () => (
  <>
    <Shade x={2} rx={16} ry={4} />
    <path d="M0 4V-34" stroke={ink('trunk')} strokeWidth="4" strokeLinecap="round" />
    <g transform="translate(0 -36) rotate(14)">
      {['silk', 'fin', 'silk', 'fin'].map((colour, i) => <path key={i} transform={`rotate(${i * 90})`} d="M0 0V-21Q15 -19 13 -6Z" fill={ink(colour)} />)}
      <circle r="3.5" fill={ink('sail')} />
    </g>
  </>
)
const Tumbleweed = () => (
  <>
    <Shade x={4} rx={26} />
    <circle cy="-17" r="21" fill={ink('dust-shade')} />
    <g stroke={ink('trunk')} strokeWidth="3" fill="none" strokeLinecap="round">
      <circle cy="-17" r="20" />
      <path d="M-18 -24Q0 -40 16 -28M-19 -12Q4 -30 20 -14M-12 -2Q-8 -28 8 -36M12 -2Q14 -22 -4 -36M-16 -6Q4 2 17 -8" />
    </g>
  </>
)
const StrawHat = () => (
  <>
    <ellipse cx="4" cy="3" rx="32" ry="7" fill={ink('shade')} />
    <g transform="rotate(-9)">
      <ellipse cy="-4" rx="32" ry="9" fill={ink('dust')} />
      <path d="M-17 -6C-17 -34 -8 -30 0 -28C8 -30 17 -34 17 -6Q0 2 -17 -6Z" fill={ink('dust')} />
      <path d="M6 -29C14 -32 17 -26 17 -6Q12 -3 6 -2Z" fill={ink('dust-shade')} />
      <path d="M-17 -13Q0 -6 17 -13V-6Q0 2 -17 -6Z" fill={ink('twist')} />
    </g>
  </>
)
const Crate = () => (
  <>
    <Shade x={5} rx={30} />
    <path d="M-24 4L-28 -28L8 -32L12 2Z" fill={ink('basket')} />
    <path d="M8 -32L26 -38L29 -6L12 2Z" fill={ink('basket-shade')} />
    <path d="M-28 -28L-10 -36L26 -38L8 -32Z" fill={ink('sail-shade')} />
    <path d="M-22 -22L7 -5M-21 -2L4 -27" stroke={ink('basket-shade')} strokeWidth="4" />
  </>
)

const Penguin = () => (
  <>
    <Shade x={3} rx={20} ry={5} />
    <path d="M-12 4H-2M3 4H13" stroke={ink('nose')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-15 -34L-24 -12M15 -34L24 -12" stroke={ink('silk-dusk')} strokeWidth="7" strokeLinecap="round" />
    <path d="M0 -56C14 -56 15 -44 16 -34C20 -18 18 2 0 2C-18 2 -20 -18 -16 -34C-15 -44 -14 -56 0 -56Z" fill={ink('silk-dusk')} />
    <path d="M0 -36C9 -36 13 -22 12 -12C11 -2 6 0 0 0C-6 0 -11 -2 -12 -12C-13 -22 -9 -36 0 -36Z" fill={ink('foam')} />
    <circle cx="-5" cy="-45" r="3.4" fill={ink('foam')} />
    <circle cx="6" cy="-45" r="3.4" fill={ink('foam')} />
    <circle cx="-4.5" cy="-45" r="1.5" fill={ink('silk-dusk')} />
    <circle cx="6.5" cy="-45" r="1.5" fill={ink('silk-dusk')} />
    <path d="M-4 -40H6L1 -33Z" fill={ink('nose')} />
  </>
)
const Sledge = () => (
  <>
    <Shade x={2} rx={34} ry={5} />
    <path d="M-30 -22C-36 -16 -34 2 -22 2H32M-14 2V-14M16 2V-14" stroke={ink('trunk')} strokeWidth="4.5" strokeLinecap="round" fill="none" />
    <path d="M-26 -20H28V-12H-26Z" fill={ink('fin')} />
    <path d="M-10 -20V-38H18V-20Z" fill={ink('basket')} />
    <path d="M4 -20V-38" stroke={ink('sail')} strokeWidth="4" />
  </>
)
/** How cold is it? */
const Thermometer = () => (
  <>
    <Shade x={4} rx={24} />
    <path d="M-24 5Q-20 -8 0 -9Q20 -8 26 5Q0 10 -24 5Z" fill={ink('foam')} />
    <path d="M-13 -58H13V-4H-13Z" fill={ink('basket')} />
    <path d="M0 -50V-16" stroke={ink('foam')} strokeWidth="9" strokeLinecap="round" />
    <path d="M0 -30V-16" stroke={ink('fin')} strokeWidth="5" strokeLinecap="round" />
    <circle cy="-14" r="6.5" fill={ink('fin')} />
  </>
)
const Ice = () => (
  <>
    <Shade x={5} rx={30} />
    <IceBlock />
  </>
)

const Pickaxe = () => (
  <>
    <Shade x={4} rx={28} />
    <path d="M-26 5C-28 -8 -16 -18 -4 -16C10 -16 16 -6 16 5Q-6 10 -26 5Z" fill={ink('rock')} />
    <path d="M0 -16C12 -14 16 -6 16 5Q8 7 0 7C8 0 8 -8 0 -16Z" fill={ink('rock-shade')} />
    <path d="M-10 -12L18 -48" stroke={ink('basket')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-8 -50C8 -56 30 -44 33 -22C24 -36 10 -44 -8 -50Z" fill={ink('hull')} stroke={ink('hull')} strokeWidth="4" strokeLinejoin="round" />
  </>
)
const Lantern = () => (
  <>
    <Shade x={4} rx={20} ry={5} />
    <path d="M-10 -40C-10 -58 10 -58 10 -40" stroke={ink('hull-shade')} strokeWidth="3.5" fill="none" />
    <path d="M-13 -32H13L15 -4H-15Z" fill={ink('sail')} />
    <path d="M0 -26C10 -16 8 -6 0 -6C-8 -6 -10 -14 0 -26Z" fill={ink('nose')} />
    <path d="M-11 -42H11L16 -32H-16ZM-17 -6H17V3H-17Z" fill={ink('silk-dusk')} />
  </>
)
const Helmet = () => (
  <>
    <Shade x={4} rx={32} />
    <path d="M-24 -4C-26 -26 -14 -38 0 -38C14 -38 26 -26 24 -4Z" fill={ink('fin')} />
    <path d="M6 -37C18 -34 26 -22 24 -4H12C16 -18 14 -30 6 -37Z" fill={ink('fin-shade')} />
    <path d="M-32 -2C-30 -10 30 -10 32 -2Q0 6 -32 -2Z" fill={ink('fin-shade')} />
    <circle cx="-4" cy="-24" r="9" fill={ink('hull-shade')} />
    <circle cx="-4" cy="-24" r="6" fill={ink('sail')} />
  </>
)
const Barrel = () => (
  <>
    <Shade x={5} rx={26} />
    <path d="M-17 -44H17Q26 -20 17 3Q0 9 -17 3Q-26 -20 -17 -44Z" fill={ink('basket')} />
    <path d="M6 -44H17Q26 -20 17 3Q12 6 6 6Q14 -20 6 -44Z" fill={ink('basket-shade')} />
    <path d="M-20 -31Q0 -25 20 -31M-20 -9Q0 -3 20 -9" stroke={ink('hull-shade')} strokeWidth="5" fill="none" />
    <ellipse cy="-44" rx="17" ry="5.5" fill={ink('trunk')} />
  </>
)

const Suitcase = () => (
  <>
    <Shade x={5} rx={32} />
    <path d="M-9 -34V-42H11V-34" stroke={ink('basket-shade')} strokeWidth="4.5" strokeLinejoin="round" fill="none" />
    <path d="M-27 4V-34H29V4Z" fill={ink('bow-1')} />
    <path d="M14 4V-34H29V4Z" fill={ink('fin-shade')} />
    <path d="M-16 4V-34M18 4V-34" stroke={ink('silk-pale')} strokeWidth="5" />
    <circle cx="1" cy="-15" r="7" fill={ink('silk')} />
  </>
)
const PaperPlane = () => (
  <>
    <Shade x={2} rx={24} ry={5} />
    <g transform="translate(0 -12)">
      <path d="M-33 -18L33 -38L2 4Z" fill={ink('foam')} />
      <path d="M-33 -18L33 -38L-10 -10Z" fill={ink('puff-shade')} />
      <path d="M-10 -10L33 -38L-6 6Z" fill={ink('silk')} />
    </g>
  </>
)
const PicnicBasket = () => (
  <>
    <Shade x={5} rx={32} />
    <path d="M-22 -28C-20 -62 22 -62 24 -28" stroke={ink('basket-shade')} strokeWidth="5" fill="none" />
    <path d="M-28 -28H30L24 4H-22Z" fill={ink('basket')} />
    <path d="M14 -28H30L24 4H12Z" fill={ink('basket-shade')} />
    <path d="M-25 -12H27" stroke={ink('trunk')} strokeWidth="3" />
    <path d="M-31 -32H33V-24L24 -14L14 -24L4 -14L-6 -24L-16 -14L-31 -25Z" fill={ink('silk-pale')} />
    <path d="M-31 -32H33V-28H-31Z" fill={ink('bow-1')} />
  </>
)
const Compass = () => (
  <>
    <Shade x={5} rx={28} />
    <circle cy="-50" r="6" stroke={ink('basket-shade')} strokeWidth="4" fill="none" />
    <circle cy="-21" r="25" fill={ink('basket')} />
    <circle cy="-21" r="19" fill={ink('silk-pale')} />
    <path d="M-11 -9L-4 -25L4 -17Z" fill={ink('silk')} />
    <path d="M11 -33L-4 -25L4 -17Z" fill={ink('bow-1')} />
  </>
)

const PottedFlower = () => (
  <>
    <Shade x={4} rx={20} ry={5} />
    <path d="M0 -16V-38M0 -20Q12 -20 14 -32Q2 -32 0 -20Z" stroke={ink('pine')} strokeWidth="4" fill={ink('pine')} strokeLinejoin="round" />
    <Blossom x={0} y={-42} r={8.5} colour="bow-1" />
    <path d="M-15 -18H15L10 4H-10Z" fill={ink('basket')} />
    <path d="M-18 -21H18V-13H-18Z" fill={ink('basket-shade')} />
  </>
)
const PaintBucket = () => (
  <>
    <Shade x={6} rx={30} />
    <path d="M-19 -32Q0 -62 19 -32" stroke={ink('hull-shade')} strokeWidth="3.5" fill="none" />
    <path d="M-20 -32H20L17 2Q0 8 -17 2Z" fill={ink('hull')} />
    <path d="M8 -32H20L17 2Q12 5 6 5Z" fill={ink('hull-shade')} />
    <ellipse cy="-32" rx="20" ry="6" fill={ink('bow-5')} />
    <path d="M-20 -32C-14 -26 -12 -26 -11 -12Q-7 -6 -4 -14Q-3 -22 0 -16Q4 -12 6 -26Z" fill={ink('bow-5')} />
    <path d="M22 3L32 -12" stroke={ink('basket')} strokeWidth="5" strokeLinecap="round" />
    <path d="M14 8L20 -2L26 2L22 9Z" fill={ink('bow-1')} />
  </>
)
const Butterfly = () => (
  <>
    <Shade x={2} rx={18} ry={4} />
    <g transform="translate(0 -30) rotate(12)">
      <path d="M0 0C-8 -26 -32 -24 -28 -6C-26 4 -8 6 0 0ZM0 0C8 -26 32 -24 28 -6C26 4 8 6 0 0Z" fill={ink('bow-6')} />
      <path d="M0 0C-16 0 -26 10 -17 18C-8 22 -2 10 0 0ZM0 0C16 0 26 10 17 18C8 22 2 10 0 0Z" fill={ink('bow-2')} />
      <circle cx="-18" cy="-10" r="4" fill={ink('puff')} />
      <circle cx="18" cy="-10" r="4" fill={ink('puff')} />
      <path d="M0 -10V14M0 -10L-6 -20M0 -10L6 -20" stroke={ink('silk-dusk')} strokeWidth="4" strokeLinecap="round" />
    </g>
  </>
)
const WateringCan = () => (
  <>
    <Shade x={2} rx={30} />
    <path d="M10 -28C34 -36 36 -2 14 -4" stroke={ink('silk-dusk')} strokeWidth="5" fill="none" />
    <path d="M-10 -6L-28 -30" stroke={ink('silk-dusk')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-34 -28L-22 -38L-20 -32L-30 -24Z" fill={ink('silk')} />
    <path d="M-13 -32H15L18 3Q1 8 -16 3Z" fill={ink('silk')} />
    <path d="M5 -32H15L18 3Q12 5 5 6Z" fill={ink('silk-dusk')} />
  </>
)

const Footprints = () => (
  <g fill={ink('form-shade')}>
    {[[-22, 3], [-10, -8], [6, -4], [18, -15]].map(([x, y]) => <path key={x} transform={`translate(${x} ${y})`} d="M-7 0C-8 -4 2 -5 3 -1C3 3 -6 4 -7 0ZM4 -2C4 -4 9 -4 9 -2C9 1 4 1 4 -2Z" />)}
  </g>
)
const MoonRocks = () => (
  <>
    <Shade x={4} rx={32} />
    <path d="M-30 4L-26 -14L-10 -24L6 -14L10 5Z" fill={ink('rock')} />
    <path d="M-10 -24L6 -14L10 5H-4L-2 -10Z" fill={ink('rock-shade')} />
    <path d="M12 6L16 -7L26 -8L32 5Z" fill={ink('rim')} />
  </>
)
/** Listens for quakes. */
const Instrument = () => (
  <>
    <Shade x={4} rx={26} />
    <path d="M-16 -8L-24 4M16 -8L24 4M0 -8V6" stroke={ink('hull-shade')} strokeWidth="4" strokeLinecap="round" />
    <path d="M12 -30V-52" stroke={ink('hull-shade')} strokeWidth="3" strokeLinecap="round" />
    <circle cx="12" cy="-53" r="4" fill={ink('fin')} />
    <path d="M-20 -32H20V-7H-20Z" fill={ink('hull')} />
    <path d="M-15 -27H8V-12H-15Z" fill={ink('window')} />
    <path d="M-13 -19H-8L-5 -25L-1 -14L2 -19H6" stroke={ink('window-light')} strokeWidth="2.5" strokeLinejoin="round" fill="none" />
    <circle cx="14" cy="-20" r="3" fill={ink('fin')} />
  </>
)
const LittleCrater = () => (
  <>
    <ellipse cy="-3" rx="32" ry="12" fill={ink('form')} />
    <ellipse cy="-2" rx="26" ry="8.5" fill={ink('form-shade')} />
  </>
)

export const JUPITER_DETAILS: Partial<Record<string, LandDetails>> = {
  tornado: { landmarks: { arch: WindTurbine, pool: BrokenFence, crystals: HayBales }, small: [Pinwheel, Tumbleweed, StrawHat, Crate] },
  geyser: { landmarks: { pool: FishingHole, crystals: Igloo }, small: [Penguin, Ice, Sledge, Thermometer] },
  crystals: { landmarks: { arch: Winch, crystals: Geode }, small: [Lantern, Pickaxe, Barrel, Helmet] },
  balloon: { landmarks: { arch: TicketStand, pool: LandingPad, crystals: Telescope }, small: [Suitcase, PaperPlane, PicnicBasket, Compass] },
  rainbow: { landmarks: { arch: Prism, crystals: TallFlowers }, small: [PottedFlower, Butterfly, PaintBucket, WateringCan] },
  moon: { landmarks: { arch: Rover, pool: IceCrater, crystals: Dish }, small: [MoonRocks, Instrument, Footprints, LittleCrater] },
}
