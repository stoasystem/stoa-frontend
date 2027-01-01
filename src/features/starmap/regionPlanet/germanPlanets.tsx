/* German's planets. Their colours are written here, not tokens: each belongs to one drawing only. */
import type { RegionPlanetArt } from '@/features/starmap/regionPlanet/regionPlanetArt'
import { Band, ICE, Line, Pill, polar, range, Spot, Turn } from '@/features/starmap/regionPlanet/shapes'

const CELL = `M${range(6)
  .map((i) => polar(0, 0, 11.5, i * 60 - 90))
  .join('L')}Z`

/** A curtain's fold from pole to pole, `x` from the middle. */
const fold = (x: number) => {
  const side = Math.sign(x)
  return `M${x * 0.35},-46Q${x * 1.5},0 ${x * 0.9},46H${x * 0.9 - side * 9}Q${x * 1.5 - side * 11},0 ${x * 0.35 - side * 4},-46Z`
}

/** From the middle of the pie out past the edge, between two angles. */
const slice = (from: number, to: number) => `M-6,-4L${polar(-6, -4, 60, from)}L${polar(-6, -4, 70, (from + to) / 2)}L${polar(-6, -4, 60, to)}Z`

export const GERMAN_PLANETS: Record<string, RegionPlanetArt> = {
  // A voice, as a recording shows it.
  'german-letters-sounds': {
    base: '#E08B45',
    surface: [10.4, 23.4, 39, 18.2, 46.8, 28.6, 13].map((h, i) => <rect key={h} x={-34 + i * 10} y={-h / 2} width={6} height={h} rx={3} fill="#FBE7C6" />),
  },
  // A dragon's scales; the upper rows lie over the lower.
  'german-literature': {
    base: '#2F7D62',
    surface: range(6).map((row) =>
      range(6).map((i) => (
        <g key={`${row} ${i}`} transform={`translate(${-40 + i * 16 + (row % 2 ? 8 : 0)} ${34 - row * 14})`}>
          <Spot x={0} y={0} r={10.5} fill="#1F5945" />
          <Spot x={0} y={-2} r={8.5} fill={row % 2 ? '#5DB088' : '#3F9873'} />
        </g>
      )),
    ),
  },
  // A flower.
  'german-poetry': {
    base: '#A48CC4',
    surface: (
      <>
        {range(6).map((i) => (
          <Turn key={i} by={i * 60}>
            <Spot x={0} y={-17} r={8} ry={14} fill="#F3E4F0" />
          </Turn>
        ))}
        <Spot x={0} y={0} r={7.5} fill="#E7B75C" />
      </>
    ),
  },
  // Lines of a text, one of them marked.
  'german-reading': {
    base: '#ECE4D2',
    surface: (
      <Turn by={-6}>
        <Pill x={-28} y={-24} w={18} h={5.4} fill="#5F7690" />
        <Pill x={-6} y={-24} w={28} h={5.4} fill="#5F7690" />
        <Pill x={-32} y={-12} w={34} h={5.4} fill="#5F7690" />
        <Pill x={6} y={-12} w={20} h={5.4} fill="#5F7690" />
        <Pill x={-34} y={0} w={14} h={5.4} fill="#5F7690" />
        <Pill x={-16} y={0} w={40} h={5.4} fill="#D08B4A" />
        <Pill x={-32} y={12} w={28} h={5.4} fill="#5F7690" />
        <Pill x={0} y={12} w={26} h={5.4} fill="#5F7690" />
        <Pill x={-24} y={24} w={16} h={5.4} fill="#5F7690" />
        <Pill x={-4} y={24} w={22} h={5.4} fill="#5F7690" />
      </Turn>
    ),
  },
  // A honeycomb.
  'german-vocabulary-language': {
    base: '#B9792E',
    surface: [
      [0, 0],
      [23, 0],
      [-23, 0],
      [11.5, -20],
      [-11.5, -20],
      [11.5, 20],
      [-11.5, 20],
      [34.5, 20],
      [-34.5, -20],
      [34.5, -20],
      [-34.5, 20],
    ].map(([x, y], i) => <path key={i} transform={`translate(${x} ${y})`} d={CELL} fill={['#F2CF6C', '#E3AC43', '#F7E2A2'][i % 3]} />),
  },
  // Four layers, a white line between.
  'german-word-classes': {
    base: '#C2664C',
    surface: (
      <Turn by={12}>
        <Band y={-21} h={21} fill="#D9AE55" />
        <Band y={0} h={20} fill="#86A580" />
        <Band y={20} h={30} fill="#4C6683" />
        <Band y={-22.3} h={2.6} fill={ICE} />
        <Band y={-1.3} h={2.6} fill={ICE} />
        <Band y={18.7} h={2.6} fill={ICE} />
      </Turn>
    ),
  },
  // A theatre's curtain.
  'german-epochs': {
    base: '#9B2F3C',
    surface: (
      <>
        {[-30, -14, 14, 30].map((x) => (
          <path key={x} d={fold(x)} fill="#C9525A" />
        ))}
        <path d="M-46,24Q0,36 46,24V31Q0,43 -46,31Z" fill="#E2B65A" />
      </>
    ),
  },
  // Windows, some of them lit.
  'german-spelling-rules': {
    base: '#34506E',
    surface: (
      <Turn by={-14}>
        {range(5).map((row) => range(5).map((i) => <rect key={`${row} ${i}`} x={-34 + i * 14.5} y={-34 + row * 14.5} width={9} height={9} rx={2} fill={(i + row) % 4 ? '#8FB3CC' : '#F0C987'} />))}
      </Turn>
    ),
  },
  // The phases of a moon.
  'german-verb-forms': {
    base: '#3A3D4F',
    surface: (
      <>
        {[-27, -9, 9].map((x) => (
          <Spot key={x} x={x} y={0} r={8} fill="#5A5F78" />
        ))}
        <g fill="#F0DDA6">
          <circle cx={27} r={8} />
          <path d="M-27,-8A8,8 0 0 1 -27,8A10,10 0 0 0 -27,-8Z" />
          <path d="M-9,-8A8,8 0 0 1 -9,8Z" />
          <path d="M9,-8A8,8 0 0 1 9,8A10,10 0 0 1 9,-8Z" />
        </g>
        <Line d="M-30,-20Q0,-28 30,-20M-30,20Q0,28 30,20" stroke="#5A5F78" width={3.5} />
      </>
    ),
  },
  // A pie, cut.
  'german-sentence-parts': {
    base: '#5E9C8F',
    surface: (
      <>
        <path d={slice(-100, -20)} fill="#E9C46A" />
        <path d={slice(-20, 40)} fill="#D9735A" />
        <path d={slice(40, 120)} fill="#F1E4CB" />
        <path d={slice(120, 190)} fill="#3E6E78" />
        <Spot x={-6} y={-4} r={7} fill={ICE} />
      </>
    ),
  },
  // Commas.
  'german-sentences': {
    base: '#4A7FA0',
    surface: ['translate(-14 -12)', 'translate(15 0)', 'translate(-10 19) scale(0.8)'].map((place) => (
      <path key={place} transform={place} d="M0,-10A9.5,9.5 0 1 0 2,8.5C1,14 -3,17 -9,19C6,19 12,8 9.5,-2A9.5,9.5 0 0 0 0,-10Z" fill="#F2E3C4" />
    )),
  },
}
