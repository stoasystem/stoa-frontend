import { IGNITE_ROLES, type IgniteRole } from './roles'

/**
 * A progress ring becoming the finished mark, as a pure function of the time
 * since it started: the same instant always gives the same picture, so whoever
 * draws it keeps no state but when it began. The windows are in `roles.ts`.
 */
export type Ignition = {
  /** How much of the ring is drawn, 0..1. */
  ring: number
  /** How far the ring has closed into the core, 0..1. */
  fold: number
  /** The core's size, times its own. */
  core: number
  /** From the core (0) to the finished shape (1). */
  shape: number
  /** The strength of the light behind it, 0..1 (already times the role's own). */
  glow: number
  /** How far that light has come up, whatever it has faded since: what stands in its place gives way by this much. */
  lit: number
  /** How much of the line that leads to it is filled, 0..1. */
  line: number
}

const ease = (ms: number, [from, to]: readonly [number, number]) => {
  const t = Math.max(0, Math.min(1, (ms - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** `from`: how full the ring really was. Before it starts (`ms` below 0) nothing has moved. */
export function igniteAt(role: IgniteRole, ms: number, from = 0): Ignition {
  const spec = IGNITE_ROLES[role]
  const start = Number.isFinite(from) ? Math.max(0, Math.min(1, from)) : 0
  const lit = ease(ms, spec.glow.up)
  return {
    ring: start + (1 - start) * ease(ms, spec.ring),
    fold: ease(ms, spec.fold),
    core: 1 + (spec.swell - 1) * ease(ms, spec.take),
    shape: ease(ms, spec.shape),
    glow: spec.glow.strength * lit * (1 - ease(ms, spec.glow.away)),
    lit,
    line: ease(ms, spec.line),
  }
}

/** How long the mark itself takes, ms; what is written beside it may stay longer. */
export function igniteMs(role: IgniteRole): number {
  const { shape, glow, line } = IGNITE_ROLES[role]
  return Math.max(shape[1], glow.away[1], line[1])
}

/** How plainly what is written beside it shows, 0..1. */
export function igniteWords(role: IgniteRole, ms: number): number {
  const { words } = IGNITE_ROLES[role]
  return ease(ms, words.in) * (1 - ease(ms, words.out))
}
