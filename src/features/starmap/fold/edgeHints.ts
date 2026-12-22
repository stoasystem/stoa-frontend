/*
 * Where the hints at the edge of the constellation tree stand (#867, #868): a
 * small button naming something the picked constellation is tied to that is
 * not in the picture -- scrolled out of it, or in the other subject. What
 * comes after stands along the top edge, what comes before along the bottom.
 * Each takes the free place nearest to over (or under) what it points to, off
 * the card, the lines, and the planets still bright, and off each other. Pure.
 */
export type Box = { left: number; top: number; width: number; height: number }

export type HintWant = { id: string; edge: 'top' | 'bottom'; /** Where across it would like its middle. */ x: number; width: number; height: number }

export const EDGE_HINT = { inset: 6, gap: 6, step: 12, rows: 6 } as const

const shared = (a: Box, b: Box, pad: number) =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left) + pad) *
  Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top) + pad)

export function placeHints(
  wants: readonly HintWant[],
  stage: { width: number; height: number; left: number; right: number },
  keepClear: readonly { box: Box; weight: number }[],
): Map<string, Box> {
  const placed = new Map<string, Box>()
  for (const want of wants) {
    const lo = stage.left
    const hi = Math.max(lo, stage.width - stage.right - want.width)
    let best: { box: Box; cost: number } | null = null
    for (let row = 0; row < EDGE_HINT.rows; row += 1) {
      const down = EDGE_HINT.inset + row * (want.height + EDGE_HINT.gap)
      const top = want.edge === 'top' ? down : stage.height - down - want.height
      if (top < 0 || top + want.height > stage.height) break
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
