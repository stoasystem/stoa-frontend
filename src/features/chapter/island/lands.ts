/*
 * The six lands a knowledge point can be inside (stoa-frontend#859). Which one
 * it is, its planet's map says: `landformOf` in `features/starmap/planetMap`.
 */
import { surfacePlanetOf } from '@/features/starmap/surface/themes'

export const LANDS = ['ice', 'sea', 'volcano', 'dunes', 'cloud', 'moon'] as const
export type Land = (typeof LANDS)[number]

/** Whether this subject's points are islands: those that land on Saturn. The others keep the route (`ChapterView`). */
export const isIsland = (subjectId: string | undefined) => subjectId !== undefined && surfacePlanetOf(subjectId) === 'saturn'
