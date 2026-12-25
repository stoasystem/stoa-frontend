import { clamp, smoothstep } from './shape'

/** The new words only come up once the old ones are nearly gone: never two texts to read at once. */
export const UNSEEN = 0.3
export const seen = (value: number, from = UNSEEN) => (value === 1 ? '' : String(smoothstep(from, 1, value)))
/** How much of the way it has gone, of the part of it that is seen. */
export const shown = (value: number, from = UNSEEN) => clamp((value - from) / (1 - from))
