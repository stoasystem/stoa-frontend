/*
 * A zone's main school year (ADR 0008 amendment, 2026-12-17): the one HarmoS
 * year a zone stands for, which places it on the network's vertical axis and
 * decides its band. The median of its stars' `schoolYear`s, not the first or
 * the last: a zone spanning many years (math "Solids and space", HarmoS 3-12)
 * sits where most of its stars are, not at either end.
 *
 * With no star years, the middle of its `years`; with neither, null (the
 * german zones today: they have no stars yet).
 */
import type { StarSchoolYears, ZoneYears } from '@/features/learningNetwork/layout/networkInput'

/** How many school years past the student's a zone's main year may be and still be in view. */
export const VIEW_YEARS_AHEAD = 2

export function mainSchoolYear(
  zone: { unitIds: readonly string[]; years: ZoneYears | null },
  starYears: StarSchoolYears | undefined,
): number | null {
  const years: number[] = []
  for (const unitId of zone.unitIds) {
    const year = starYears?.[unitId]
    if (typeof year === 'number' && Number.isFinite(year)) years.push(year)
  }
  if (years.length > 0) {
    years.sort((a, b) => a - b)
    const middle = Math.floor(years.length / 2)
    return years.length % 2 === 1 ? years[middle] : (years[middle - 1] + years[middle]) / 2
  }
  return zone.years ? (zone.years.from + zone.years.to) / 2 : null
}

export type YearBand = 'root' | 'view' | 'cloud'

/**
 * A zone's band by its main year against the student's: clearly below is a
 * root, clearly above is under the fog, around it is in view. No main year is
 * the fog; no student year puts everything with a year in view.
 */
export function yearBand(main: number | null, studentYear: number | null): YearBand {
  if (main === null) return 'cloud'
  if (studentYear === null) return 'view'
  if (main < studentYear) return 'root'
  if (main > studentYear + VIEW_YEARS_AHEAD) return 'cloud'
  return 'view'
}
