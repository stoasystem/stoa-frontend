/*
 * The lands a knowledge point can be inside (stoa-frontend#859). Which one
 * it is, its planet's map says: `landformOf` in `features/starmap/planetMap`.
 */
import type { LandformKind } from '@/features/starmap/planetMap/landforms'
import { hasIslands } from '@/features/starmap/surface/themes'

export type Land = LandformKind

/** Whether this subject's points are islands: those that land on a planet with a map of islands. The others keep the route (`ChapterView`). */
export const isIsland = (subjectId: string | undefined) => subjectId !== undefined && hasIslands(subjectId)
