/*
 * What stands along the back of Mars's islands beside their great thing, only
 * inside (stoa-frontend#859). Each on its foot at (0, 0), about 100 units
 * high and no more than 80 to each side.
 */
import { ink } from '@/features/chapter/island/drawings'

const Shade = ({ x = 8, rx }: { x?: number; rx: number }) => <ellipse cx={x} cy="4" rx={rx} ry="10" fill={ink('shade')} />

/** Low round hills before the great mountain. */
export const Hills = () => (
  <>
    <path d="M-30 2C-14 -26 4 -54 26 -54C50 -54 64 -22 84 2Q26 16 -30 2Z" fill={ink('mount')} />
    <path d="M26 -54C50 -54 64 -22 84 2Q62 9 36 10C52 -12 48 -38 26 -54Z" fill={ink('mount-shade')} />
    <path d="M-84 6C-66 -12 -56 -32 -38 -32C-18 -32 -8 -10 10 6Q-36 18 -84 6Z" fill={ink('mount-rim')} />
    <path d="M-38 -32C-18 -32 -8 -10 10 6Q-8 12 -28 12C-16 -4 -20 -22 -38 -32Z" fill={ink('mount-foot')} />
  </>
)

/** A mast with a wind sock, a wind wheel and its little white house. */
export const WeatherStation = () => (
  <>
    <Shade rx={60} />
    <path d="M-44 2L-38 -34M-4 2L-10 -34" stroke={ink('strut')} strokeWidth="5" strokeLinecap="round" />
    <path d="M-46 -30H-2V-66H-46Z" fill={ink('hull')} />
    <path d="M-14 -30H-2V-66H-14Z" fill={ink('hull-dim')} />
    <path d="M-40 -56H-18M-40 -47H-18M-40 -38H-18" stroke={ink('strut')} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M-54 -64L-24 -80L6 -64Z" fill={ink('fin')} />
    <path d="M26 4V-104" stroke={ink('hull-dim')} strokeWidth="6" strokeLinecap="round" />
    <path d="M26 -102L48 -98V-78L26 -76Z" fill={ink('fin')} />
    <path d="M48 -98L62 -94V-81L48 -78Z" fill={ink('hull')} />
    <path d="M62 -94L78 -90V-83L62 -81Z" fill={ink('fin')} />
  </>
)

/** Striped pillars the wind has left, a broad stone on the tallest. */
export const Pillars = () => (
  <>
    <Shade rx={66} />
    <path d="M-60 4L-52 -28L-56 -48H-26L-30 -26L-22 6Q-42 11 -60 4Z" fill={ink('cliff')} />
    <path d="M-40 -48H-26L-30 -26L-22 6L-36 8Q-32 -20 -40 -48Z" fill={ink('cliff-shade')} />
    <path d="M-8 6L0 -34L-6 -76H28L24 -36L36 6Q14 13 -8 6Z" fill={ink('cliff')} />
    <path d="M-3 -58L26 -54V-44L-1 -47ZM-2 -22L25 -18L28 -8L-4 -12ZM-54 -20L-31 -17L-28 -7L-57 -10Z" fill={ink('cliff-layer')} />
    <path d="M12 -76H28L24 -36L36 6L18 9Q20 -36 12 -76Z" fill={ink('cliff-shade')} />
    <path d="M-20 -80Q-18 -100 10 -102Q38 -100 42 -82Q36 -70 10 -70Q-14 -70 -20 -80Z" fill={ink('cliff-top')} />
    <path d="M18 -101Q40 -97 42 -82Q36 -70 14 -70Q28 -84 18 -101Z" fill={ink('cliff')} />
  </>
)

/** A wooden lookout with a ladder. */
export const Lookout = () => (
  <>
    <Shade rx={50} />
    <path d="M-30 4L-22 -50M34 4L26 -50M-28 -8L28 -44M28 -8L-24 -44" stroke={ink('post')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-6 6V-46M10 6V-46M-6 -4H10M-6 -16H10M-6 -28H10M-6 -40H10" stroke={ink('plank')} strokeWidth="4" strokeLinecap="round" />
    <path d="M-26 -58V-88M30 -58V-88" stroke={ink('post')} strokeWidth="5" />
    <path d="M-36 -70H40V-48H-36Z" fill={ink('plank')} />
    <path d="M14 -70H40V-48H14Z" fill={ink('plank-shade')} />
    <path d="M-36 -59H40" stroke={ink('post')} strokeWidth="2.5" />
    <path d="M-44 -84L-4 -110L48 -84Z" fill={ink('cloth')} />
    <path d="M-4 -110L48 -84H12Z" fill={ink('cloth-shade')} />
  </>
)

/** Turned to the sun: they keep the glasshouses warm. */
export const SolarPanels = () => (
  <>
    <Shade rx={78} />
    {[-50, 26].map((x) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M6 4V-40M-8 5H20" stroke={ink('strut')} strokeWidth="6" strokeLinecap="round" />
        <path d="M-32 -20L-14 -72H42L24 -20Z" fill={ink('hull')} />
        <path d="M-25 -24L-10 -68H36L21 -24Z" fill={ink('panel')} />
        <path d="M7 -24L22 -68H36L21 -24Z" fill={ink('panel-shade')} />
        <path d="M-10 -24L5 -68M6 -24L21 -68M-18 -46H28" stroke={ink('panel-line')} strokeWidth="2.5" />
      </g>
    ))}
  </>
)

