import { stepSpring } from './progress'
import { swapRole, type SwapRole } from './roles'
import { clamp, smoothstep } from './shape'
import { UNSEEN } from './words'

/**
 * One picture that makes way for another where there are no elements to change
 * (a canvas): the numbers of `MotionSwap`, on the frames of whoever draws. The
 * same role gives the same timing, so a picture and the words over it change
 * together. Only one of the two is ever drawn: the old one while `leaving`,
 * then the new one, each to be `seen` that much.
 */
export function createHandover(role: SwapRole) {
  const { words, after = UNSEEN, run = 0 } = swapRole(role)
  const still = { value: 1, speed: 0 }
  let old = { ...still }
  let next = { ...still }
  let under = { ...still }
  let leaving = false
  let changed = -Infinity
  let turn = 0
  const step = (one: { value: number; speed: number }, goal: number, pace: typeof words.come, dt: number) => {
    const { value, velocity } = stepSpring(one.value, one.speed, goal, pace, dt)
    return { value, speed: velocity }
  }
  return {
    /** Another picture from here on. In a run of changes it takes over from the last, as far as that had come: then it is there at once. */
    change(now: number) {
      const inRun = now - changed < run
      changed = now
      turn += 1
      under = { value: 0, speed: 0 }
      if (inRun) return
      if (!leaving) old = next
      next = { value: 0, speed: 0 }
      leaving = old.value > after
    },
    /** The old picture is let go of now, whoever moves on not waiting: the new one is seen as far as that was. */
    land() {
      if (!leaving) return
      leaving = false
      next = old.value > next.value ? { value: old.value, speed: 0 } : next
    },
    settle() {
      leaving = false
      next = { ...still }
      under = { ...still }
    },
    /** One frame of `dt` ms, at `now`: what of it was before the change does not count (after a long frame the picture would be ahead of the words). */
    step(dt: number, now: number) {
      dt = Math.max(0, Math.min(dt, now - changed))
      if (leaving) old = step(old, 0, words.go, dt)
      if (old.value <= after) leaving = false
      next = step(next, 1, words.come, dt)
      under = step(under, 1, words.come, dt)
    },
    /** The old picture is the one to draw. */
    get leaving() {
      return leaving
    },
    get running() {
      return leaving || next.value < 1 || under.value < 1
    },
    /** How much is seen of the one to draw, 0 to 1. */
    get seen() {
      const { value } = leaving ? old : next
      return value === 1 ? 1 : smoothstep(after, 1, value)
    },
    /** For what lies under both and only turns into something else: how far it has, from the change on, 0 to 1. */
    get under() {
      return clamp(under.value)
    },
    /** Which change this is. */
    get turn() {
      return turn
    },
  }
}
export type Handover = ReturnType<typeof createHandover>
