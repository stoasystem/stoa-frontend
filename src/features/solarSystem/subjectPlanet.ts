/* Which planet each subject is drawn as (card 136, stoa-docs/design/planet-system/mapping.json).
 * The spare planets carry no subject until one is planned; a subject not listed is drawn as the moon. */
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { normalSubjectId } from '@/lib/subjects'

export const SUBJECT_PLANET = { english: 'earth', german: 'mars', physics: 'jupiter', math: 'saturn' } as const satisfies Record<string, PlanetBody>
export type PlanetSubject = keyof typeof SUBJECT_PLANET

/** The subjects with a planet, from the sun outwards. */
export const ORBIT_ORDER = Object.keys(SUBJECT_PLANET) as PlanetSubject[]

/** 轨道按太阳系的真实顺序，从太阳往外：地球、火星、木星、土星，各挂一科。 */
export const SOLAR_ORDER = ['earth', 'mars', 'jupiter', 'saturn'] as const satisfies readonly PlanetBody[]

/** A planet's orbit slot from the sun outwards, or -1 when it has none. */
export function orbitOf(body: PlanetBody): number {
  return (SOLAR_ORDER as readonly PlanetBody[]).indexOf(body)
}

export const UNASSIGNED_PLANET: PlanetBody = 'moon'

/** The planet of a subject, or null when it has none yet. */
export function planetOf(subjectId: string, name = ''): PlanetBody | null {
  const id = normalSubjectId(subjectId) ?? normalSubjectId(name)
  return id && id in SUBJECT_PLANET ? SUBJECT_PLANET[id as PlanetSubject] : null
}

/** The planet a subject is drawn as: its own, else the moon. */
export function planetOrMoon(subjectId: string, name = ''): PlanetBody {
  return planetOf(subjectId, name) ?? UNASSIGNED_PLANET
}
