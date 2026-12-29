/* Physics' planets. Their colours are written here, not tokens: each belongs to one drawing only. */
import type { RegionPlanetArt } from '@/features/starmap/regionPlanet/regionPlanetArt'
import { Band, Line, Loop, Pill, range, Spot, Turn } from '@/features/starmap/regionPlanet/shapes'

/** A swing that grows and dies away. */
const packet = `M${range(89)
  .map((i) => i - 44)
  .map((x) => `${x},${(27 * Math.exp(-(((x + 2) / 21) ** 2)) * Math.sin((x / 11) * 2 * Math.PI)).toFixed(1)}`)
  .join('L')}`

export const PHYSICS_PLANETS: Record<string, RegionPlanetArt> = {
  // A moon on either side, in balance.
  'physics-forces': {
    base: '#7E9AA0',
    moons: [
      { angle: 161.6, color: '#E0B878' },
      { angle: -18.4, color: '#E0B878' },
    ],
    surface: (
      <Turn by={-20}>
        <Band y={-5} h={10} fill="#E3E9E4" />
        <Band y={-26} h={6} fill="#5B777E" />
        <Band y={20} h={6} fill="#5B777E" />
      </Turn>
    ),
  },
  // Streaks of speed.
  'physics-motion-energy': {
    base: '#D6603D',
    surface: (
      <Turn by={-16}>
        <Pill x={-44} y={-26} w={40} h={6.5} fill="#F0A15E" />
        <Pill x={-44} y={-14} w={64} h={6.5} fill="#F6CF9A" />
        <Pill x={-44} y={-2} w={46} h={6.5} fill="#F0A15E" />
        <Pill x={-44} y={10} w={70} h={6.5} fill="#F6CF9A" />
        <Pill x={-44} y={22} w={34} h={6.5} fill="#F0A15E" />
      </Turn>
    ),
  },
  // Lightning.
  'physics-work-energy': {
    base: '#2C5364',
    surface: <path d="M10,-46L-20,4H-3L-12,46L22,-8H4L20,-46Z" fill="#F0C54F" />,
  },
  // A throw on it, an orbit round it; the moon rides the orbit's end.
  'physics-throws-orbits': {
    base: '#A79AB8',
    tilt: -24,
    rings: [{ rx: 63, ry: 17, width: 2.4, color: '#E9DCC2' }],
    moons: [{ angle: -24, orbit: 63, color: '#E9A15B' }],
    surface: (
      <>
        <Line d="M-30,20Q-4,-52 24,20" stroke="#5B4C78" width={5} dots={9.5} />
        <path d="M-46,26Q0,18 46,26V46H-46Z" fill="#7A6B94" />
      </>
    ),
  },
  // From cold to hot.
  'physics-heat': {
    base: '#7FB2CC',
    surface: (
      <>
        <path d="M-50,-50H28Q42,0 28,50H-50Z" fill="#CFE2E4" />
        <path d="M-50,-50H16Q30,0 16,50H-50Z" fill="#F3DDA4" />
        <path d="M-50,-50H4Q18,0 4,50H-50Z" fill="#EFA95C" />
        <path d="M-50,-50H-9Q5,0 -9,50H-50Z" fill="#DA6A43" />
        <path d="M-50,-50H-23Q-9,0 -23,50H-50Z" fill="#A33A34" />
      </>
    ),
  },
  // Light, split.
  'physics-waves-sound-light': {
    base: '#33344A',
    surface: (
      <Turn by={-32}>
        {['#C9574E', '#E08F4C', '#E8CB62', '#6FAE7C', '#4E8DB5', '#7A66A8'].map((fill, i) => (
          <Band key={fill} y={-19 + i * 6.5} h={6.6} fill={fill} />
        ))}
      </Turn>
    ),
  },
  // A circuit board.
  'physics-circuits-magnetism': {
    base: '#3E7A55',
    surface: (
      <>
        <Line d="M-44,-14H-22L-12,-4H12V-24L24,-34M-22,-14V-34M-12,-4V18H-34M12,-4L24,8H44M24,8V30M-12,18L0,30V44" stroke="#E3C76A" width={3.4} />
        <Spot x={-22} y={-14} r={4.6} fill="#F5E9BE" />
        <Spot x={12} y={-4} r={4.6} fill="#F5E9BE" />
        <Spot x={-34} y={18} r={4.6} fill="#F5E9BE" />
        <Spot x={24} y={30} r={4.6} fill="#F5E9BE" />
        <Spot x={0} y={30} r={4.6} fill="#F5E9BE" />
        <Spot x={12} y={-24} r={4.6} fill="#F5E9BE" />
      </>
    ),
  },
  // Two poles and the field between.
  'physics-magnets': {
    base: '#D5D2C8',
    surface: (
      <>
        <Loop r={8} ry={21} stroke="#8D92A0" width={2.8} />
        <Loop r={17} ry={29} stroke="#8D92A0" width={2.8} />
        <Loop r={28} ry={37} stroke="#8D92A0" width={2.8} />
        <path d="M-46,-46H46V-24Q0,-14 -46,-24Z" fill="#C24B45" />
        <path d="M-46,46H46V24Q0,14 -46,24Z" fill="#3F6EA3" />
      </>
    ),
  },
  // A signal.
  'physics-ac-radio': {
    base: '#6B2F45',
    surface: <Line d={packet} stroke="#F1C27A" width={4.2} />,
  },
  // An atom.
  'physics-fields-modern': {
    base: '#25405E',
    surface: (
      <>
        <Loop r={31} ry={11} stroke="#7FC4C9" width={3.4} />
        <Loop r={31} ry={11} turn={60} stroke="#E9A76B" width={3.4} />
        <Loop r={31} ry={11} turn={120} stroke="#C9B6E4" width={3.4} />
        <Spot x={0} y={0} r={6.5} fill="#F6E7B8" />
      </>
    ),
  },
}
