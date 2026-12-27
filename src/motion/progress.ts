import type { Spring } from './roles'

/**
 * A progress between 0 and 1 that can be caught, turned round and let go: a
 * spring's keeps its speed when its goal changes. It says once when it is
 * there, and is there at once in a hidden tab, which gets no frames.
 */

/** The longest step of one frame (ms), so a slow frame slows the motion rather than skip its way. */
export const LONGEST_FRAME = 48

/** One step of `dt` ms towards `goal`: aims past it and stops on it, with no overshoot and no long creep. */
export function stepSpring(value: number, velocity: number, goal: number, spring: Spring, dt: number) {
  const direction = Math.sign(goal - value)
  if (direction === 0) return { value: goal, velocity: 0, arrived: true }
  const aim = goal + direction * spring.tail
  for (let left = dt; left > 0; left -= 1) {
    const h = Math.min(1, left)
    velocity += (-spring.pace * spring.pace * (value - aim) - 2 * spring.pace * velocity) * h
    value += velocity * h
    if ((goal - value) * direction <= 0) return { value: goal, velocity: 0, arrived: true }
  }
  return { value, velocity, arrived: false }
}

/**
 * One step of `dt` ms of the same spring, for what is not a share of a way but a
 * place in px: straight to `goal`, whatever speed it comes with, and exact for
 * any `dt`. The caller says when it is near enough.
 */
export function stepTowards(value: number, velocity: number, goal: number, pace: number, dt: number) {
  const off = value - goal
  const push = velocity + pace * off
  const fade = Math.exp(-pace * dt)
  return { value: goal + (off + push * dt) * fade, velocity: (velocity - pace * push * dt) * fade }
}

/** A spring, or a straight line of so many ms from 0 to 1. */
export type Pace = Spring | { linear: number }

export function createProgress({ onFrame, onArrive }: { onFrame: () => void; onArrive: () => void }) {
  let value = 1
  let velocity = 0
  let goal = 1
  let pace: Pace | null = null
  let frame = 0
  let last: number | null = null

  function halt() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    pace = null
    document.removeEventListener('visibilitychange', onVisibility)
  }

  function arrive() {
    halt()
    value = goal
    velocity = 0
    onArrive()
  }

  function onVisibility() {
    if (document.hidden) arrive()
  }

  function tick(now: number) {
    frame = 0
    if (!pace) return
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : now - last)
    last = now
    let arrived: boolean
    if ('linear' in pace) {
      const step = dt / Math.max(1, pace.linear)
      value = goal > value ? Math.min(goal, value + step) : Math.max(goal, value - step)
      arrived = value === goal
    } else {
      ;({ value, velocity, arrived } = stepSpring(value, velocity, goal, pace, dt))
    }
    if (arrived) {
      arrive()
      return
    }
    // Before the paint, which may measure and end it.
    frame = requestAnimationFrame(tick)
    onFrame()
  }

  return {
    get value() {
      return value
    },
    /** 1/ms. */
    get speed() {
      return velocity
    },
    get running() {
      return pace !== null
    },
    /** Put there by hand (a finger): whatever was running stops. */
    hold(at: number) {
      halt()
      value = at
      velocity = 0
      goal = at
    },
    /** Off to `next`, from where it is and at the speed it has, or `speed` (1/ms). */
    to(next: number, by: Pace, speed = velocity) {
      halt()
      goal = next
      velocity = speed
      if (document.hidden || typeof requestAnimationFrame === 'undefined') {
        arrive()
        return
      }
      pace = by
      document.addEventListener('visibilitychange', onVisibility)
      frame = requestAnimationFrame(tick)
    },
    /** Stops where it is, saying nothing. */
    halt,
  }
}
