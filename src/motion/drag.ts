import type { DragRules } from './roles'

/** The arithmetic of dragging a surface down. Offsets are px below open, one to one with the finger. */

/** Less than this (px) is a press, not a drag. */
export const DRAG_SLOP = 3
/** A flick is at least this long (px), so a jittery tap is not one. */
const FLICK_MIN = 10

/** Pulled `distance` px past open, it follows less and less, never more than `give`. */
function rubber(distance: number, give: number) {
  return give <= 0 ? 0 : give * (1 - 1 / ((distance * 0.55) / give + 1))
}

/** Where a pull (negative upwards) puts the surface: with the finger down to `travel`, resisted above open. */
export function offsetFor(pull: number, travel: number, give: number) {
  return pull >= 0 ? Math.min(pull, travel) : 0 - rubber(-pull, give)
}

/** The pull that puts it at `offset`, so one caught there does not jump. */
export function pullFor(offset: number, give: number) {
  if (offset >= 0) return offset
  return give <= 0 ? 0 : 0 - (give / 0.55) * (1 / (1 - Math.min(0.95, -offset / give)) - 1)
}

export type DragSample = { at: number; offset: number }

/** The samples the finger's speed is read from: the last `restMs`, and never fewer than two. */
export function trackSample(samples: readonly DragSample[], sample: DragSample, restMs: number): DragSample[] {
  const all = [...samples, sample]
  while (all.length > 2 && sample.at - all[0].at > restMs) all.shift()
  return all
}

/** The finger's speed as it lifted, px/ms, down positive; 0 if it had come to rest. */
export function releaseSpeed(samples: readonly DragSample[], liftedAt: number, restMs: number) {
  const first = samples[0]
  const last = samples[samples.length - 1]
  if (!first || !last || liftedAt - last.at > restMs || last.at - first.at < 1) return 0
  return Math.min(6, Math.max(-4, (last.offset - first.offset) / (last.at - first.at)))
}

/** Whether a surface let go there closes: flicked down, or left past its share of the height. */
export function dismisses(
  { offset, speed, moved, height }: { offset: number; speed: number; moved: number; height: number },
  rules: DragRules,
) {
  if (moved >= FLICK_MIN && Math.abs(speed) > rules.flick) return speed > 0
  return height > 0 && offset > height * rules.dismissFraction
}

/** Which of its two heights a surface let go between them settles at: `up` px over the lower one, a flick up or down first, else the nearer. */
export function settleLevel(up: number, span: number, speed: number, flick: number): 'low' | 'high' {
  if (Math.abs(speed) > flick) return speed > 0 ? 'low' : 'high'
  return up > span / 2 ? 'high' : 'low'
}
