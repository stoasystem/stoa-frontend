import { clamp, smoothstep } from './shape'

/** The new words only come up once the old ones are nearly gone: never two texts to read at once. */
export const UNSEEN = 0.3
export const seen = (value: number, from = UNSEEN, whole = 1) => (value >= whole ? '' : String(smoothstep(from, whole, value)))
/** How much of the way it has gone, of the part of it that is seen. */
export const shown = (value: number, from = UNSEEN) => clamp((value - from) / (1 - from))

/** The `order` of two of which only the way from the one to the other is known: 1 on to the next, -1 back, 0 none, and they only fade. */
export const orderOf = (from: string, to: string, way: 1 | -1 | 0): readonly string[] => (way === 0 ? [] : way === 1 ? [from, to] : [to, from])
