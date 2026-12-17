/*
 * The root fold on the page (#832): the rule (`foldRoots` in `rootFold.ts`)
 * fed with what `GET /practice/knowledge-map` sends.
 *
 * The layout reads only the gap zones (`rootGapZoneIds`); the view also reads
 * each root star's standing, to draw a gap apart from a presumed root.
 *
 * Wrong answers and a lost quiz past its cooldown are not on the map yet
 * (stoa-backend#762): `wrongAnswers` and `starQuizLost` are read when a star
 * carries them and are otherwise no evidence. Until then a lost quiz counts
 * only while `starQuizRetryAt` is set.
 */
import type { NetworkZone, StarSchoolYears } from '@/features/learningNetwork/layout/networkInput'
import { foldRoots, type RootFold, type RootFoldStar } from '@/features/learningNetwork/rootFold'
import type { KnowledgeMapStar } from '@/types/practice'

/** A map star, with the evidence fields stoa-backend#762 will add when a backend sends them. */
type MapStar = KnowledgeMapStar & { wrongAnswers?: unknown; starQuizLost?: unknown }

export type RootGapInput = {
  zones: readonly NetworkZone[]
  stars: readonly MapStar[]
  studentYear: number | null
  /** Each star's `schoolYear`, for the zones' main years. */
  starYears?: StarSchoolYears
}

/** What the rule reads of a map star; evidence fields of the wrong type are no evidence. */
export function rootFoldStarOf(star: MapStar): RootFoldStar {
  return {
    unitId: star.unitId,
    state: star.state,
    unlitPrerequisiteIds: star.unlitPrerequisiteIds,
    starQuizRetryAt: star.starQuizRetryAt,
    wrongAnswers: typeof star.wrongAnswers === 'number' ? star.wrongAnswers : undefined,
    starQuizLost: typeof star.starQuizLost === 'boolean' ? star.starQuizLost : undefined,
  }
}

export function rootFoldOf(input: RootGapInput): RootFold {
  return foldRoots({
    zones: input.zones,
    stars: input.stars.map(rootFoldStarOf),
    studentYear: input.studentYear,
    starYears: input.starYears,
  })
}

/** The root zones left out of the fold, because a star of theirs is a gap with evidence. */
export function rootGapZoneIds(input: RootGapInput): string[] {
  return rootFoldOf(input).outside
}
