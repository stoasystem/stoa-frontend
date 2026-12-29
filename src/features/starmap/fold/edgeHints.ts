/*
 * Where the hints at the edge of the constellation tree stand (#867, #868): a
 * small button naming something the picked constellation is tied to that is
 * not in the picture -- scrolled out of it, or in the other subject. What
 * comes after stands along the top edge, what comes before along the bottom.
 * Each takes the free place nearest to over (or under) what it points to, off
 * the card, the lines, and the planets still bright, and off each other. The
 * bottom edge is the ground, `foot` below the tree. Pure.
 */
import { cross } from '@/features/starmap/fold/flightPaths'
import type { Point } from '@/features/starmap/fold/orbitLayout'

export type Box = { left: number; top: number; width: number; height: number }

export type HintWant = { id: string; edge: 'top' | 'bottom'; /** Where across it would like its middle. */ x: number; width: number; height: number }

export const EDGE_HINT = { inset: 6, gap: 6, step: 12, rows: 6, lineGap: 5 } as const

/** What crossing a line costs one to a hint: more than some of a name, less than going under the card. */
const CROSSED = 20

const shared = (a: Box, b: Box, pad: number) =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left) + pad) *
  Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top) + pad)

export function placeHints(
  wants: readonly HintWant[],
  stage: { width: number; height: number; left: number; right: number; foot?: number },
  keepClear: readonly { box: Box; weight: number }[],
): Map<string, Box> {
  const placed = new Map<string, Box>()
  for (const want of wants) {
    const lo = stage.left
    const hi = Math.max(lo, stage.width - stage.right - want.width)
    let best: { box: Box; cost: number } | null = null
    for (let row = 0; row < EDGE_HINT.rows; row += 1) {
      const down = EDGE_HINT.inset + row * (want.height + EDGE_HINT.gap)
      const top = want.edge === 'top' ? down : stage.height + (stage.foot ?? 0) - down - want.height
      if (top < 0 || top + want.height > stage.height + (stage.foot ?? 0)) break
      for (let left = lo; ; left = Math.min(hi, left + EDGE_HINT.step)) {
        const box = { left, top, width: want.width, height: want.height }
        const cost =
          keepClear.reduce((sum, one) => (shared(box, one.box, 0) > 0 ? sum + one.weight : sum), 0) +
          [...placed.values()].reduce((sum, other) => (shared(box, other, EDGE_HINT.gap - 1) > 0 ? sum + 5000 : sum), 0) +
          Math.abs(left + want.width / 2 - want.x) / 10 +
          row * 14
        if (!best || cost < best.cost) best = { box, cost }
        if (left >= hi) break
      }
    }
    if (best) placed.set(want.id, best.box)
  }
  return placed
}

/**
 * The line from a planet to a hint: to the hint's near side where the two are
 * level, else out to one side of the planet and up or down onto the hint, or
 * straight, whichever crosses the least of `over` and of the other `lines` (#875). An SVG path, empty where the two touch.
 */
export function hintLine(from: { x: number; y: number; r: number }, hint: Box, over: readonly { box: Box; weight: number }[], lines: readonly (readonly Point[])[] = []): string {
  const under = from.y > hint.top + hint.height / 2
  const end = { x: Math.max(hint.left + 20, Math.min(hint.left + hint.width - 20, from.x)), y: under ? hint.top + hint.height + EDGE_HINT.lineGap : hint.top - EDGE_HINT.lineGap }
  const level = Math.abs(from.y - hint.top - hint.height / 2) < hint.height / 2 + from.r && (from.x < hint.left || from.x > hint.left + hint.width)
  const ends = level ? [{ x: from.x < hint.left ? hint.left - EDGE_HINT.lineGap : hint.left + hint.width + EDGE_HINT.lineGap, y: hint.top + hint.height / 2 }] : [end, { x: hint.left + 24, y: end.y }, { x: hint.left + hint.width / 2, y: end.y }, { x: hint.left + hint.width - 24, y: end.y }]
  let best: { d: string; cost: number } | null = null
  for (const to of ends) {
    for (const bend of [{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, { x: to.x, y: from.y }, { x: from.x, y: (from.y + to.y) / 2 }]) {
      const points = Array.from({ length: 33 }, (_, i) => {
        const t = i / 32
        const mix = (k: 'x' | 'y') => (1 - t) * (1 - t) * from[k] + 2 * (1 - t) * t * bend[k] + t * t * to[k]
        return { x: mix('x'), y: mix('y') }
      }).filter((p) => Math.hypot(p.x - from.x, p.y - from.y) > from.r + EDGE_HINT.lineGap)
      if (points.length < 2) continue
      const cost = points.reduce((sum, p) => sum + over.reduce((hits, { box, weight }) => (p.x > box.left && p.x < box.left + box.width && p.y > box.top && p.y < box.top + box.height ? hits + weight : hits), 0), 0) + lines.filter((line) => cross(points, line)).length * CROSSED
      if (!best || cost < best.cost) best = { d: `M${points.map((p) => `${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`).join('L')}`, cost }
    }
  }
  return best?.d ?? ''
}
