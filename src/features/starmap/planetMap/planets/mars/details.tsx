/*
 * What Mars's islands have of their own from inside (stoa-frontend#859), by
 * land: see `chapter/island/landDetails.ts`. The first small thing of a land
 * comes up most often, so that is its plainest.
 */
import { ink } from '@/features/chapter/island/drawings'
import type { LandDetails } from '@/features/chapter/island/landDetails'

const Shade = ({ x = 4, y = 4, rx = 30, ry = 6 }: { x?: number; y?: number; rx?: number; ry?: number }) => <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={ink('shade')} />

/** The climbers' tent. */
const Tent = () => (
  <>
    <Shade x={10} rx={76} ry={12} />
    <path d="M-68 2C-62 -50 -36 -80 0 -80C36 -80 62 -50 68 2Q0 14 -68 2Z" fill={ink('cloth')} />
    <path d="M0 -80C36 -80 62 -50 68 2Q50 7 30 8C34 -30 24 -62 0 -80Z" fill={ink('cloth-shade')} />
    <path d="M-34 7C-32 -26 -20 -48 -4 -54C12 -48 20 -26 20 8Q-8 10 -34 7Z" fill={ink('lens')} />
    <path d="M-4 -54C-10 -30 -22 -8 -34 7C-32 -26 -20 -48 -4 -54Z" fill={ink('hull')} />
    <path d="M-66 -6L-80 6M66 -6L82 6" stroke={ink('hull')} strokeWidth="3" strokeLinecap="round" />
  </>
)
/** A hole a stone has made, the stone still in it. */
const Crater = () => (
  <>
    <ellipse rx="90" ry="34" fill={ink('pool-rim')} />
    <ellipse cy="2" rx="76" ry="26" fill={ink('wall-shade')} />
    <path d="M-76 2a76 26 0 0 0 152 0a76 15 0 0 1 -152 0Z" fill={ink('wall')} />
    <path d="M-16 12L-12 -6L4 -12L20 -4L22 12Q4 18 -16 12Z" fill={ink('rock')} />
    <path d="M4 -12L20 -4L22 12Q14 15 6 15Z" fill={ink('rock-shade')} />
  </>
)
/** Ore on rails. */
const MineCart = () => (
  <>
    <path d="M-88 22H88M-88 32H88" stroke={ink('strut')} strokeWidth="4" strokeLinecap="round" />
    <path d="M-72 18V36M-40 18V36M-8 18V36M24 18V36M56 18V36" stroke={ink('post')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-38 -14L-24 -32L-6 -26L8 -36L26 -28L40 -14Z" fill={ink('cliff-top')} />
    <path d="M8 -36L26 -28L40 -14H12Z" fill={ink('cliff')} />
    <path d="M-48 -16H50L38 14H-36Z" fill={ink('crate')} />
    <path d="M22 -16H50L38 14H20Z" fill={ink('crate-shade')} />
    <path d="M-50 -16H52" stroke={ink('hull')} strokeWidth="5" strokeLinecap="round" />
    {[-20, 22].map((x) => <g key={x}><circle cx={x} cy="18" r="11" fill={ink('tyre')} /><circle cx={x} cy="18" r="4" fill={ink('hull-dim')} /></g>)}
  </>
)
const CableReel = () => (
  <>
    <Shade x={14} rx={56} ry={10} />
    <ellipse cx="38" cy="-40" rx="26" ry="44" fill={ink('plank-shade')} />
    <path d="M-12 -70H38C50 -66 50 -14 38 -10H-12Z" fill={ink('cloth')} />
    <path d="M4 -70C14 -60 14 -20 4 -10M18 -70C28 -60 28 -20 18 -10M32 -70C42 -60 42 -20 32 -10" stroke={ink('cloth-shade')} strokeWidth="3.5" fill="none" />
    <ellipse cx="-12" cy="-40" rx="28" ry="46" fill={ink('plank')} />
    <path d="M-12 -86V6M-38 -40H14" stroke={ink('plank-shade')} strokeWidth="3" />
    <ellipse cx="-12" cy="-40" rx="8" ry="13" fill={ink('post')} />
  </>
)
/** Salad on shelves. */
const PlantRack = () => (
  <>
    <Shade x={10} rx={76} ry={11} />
    <path d="M-62 4V-104M62 4V-104" stroke={ink('hull-dim')} strokeWidth="7" strokeLinecap="round" />
    <path d="M-66 -104H66V-94H-66Z" fill={ink('hull')} />
    {[-54, -8].map((y) => (
      <g key={y} transform={`translate(0 ${y})`}>
        {[-40, 0, 40].map((x, i) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M0 0C-8 -6 -20 -8 -20 -22C-10 -22 -2 -14 0 0C2 -14 10 -22 20 -22C20 -8 8 -6 0 0Z" fill={ink('leaf')} />
            <path d="M0 0C-10 -12 -8 -24 0 -32C8 -24 10 -12 0 0Z" fill={ink(i === 1 ? 'leaf' : 'leaf-shade')} />
          </g>
        ))}
        <path d="M-62 -4H62V8H-62Z" fill={ink('hull')} />
        <path d="M-62 4H62V8H-62Z" fill={ink('hull-dim')} />
      </g>
    ))}
  </>
)
/** Rows of potatoes. */
const Field = () => (
  <>
    <path d="M-66 -34H66L92 34H-92Z" fill={ink('pool-rim')} />
    <path d="M-60 -29H60L82 29H-82Z" fill={ink('soil')} />
    {[-18, 3, 26].map((y, row) => (
      <g key={y}>
        <path d={`M${-58 - row * 8} ${y + 2}H${58 + row * 8}`} stroke={ink('stalk')} strokeWidth="6" strokeLinecap="round" />
        {[-1.5, -0.5, 0.5, 1.5].map((x) => (
          <g key={x} transform={`translate(${x * (32 + row * 5)} ${y}) scale(${0.62 + row * 0.1})`}>
            <path d="M0 0C-16 0 -20 -10 -18 -16C-8 -16 -2 -10 0 0Z" fill={ink('leaf')} />
            <path d="M0 0C16 0 20 -10 18 -16C8 -16 2 -10 0 0Z" fill={ink('leaf-shade')} />
            <path d="M0 0C-8 -10 -6 -18 0 -24C6 -18 8 -10 0 0Z" fill={ink('leaf')} />
          </g>
        ))}
      </g>
    ))}
  </>
)
/** Looks after the plants. */
const Gardener = () => (
  <>
    <Shade x={14} rx={50} ry={10} />
    <path d="M-26 -14H34A9 9 0 0 1 34 6H-26A9 9 0 0 1 -26 -14Z" fill={ink('tyre')} />
    <circle cx="-22" cy="-4" r="5" fill={ink('hull-dim')} />
    <circle cx="4" cy="-4" r="5" fill={ink('hull-dim')} />
    <circle cx="30" cy="-4" r="5" fill={ink('hull-dim')} />
    <path d="M-20 -14V-46Q-20 -54 -12 -54H22Q30 -54 30 -46V-14Z" fill={ink('hull')} />
    <path d="M14 -54H22Q30 -54 30 -46V-14H14Z" fill={ink('hull-dim')} />
    <path d="M-20 -40L-36 -28M30 -40L46 -32" stroke={ink('strut')} strokeWidth="6" strokeLinecap="round" />
    <path d="M42 -36H66V-18H46Z" fill={ink('cloth')} />
    <path d="M64 -24L76 -36" stroke={ink('cloth')} strokeWidth="5" strokeLinecap="round" />
    <path d="M5 -54V-64" stroke={ink('strut')} strokeWidth="6" />
    <path d="M-22 -92Q-22 -100 -14 -100H24Q32 -100 32 -92V-70Q32 -62 24 -62H-14Q-22 -62 -22 -70Z" fill={ink('hull')} />
    <path d="M-15 -92H25V-70H-15Z" fill={ink('lens')} />
    <path d="M-7 -78a5 5 0 0 1 9 0M10 -78a5 5 0 0 1 9 0" stroke={ink('dome')} strokeWidth="3.5" strokeLinecap="round" fill="none" />
  </>
)
/** On three legs, looking round the land. */
const SurveyMast = () => (
  <>
    <Shade x={10} rx={60} ry={10} />
    <path d="M0 -60L-44 4M0 -60L46 2M0 -60L6 8" stroke={ink('strut')} strokeWidth="6" strokeLinecap="round" />
    <path d="M0 -56V-88" stroke={ink('hull-dim')} strokeWidth="9" />
    <path d="M-34 -112H26V-82H-34Z" fill={ink('hull')} />
    <path d="M4 -112H26V-82H4Z" fill={ink('hull-dim')} />
    <path d="M-52 -106H-34V-88H-52Z" fill={ink('crate-shade')} />
    <ellipse cx="-52" cy="-97" rx="5" ry="9" fill={ink('lens')} />
    <path d="M-22 -28H24" stroke={ink('strut')} strokeWidth="4" />
  </>
)
/** Where the rover has been round. */
const Tracks = () => (
  <g fill="none" strokeWidth="9" strokeDasharray="7 5">
    <path d="M-92 26C-40 30 -30 -26 14 -28C54 -30 62 6 92 4" stroke={ink('track')} />
    <path d="M-86 38C-26 40 -14 -8 18 -10C48 -12 56 24 92 22" stroke={ink('track')} />
  </g>
)
/** Under its dome, the telescope looks out. */
const Observatory = () => (
  <>
    <Shade x={12} rx={74} ry={11} />
    <path d="M-54 4V-46H56V4Q0 14 -54 4Z" fill={ink('hull')} />
    <path d="M24 -46H56V4Q42 8 24 9Z" fill={ink('hull-dim')} />
    <path d="M-62 -44A62 62 0 0 1 64 -44Q0 -32 -62 -44Z" fill={ink('panel')} />
    <path d="M18 -103A62 62 0 0 1 64 -44Q48 -40 30 -39Q40 -74 18 -103Z" fill={ink('panel-shade')} />
    <path d="M-38 -86L-20 -99L6 -39Q-8 -39 -18 -40Z" fill={ink('lens')} />
    <path d="M-12 -52L-52 -100L-38 -111L4 -62Z" fill={ink('hull')} />
    <path d="M-4 -56L-45 -105L-38 -111L4 -62Z" fill={ink('hull-dim')} />
    <path d="M-12 7V-20A9 9 0 0 1 8 -20V8Z" fill={ink('door')} />
  </>
)
/** Rings and lamps, for whoever comes by air. */
const LandingPad = () => (
  <>
    <ellipse cy="5" rx="90" ry="32" fill={ink('crate-shade')} />
    <ellipse rx="90" ry="32" fill={ink('crate')} />
    <ellipse rx="66" ry="22" stroke={ink('hull')} strokeWidth="5" fill="none" />
    <ellipse rx="30" ry="10" fill={ink('fin')} />
    {[[-78, 0], [78, 0], [-40, -23], [40, -23], [-40, 23], [40, 23]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="4.5" fill={ink('dome-glint')} />)}
  </>
)
/** Painted red and white. */
const RadioMast = () => (
  <>
    <Shade x={10} rx={42} ry={8} />
    <path d="M-28 4L6 -92L40 4" stroke={ink('hull')} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" fill="none" />
    <path d="M-20 -18L-8 -52M20 -52L32 -18" stroke={ink('fin')} strokeWidth="6" />
    <path d="M-20 -18H32L-8 -52H20L-20 -18M-8 -52L12 -76" stroke={ink('hull-dim')} strokeWidth="3.5" strokeLinejoin="round" fill="none" />
    <circle cx="6" cy="-96" r="7" fill={ink('fin')} />
  </>
)
/** Two seats and four wheels. */
const Buggy = () => (
  <>
    <Shade x={8} y={2} rx={82} ry={12} />
    <circle cx="-38" cy="-24" r="17" fill={ink('tyre-far')} />
    <circle cx="52" cy="-24" r="17" fill={ink('tyre-far')} />
    <path d="M-66 -34H70L62 -18H-58Z" fill={ink('hull')} />
    <path d="M-62 -26H66L62 -18H-58Z" fill={ink('hull-dim')} />
    <path d="M-34 -36V-72H-22L-18 -46H6V-36ZM14 -36V-70H24L28 -46H46V-36Z" fill={ink('fin')} />
    <path d="M58 -34L50 -62" stroke={ink('strut')} strokeWidth="5" strokeLinecap="round" />
    <path d="M-56 -34V-96" stroke={ink('strut')} strokeWidth="4" />
    <path d="M-76 -100Q-60 -84 -40 -94Z" fill={ink('hull')} />
    {[-48, 44].map((x) => <g key={x}><circle cx={x} cy="-14" r="19" fill={ink('tyre')} /><circle cx={x} cy="-14" r="9" fill={ink('hull-dim')} /></g>)}
  </>
)
/** Someone has walked here. */
const Footprints = () => (
  <g fill={ink('form-shade')}>
    {[[-78, 22], [-50, 2], [-20, 12], [10, -10], [40, 0], [70, -22]].map(([x, y]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(66) scale(.9)`}>
        <ellipse cy="-6" rx="8" ry="12" />
        <ellipse cy="13" rx="6" ry="5.5" />
      </g>
    ))}
  </g>
)

const Boulders = () => (
  <>
    <Shade rx={32} />
    <path d="M-30 5L-28 -10L-14 -24L4 -20L14 -4L13 6Q-8 10 -30 5Z" fill={ink('rock')} />
    <path d="M-14 -24L4 -20L14 -4L13 6L-2 8L0 -8Z" fill={ink('rock-shade')} />
    <path d="M10 7L13 -4L24 -9L32 0L31 7Q20 10 10 7Z" fill={ink('rock')} />
  </>
)
const Backpack = () => (
  <>
    <Shade />
    <path d="M-26 -50H20V-40H-26Z" fill={ink('hull')} />
    <path d="M10 -50H20V-40H10Z" fill={ink('hull-dim')} />
    <path d="M-22 4V-30Q-22 -42 -10 -42H6Q18 -42 18 -30V4Q-2 9 -22 4Z" fill={ink('fin')} />
    <path d="M6 -42Q18 -42 18 -30V4Q12 6 6 7Z" fill={ink('fin-shade')} />
    <path d="M-15 -18H10V-2H-15Z" fill={ink('fin-shade')} />
    <path d="M-12 -40V-26M6 -40V-26M-15 -13H10" stroke={ink('hull')} strokeWidth="3" />
    <path d="M20 -28Q32 -20 22 -4" stroke={ink('fin-shade')} strokeWidth="4" fill="none" />
  </>
)
const Lantern = () => (
  <>
    <Shade rx={22} />
    <path d="M-11 -44A13 13 0 0 1 15 -44" stroke={ink('tyre')} strokeWidth="3.5" fill="none" />
    <path d="M-14 -44H18L14 -36H-10Z" fill={ink('cloth-shade')} />
    <path d="M-11 -36H15V-6H-11Z" fill={ink('dome-glint')} />
    <path d="M6 -36H15V-6H6Z" fill={ink('dome')} />
    <path d="M-2 -36V-6M6 -36V-6" stroke={ink('cloth-shade')} strokeWidth="2.5" />
    <path d="M-16 -6H20V4H-16Z" fill={ink('cloth')} />
  </>
)
const RopeCoil = () => (
  <>
    <Shade rx={32} />
    <path d="M-28 -10V0A28 9 0 0 0 28 0V-10Z" fill={ink('plank-shade')} />
    <ellipse cy="-11" rx="28" ry="10" fill={ink('plank')} />
    <ellipse cy="-11" rx="20" ry="6.5" stroke={ink('plank-shade')} strokeWidth="2.5" fill="none" />
    <ellipse cy="-11" rx="11" ry="3.5" fill={ink('post')} />
    <path d="M-27 -3A28 9 0 0 0 27 -3" stroke={ink('plank')} strokeWidth="3" fill="none" />
    <path d="M27 -4Q38 4 26 9" stroke={ink('plank')} strokeWidth="5" strokeLinecap="round" fill="none" />
  </>
)
const Helmet = () => (
  <>
    <Shade rx={30} />
    <path d="M-26 0C-28 -26 -14 -36 0 -36C16 -36 26 -24 26 0Z" fill={ink('fin')} />
    <path d="M6 -35C18 -32 26 -20 26 0H12C16 -14 14 -26 6 -35Z" fill={ink('fin-shade')} />
    <path d="M-32 0Q-10 -10 32 0Q28 7 0 7T-32 0Z" fill={ink('fin-shade')} />
    <circle cx="-8" cy="-20" r="9" fill={ink('hull-dim')} />
    <circle cx="-9" cy="-21" r="6" fill={ink('dome-glint')} />
  </>
)
const Seedling = () => (
  <>
    <Shade rx={24} />
    <path d="M-18 -24H18L12 4Q0 8 -12 4Z" fill={ink('fin')} />
    <path d="M6 -24H18L12 4Q8 6 3 6Z" fill={ink('fin-shade')} />
    <path d="M-21 -28H21V-20H-21Z" fill={ink('fin')} />
    <path d="M0 -28V-42" stroke={ink('leaf-shade')} strokeWidth="4" />
    <path d="M0 -38C-4 -52 -14 -56 -26 -54C-24 -42 -14 -36 0 -38Z" fill={ink('leaf')} />
    <path d="M0 -40C4 -54 14 -58 26 -56C24 -44 14 -38 0 -40Z" fill={ink('leaf-shade')} />
  </>
)
const Crate = () => (
  <>
    <Shade x={6} rx={34} />
    <path d="M-28 -30H12V5H-28Z" fill={ink('crate')} />
    <path d="M12 5V-30L30 -38V-5Z" fill={ink('crate-shade')} />
    <path d="M-28 -30L-10 -38H30L12 -30Z" fill={ink('hull')} />
    <path d="M-28 -20H12M-28 -5H12" stroke={ink('crate-shade')} strokeWidth="3" />
    <path d="M-16 -16H0V-9H-16Z" fill={ink('hull')} />
  </>
)
const WateringCan = () => (
  <>
    <Shade rx={30} />
    <path d="M-14 -32Q4 -56 20 -30M18 -26Q36 -20 18 -4" stroke={ink('cloth-shade')} strokeWidth="4.5" fill="none" />
    <path d="M-10 -8L-28 -30" stroke={ink('cloth')} strokeWidth="7" />
    <path d="M-34 -26L-22 -36L-20 -32L-31 -22Z" fill={ink('cloth-shade')} />
    <path d="M-14 -30H18L21 4Q2 9 -16 4Z" fill={ink('cloth')} />
    <path d="M8 -30H18L21 4Q14 6 8 7Z" fill={ink('cloth-shade')} />
  </>
)
const Toolbox = () => (
  <>
    <Shade x={5} rx={34} />
    <path d="M-12 -28V-38H14V-28" stroke={ink('tyre')} strokeWidth="5" strokeLinejoin="round" fill="none" />
    <path d="M-30 -28H32V5H-30Z" fill={ink('fin')} />
    <path d="M16 -28H32V5H16Z" fill={ink('fin-shade')} />
    <path d="M-30 -16H32" stroke={ink('fin-shade')} strokeWidth="3" />
    <path d="M-6 -20H8V-10H-6Z" fill={ink('hull')} />
  </>
)
/** The little helicopter that came with the rover. */
const Copter = () => (
  <>
    <Shade rx={28} />
    <path d="M-6 -20L-24 4M8 -20L26 4" stroke={ink('strut')} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M1 -28V-50" stroke={ink('strut')} strokeWidth="4" />
    <path d="M-12 -30H14V-10H-12Z" fill={ink('hull')} />
    <path d="M5 -30H14V-10H5Z" fill={ink('hull-dim')} />
    <circle cx="-4" cy="-20" r="4.5" fill={ink('lens')} />
    <path d="M-34 -40Q-14 -46 1 -40Q18 -34 34 -40Q16 -44 1 -38Q-16 -34 -34 -40Z" fill={ink('panel')} stroke={ink('panel')} strokeWidth="2.5" />
    <path d="M-30 -52L32 -48" stroke={ink('panel')} strokeWidth="5" strokeLinecap="round" />
  </>
)
const SpareWheel = () => (
  <>
    <Shade rx={28} />
    <ellipse cx="7" cy="-19" rx="22" ry="25" fill={ink('tyre-far')} />
    <ellipse cx="-2" cy="-19" rx="22" ry="25" fill={ink('tyre')} />
    <ellipse cx="-2" cy="-19" rx="13" ry="15" fill={ink('hull-dim')} />
    <path d="M-2 -33V-5M-14 -19H10M-11 -29L7 -9M7 -29L-11 -9" stroke={ink('strut')} strokeWidth="2.5" />
    <ellipse cx="-2" cy="-19" rx="4.5" ry="5" fill={ink('tyre')} />
  </>
)
const Beacon = () => (
  <>
    <Shade rx={24} />
    <path d="M-20 4L-12 -14H14L22 4Q0 9 -20 4Z" fill={ink('hull-dim')} />
    <path d="M1 -14V-36" stroke={ink('hull')} strokeWidth="6" />
    <circle cx="1" cy="-42" r="8" fill={ink('fin')} />
    <path d="M-13 -54Q-22 -42 -13 -30M15 -54Q24 -42 15 -30" stroke={ink('hull')} strokeWidth="3.5" strokeLinecap="round" fill="none" />
  </>
)
const Battery = () => (
  <>
    <Shade x={5} rx={28} />
    <path d="M-15 -42H-5V-34H-15ZM7 -42H17V-34H7Z" fill={ink('strut')} />
    <path d="M-25 -36H27V5H-25Z" fill={ink('cloth')} />
    <path d="M14 -36H27V5H14Z" fill={ink('cloth-shade')} />
    <path d="M2 -32L-12 -13H-3L-7 1L9 -18H0L5 -32Z" fill={ink('hull')} />
  </>
)
/** For the ears of whoever listens. */
const Headphones = () => (
  <>
    <Shade rx={30} />
    <path d="M-20 -14C-24 -58 24 -58 20 -14" stroke={ink('panel')} strokeWidth="7" fill="none" />
    <path d="M-28 -20H-14V4H-24Q-32 -8 -28 -20Z" fill={ink('fin')} />
    <path d="M28 -20H14V4H24Q32 -8 28 -20Z" fill={ink('fin-shade')} />
    <path d="M-14 -20H-8V4H-14ZM8 -20H14V4H8Z" fill={ink('tyre')} />
  </>
)
const LittleCrater = () => (
  <>
    <ellipse cy="-3" rx="32" ry="12" fill={ink('pool-rim')} />
    <ellipse cy="-2" rx="26" ry="8.5" fill={ink('pool-wall')} />
  </>
)
/** A stone, brought in under glass. */
const Sample = () => (
  <>
    <Shade rx={26} />
    <path d="M-20 -4V-32A20 20 0 0 1 20 -32V-4Z" fill={ink('dome')} />
    <path d="M-11 -4L-9 -18L2 -24L12 -14L12 -4Z" fill={ink('fin')} />
    <path d="M2 -24L12 -14V-4H4Z" fill={ink('fin-shade')} />
    <path d="M-13 -20V-32Q-12 -42 -4 -45" stroke={ink('dome-glint')} strokeWidth="3.5" strokeLinecap="round" fill="none" />
    <path d="M-25 -6H25V4Q0 9 -25 4Z" fill={ink('hull')} />
  </>
)

const Thermos = () => (
  <>
    <Shade x={6} rx={28} />
    <path d="M-20 -40H6V4Q-7 8 -20 4Z" fill={ink('cloth')} />
    <path d="M-3 -40H6V4Q2 6 -3 6Z" fill={ink('cloth-shade')} />
    <path d="M-17 -54H3V-40H-17Z" fill={ink('hull')} />
    <path d="M-20 -26H6V-18H-20Z" fill={ink('hull')} />
    <path d="M26 -14Q36 -14 34 -6Q32 0 25 -1" stroke={ink('hull-dim')} strokeWidth="3.5" fill="none" />
    <path d="M12 -18H28V4Q20 7 12 4Z" fill={ink('hull')} />
    <path d="M17 -24q-4 -5 0 -10t0 -9" stroke={ink('hull')} strokeWidth="3" strokeLinecap="round" fill="none" opacity=".8" />
  </>
)
const Barrel = () => (
  <>
    <Shade x={6} rx={28} />
    <path d="M-20 -42Q-28 -20 -20 2Q0 10 20 2Q28 -20 20 -42Z" fill={ink('plank-shade')} />
    <path d="M6 -40H20Q28 -20 20 2Q14 5 6 6Q12 -20 6 -40Z" fill={ink('post')} />
    <ellipse cy="-42" rx="20" ry="7" fill={ink('plank')} />
    <path d="M-24 -30Q0 -22 24 -30M-23 -8Q0 0 23 -8" stroke={ink('strut')} strokeWidth="4.5" fill="none" />
  </>
)
/** Carrots, pulled this morning. */
const Harvest = () => (
  <>
    <Shade x={4} rx={34} />
    {[-17, 1, 19].map((x, i) => (
      <g key={x} transform={`translate(${x} ${i === 1 ? -30 : -26})`}>
        <path d="M0 -6C-8 -10 -12 -18 -10 -26C-4 -22 -1 -16 0 -6C1 -16 4 -22 10 -26C12 -18 8 -10 0 -6Z" fill={ink(i === 1 ? 'leaf' : 'leaf-shade')} />
        <path d="M-9 0Q-9 -9 0 -9Q9 -9 9 0L6 12H-6Z" fill={ink('nose')} />
      </g>
    ))}
    <path d="M-30 -22H32L28 5H-26Z" fill={ink('plank')} />
    <path d="M14 -22H32L28 5H13Z" fill={ink('plank-shade')} />
    <path d="M-28 -9H30" stroke={ink('post')} strokeWidth="3" />
  </>
)
/** What the dish hears, on a screen. */
const Laptop = () => (
  <>
    <Shade x={4} rx={34} />
    <path d="M-22 -44H26V-6H-22Z" fill={ink('hull-dim')} />
    <path d="M-18 -40H22V-9H-18Z" fill={ink('lens')} />
    <path d="M-13 -24H-7L-3 -33L3 -15L8 -24H17" stroke={ink('dome')} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <path d="M-22 -6H26L33 5H-30Z" fill={ink('hull')} />
  </>
)
const IceBlock = () => (
  <>
    <Shade x={5} rx={30} />
    <path d="M-24 -26L4 -20V7L-22 1Z" fill={ink('ice')} />
    <path d="M4 -20L27 -28L26 0L4 7Z" fill={ink('ice-shade')} />
    <path d="M-24 -26L0 -35L27 -28L4 -20Z" fill={ink('dome-glint')} />
    <path d="M-16 -16L-10 -9" stroke={ink('dome-glint')} strokeWidth="3" strokeLinecap="round" />
  </>
)

export const MARS_DETAILS: Partial<Record<string, LandDetails>> = {
  olympus: { landmarks: { arch: Tent, pool: Crater, crystals: null }, small: [Boulders, Backpack, Lantern, Thermos] },
  canyon: { landmarks: { pool: MineCart, crystals: CableReel }, small: [Boulders, RopeCoil, Helmet, Barrel] },
  domes: { landmarks: { arch: PlantRack, pool: Field, crystals: Gardener }, small: [Crate, Seedling, WateringCan, Harvest] },
  rover: { landmarks: { arch: SurveyMast, pool: Tracks }, small: [Boulders, Toolbox, Copter, SpareWheel] },
  dish: { landmarks: { arch: Observatory, pool: LandingPad, crystals: RadioMast }, small: [Beacon, Battery, Headphones, Laptop] },
  moon: { landmarks: { arch: Buggy, pool: Footprints }, small: [LittleCrater, Sample, Boulders, IceBlock] },
}
