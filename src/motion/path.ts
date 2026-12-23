/** A drawn line as points, and where one is a given way along it. */
export type PathPoint = { x: number; y: number }
/** `at[i]`: how far along the line point `i` is. */
export type MeasuredPath = { points: readonly PathPoint[]; at: readonly number[]; total: number }

export function measurePath(points: readonly PathPoint[]): MeasuredPath {
  const at = [0]
  for (let i = 1; i < points.length; i += 1) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  return { points, at, total: at[at.length - 1] }
}

/** The point `distance` along the line, held to its ends, and the way the line runs there (a unit vector). */
export function pathAt({ points, at }: MeasuredPath, distance: number): PathPoint & { ux: number; uy: number } {
  let i = 1
  while (i < at.length - 1 && at[i] < distance) i += 1
  const a = points[i - 1]
  const b = points[i]
  const span = at[i] - at[i - 1] || 1
  const share = Math.max(0, Math.min(1, (distance - at[i - 1]) / span))
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, ux: (b.x - a.x) / span, uy: (b.y - a.y) / span }
}

/** The line from `from` to `to`, both distances along it, with every corner between. */
export function pathBetween(path: MeasuredPath, from: number, to: number): PathPoint[] {
  const { x, y } = pathAt(path, from)
  const end = pathAt(path, to)
  return [{ x, y }, ...path.points.filter((_, i) => path.at[i] > from && path.at[i] < to), { x: end.x, y: end.y }]
}
