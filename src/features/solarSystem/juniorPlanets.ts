import type { Planet } from '@/features/solarSystem/solarHome'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'

/**
 * The planets the primary tier's home shows (#903): a subject with something
 * to learn at or below the student's school year, and any the student ticked.
 * Read from the stars' own years, never from the subject's name: physics has
 * nothing for primary school today, English begins in year 3.
 *
 * A year not known hides nothing (as the map's fold, ADR 0008 point 2): the
 * student's, a subject whose stars all lack one. Nor is an empty sky left: with
 * nothing to show at all, every planet stays.
 */
export function juniorPlanets(planets: readonly Planet[], map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, studentYear: number | null): Planet[] {
  if (studentYear === null) return [...planets]
  const first = new Map<string, number>()
  for (const star of map.stars) {
    if (typeof star.schoolYear !== 'number') continue
    const subjectId = subjectOfNebula(map, star.nebulaId)
    first.set(subjectId, Math.min(first.get(subjectId) ?? Infinity, star.schoolYear))
  }
  const shown = planets.filter((planet) => planet.enrolled || (first.get(planet.subjectId) ?? studentYear) <= studentYear)
  return shown.length > 0 ? shown : [...planets]
}
