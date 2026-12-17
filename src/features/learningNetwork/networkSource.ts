/*
 * What the learning-network page (#829) reads from `GET /practice/knowledge-map`.
 *
 * The network needs `zones` and `zoneDependencies` (stoa-backend#758, #753)
 * and, if it can have them, each star's `schoolYear` (stoa-backend#760,
 * #751). Neither PR is merged yet, so a backend today sends none of them:
 * then the page shows a plain "not ready" state instead of a network, rather
 * than throwing. Without `schoolYear` the layout falls back to each zone's
 * `years`, so its absence alone does not stop the network.
 *
 * The response is read defensively: an entry that does not have the shape
 * `networkInput.ts` copies from the backend's prose is skipped, not trusted.
 */
import type { HorizonChapter, NetworkZone, StarSchoolYears, ZoneDependency, ZoneLocale } from '@/features/learningNetwork/layout/networkInput'
import type { KnowledgeMapResponse, KnowledgeMapStar } from '@/types/practice'

/** The knowledge map as it may arrive: today's fields, and the network's when the backend has them. */
export type NetworkKnowledgeMap = KnowledgeMapResponse & {
  zones?: unknown
  zoneDependencies?: unknown
  /** Provisional (#831): stoa-backend#754 has no shape yet; read as `networkInput.ts`'s `HorizonChapter`. */
  horizonChapters?: unknown
  stars: (KnowledgeMapStar & { schoolYear?: number | null })[]
}

export type StarLookOfZone = { lit: number; inProgress: number; total: number }

export type NetworkSource =
  | {
      kind: 'ready'
      zones: NetworkZone[]
      zoneDependencies: ZoneDependency[]
      /** Horizon chapters (#754), provisional; empty while the backend sends none. */
      horizonChapters: HorizonChapter[]
      /** Empty when no star carries `schoolYear` (backend without #760). */
      starSchoolYears: StarSchoolYears
      litUnitIds: string[]
      /** unitId -> its state, for the zone glyphs. */
      starStates: ReadonlyMap<string, KnowledgeMapStar['state']>
      /** Subject id -> its name as the backend gives it. */
      subjectNames: ReadonlyMap<string, string>
    }
  /** The backend sends no network yet: these fields are missing. */
  | { kind: 'missing'; fields: ('zones' | 'zoneDependencies')[] }
  /** The fields are there but hold no zone. */
  | { kind: 'empty' }

const LOCALES: readonly ZoneLocale[] = ['de', 'en', 'fr', 'it']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function namesOf(names: unknown, id: string): NetworkZone['names'] {
  const namesRecord = isRecord(names) ? names : {}
  const fallback = LOCALES.map((locale) => namesRecord[locale]).find((name): name is string => typeof name === 'string' && name !== '') ?? id
  return Object.fromEntries(
    LOCALES.map((locale) => {
      const name = namesRecord[locale]
      return [locale, typeof name === 'string' && name !== '' ? name : fallback]
    }),
  ) as NetworkZone['names']
}

function zoneOf(value: unknown): NetworkZone | null {
  if (!isRecord(value)) return null
  const { zoneId, subjectId, names, unitIds, years } = value
  if (typeof zoneId !== 'string' || !zoneId || typeof subjectId !== 'string' || !subjectId) return null
  const zoneNames = namesOf(names, zoneId)
  const units = Array.isArray(unitIds) ? unitIds.filter((id): id is string => typeof id === 'string') : []
  const range =
    isRecord(years) && typeof years.from === 'number' && typeof years.to === 'number' ? { from: years.from, to: years.to } : null
  return { zoneId, subjectId, names: zoneNames, unitIds: units, years: range }
}

function horizonChapterOf(value: unknown): HorizonChapter | null {
  if (!isRecord(value)) return null
  const { chapterId, subjectId, names, zoneIds } = value
  if (typeof chapterId !== 'string' || !chapterId || typeof subjectId !== 'string' || !subjectId) return null
  const zones = Array.isArray(zoneIds) ? zoneIds.filter((id): id is string => typeof id === 'string') : []
  return { chapterId, subjectId, names: namesOf(names, chapterId), zoneIds: zones }
}

function dependencyOf(value: unknown): ZoneDependency | null {
  if (!isRecord(value)) return null
  return typeof value.from === 'string' && typeof value.to === 'string' ? { from: value.from, to: value.to } : null
}

export function networkSourceOf(sky: NetworkKnowledgeMap): NetworkSource {
  const missing: ('zones' | 'zoneDependencies')[] = []
  if (!Array.isArray(sky.zones)) missing.push('zones')
  if (!Array.isArray(sky.zoneDependencies)) missing.push('zoneDependencies')
  if (missing.length > 0) return { kind: 'missing', fields: missing }

  const zones = (sky.zones as unknown[]).map(zoneOf).filter((zone): zone is NetworkZone => zone !== null)
  if (zones.length === 0) return { kind: 'empty' }
  const zoneDependencies = (sky.zoneDependencies as unknown[])
    .map(dependencyOf)
    .filter((edge): edge is ZoneDependency => edge !== null)

  const horizonChapters = Array.isArray(sky.horizonChapters)
    ? (sky.horizonChapters as unknown[]).map(horizonChapterOf).filter((chapter): chapter is HorizonChapter => chapter !== null)
    : []

  const stars = Array.isArray(sky.stars) ? sky.stars : []
  const starSchoolYears: Record<string, number> = {}
  for (const star of stars) {
    if (typeof star.schoolYear === 'number') starSchoolYears[star.unitId] = star.schoolYear
  }
  return {
    kind: 'ready',
    zones,
    zoneDependencies,
    horizonChapters,
    starSchoolYears,
    litUnitIds: stars.filter((star) => star.state === 'lit').map((star) => star.unitId),
    starStates: new Map(stars.map((star) => [star.unitId, star.state])),
    subjectNames: new Map((sky.galaxies ?? []).map((galaxy) => [galaxy.subjectId, galaxy.name])),
  }
}

/** How far a zone's stars are: lit, in progress, of all its stars on this map. */
export function zoneProgress(unitIds: readonly string[], states: ReadonlyMap<string, KnowledgeMapStar['state']>): StarLookOfZone {
  let lit = 0
  let inProgress = 0
  for (const unitId of unitIds) {
    const state = states.get(unitId)
    if (state === 'lit') lit += 1
    else if (state === 'in_progress') inProgress += 1
  }
  return { lit, inProgress, total: unitIds.length }
}
