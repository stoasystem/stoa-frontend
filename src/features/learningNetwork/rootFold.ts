/*
 * The root fold of the learning network (#832, ADR 0008 decision 4,
 * CONTEXT.md「根基」): the constellation zones below the student's school
 * year are presumed mastered and folded into one root cluster; a zone with an
 * evidenced gap stays outside the fold, where the student sees it.
 *
 * Presumed, not lit: a student new to the platform in a higher year has lit
 * nothing, and their roots fold all the same. Only evidence keeps a zone out:
 *
 * - a wrong answer on one of its stars (`wrongAnswers`, stoa-backend#762);
 * - a lost star quiz (`starQuizLost`, stoa-backend#762; until that ships,
 *   `starQuizRetryAt`, which the map only sends while the retry is still
 *   cooling down);
 * - a star of it in progress that still has an unlit prerequisite.
 *
 * The gap is the star the evidence is about. For the third kind that is the
 * star in progress, not its unlit prerequisites: a new student has lit
 * nothing, so taking the prerequisites would unfold every root that any star
 * they start leans on.
 *
 * A lit star is never a gap: lighting it is the strongest evidence there is.
 *
 * Pure: no screen, no route. The layout model (#828) takes the result; the
 * network page draws it (#829). Nothing here locks anything (ADR 0004).
 */
import { mainSchoolYear, yearBand } from '@/features/learningNetwork/layout/mainYear'
import type { StarSchoolYears } from '@/features/learningNetwork/layout/networkInput'
import type { KnowledgeMapStar } from '@/types/practice'

/**
 * A constellation zone as `GET /practice/knowledge-map` sends it in `zones`
 * (stoa-backend#753, PR stoa-backend#758, not merged yet), narrowed to what the
 * fold reads. `years` is HarmoS: the years of the zone's earliest and latest
 * star, or null when none of its stars says.
 */
export type RootFoldZone = {
  zoneId: string
  unitIds: readonly string[]
  years: { from: number; to: number } | null
}

/**
 * A star as the map sends it, narrowed to what the fold reads, with the two
 * evidence fields stoa-backend#762 asks for. Absent, they mean no evidence.
 */
export type RootFoldStar = Pick<KnowledgeMapStar, 'unitId' | 'state'> &
  Partial<Pick<KnowledgeMapStar, 'unlitPrerequisiteIds' | 'starQuizRetryAt'>> & {
    /** Questions of this star answered wrong and not right since (stoa-backend#762). */
    wrongAnswers?: number
    /** Lost a star quiz and not lit since, cooldown over or not (stoa-backend#762). */
    starQuizLost?: boolean
  }

/** Why a star is a gap. */
export type GapEvidence = 'wrong_answer' | 'star_quiz_lost' | 'unlit_prerequisite'

/**
 * Where a root star stands. The page must tell `gap` from `presumed` by the
 * glyph's shape, not by colour alone (ADR 0008 decisions 7 and 9); gold stays
 * for `lit`.
 */
export type RootStarStanding =
  | { unitId: string; standing: 'lit' }
  | { unitId: string; standing: 'presumed' }
  | { unitId: string; standing: 'gap'; evidence: GapEvidence[] }

export type RootFold = {
  /** Root zones with no evidenced gap, folded into the root cluster; in the order given. */
  folded: string[]
  /** Root zones with at least one gap star, left outside the fold; in the order given. */
  outside: string[]
  /** Every star of every root zone, folded or outside, by its id. */
  stars: Map<string, RootStarStanding>
}

/**
 * Below the student's year: the zone's main school year (`mainSchoolYear`,
 * the median of its stars' years) is earlier than the student's -- the same
 * rule the layout bands by. A zone whose years nobody knows is not a root;
 * with no year on the profile nothing is.
 */
export function isRootZone(
  zone: Pick<RootFoldZone, 'years'> & Partial<Pick<RootFoldZone, 'unitIds'>>,
  studentYear: number | null,
  starYears?: StarSchoolYears,
): boolean {
  return yearBand(mainSchoolYear({ unitIds: zone.unitIds ?? [], years: zone.years }, starYears), studentYear) === 'root'
}

/** The evidence that this star is a gap, in a fixed order; empty when there is none. */
export function gapEvidence(star: RootFoldStar): GapEvidence[] {
  if (star.state === 'lit') return []
  const evidence: GapEvidence[] = []
  if ((star.wrongAnswers ?? 0) > 0) evidence.push('wrong_answer')
  if (star.starQuizLost === true || (star.starQuizRetryAt ?? null) !== null) {
    evidence.push('star_quiz_lost')
  }
  if (star.state === 'in_progress' && (star.unlitPrerequisiteIds?.length ?? 0) > 0) {
    evidence.push('unlit_prerequisite')
  }
  return evidence
}

/** Where one star stands, given the evidence on it. */
export function rootStarStanding(star: RootFoldStar): RootStarStanding {
  if (star.state === 'lit') return { unitId: star.unitId, standing: 'lit' }
  const evidence = gapEvidence(star)
  return evidence.length > 0
    ? { unitId: star.unitId, standing: 'gap', evidence }
    : { unitId: star.unitId, standing: 'presumed' }
}

/**
 * Fold the student's roots. Zones that are not roots are in neither list;
 * the layout puts them in the view band or the cloud band. A zone's star the
 * map did not send is skipped.
 */
export function foldRoots(input: {
  zones: readonly RootFoldZone[]
  stars: readonly RootFoldStar[]
  studentYear: number | null
  /** Each star's `schoolYear` (#751), for the zones' main years; without it, their `years`' middle. */
  starYears?: StarSchoolYears
}): RootFold {
  const starById = new Map(input.stars.map((star) => [star.unitId, star]))
  const folded: string[] = []
  const outside: string[] = []
  const stars = new Map<string, RootStarStanding>()
  for (const zone of input.zones) {
    if (!isRootZone(zone, input.studentYear, input.starYears)) continue
    let hasGap = false
    for (const unitId of zone.unitIds) {
      const star = starById.get(unitId)
      if (star === undefined) continue
      const standing = rootStarStanding(star)
      stars.set(unitId, standing)
      if (standing.standing === 'gap') hasGap = true
    }
    ;(hasGap ? outside : folded).push(zone.zoneId)
  }
  return { folded, outside, stars }
}
