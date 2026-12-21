/*
 * Horizon chapters (stoa-backend#763, contract `754-contract.md`): goals past
 * the constellations, with no stars of their own, that a student can set as
 * a lighthouse. `GET /practice/knowledge-map` sends them as
 * `horizonChapters`, always the whole list; empty until their list is
 * approved, and missing from a backend before it. Read defensively: an entry
 * without the shape is skipped.
 */
import type { SupportedLanguage } from '@/i18n/languages'

export type HorizonChapter = {
  chapterId: string
  subjectId: string
  names: Record<SupportedLanguage, string>
  /** The constellations it builds on, one at least. */
  zoneIds: string[]
}

const LANGUAGES: readonly SupportedLanguage[] = ['de', 'en', 'fr', 'it']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function chapterOf(value: unknown): HorizonChapter | null {
  if (!isRecord(value)) return null
  const { chapterId, subjectId, names, zoneIds } = value
  if (typeof chapterId !== 'string' || !chapterId.startsWith('horizon-') || typeof subjectId !== 'string' || !subjectId) return null
  const zones = Array.isArray(zoneIds) ? zoneIds.filter((id): id is string => typeof id === 'string' && id !== '') : []
  if (zones.length === 0) return null
  const given = isRecord(names) ? names : {}
  const fallback = LANGUAGES.map((language) => given[language]).find((name): name is string => typeof name === 'string' && name !== '') ?? chapterId
  const named = Object.fromEntries(
    LANGUAGES.map((language) => [language, typeof given[language] === 'string' && given[language] ? (given[language] as string) : fallback]),
  ) as Record<SupportedLanguage, string>
  return { chapterId, subjectId, names: named, zoneIds: zones }
}

/** The well-formed horizon chapters of a knowledge map response; none when it has no such field. */
export function horizonChaptersOf(sky: unknown): HorizonChapter[] {
  const list = isRecord(sky) && Array.isArray(sky.horizonChapters) ? sky.horizonChapters : []
  return list.map(chapterOf).filter((chapter): chapter is HorizonChapter => chapter !== null)
}