/** On legs, a drop of water on it. */
export const WaterTank = () => (
  <>
    <Shade rx={50} />
    <path d="M-28 4V-34M0 7V-30M30 4V-34" stroke={ink('strut')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-38 -88V-34Q0 -18 40 -34V-88Z" fill={ink('hull')} />
    <path d="M16 -88V-25Q30 -28 40 -34V-88Z" fill={ink('hull-dim')} />
    <path d="M-42 -86Q0 -122 44 -86Q0 -72 -42 -86Z" fill={ink('panel')} />
    <path d="M4 -104Q30 -100 44 -86Q30 -81 14 -80Q18 -94 4 -104Z" fill={ink('panel-shade')} />
    <path d="M-8 -70C-2 -60 4 -54 4 -46A12 12 0 0 1 -20 -46C-20 -54 -14 -60 -8 -70Z" fill={ink('panel')} />
  </>
)

/** Where the rover sleeps. */
export const Garage = () => (
  <>
    <Shade rx={74} />
    <path d="M-66 2V-34A48 48 0 0 1 30 -34V6Z" fill={ink('hull')} />
    <path d="M-18 -82H22A46 46 0 0 1 70 -36V0L30 6V-34A48 48 0 0 0 -18 -82Z" fill={ink('hull-dim')} />
    <path d="M-52 3V-32A34 34 0 0 1 16 -32V5Z" fill={ink('lens')} />
    <path d="M-50 -42A34 34 0 0 1 14 -42Z" fill={ink('crate')} />
    <path d="M-47 -50H11" stroke={ink('crate-shade')} strokeWidth="3" />
    <path d="M-52 3L-60 12H24L16 5Z" fill={ink('crate-shade')} />
    <circle cx="-18" cy="-60" r="5" fill={ink('fin')} />
    <path d="M44 -34L58 -38V-20L44 -16Z" fill={ink('window')} />
  </>
)

/** The ring a stone from the sky has thrown up. */
export const CraterRim = () => (
  <>
    <path d="M-80 2C-66 -14 -60 -32 -44 -36H46C60 -32 66 -14 82 2Q0 24 -80 2Z" fill={ink('sand')} />
    <path d="M46 -36C60 -32 66 -14 82 2Q56 11 22 13C46 -2 50 -20 46 -36Z" fill={ink('sand-shade')} />
    <ellipse cx="1" cy="-34" rx="50" ry="15" fill={ink('rim')} />
    <ellipse cx="1" cy="-32" rx="41" ry="11" fill={ink('shade')} />
    <path d="M-40 -32a41 11 0 0 0 82 0a41 6.5 0 0 1 -82 0Z" fill={ink('sand')} />
  </>
)

/** Where they listen: what the dish hears runs over the window. */
export const ControlHut = () => (
  <>
    <Shade rx={66} />
    <path d="M-52 2V-46H28V6Z" fill={ink('hull')} />
    <path d="M28 6V-46L62 -52V-4Z" fill={ink('hull-dim')} />
    <path d="M-58 -44L-52 -58L36 -64L68 -54L30 -44Z" fill={ink('panel')} />
    <path d="M30 -44L36 -64L68 -54V-49L30 -40Z" fill={ink('panel-shade')} />
    <path d="M-44 -34H-6V-14H-44Z" fill={ink('lens')} />
    <path d="M-38 -24L-32 -24L-28 -30L-22 -18L-18 -24H-12" stroke={ink('dome')} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <path d="M4 4V-32H20V5Z" fill={ink('door')} />
    <path d="M-36 -58V-92M-36 -92L-26 -84M-36 -92L-46 -84" stroke={ink('strut')} strokeWidth="4" strokeLinecap="round" />
  </>
)

/** Three in a row, all turned the same way. */
export const Antennas = () => (
  <>
    <Shade rx={80} />
    {[[-56, 0, 0.8], [0, 2, 1], [56, 0, 0.8]].map(([x, y, scale]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
        <path d="M-12 4L0 -40L12 4" stroke={ink('strut')} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <g transform="translate(0 -50) rotate(-32)">
          <path d="M-26 0Q-20 20 0 20T26 0Z" fill={ink('hull-dim')} />
          <ellipse rx="26" ry="9" fill={ink('hull')} />
          <ellipse cy="1" rx="20" ry="6" fill={ink('bowl')} />
          <path d="M0 2V-18" stroke={ink('hull')} strokeWidth="3.5" />
          <circle cy="-20" r="5" fill={ink('fin')} />
        </g>
      </g>
    ))}
  </>
)

/** On four legs, its hatch open and a ladder down. */
export const MoonLander = () => (
  <>
    <Shade rx={66} />
    <path d="M-28 -30L-54 2M30 -30L56 2M-62 3H-44M46 3H64" stroke={ink('strut')} strokeWidth="6" strokeLinecap="round" />
    <path d="M-40 -46L-28 -56H30L42 -46L34 -22H-32Z" fill={ink('crate')} />
    <path d="M14 -56H30L42 -46L34 -22H12Z" fill={ink('crate-shade')} />
    <path d="M-30 -56L-34 -76L-16 -98H18L36 -76L32 -56Z" fill={ink('hull')} />
    <path d="M18 -98L36 -76L32 -56H14L18 -76L8 -98Z" fill={ink('hull-dim')} />
    <path d="M-24 -78L-12 -90L-6 -76L-14 -66Z" fill={ink('window')} />
    <path d="M-6 -22V4M10 -22V4M-6 -14H10M-6 -4H10" stroke={ink('hull')} strokeWidth="4" strokeLinecap="round" />
    <path d="M20 -98V-112" stroke={ink('strut')} strokeWidth="4" strokeLinecap="round" />
    <circle cx="20" cy="-114" r="5" fill={ink('fin')} />
  </>
)
