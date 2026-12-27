/* What Saturn's islands have of their own from inside (stoa-frontend#859), by land: see `landDetails.ts`. */
import { ink } from '@/features/chapter/island/drawings'
import type { LandDetails } from '@/features/chapter/island/landDetails'
import { Cactus, Pine } from '@/features/starmap/islands/scenery'

const Boulders = () => (
  <>
    <ellipse cx="4" cy="5" rx="32" ry="6" fill={ink('shade')} />
    <path d="M-30 5C-32 -12 -20 -24 -6 -22C8 -22 14 -8 13 5Z" fill={ink('rock')} />
    <path d="M-6 -22C8 -22 14 -8 13 5H0C3 -8 2 -16 -6 -22Z" fill={ink('rock-shade')} />
    <path d="M10 7C10 -4 17 -10 23 -9C30 -8 33 0 32 7Z" fill={ink('rock')} />
  </>
)
const Firs = () => (
  <>
    <g transform="translate(-13 0) scale(.5)"><Pine /></g>
    <g transform="translate(14 6) scale(.36)"><Pine /></g>
  </>
)
const Snowman = () => (
  <>
    <ellipse cx="6" cy="5" rx="26" ry="6" fill={ink('shade')} />
    <circle cy="-10" r="17" fill={ink('snow')} />
    <path d="M7 -25a17 17 0 0 1 0 30a22 22 0 0 0 0 -30Z" fill={ink('snow-shade')} />
    <circle cy="-36" r="12" fill={ink('snow')} />
    <path d="M-12 -28Q0 -20 13 -28L12 -23Q0 -16 -12 -23Z" fill={ink('fin')} />
    <path d="M9 -26L16 -14L10 -13L5 -24Z" fill={ink('fin-shade')} />
    <circle cx="-5" cy="-39" r="1.8" fill={ink('button-edge')} />
    <circle cx="4" cy="-39" r="1.8" fill={ink('button-edge')} />
    <path d="M0 -36L11 -33L0 -32Z" fill={ink('nose')} />
    <path d="M-8 -47H8V-58H-8ZM-12 -47H12V-44H-12Z" fill={ink('trunk')} />
  </>
)
const SmallCactus = () => <g transform="scale(.56)"><Cactus /></g>

const Shade = ({ x = 4, rx = 30 }: { x?: number; rx?: number }) => <ellipse cx={x} cy="4" rx={rx} ry="6" fill={ink('shade')} />

