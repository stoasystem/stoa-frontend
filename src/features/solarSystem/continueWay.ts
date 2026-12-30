import { chapterPath } from '@/features/chapter/useChapter'
import type { ContinueTarget } from '@/features/solarSystem/solarHome'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import type { ReviewReturnState } from '@/features/starmap/view/reviewReturn'

/** Where "Continue" goes, in either tier: the star's chapter, or the star where it has no lessons; and whether it is under way. */
export function continueWay({ subjectId, star }: ContinueTarget): { to: string; started: boolean } {
  const { lessonCount, lessonsDone } = star.chapter
  return {
    to: lessonCount > 0 ? chapterPath(star.unitId) : pathForTarget(subjectId, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }),
    started: lessonsDone > 0 || star.progress > 0 || star.state === 'in_progress',
  }
}

/** The review of a star with cards due. Its way back is to this star, as from the star's card (#411). */
export function reviewWay({ star }: ContinueTarget, sky: Pick<StarMap, 'nebulae' | 'subject'>): { to: string; state: ReviewReturnState } {
  return {
    to: `/review/${encodeURIComponent(star.unitId)}`,
    state: { star: pathForTarget(subjectOfNebula(sky, star.nebulaId), { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }) },
  }
}
