import type { Point } from '@/features/starmap/surface/geometry/types'

const round = (n: number) => Math.round(n * 10) / 10

export function bezier(a: Point, b: Point, c: Point, d: Point, steps = 24): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const u = 1 - t
    const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]
    return [at(0), at(1)] as const
  })
}

export function lengthOf(points: readonly Point[]): number {
  let sum = 0
  for (let i = 1; i < points.length; i += 1) sum += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return sum
}

/** The first `share` of a line, by length. */
export function pathShare(points: readonly Point[], share: number): Point[] {
  if (share >= 1) return [...points]
  let left = lengthOf(points) * Math.max(0, share)
  const out: Point[] = [points[0]]
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]]
    const step = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (step >= left) {
      const k = step ? left / step : 0
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k])
      break
    }
    out.push(b)
    left -= step
  }
  return out
}

export function linePath(points: readonly Point[]): string {
  return points.map((p, i) => `${i ? 'L' : 'M'}${round(p[0])} ${round(p[1])}`).join('')
}

/** A closed outline through the middles of its own edges: no corners. */
export function softLoop(points: readonly Point[]): string {
  const mid = (a: Point, b: Point) => `${round((a[0] + b[0]) / 2)} ${round((a[1] + b[1]) / 2)}`
  let d = `M${mid(points[points.length - 1], points[0])}`
  points.forEach((p, i) => {
    d += `Q${round(p[0])} ${round(p[1])} ${mid(p, points[(i + 1) % points.length])}`
  })
  return `${d}Z`
}
