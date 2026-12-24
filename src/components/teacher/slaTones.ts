import type { PillTone } from '@/components/base'

/** The response time as a pill: the same tones on a row of the list and on the request. */
export const slaTones = { within_target: 'neutral', at_risk: 'gold', breached: 'danger' } as const satisfies Record<string, PillTone>