/** A log hut with snow on its roof. */
export const Cabin = () => (
  <>
    <ellipse cx="10" cy="4" rx="66" ry="10" fill={ink('shade')} />
    <path d="M-46 0V-40H22V0Z" fill={ink('cone')} />
    <path d="M22 0V-40L36 -58L52 -40V-6Z" fill={ink('cone-shade')} />
    <path d="M-46 -28H22M-46 -14H22" stroke={ink('cone-shade')} strokeWidth="3" />
    <path d="M-56 -36L-38 -72H34L22 -36Z" fill={ink('snow')} />
    <path d="M22 -36L34 -72L60 -36L52 -32L36 -58Z" fill={ink('snow-shade')} />
    <path d="M-28 -66V-86H-14V-66Z" fill={ink('cone-shade')} />
    <path d="M-20 0V-24H-2V0Z" fill={ink('trunk')} />
    <path d="M4 -26H16V-14H4Z" fill={ink('bolt')} />
  </>
)
/** A hot spring in a mound of stones, steaming. */
export const HotSpring = () => (
  <>
    <ellipse cx="6" cy="4" rx="74" ry="14" fill={ink('shade')} />
    <path d="M-70 2C-66 -22 -46 -34 0 -34C46 -34 66 -22 70 2Q0 18 -70 2Z" fill={ink('rock')} />
    <path d="M24 -32C54 -28 66 -18 70 2Q44 11 14 12C38 0 40 -18 24 -32Z" fill={ink('rock-shade')} />
    <ellipse cy="-30" rx="42" ry="11" fill={ink('pool-rim')} />
    <ellipse cy="-28" rx="35" ry="8" fill={ink('water-light')} />
    <path d="M-16 -42q-9 -10 0 -20t0 -20M4 -44q-9 -12 0 -23t0 -23M22 -42q-9 -9 0 -18t0 -18" stroke={ink('sail')} strokeWidth="6" strokeLinecap="round" fill="none" opacity=".75" />
  </>
)
/** A straw hut on stilts. */
export const StiltHut = () => (
  <>
    <ellipse cx="8" cy="4" rx="54" ry="9" fill={ink('shade')} />
    <path d="M-34 2V-34M-6 4V-34M34 2V-34" stroke={ink('trunk')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-44 -30H46V-22H-44Z" fill={ink('trunk')} />
    <path d="M-32 -30V-58H34V-30Z" fill={ink('sail-shade')} />
    <path d="M-10 -30V-52H8V-30Z" fill={ink('trunk')} />
    <path d="M-50 -52L-6 -92L52 -52Q0 -44 -50 -52Z" fill={ink('boat')} />
    <path d="M-6 -92L52 -52Q34 -48 16 -48Q18 -74 -6 -92Z" fill={ink('boat-shade')} />
  </>
)
/** A fair-weather cloud: no rain in this one. */
export const FairCloud = () => (
  <g transform="translate(0 -40)">
    <path d="M-62 20C-84 20 -84 -8 -62 -10C-60 -34 -28 -42 -14 -26C4 -44 40 -34 40 -8C64 -12 72 20 48 20Z" fill={ink('form-shade')} />
    <path d="M-66 12C-82 8 -80 -10 -62 -12C-60 -36 -28 -44 -14 -28C2 -44 34 -36 34 -12C50 -14 58 2 46 10Z" fill={ink('form')} />
  </g>
)

const Sandcastle = () => (
  <>
    <ellipse cx="8" cy="4" rx="80" ry="12" fill={ink('shade')} />
    <path d="M-62 4V-52H-54V-60H-44V-52H-34V-60H-24V-52H-16V-34H18V-74H26V-84H36V-74H46V-84H56V-74H64V4Z" fill={ink('pool-rim')} />
    <path d="M-28 -52H-16V-34H-4V4H-28ZM46 -84H56V-74H64V4H46Z" fill={ink('rock')} />
    <path d="M-8 4V-10Q2 -22 12 -10V4Z" fill={ink('rock-shade')} />
    <path d="M40 -84V-112" stroke={ink('trunk')} strokeWidth="4" strokeLinecap="round" />
    <path d="M42 -112L66 -103L42 -94Z" fill={ink('fin')} />
  </>
)
const Tent = () => (
  <>
    <ellipse cx="12" cy="4" rx="62" ry="10" fill={ink('shade')} />
    <path d="M-50 2L0 -76L22 6Z" fill={ink('sail')} />
    <path d="M0 -76L22 6L72 -6Z" fill={ink('sail-shade')} />
    <path d="M-22 4L0 -56L8 5Z" fill={ink('fin-shade')} />
    <path d="M-34 -23L-28 -32L12 -31L15 -20ZM12 -31L36 -40L46 -30L15 -20Z" fill={ink('fin')} />
  </>
)
const LavaPool = () => (
  <>
    <ellipse rx="90" ry="35" fill={ink('pool-rim')} />
    <ellipse cy="2" rx="78" ry="28" fill={ink('vent')} />
    <ellipse cy="6" rx="72" ry="22" fill={ink('lava')} />
    <path d="M-44 6q12 -8 24 0t24 0M6 16q10 -6 20 0t20 0" stroke={ink('lava-light')} strokeWidth="5" strokeLinecap="round" fill="none" />
    <circle cx="34" cy="0" r="6" fill={ink('lava-light')} />
  </>
)
const Umbrella = () => (
  <>
    <ellipse cx="8" cy="4" rx="54" ry="9" fill={ink('shade')} />
    <path d="M0 -96V-4Q0 8 -10 8Q-18 8 -18 0" stroke={ink('trunk')} strokeWidth="6" strokeLinecap="round" fill="none" />
    <path d="M-72 -48C-66 -92 -30 -106 0 -106C30 -106 66 -92 72 -48Q60 -58 48 -48Q36 -58 24 -48Q12 -58 0 -48Q-12 -58 -24 -48Q-36 -58 -48 -48Q-60 -58 -72 -48Z" fill={ink('fin')} />
    <path d="M0 -106C30 -106 66 -92 72 -48Q60 -58 48 -48C46 -76 30 -98 0 -106ZM0 -106C-14 -90 -24 -74 -24 -48Q-12 -58 0 -48Q12 -58 24 -48C24 -74 14 -90 0 -106Z" fill={ink('fin-shade')} />
    <path d="M0 -106V-114" stroke={ink('trunk')} strokeWidth="5" strokeLinecap="round" />
  </>
)
const Lander = () => (
  <>
    <ellipse cx="8" cy="4" rx="76" ry="12" fill={ink('shade')} />
    <path d="M-26 -34L-58 0M26 -34L58 0M0 -30V2" stroke={ink('hull-shade')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-68 2H-48M48 2H68M-10 4H10" stroke={ink('hull')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-40 -28L-32 -54H32L40 -28Z" fill={ink('fin')} />
    <path d="M10 -28L14 -54H32L40 -28Z" fill={ink('fin-shade')} />
    <path d="M-30 -54C-32 -84 -18 -98 0 -98C18 -98 32 -84 30 -54Z" fill={ink('hull')} />
    <path d="M6 -98C22 -96 32 -82 30 -54H12C20 -72 18 -88 6 -98Z" fill={ink('hull-shade')} />
    <circle cx="-6" cy="-74" r="11" fill={ink('window')} />
    <path d="M-12 -78Q-6 -84 0 -80" stroke={ink('window-light')} strokeWidth="3" strokeLinecap="round" fill="none" />
  </>
)

const Crab = () => (
  <>
    <Shade x={2} rx={26} />
    <path d="M-20 -6L-30 2M-14 -2L-20 6M20 -6L30 2M14 -2L20 6M-18 -14L-28 -24M18 -14L28 -24" stroke={ink('fin-shade')} strokeWidth="4" strokeLinecap="round" />
    <ellipse cy="-10" rx="22" ry="14" fill={ink('fin')} />
    <path d="M-34 -26a8 8 0 1 0 12 -8l-3 7l-3 -8ZM34 -26a8 8 0 1 1 -12 -8l3 7l3 -8Z" fill={ink('fin')} />
    <circle cx="-7" cy="-26" r="5" fill={ink('sail')} />
    <circle cx="7" cy="-26" r="5" fill={ink('sail')} />
    <circle cx="-6" cy="-26" r="2.2" fill={ink('button-edge')} />
    <circle cx="8" cy="-26" r="2.2" fill={ink('button-edge')} />
  </>
)
const Bucket = () => (
  <>
    <Shade />
    <path d="M-18 -30Q-6 -56 14 -30" stroke={ink('sail-shade')} strokeWidth="3.5" fill="none" />
    <path d="M-20 -30H16L11 4Q-2 9 -15 4Z" fill={ink('water')} />
    <path d="M4 -30H16L11 4Q6 6 2 6Z" fill={ink('water-deep')} />
    <ellipse cx="-2" cy="-30" rx="18" ry="6" fill={ink('pool-rim')} />
    <path d="M22 4L29 -34" stroke={ink('trunk')} strokeWidth="4" strokeLinecap="round" />
    <path d="M17 2L20 -14L30 -12L27 5Q21 8 17 2Z" fill={ink('fin')} />
  </>
)
const Ball = () => (
  <>
    <Shade />
    <circle cy="-20" r="24" fill={ink('sail')} />
    <path d="M0 -44C-22 -36 -26 -14 -14 1A24 24 0 0 1 0 -44ZM0 -44C20 -36 24 -10 10 2A24 24 0 0 0 0 -44Z" fill={ink('fin')} />
    <path d="M0 -44C8 -30 8 -8 0 4A24 24 0 0 0 10 2C24 -10 20 -36 0 -44Z" fill={ink('water')} />
  </>
)
const Toadstools = () => (
  <>
    <Shade />
    <path d="M-12 4Q-9 -14 -12 -24H4Q2 -14 5 4Q-4 8 -12 4Z" fill={ink('sail')} />
    <path d="M-30 -20Q-28 -48 -4 -48Q20 -48 22 -20Q-4 -12 -30 -20Z" fill={ink('fin')} />
    <path d="M2 -48Q20 -44 22 -20Q14 -17 4 -16Q14 -34 2 -48Z" fill={ink('fin-shade')} />
    <circle cx="-14" cy="-32" r="4.5" fill={ink('sail')} />
    <circle cx="2" cy="-38" r="3.6" fill={ink('sail')} />
    <path d="M18 5L20 -6H26L28 5Z" fill={ink('sail-shade')} />
    <path d="M12 -5Q14 -18 23 -18Q33 -18 34 -5Q23 -1 12 -5Z" fill={ink('fin')} />
  </>
)
const Puddle = () => (
  <>
    <ellipse cy="-2" rx="33" ry="11" fill={ink('pool-wall')} />
    <ellipse cy="0" rx="30" ry="8.5" fill={ink('water-light')} />
    <path d="M-12 0a12 3.6 0 0 1 24 0M-4 -14V-6M10 -20V-12" stroke={ink('water-line')} strokeWidth="3" strokeLinecap="round" fill="none" />
  </>
)
const Boots = () => (
  <>
    <Shade />
    <path d="M-24 -38H-8V-12Q2 -10 3 2Q-10 6 -24 2Z" fill={ink('water')} />
    <path d="M2 -42H18V-14Q30 -12 31 0Q16 5 2 0Z" fill={ink('water-deep')} />
    <path d="M-26 -40H-6V-33H-26ZM0 -44H20V-37H0Z" fill={ink('sail')} />
  </>
)
const Vent = () => (
  <>
    <Shade />
    <path d="M-28 4C-20 -4 -14 -18 -12 -24H12C14 -18 20 -4 28 4Q0 11 -28 4Z" fill={ink('rock')} />
    <path d="M4 -24H12C14 -18 20 -4 28 4Q18 8 6 8C14 -4 12 -16 4 -24Z" fill={ink('rock-shade')} />
    <ellipse cy="-24" rx="12" ry="4" fill={ink('vent')} />
    <path d="M-3 -30q-6 -6 0 -13t0 -13M7 -30q-5 -5 0 -10t0 -10" stroke={ink('sail')} strokeWidth="4.5" strokeLinecap="round" fill="none" opacity=".7" />
  </>
)
const LavaStone = () => (
  <>
    <Shade />
    <path d="M-28 4L-22 -20L-2 -32L20 -20L28 4Q0 12 -28 4Z" fill={ink('cone-shade')} />
    <path d="M-20 0L-10 -12L-2 -4L8 -18L14 -6" stroke={ink('lava')} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </>
)
const LittleCrater = () => (
  <>
    <ellipse cy="-3" rx="32" ry="12" fill={ink('pool-rim')} />
    <ellipse cy="-2" rx="26" ry="8.5" fill={ink('pool-wall')} />
  </>
)

export const SATURN_DETAILS: Partial<Record<string, LandDetails>> = {
  ice: { small: [Firs, Snowman, Boulders] },
  sea: { landmarks: { arch: Sandcastle, crystals: null }, small: [Crab, Bucket, Ball, Boulders] },
  volcano: { landmarks: { pool: LavaPool }, small: [Vent, LavaStone, Boulders] },
  dunes: { landmarks: { crystals: Tent }, small: [SmallCactus, Boulders] },
  cloud: { landmarks: { arch: Umbrella, crystals: null }, small: [Toadstools, Puddle, Boots] },
  moon: { landmarks: { arch: Lander }, small: [LittleCrater, Boulders] },
}
