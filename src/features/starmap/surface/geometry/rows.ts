/*
 * Where the places stand: rows that read from left to right, centred beside
 * the card, as large as the canvas lets them be. A wide canvas shows them all
 * at once; a phone keeps their size and grows downwards.
 */
import { labelLines, textWidth } from '@/features/starmap/surface/geometry/label'
import type { Box, PlaceLabel, SurfaceInput } from '@/features/starmap/surface/geometry/types'

/** In units of the landform drawings (`art/`), measured from the foot of the landform. */
export const REACH = {
  /** A landform's half width, and how far it goes below its foot. */
  half: 64,
  below: 30,
  label: 32,
  murmi: { left: 54, right: 108, top: -42, bottom: 11 },
  /** How far a road swings out past a row's last place before it turns back. */
  turn: 94,
} as const

/** Places per row. Four (wide), three (a narrower wide canvas), two (phone). */
const ROWS: Record<2 | 3 | 4, Readonly<Record<number, readonly number[]>>> = {
  4: { 4: [3, 1], 5: [3, 2], 6: [4, 2], 7: [4, 3], 8: [4, 4] },
  3: { 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [3, 2, 2], 8: [3, 3, 2] },
  2: { 3: [2, 1] },
}

export function rowsOf(count: number, perRow: 2 | 3 | 4): number[] {
  const set = ROWS[perRow][count]
  if (set) return [...set]
  const rows: number[] = []
  for (let left = count; left > 0; left -= perRow) rows.push(Math.min(perRow, left))
  return rows
}

const LOOK = {
  wide: { edge: 20, unit: [0.6, 1.3], spacing: [192, 262], gap: 26, sky: 30, pitch: 306, font: 15, line: 22, pad: [13, 3], sway: 16, maxLabel: 186 },
  phone: { edge: 8, unit: [0.86, 0.86], spacing: [0, 230], gap: 22, sky: 26, pitch: 216, font: 13, line: 20, pad: [9, 2], sway: 9, maxLabel: 150 },
} as const

export type PlacedRows = {
  unit: number
  height: number
  at: { x: number; y: number; row: number; label: PlaceLabel }[]
  /** Under each row but the last, where the way back runs: the middle of the free lane, and how far it may slope to each side of that. */
  lanes: { y: number; slope: number }[]
}

function labelAt(name: string, x: number, y: number, unit: number, room: number, layout: SurfaceInput['layout']): PlaceLabel {
  const look = LOOK[layout]
  const lines = labelLines(name, (Math.min(room, look.maxLabel) - 2 * look.pad[0]) / look.font)
  const half = (Math.max(...lines.map(textWidth)) * look.font) / 2 + look.pad[0]
  const top = y + Math.max(REACH.label * unit, 27)
  return { left: x - half, right: x + half, top, bottom: top + lines.length * look.line + 2 * look.pad[1], lines, fontSize: look.font, lineHeight: look.line }
}

