/*
 * How well the drawing of a picked constellation reads (`pickLayout.ts` moves
 * nothing for one that reads no better). Told from the lines as they are drawn,
 * whoever found them. Pure.
 */
import { cross, stepKey } from '@/features/starmap/fold/flightPaths'
import { ORBIT, type OrbitNode, type Point } from '@/features/starmap/fold/orbitLayout'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'

/** Lower is better in all of them. */
export type Reading = {
  /** All the lines, px and radians. */
  length: number
  turning: number
  /** Lines that turn or go round so much that the eye loses them, or are only a stub. */
  hooks: number
  /** By how much those turn more than that: a line that winds to and fro is worse than one that goes round once. */
  winding: number
  /** Arrows of ways out that end under the name of their planet or behind it; the same of any line. */
  hiddenArrows: number
  hidden: number
  /** Direct ones over 1.3 times as long as the way across. */
  roundabout: number
  /** Lines that cross; of those, two that are both direct. */
  crossings: number
  directCrossings: number
}

const HOOK = { turning: 1.75, longer: 1.3, stub: 60 } as const

/** How badly it reads, in one number: two direct lines that cross are the worst, then an arrow lost, a hook, a way round. */
export const badness = (read: Reading) =>
  read.directCrossings * 4 + (read.hiddenArrows + read.roundabout + read.hooks) * 2 + read.hidden * 0.7 + read.crossings + read.turning * 0.4 + read.winding * 1.5

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export const pointsOfLine = (d: string): Point[] => d.slice(1).split('L').map((pair) => pair.split(' ').map(Number)).map(([x, y]) => ({ x, y }))

/** A line's points about every 10 px: its own are rounded, and too near each other to say how it turns. */
function thinned(d: string): Point[] {
  const points = pointsOfLine(d)
  const last = points[points.length - 1]
  const out = [points[0]]
  for (const p of points) if (distance(p, out[out.length - 1]) >= 10) out.push(p)
  if (out.length > 1 && distance(last, out[out.length - 1]) < 5) out.pop()
  out.push(last)
  return out
}

function shapeOf(points: readonly Point[]): { length: number; turning: number } {
  let [length, turning] = [0, 0]
  for (let i = 1; i < points.length; i += 1) {
    length += distance(points[i - 1], points[i])
    if (i < 2) continue
    const turn = Math.abs(Math.atan2(points[i].y - points[i - 1].y, points[i].x - points[i - 1].x) - Math.atan2(points[i - 1].y - points[i - 2].y, points[i - 1].x - points[i - 2].x))
    turning += turn > Math.PI ? 2 * Math.PI - turn : turn
  }
  return { length, turning }
}

/** Reads the lines of `steps` with the planets standing at `at`. */
export function readingOf(steps: readonly RouteStep[], lines: ReadonlyMap<string, string>, picked: string, nodes: readonly OrbitNode[], at: ReadonlyMap<string, Point>): Reading {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const all = steps.flatMap((step) => {
    const d = lines.get(stepKey(step))
    return d && d.length > 4 ? [{ ...step, direct: step.from === picked || step.to === picked, points: thinned(d) }] : []
  })
  const read: Reading = { length: 0, turning: 0, hooks: 0, winding: 0, hiddenArrows: 0, hidden: 0, roundabout: 0, crossings: 0, directCrossings: 0 }
  all.forEach(({ from, to, direct, points }, i) => {
    const { length, turning } = shapeOf(points)
    const longer = length / Math.max(1, distance(points[0], points[points.length - 1]))
    const target = byId.get(to)
    const p = at.get(to)
    // One that comes up from below ends at the name, not at the planet.
    const atName = target !== undefined && p !== undefined && distance(points[points.length - 1], p) > target.r + ORBIT.clear + 3
    const top = target && p ? p.y + target.r + ORBIT.nameGap : 0
    const behind = target !== undefined && p !== undefined && points.some((one) => Math.abs(one.x - p.x) < target.name.width / 2 && one.y > top && one.y < top + target.name.height)
    read.length += length
    read.turning += turning
    if (turning > HOOK.turning || longer > HOOK.longer || (atName && length < HOOK.stub)) read.hooks += 1
    read.winding += Math.max(0, turning - HOOK.turning)
    if (atName || behind) read.hidden += 1
    if ((atName || behind) && from === picked) read.hiddenArrows += 1
    if (direct && longer > HOOK.longer) read.roundabout += 1
    for (const other of all.slice(i + 1)) {
      if (!cross(points, other.points)) continue
      read.crossings += 1
      if (direct && other.direct) read.directCrossings += 1
    }
  })
  return read
}
