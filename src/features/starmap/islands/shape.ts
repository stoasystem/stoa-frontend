/*
 * The shapes of an island seen from above and a little in front
 * (stoa-frontend#859): an outline round (0, 0), and what can be cut from it.
 * Shared by the planet's map and the inside of one island, so both are the
 * same drawing. No React, no DOM.
 */
export type Vertex = readonly [x: number, y: number]
/** One wave round the outline: how many bumps, how deep (a share of the radius), where it starts. */
export type Wave = readonly [bumps: number, depth: number, phase: number]

const OUTLINE_STEPS = 240
const FRONT_STEPS = 90
const round = (value: number) => Number(value.toFixed(1))

/** A closed path of straight steps; close together, they read as a curve. */
export function polygon(points: readonly Vertex[]): string {
  return `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`
}

/** A round outline with waves in it. `square` below 1 fills its corners: 1 is an ellipse. */
export function outline(rx: number, ry: number, waves: readonly Wave[], square = 1): Vertex[] {
  const pull = (value: number) => Math.sign(value) * Math.abs(value) ** square
  return Array.from({ length: OUTLINE_STEPS }, (_, i) => {
    const turn = (i / OUTLINE_STEPS) * 2 * Math.PI
    const reach = waves.reduce((sum, [bumps, depth, phase]) => sum + depth * Math.sin(bumps * turn + phase), 1)
    return [pull(Math.cos(turn)) * rx * reach, pull(Math.sin(turn)) * ry * reach]
  })
}

export function moved(points: readonly Vertex[], scale: number, dx = 0, dy = 0): Vertex[] {
  return points.map(([x, y]) => [x * scale + dx, y * scale + dy])
}

/** The near edge of an outline, left to right: its lowest point at each x, where the wall hangs from. */
export function frontEdge(top: readonly Vertex[]): Vertex[] {
  const xs = top.map(([x]) => x)
  // A hair inside both ends: exactly on them no side of the outline may be found.
  const left = Math.min(...xs) + 0.02
  const right = Math.max(...xs) - 0.02
  return Array.from({ length: FRONT_STEPS + 1 }, (_, i) => {
    const x = left + (right - left) * (0.5 - 0.5 * Math.cos((Math.PI * i) / FRONT_STEPS))
    let y = -Infinity
    top.forEach((a, j) => {
      const b = top[(j + 1) % top.length]
      if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]))
    })
    return [x, y]
  })
}

/** A band of the wall, from `from` to `to` below the edge. */
export function band(edge: readonly Vertex[], from: number, to: number): string {
  return polygon([...edge.map(([x, y]): Vertex => [x, y + from]), ...edge.map(([x, y]): Vertex => [x, y + to]).reverse()])
}
