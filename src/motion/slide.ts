import { LONGEST_FRAME, stepTowards } from './progress'
import { swapRole, type SwapRole } from './roles'

/**
 * `MotionGlide` where there is no element to move (a canvas): what is drawn is
 * set in its new place at once, and drawn as far off it as it still has to go.
 * On the frames of whoever draws, and the pace of the same role, so a picture
 * and the elements round it go together. `near`: closer to its place than this, each of them is there.
 *
 *   slide.from({ y: was.y - now.y })   // set elsewhere: on from where it is seen, at the speed it has
 *   slide.step(dt)                     // each frame, while `running`
 *   slide.at.y                         // how far off its place to draw it
 */
export function createSlide<K extends string>(role: SwapRole, near: Record<K, number>) {
  const keys = Object.keys(near) as K[]
  const none = () => Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>
  let at = none()
  let speed = none()
  let running = false
  /** No frame yet since it set out: whoever draws may have rested, or taken long over the last one, before that. */
  let fresh = false
  const settle = () => {
    at = none()
    speed = none()
    running = false
  }
  return {
    from(off: Record<K, number>) {
      for (const key of keys) at[key] += off[key]
      fresh ||= !running
      running = true
    },
    step(dt: number) {
      if (!running) return
      const { pace } = swapRole(role).height
      dt = Math.min(fresh ? 16 : LONGEST_FRAME, dt)
      fresh = false
      for (const key of keys) {
        const next = stepTowards(at[key], speed[key], 0, pace, dt)
        at[key] = next.value
        speed[key] = next.velocity
      }
      // Slow enough: at this speed the spring would not carry it out of `near` again.
      if (keys.every((key) => Math.abs(at[key]) < near[key] && Math.abs(speed[key]) < near[key] * pace)) settle()
    },
    /** There at once. */
    settle,
    get at(): Readonly<Record<K, number>> {
      return at
    },
    get running() {
      return running
    },
  }
}
export type Slide<K extends string> = ReturnType<typeof createSlide<K>>
