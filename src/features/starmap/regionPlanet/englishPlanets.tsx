/* English's planets. Their colours are written here, not tokens: each belongs to one drawing only. */
import type { RegionPlanetArt } from '@/features/starmap/regionPlanet/regionPlanetArt'
import { Band, Crater, ICE, Line, Loop, polar, range, Spot, Turn } from '@/features/starmap/regionPlanet/shapes'

/** One of a sweet's six swirls. */
const swirl = (turn: number) => `M0,0Q${polar(0, 0, 26, turn - 25)} ${polar(0, 0, 48, turn + 12)}L${polar(0, 0, 50, turn + 42)}Q${polar(0, 0, 26, turn + 8)} 0,0Z`

export const ENGLISH_PLANETS: Record<string, RegionPlanetArt> = {
  // A harlequin's diamonds.
  'english-culture': {
    base: '#6E3F5E',
    surface: (
      <Turn by={-12}>
        {[
          [-30, -14, '#D98A6A'],
          [0, -14, '#C9A050'],
          [30, -14, '#D98A6A'],
          [-15, 14, '#C9A050'],
          [15, 14, '#D98A6A'],
          [-45, 14, '#C9A050'],
          [45, 14, '#D98A6A'],
        ].map(([x, y, fill]) => (
          <path key={x} transform={`translate(${x} ${y})`} d="M0,-17L13,0L0,17L-13,0Z" fill={String(fill)} />
        ))}
      </Turn>
    ),
  },
  // A sweet.
  'english-food': {
    base: '#F3E3CF',
    surface: range(6).map((i) => <path key={i} d={swirl(i * 60)} fill="#C4566B" />),
  },
  // Three continents that meet.
  'english-word-classes': {
    base: '#EBD9B0',
    surface: (
      <>
        <path d="M-46,-46H4C8,-30 -4,-26 -8,-14C-12,-4 -28,-8 -46,2Z" fill="#4F8E8B" />
        <path d="M12,-46H46V14C34,16 26,8 22,-2C18,-12 6,-20 12,-46Z" fill="#D0704F" />
        <path d="M-46,14C-30,2 -14,8 -4,4C8,0 14,10 22,20C28,28 24,46 20,46H-46Z" fill="#6B6FA8" />
      </>
    ),
  },
  // A clock face.
  'english-daily-school': {
    base: '#E9D3B4',
    surface: (
      <>
        {range(12).map((hour) => {
          const [x, y] = polar(0, 0, 27, hour * 30 - 90)
          return <Spot key={hour} x={x} y={y} r={hour % 3 ? 3.2 : 5.4} fill="#8A5A3C" />
        })}
        <Spot x={0} y={0} r={8} fill="#C98E5B" />
      </>
    ),
  },
  // A knitted jumper.
  'english-home': {
    base: '#8E3B46',
    surface: [-26, -10, 6, 22].map((y, row) => <Line key={y} d={range(7).map((i) => `M${-42 + i * 14},${y}l7,8l7,-8`).join('')} stroke={row % 2 ? '#D98C7E' : '#F1DCC6'} width={4.2} />),
  },
  // A globe.
  'english-school': {
    base: '#3F6B5A',
    surface: (
      <>
        <Line d="M0,-40V40" stroke="#BFD9C4" width={2.6} />
        <Loop r={16} ry={40} stroke="#BFD9C4" width={2.6} />
        <Loop r={33} ry={40} stroke="#BFD9C4" width={2.6} />
        {[-24, -8, 8, 24].map((y) => (
          <Line key={y} d={`M-44,${y - 3}Q0,${y + 7} 44,${y - 3}`} stroke="#BFD9C4" width={2.6} />
        ))}
      </>
    ),
  },
  // A cow, and its meadow.
  'english-nature-science': {
    base: '#F1EADB',
    surface: (
      <>
        <g fill="#5B4238">
          <path d="M-46,-24C-30,-40 -14,-28 -18,-14C-22,-2 -34,-4 -46,2Z" />
          <path d="M2,-30C14,-36 28,-26 22,-14C16,-4 4,-6 0,-14C-4,-22 -4,-26 2,-30Z" />
          <path d="M-16,6C-6,0 8,4 6,14C4,24 -12,24 -18,18C-22,12 -20,8 -16,6Z" />
          <path d="M24,8C34,2 46,6 46,18C44,28 26,26 22,18C20,14 20,10 24,8Z" />
        </g>
        <path d="M-46,30Q0,22 46,30V46H-46Z" fill="#8DAA5A" />
      </>
    ),
  },
  // Steps up.
  'english-jobs': {
    base: '#6A8CA8',
    surface: (
      <>
        <path d="M-46,24H-26V10H-8V-4H10V-18H28V-32H46V46H-46Z" fill="#D98E52" />
        <path d="M-46,36H-14V22H4V8H22V-6H46V46H-46Z" fill="#9C5B34" />
      </>
    ),
  },
  // A question mark, and a moon.
  'english-sentences': {
    base: '#E4CF62',
    moons: [{ angle: 32.7, color: '#7FA9C4' }],
    surface: (
      <>
        <Turn by={10}>
          <Line d="M-14,-14C-14,-32 15,-32 14,-14C13,-3 0,-4 0,9" stroke="#3F7CA0" width={8.5} />
          <Spot x={0} y={23} r={5.4} fill="#3F7CA0" />
        </Turn>
        <Spot x={-28} y={18} r={8} ry={5} fill="#F4EBB6" />
        <Spot x={27} y={-6} r={6} ry={4} fill="#F4EBB6" />
      </>
    ),
  },
  // The sun going down.
  'english-verbs': {
    base: '#F0B45F',
    surface: (
      <>
        <Band y={-46} h={24} fill="#3C3B6B" />
        <Band y={-22} h={14} fill="#77508A" />
        <Band y={-8} h={14} fill="#C2627C" />
        <Band y={6} h={12} fill="#E58A63" />
        <Spot x={6} y={18} r={10} fill="#FBE6B0" />
        <Band y={19} h={30} fill="#D98F4C" />
      </>
    ),
  },
  // A chain.
  'english-linking': {
    base: '#7C8250',
    surface: (
      <Turn by={-28}>
        {[-34, -12, 10, 32].map((x, i) => (
          <Loop key={x} x={x} r={14.5} ry={9.5} stroke={i % 2 ? '#F0DFA8' : '#C9D08E'} width={4.6} />
        ))}
      </Turn>
    ),
  },
  // A heart.
  'english-me-health': {
    base: '#F2C9BC',
    surface: (
      <>
        <path d="M0,28C-30,8 -30,-20 -13,-20C-5,-20 0,-13 0,-8C0,-13 5,-20 13,-20C30,-20 30,8 0,28Z" fill="#C9525A" />
        <Spot x={-26} y={24} r={4} fill="#DE9A8C" />
        <Spot x={28} y={-24} r={4} fill="#DE9A8C" />
      </>
    ),
  },
  // A leaf.
  'english-environment': {
    base: '#2F5D45',
    surface: (
      <>
        <path d="M-30,30C-38,-6 -8,-34 32,-30C36,8 8,38 -30,30Z" fill="#86B95F" />
        <Line d="M-36,36L22,-20" stroke="#DDEBB4" width={3.6} />
        <Line d="M-14,15V-8M-14,15H10M2,-1V-20M2,-1H22" stroke="#DDEBB4" width={2.8} />
      </>
    ),
  },
  // Craters, and a ring of beads.
  'english-space-inventions': {
    base: '#4B4F78',
    tilt: -16,
    rings: [{ rx: 58, ry: 15, width: 5.5, color: '#D8C7A2', dots: '1 9' }],
    surface: (
      <>
        <Crater x={-10} y={-8} r={13} rim="#7D82B0" pit="#33365A" />
        <Spot x={17} y={14} r={6} fill="#7D82B0" />
        <Spot x={16} y={-22} r={3.6} fill="#7D82B0" />
        <Spot x={-16} y={24} r={4} fill="#7D82B0" />
      </>
    ),
  },
  // A way over the sea.
  'english-travel': {
    base: '#5BA3C6',
    surface: (
      <>
        <path d="M-46,2C-34,-6 -20,2 -20,14C-20,26 -34,30 -46,28Z" fill="#E7CE8C" />
        <path d="M10,-34C22,-40 36,-32 34,-20C32,-10 14,-10 8,-18C4,-24 4,-30 10,-34Z" fill="#E7CE8C" />
        <Line d="M-20,12C0,34 24,22 10,4C0,-8 6,-14 14,-18" stroke={ICE} width={3.8} dots={7.5} />
      </>
    ),
  },
  // A river that parts.
  'english-conditionals': {
    base: '#CDA777',
    surface: (
      <>
        <Line d="M-46,0H-20" stroke="#3F7F9E" width={9} />
        <Line d="M-20,0C-8,0 -4,-20 12,-22L46,-34" stroke="#3F7F9E" width={6.5} />
        <Line d="M-20,0C-6,0 -2,14 12,16L46,30" stroke="#3F7F9E" width={6.5} />
        <Line d="M12,-22L28,-8L46,-6M12,16L22,40" stroke="#3F7F9E" width={4} />
      </>
    ),
  },
  // A tennis ball.
  'english-leisure': {
    base: '#C3CF52',
    surface: (
      <>
        <Line d="M-34,-34C-6,-22 -6,22 -34,34" stroke="#F7F3DC" width={5.5} />
        <Line d="M34,-34C6,-22 6,22 34,34" stroke="#F7F3DC" width={5.5} />
      </>
    ),
  },
  // Confetti.
  'english-festivals': {
    base: '#A84C86',
    surface: [
      { x: -26, y: -14, turn: 20, fill: '#F2C75C' },
      { x: -8, y: -28, turn: -40, fill: '#8FD0C6' },
      { x: 12, y: -20, turn: 60, fill: '#F5E6EC' },
      { x: 28, y: -8, turn: -15, fill: '#F2C75C' },
      { x: -14, y: -4, turn: 75, fill: '#F5E6EC' },
      { x: 6, y: 0, turn: 10, fill: '#8FD0C6' },
      { x: -28, y: 12, turn: -50, fill: '#8FD0C6' },
      { x: -10, y: 18, turn: 25, fill: '#F2C75C' },
      { x: 14, y: 18, turn: -60, fill: '#F5E6EC' },
      { x: 30, y: 14, turn: 40, fill: '#8FD0C6' },
      { x: 2, y: 32, turn: -10, fill: '#F2C75C' },
    ].map(({ x, y, turn, fill }) => <rect key={x} transform={`translate(${x} ${y}) rotate(${turn})`} x={-6} y={-2.4} width={12} height={4.8} rx={2.4} fill={fill} />),
  },
  // Sound going out.
  'english-sounds': {
    base: '#F0DCC0',
    surface: (
      <>
        <Loop x={-38} r={18} stroke="#C5503F" width={6.5} />
        <Loop x={-38} r={31} stroke="#E39A5E" width={6.5} />
        <Loop x={-38} r={44} stroke="#C5503F" width={6.5} />
        <Loop x={-38} r={57} stroke="#E39A5E" width={6.5} />
        <Spot x={-38} y={0} r={9} fill="#C5503F" />
      </>
    ),
  },
  // Piano keys.
  'english-media': {
    base: '#C95F4E',
    surface: (
      <Turn by={-10}>
        <Band y={-15} h={30} fill="#F4EAD6" />
        {[0, 1, 3, 4, 6, 7].map((key) => (
          <rect key={key} x={-38 + key * 10.5} y={-15} width={5.6} height={18} fill="#33303C" />
        ))}
        <Line d="M-46,-15H46M-46,15H46" stroke="#8F3C34" width={2.6} />
      </Turn>
    ),
  },
}
