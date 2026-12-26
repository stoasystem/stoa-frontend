/*
 * Which of the six lands a knowledge point is (stoa-frontend#859), on the
 * planet's map and inside. The map decides (`features/starmap/planetMap`);
 * until it is there every point is dunes. Only this function has to change.
 */
import { surfacePlanetOf } from '@/features/starmap/surface/themes'

export const LANDS = ['ice', 'sea', 'storm', 'dunes', 'cloud', 'moon'] as const
export type Land = (typeof LANDS)[number]

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the point is what the map will choose by
export function landOf(_unitId: string): Land {
  return 'dunes'
}

/** Whether this subject's points are islands: those that land on Saturn. The others keep the route (`ChapterView`). */
export const isIsland = (subjectId: string | undefined) => subjectId !== undefined && surfacePlanetOf(subjectId) === 'saturn'
