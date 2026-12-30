/*
 * Which constellations of a subject's star map are folded, in fog, or in
 * view (the user, 2026-12-17: extend the subject's constellation map instead
 * of a new page; the rules are the ones settled for the learning network,
 * ADR 0008 and its amendment of the same day).
 *
 * - A constellation's main school year is the median of its stars'
 *   `schoolYear` (stoa-backend#751/#760); a constellation spanning many years
 *   sits where most of its stars are. No star with a year: no main year.
 * - Below the student's year (`main < studentYear`): a root, presumed
 *   mastered, folded into one "Foundations" glyph by the planet -- unless a
 *   star of it is a gap with evidence (#832, #837): a wrong answer
 *   (`wrongAnswers`, stoa-backend#765), a lost star quiz (`starQuizLost`;
 *   while a backend lacks it, `starQuizRetryAt`), or a star in progress with
 *   an unlit prerequisite. Then it stays out, where the student sees it.
 * - More than `FOG_YEARS_AHEAD` years above the student's: in the fog, a dim
 *   hint without its name.
 * - The constellation holding the recommendation is neither folded nor in the
 *   fog, whatever its year: the next step points there (ADR 0008, fifth
 *   amendment). One with a gap is still shown as a gap.
 * - Otherwise in view: also a constellation with no main year, and every
 *   constellation when the profile says no year. Unlike the learning network
 *   (which put an unknown year in the fog), the map stays as it was while a
 *   backend sends no years (stoa-backend#760 not merged on 2026-12-17).
 *
 * Presumed, not lit: folding never lights a star, and a lit star is never a
 * gap. Pure: nothing here draws or locks anything (ADR 0004).
 */
import { isRecommended } from '@/features/starmap/constellation/regions'
import type { LearningState } from '@/features/starmap/model/starMap'

/** How many school years past the student's a constellation may be and still be in view. */
export const FOG_YEARS_AHEAD = 2

/**
 * A prerequisite sitting more than `FOG_YEARS_AHEAD` years above the
 * constellation that needs it (ADR 0008 point 4): the constellation is placed
 * by its own year, and the dependency is still drawn, dashed. Unknown years
 * say nothing.
 */
export function prerequisiteFarAhead(prerequisiteYear: number | null | undefined, year: number | null | undefined): boolean {
  return typeof prerequisiteYear === 'number' && typeof year === 'number' && prerequisiteYear > year + FOG_YEARS_AHEAD
}

/** What the fold reads of a star; the evidence fields are absent on a backend without them. */
export type FoldStar = {
  unitId: string
  /** A backend from before ADR 0004 may still say `locked`: read as not lit. */
  state: LearningState | 'locked'
  schoolYear?: number | null
  recommendation?: unknown
  unlitPrerequisiteIds?: readonly string[]
  starQuizRetryAt?: string | null
  /** Questions answered wrong and not right since (stoa-backend#765). */
  wrongAnswers?: unknown
  /** Lost a star quiz and not lit since (stoa-backend#765). */
  starQuizLost?: unknown
}

export type GapEvidence = 'wrong_answer' | 'star_quiz_lost' | 'unlit_prerequisite'

export type ConstellationBand = 'folded' | 'gap' | 'view' | 'fog'

export type ConstellationFold = {
  regionId: string
  /** The median of its stars' school years, or null when none says. */
  mainYear: number | null
  band: ConstellationBand
  /** For a `gap`: its stars with evidence, and what the evidence is. */
  gaps: { unitId: string; evidence: GapEvidence[] }[]
}

/** The median of the stars' school years; null when none of them has one. */
export function mainSchoolYear(stars: readonly Pick<FoldStar, 'schoolYear'>[]): number | null {
  const years = stars
    .map((star) => star.schoolYear)
    .filter((year): year is number => typeof year === 'number' && Number.isFinite(year))
    .sort((a, b) => a - b)
  if (years.length === 0) return null
  const middle = Math.floor(years.length / 2)
  return years.length % 2 === 1 ? years[middle] : (years[middle - 1] + years[middle]) / 2
}

/** The evidence that this star is a gap, in a fixed order; empty when there is none, and always for a lit star. */
export function gapEvidence(star: FoldStar): GapEvidence[] {
  if (star.state === 'lit') return []
  const evidence: GapEvidence[] = []
  if (typeof star.wrongAnswers === 'number' && star.wrongAnswers > 0) evidence.push('wrong_answer')
  if (star.starQuizLost === true || (star.starQuizRetryAt ?? null) !== null) evidence.push('star_quiz_lost')
  if (star.state === 'in_progress' && (star.unlitPrerequisiteIds?.length ?? 0) > 0) evidence.push('unlit_prerequisite')
  return evidence
}

/** Where one constellation sits, given its stars on the map and the student's year (null: none said). */
export function foldConstellation(regionId: string, stars: readonly FoldStar[], studentYear: number | null): ConstellationFold {
  const mainYear = mainSchoolYear(stars)
  if (mainYear === null || studentYear === null) return { regionId, mainYear, band: 'view', gaps: [] }
  const next = stars.some(isRecommended)
  if (mainYear > studentYear + FOG_YEARS_AHEAD) return { regionId, mainYear, band: next ? 'view' : 'fog', gaps: [] }
  if (mainYear >= studentYear) return { regionId, mainYear, band: 'view', gaps: [] }
  const gaps = stars.map((star) => ({ unitId: star.unitId, evidence: gapEvidence(star) })).filter((gap) => gap.evidence.length > 0)
  return { regionId, mainYear, band: gaps.length > 0 ? 'gap' : next ? 'view' : 'folded', gaps }
}

/** Every constellation's fold, by id. `members`: each constellation's stars on the map. */
export function foldConstellations(
  members: readonly { regionId: string; stars: readonly FoldStar[] }[],
  studentYear: number | null,
): Map<string, ConstellationFold> {
  return new Map(members.map(({ regionId, stars }) => [regionId, foldConstellation(regionId, stars, studentYear)]))
}
