/*
 * The student's HarmoS school year, from the profile's `grade` code (#829; since 2026-12-17 the star map’s fold).
 *
 * The same table as the backend's `knowledge_map_service.SCHOOL_YEAR`, which
 * gives each star its `schoolYear` (stoa-backend#751): the yearly codes are
 * `learning_profile_service.GRADE_LEVEL_HARMOS_YEARS`, the lower secondary
 * band counts as its first year (HarmoS 9), and upper secondary is 12. Both
 * sides must use one table, or the map's fold would sit a year off the
 * stars' years. The fold takes the year, not the code.
 *
 * Anything else -- "" (none said), old free text, a code added later -- gives
 * null: the map then folds nothing and fogs only the constellations without years.
 */
export const SCHOOL_YEAR: Readonly<Record<string, number>> = {
  grade_1_primary: 3,
  grade_2_primary: 4,
  grade_3_primary: 5,
  grade_4_primary: 6,
  grade_5_primary: 7,
  grade_6_primary: 8,
  grade_7_secondary: 9,
  grade_8_secondary: 10,
  grade_9_secondary: 11,
  grade_secondary_i: 9,
  grade_secondary_ii: 12,
}

export function schoolYearOf(grade: string | null | undefined): number | null {
  const code = (grade ?? '').trim()
  return Object.prototype.hasOwnProperty.call(SCHOOL_YEAR, code) ? SCHOOL_YEAR[code] : null
}