/** `tops`: how far each place's landform reaches above its foot. `horizon`: the sky's edge over a given x. */
function arrange(input: SurfaceInput, rows: readonly number[], unit: number, tops: readonly number[], horizon: (x: number) => number): PlacedRows & { fits: boolean } {
  const look = LOOK[input.layout]
  const left = look.edge
  const right = input.width - Math.max(look.edge, input.reserved.right)
  // Room for the land on both sides; for the road's turn as well where there is one.
  const side = (rows.length > 1 ? REACH.turn : REACH.murmi.right) * unit + (input.layout === 'wide' ? 56 : 5)
  const span = right - left - 2 * side
  const middle = (left + right) / 2
  // Drawn small, the rows run flatter: a name must not reach up to the next place's Murmi.
  // A phone's only row has the height to itself and steps down instead, by more than the height of a name.
  const sways = input.layout === 'wide' ? look.sway * (unit < 1.1 ? 0.62 : 1) : rows.length === 1 ? -17 : look.sway
  const at: PlacedRows['at'] = []
  const above: number[] = []
  const below: number[] = []
  let narrowest = Infinity
  rows.forEach((count, row) => {
    const spacing = count > 1 ? Math.min(span / (count - 1), look.spacing[1] * Math.max(1, unit) * (count === 2 ? 1.18 : 1)) : 0
    if (count > 1) narrowest = Math.min(narrowest, spacing)
    let up = 0
    let down = 0
    for (let i = 0; i < count; i += 1) {
      const index = at.length
      const x = middle + (i - (count - 1) / 2) * spacing
      const sway = count === 1 ? 0 : (i % 2 ? -1 : 1) * sways * unit
      let label = labelAt(input.places[index].name, x, sway, unit, count > 1 ? spacing - (rows.length === 1 ? 40 : 10) : look.maxLabel, input.layout)
      // A long name at a row's end gives way to the road that turns round it.
      if (i === count - 1 && row < rows.length - 1) {
        const over = Math.max(0, label.right - (x + REACH.turn * 0.84 * unit - 12))
        label = { ...label, left: label.left - over, right: label.right - over }
      }
      at.push({ x, y: sway, row, label })
      up = Math.max(up, -(sway + tops[index] * unit))
      down = Math.max(down, label.bottom)
    }
    above.push(up)
    below.push(down)
  })

  const shore = input.layout === 'wide' ? 46 : 24
  const first = Math.max(...at.filter((place) => place.row === 0).map((place, i) => horizon(place.x) + look.sky - (place.y + tops[i] * unit)))
  const floor = input.height - input.reserved.bottom - shore
  const lane = 2 * look.gap
  const least = rows.slice(1).map((_, row) => below[row] + lane + above[row + 1])
  const needed = first + least.reduce((sum, pitch) => sum + pitch, 0) + below[below.length - 1]
  const spare = floor - needed
  // What is left over opens the rows up, then goes above and below them.
  const extra = rows.length > 1 ? Math.max(0, spare) * 0.6 : 0
  let y = first
  const base = [y]
  least.forEach((pitch) => {
    y += Math.max(pitch, Math.min(pitch + extra, look.pitch))
    base.push(y)
  })
  const rest = floor - (y + below[below.length - 1])
  const shift = Math.max(0, rest * 0.5)
  at.forEach((place) => {
    const move = base[place.row] + shift
    place.y += move
    place.label = { ...place.label, top: place.label.top + move, bottom: place.label.bottom + move }
  })
  const lanes = least.map((_, row) => {
    const from = base[row] + below[row]
    const to = base[row + 1] - above[row + 1]
    return { y: (from + to) / 2 + shift, slope: Math.min(18 * unit, Math.max(0, (to - from) / 2 - 21)) }
  })
  return {
    unit,
    at,
    lanes,
    height: Math.max(input.height, Math.ceil(base[base.length - 1] + shift + below[below.length - 1] + shore + input.reserved.bottom)),
    fits: spare >= 0 && (narrowest === Infinity || narrowest >= look.spacing[0] * unit) && span >= 0 && namesClear(at, unit),
  }
}

/** Whether every name is clear of the next one in its row, and of Murmi beside it. */
function namesClear(at: PlacedRows['at'], unit: number): boolean {
  return at.slice(1).every((next, i) => {
    const place = at[i]
    if (place.row !== next.row) return true
    const sideBySide = place.label.top < next.label.bottom && next.label.top < place.label.bottom
    const murmi = boxAround(place.x, place.y, unit, REACH.murmi)
    return !(sideBySide && place.label.right + 4 > next.label.left) && !(murmi.right > next.label.left && murmi.bottom > next.label.top && murmi.top < next.label.bottom)
  })
}

export function placeRows(input: SurfaceInput, tops: readonly number[], horizon: (x: number) => number): PlacedRows {
  const count = input.places.length
  if (input.layout === 'phone') {
    const unit = Math.min(1.02, input.width / 390) * (count <= 2 ? 0.88 : 0.86)
    return arrange(input, rowsOf(count, 2), unit, tops, horizon)
  }
  const [smallest, largest] = LOOK.wide.unit
  const options = [rowsOf(count, 4), ...(count > 3 ? [rowsOf(count, 3)] : count === 3 ? [rowsOf(count, 2)] : [])]
  let best: PlacedRows | null = null
  for (const rows of options) {
    for (let unit = count > 3 ? 1.22 : largest; unit >= smallest; unit -= 0.02) {
      const placed = arrange(input, rows, unit, tops, horizon)
      if (!placed.fits) continue
      if (!best || placed.unit > best.unit + 0.1) best = placed
      break
    }
  }
  // A canvas too small for either: the rows keep a size one can press, and scroll.
  return best ?? arrange(input, options[options.length - 1], 0.74, tops, horizon)
}

export const boxAround = (x: number, y: number, unit: number, box: Box): Box => ({
  left: x + box.left * unit,
  right: x + box.right * unit,
  top: y + box.top * unit,
  bottom: y + box.bottom * unit,
})
