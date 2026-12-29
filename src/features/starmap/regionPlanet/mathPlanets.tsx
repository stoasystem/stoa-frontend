/* Mathematics' planets. Their colours are written here, not tokens: each belongs to one drawing only. */
import type { RegionPlanetArt } from '@/features/starmap/regionPlanet/regionPlanetArt'
import { Band, Crater, ICE, Line, Loop, Pill, range, Spot, Turn, Wave } from '@/features/starmap/regionPlanet/shapes'

const spiral = `M${range(82)
  .map((i) => i * 0.2)
  .map((t) => {
    const r = 2 + t * 2.05
    return `${(Math.cos(t) * r).toFixed(1)},${(Math.sin(t) * r * 0.86).toFixed(1)}`
  })
  .join('L')}`

export const MATH_PLANETS: Record<string, RegionPlanetArt> = {
  // Dunes.
  'math-counting-to-1000': {
    base: '#DDBB72',
    surface: (
      <Turn by={-10}>
        <Wave y={-24} h={8} swing={4} length={46} fill="#EBD49C" />
        <Wave y={-6} h={9} swing={4} length={46} shift={12} fill="#C2975A" />
        <Wave y={13} h={8} swing={4} length={46} shift={26} fill="#EBD49C" />
        <Wave y={28} h={12} swing={3} length={46} shift={5} fill="#A97C48" />
      </Turn>
    ),
  },
  // Big craters.
  'math-times-divide': {
    base: '#8F89A3',
    surface: [
      [-13, -10, 14],
      [17, 12, 11],
      [-12, 23, 7],
      [14, -23, 6],
    ].map(([x, y, r]) => <Crater key={r} x={x} y={y} r={r} rim="#B5AFC6" pit="#6C6682" />),
  },
  // Ocean with islands.
  'math-quantities': {
    base: '#3E94A6',
    surface: (
      <>
        <Spot x={-14} y={-12} r={15} ry={9} turn={-20} fill="#E2CF97" />
        <Spot x={-14} y={-13} r={11} ry={6} turn={-20} fill="#6FAE6B" />
        <Spot x={15} y={10} r={12} ry={8} turn={25} fill="#E2CF97" />
        <Spot x={15} y={9} r={8.5} ry={5} turn={25} fill="#6FAE6B" />
        <Spot x={-12} y={22} r={7} ry={4.5} fill="#E2CF97" />
        <Spot x={-12} y={21.4} r={4.5} ry={2.6} fill="#6FAE6B" />
        <Pill x={2} y={-26} w={22} h={5} fill={ICE} />
        <Pill x={-34} y={6} w={18} h={4.5} fill={ICE} />
      </>
    ),
  },
  // Ice with cracks.
  'math-plane-shapes': {
    base: '#D3E4EA',
    surface: (
      <>
        <Line d="M-42,-14L-18,-8L-4,-22L10,-40" stroke="#6E9FBA" width={3.4} />
        <Line d="M-18,-8L-8,10L-22,38" stroke="#6E9FBA" width={3.4} />
        <Line d="M-8,10L18,4L42,16" stroke="#6E9FBA" width={3.4} />
        <Line d="M18,4L24,-16" stroke="#6E9FBA" width={2.6} />
        <Line d="M14,5L20,30" stroke="#6E9FBA" width={2.6} />
      </>
    ),
  },
  // Even stripes and a thin ring.
  'math-patterns-logic': {
    base: '#5A5AA0',
    tilt: -20,
    rings: [{ rx: 57, ry: 12, width: 3.4, color: '#C9C4EC' }],
    surface: (
      <Turn by={-20}>
        {[-34, -20, -6, 8, 22].map((y) => (
          <Band key={y} y={y} h={6} fill="#8482C6" />
        ))}
      </Turn>
    ),
  },
  // Red, a canyon and a polar cap.
  'math-fractions-decimals': {
    base: '#C0644A',
    surface: (
      <>
        <Line d="M-42,2L-24,-4L-10,5L6,-3L20,8L42,3" stroke="#7E3526" width={8} />
        <Line d="M-10,5L-16,22" stroke="#7E3526" width={5} />
        <Line d="M20,8L27,24" stroke="#7E3526" width={4} />
        <Spot x={0} y={-39} r={22} ry={9} fill="#F1E8E0" />
        <Spot x={12} y={-18} r={4} fill="#9C4A35" />
      </>
    ),
  },
  // Forests, and a moon.
  'math-angles-area': {
    base: '#8FAA5C',
    moons: [{ angle: -39.2, color: '#D9D2BE' }],
    surface: (
      <g fill="#4F7341">
        <path d="M-40,-20C-28,-34 -10,-30 -8,-18C-6,-8 -18,-8 -20,2C-22,10 -36,8 -42,0Z" />
        <path d="M2,-4C12,-14 28,-10 30,2C32,14 18,12 16,22C12,34 -4,30 -4,18C-4,8 -4,4 2,-4Z" />
        <ellipse cx={-22} cy={24} rx={8} ry={5} />
        <ellipse cx={16} cy={-28} rx={8} ry={4} />
      </g>
    ),
  },
  // A storm like an eye.
  'math-data-chance': {
    base: '#E2A673',
    surface: (
      <>
        <Turn by={-6}>
          <Band y={-31} h={8} fill="#F3D2AE" />
          <Band y={-16} h={6} fill="#C57F4F" />
          <Band y={24} h={8} fill="#F3D2AE" />
        </Turn>
        <Spot x={4} y={7} r={21} ry={13} turn={-6} fill="#F6E3CC" />
        <Spot x={4} y={7} r={15} ry={8.6} turn={-6} fill="#B8573C" />
        <Spot x={4} y={7} r={7} ry={3.8} turn={-6} fill="#F6E3CC" />
      </>
    ),
  },
  // Half frozen, half dark.
  'math-rational-powers': {
    base: '#2F4468',
    surface: (
      <Turn by={-14}>
        <path d="M-46,-46H46V-2L32,-6L22,3L10,-5L-4,4L-16,-4L-28,3L-46,-3Z" fill="#CFE0EC" />
        <Line d="M-30,16L-14,20" stroke="#6F8DB8" width={3} />
        <Line d="M2,26L20,22" stroke="#6F8DB8" width={3} />
      </Turn>
    ),
  },
  // The same on both sides.
  'math-symmetry': {
    base: '#D98FA2',
    surface: (
      <Turn by={24}>
        {[1, -1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d="M3,-32C20,-44 40,-26 32,-10C26,0 8,-4 3,-10Z" fill="#A95A75" />
            <path d="M3,4C12,-2 30,4 28,16C26,30 8,30 3,22Z" fill="#F6D6DB" />
          </g>
        ))}
      </Turn>
    ),
  },
  // Plates, like a solid's faces.
  'math-solids': {
    base: '#B47A55',
    surface: (
      <>
        <path d="M-12,-14L8,-18L20,-2L10,14L-12,14L-22,0Z" fill="#D9A67C" />
        <path d="M-14,-19L6,-23L10,-44L-34,-40Z" fill="#8D573B" />
        <path d="M13,-20L25,-4L46,-10L40,-40L16,-44Z" fill="#C78E66" />
        <path d="M25,2L15,17L24,42L46,24L46,-4Z" fill="#8D573B" />
        <path d="M9,19L-12,19L-20,44L18,44Z" fill="#C78E66" />
        <path d="M-17,16L-27,1L-46,4L-42,34L-26,40Z" fill="#E3B78F" />
        <path d="M-27,-5L-17,-18L-36,-38L-46,-2Z" fill="#A86C49" />
      </>
    ),
  },
  // Dots strewn about.
  'math-probability': {
    base: '#9CCFB2',
    surface: [
      [-20, -18, 7],
      [2, -26, 4],
      [20, -14, 8],
      [-4, -6, 5],
      [-28, 4, 4],
      [10, 6, 4],
      [-14, 14, 8],
      [26, 10, 4.5],
      [6, 24, 7],
      [-10, 31, 3.5],
      [22, 27, 3.5],
    ].map(([x, y, r]) => <Spot key={x} x={x} y={y} r={r} fill="#4F927B" />),
  },
  // A broad ring.
  'math-linear-equations': {
    base: '#865184',
    tilt: 14,
    rings: [
      { rx: 59, ry: 17, width: 9, color: '#E0B9A6' },
      { rx: 50, ry: 14, width: 2, color: '#A97A78' },
    ],
    surface: (
      <Turn by={14}>
        <Band y={-26} h={10} fill="#A874A3" />
        <Band y={14} h={12} fill="#683B69" />
      </Turn>
    ),
  },
  // Three lakes that overlap.
  'math-sets-complex': {
    base: '#D8C9A4',
    surface: (
      <>
        <Spot x={-10} y={-9} r={17} fill="#5E93B8" />
        <Spot x={12} y={-9} r={17} fill="#5E93B8" />
        <Spot x={1} y={11} r={17} fill="#5E93B8" />
        <g fill="#2F5F8C">
          <path d="M1,-22A17,17 0 0 1 1,4A17,17 0 0 1 1,-22Z" />
          <path d="M-15.7,7.5A17,17 0 0 1 6.7,-5A17,17 0 0 1 -15.7,7.5Z" />
          <path d="M17.7,7.5A17,17 0 0 0 -4.7,-5A17,17 0 0 0 17.7,7.5Z" />
        </g>
      </>
    ),
  },
  // Lava in the cracks.
  'math-ratio-percent': {
    base: '#4A4048',
    surface: (
      <>
        <Line d="M-40,-20L-22,-14L-10,-26L6,-40" stroke="#E8874A" width={4} />
        <Line d="M-22,-14L-16,6L4,8L14,-10L40,-16" stroke="#E8874A" width={4.4} />
        <Line d="M4,8L10,26L2,42" stroke="#E8874A" width={4} />
        <Line d="M-16,6L-36,18" stroke="#E8874A" width={3.4} />
        <Line d="M10,26L32,22" stroke="#E8874A" width={3.4} />
        <Spot x={-16} y={6} r={5} fill="#F6C36B" />
        <Spot x={4} y={8} r={4} fill="#F6C36B" />
      </>
    ),
  },
  // Arches.
  'math-quadratics': {
    base: '#EADCBE',
    surface: (
      <>
        <path d="M-40,46C-40,-34 40,-34 40,46Z" fill="#A9654B" />
        <path d="M-29,46C-29,-17.5 29,-17.5 29,46Z" fill="#EADCBE" />
        <path d="M-21,46C-21,-5.5 21,-5.5 21,46Z" fill="#D08A5C" />
        <path d="M-11,46C-11,9.5 11,9.5 11,46Z" fill="#EADCBE" />
      </>
    ),
  },
  // Even waves.
  'math-functions-basics': {
    base: '#2F8F8C',
    surface: [-19, 4, 27].map((y) => <Wave key={y} y={y} h={7} swing={7} length={38} fill="#A9E0D3" />),
  },
  // Mountains.
  'math-triangles-proof': {
    base: '#E0A88E',
    surface: (
      <>
        <path d="M-46,40L-46,14L-34,2L-22,14L-6,-12L10,12L22,-2L46,20V46Z" fill="#96503F" />
        <path d="M-6,-12L-13,-0.5L-7,-3L-3,1.5L1.5,-1Z" fill={ICE} />
        <path d="M22,-2L16.5,4.5L22,3L27.5,5L28,4Z" fill={ICE} />
        <path d="M-46,46L-46,30L-24,20L-8,32L12,20L46,34V46Z" fill="#6E352C" />
        <Spot x={18} y={-24} r={5} fill="#F4D2BC" />
      </>
    ),
  },
  // A spiral storm.
  'math-exponentials': {
    base: '#7B66B0',
    surface: <Line d={spiral} stroke="#D9CBF2" width={5} />,
  },
  // Circles in circles.
  'math-circles-similarity-trig': {
    base: '#2E6F78',
    surface: (
      <>
        <Spot x={-8} y={-6} r={40} fill="#58A3A1" />
        <Spot x={-8} y={-6} r={31} fill="#2E6F78" />
        <Spot x={-8} y={-6} r={23} fill="#BFE0CF" />
        <Spot x={-8} y={-6} r={15} fill="#2E6F78" />
        <Spot x={-8} y={-6} r={7} fill="#F0D58C" />
      </>
    ),
  },
  // Steel, its rings nearly upright.
  'math-vectors': {
    base: '#7D98B3',
    tilt: -62,
    rings: [
      { rx: 60, ry: 13, width: 2.6, color: '#DCE8F2' },
      { rx: 52, ry: 10, width: 2.6, color: '#A8BFD4' },
    ],
    surface: (
      <Turn by={28}>
        <Band y={-24} h={7} fill="#A3BAD0" />
        <Band y={-4} h={14} fill="#5C7894" />
        <Band y={20} h={7} fill="#A3BAD0" />
      </Turn>
    ),
  },
  // Bands, no two as wide.
  'math-statistics': {
    base: '#D9A441',
    surface: (
      <Turn by={8}>
        <Band y={-40} h={14} fill="#8E5B2C" />
        <Band y={-22} h={4} fill="#F3DDA0" />
        <Band y={-10} h={18} fill="#B8762F" />
        <Band y={12} h={6} fill="#F3DDA0" />
        <Band y={24} h={20} fill="#7A4A26" />
      </Turn>
    ),
  },
  // Zigzags, and a moon.
  'math-trig-functions': {
    base: '#DE7E6B',
    moons: [{ angle: 32.7, color: '#B9A7C9' }],
    surface: [-16, 8].map((y) => (
      <path key={y} transform={`translate(0 ${y})`} d="M-46,0L-34.5,12L-23,0L-11.5,12L0,0L11.5,12L23,0L34.5,12L46,0" fill="none" stroke="#FBD9C4" strokeWidth={6} strokeLinejoin="miter" />
    )),
  },
  // A row of craters, each smaller than the last.
  'math-sequences': {
    base: '#5C8060',
    surface: (
      <>
        <Turn by={-24}>
          <Crater x={-21} y={2} r={14} rim="#A5C49A" pit="#38573F" />
          <Crater x={5} y={2} r={9.5} rim="#A5C49A" pit="#38573F" />
          <Crater x={22} y={2} r={6} rim="#A5C49A" pit="#38573F" />
          <Crater x={33} y={2} r={3.6} rim="#A5C49A" pit="#38573F" />
        </Turn>
        <Spot x={6} y={-36} r={20} ry={5} fill="#7A9F78" />
        <Spot x={4} y={35} r={22} ry={6} fill="#7A9F78" />
      </>
    ),
  },
  // One crater, and a rift through it.
  'math-analytic-geometry': {
    base: '#C6C3BC',
    surface: (
      <>
        <Spot x={-5} y={4} r={19} fill="#E9E6DF" />
        <Loop x={-5} y={4} r={19} stroke="#8A7F86" width={5} />
        <Line d="M-46,-20L46,26" stroke="#5F6E86" width={5} />
        <Spot x={20} y={-22} r={4} fill="#A5A19A" />
        <Spot x={-24} y={30} r={3} fill="#A5A19A" />
      </>
    ),
  },
  // Two halves, and a moon.
  'math-dot-product': {
    base: '#F0C3A0',
    moons: [{ angle: 148.6, color: '#7FA6A0' }],
    surface: (
      <>
        <Turn by={38}>
          <path d="M-46,-1C-24,-12 -12,10 6,0C22,-9 32,6 46,-2V46H-46Z" fill="#B7667A" />
        </Turn>
        <Spot x={-14} y={-16} r={4} fill="#FAE3CC" />
        <Spot x={6} y={-25} r={2.8} fill="#FAE3CC" />
      </>
    ),
  },
  // Banks of cloud.
  'math-distributions': {
    base: '#33508C',
    surface: (
      <>
        <Pill x={-30} y={-20} w={34} h={6.5} fill={ICE} />
        <Pill x={-4} y={-14} w={30} h={6.5} fill="#9FB6DD" />
        <Pill x={-36} y={4} w={26} h={6.5} fill={ICE} />
        <Pill x={-2} y={10} w={38} h={6.5} fill="#9FB6DD" />
        <Pill x={-22} y={24} w={30} h={6.5} fill={ICE} />
        <Spot x={-14} y={-20} r={7} fill={ICE} />
        <Spot x={14} y={9} r={8} fill="#9FB6DD" />
        <Spot x={-6} y={24} r={6} fill={ICE} />
      </>
    ),
  },
  // One winding coast.
  'math-calculus': {
    base: '#2C6E63',
    surface: (
      <>
        <path d="M-46,-30C-20,-44 4,-34 0,-18C-4,-4 14,-4 16,8C18,24 -2,22 -8,34L-20,46L-46,46Z" fill="#B9C76A" />
        <path d="M-46,-14C-28,-22 -14,-20 -14,-10C-14,2 -2,4 -2,12C-4,20 -20,18 -24,32L-46,36Z" fill="#7E9A48" />
        <Spot x={26} y={-18} r={7} ry={4.5} turn={30} fill="#B9C76A" />
        <Spot x={28} y={24} r={5} ry={3.5} fill="#B9C76A" />
      </>
    ),
  },
  // Ellipses, on it and round it.
  'math-conics': {
    base: '#C9803F',
    tilt: -32,
    rings: [
      { rx: 61, ry: 21, width: 4.5, color: '#8FC7BE' },
      { rx: 53, ry: 17, width: 4.5, color: '#F0DDB0' },
    ],
    surface: (
      <Turn by={-32}>
        <Spot x={0} y={0} r={30} ry={13} fill="#E5AC68" />
        <Spot x={0} y={0} r={16} ry={6.5} fill="#96562A" />
      </Turn>
    ),
  },
  // Northern lights over a dark side with towns.
  'math-integral': {
    base: '#232F55',
    surface: (
      <>
        <Wave y={-30} h={9} swing={4} length={34} fill="#5FC79A" />
        <Wave y={-19} h={6} swing={4} length={34} shift={8} fill="#8FE0B4" />
        <Wave y={-10} h={5} swing={4} length={34} shift={16} fill="#4B7FA8" />
        <Spot x={-20} y={14} r={1.9} fill="#E9D9A0" />
        <Spot x={4} y={10} r={1.9} fill="#E9D9A0" />
        <Spot x={20} y={20} r={1.9} fill="#E9D9A0" />
        <Spot x={-6} y={28} r={1.9} fill="#E9D9A0" />
        <Spot x={-28} y={26} r={1.9} fill="#E9D9A0" />
      </>
    ),
  },
}
