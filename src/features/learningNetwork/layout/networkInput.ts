/*
 * What the learning-network layout (#828) reads, as the backend sends it.
 *
 * Local types, not the generated contract: the knowledge map's response is
 * described only in prose in the backend's `docs/api/openapi.json` (its 200
 * schema is `{}`), and the two fields the network needs are on backend PRs
 * not merged yet:
 *
 *   - `zones` and `zoneDependencies`: stoasystem/stoa-backend#758 (#753);
 *   - each star's `schoolYear`: stoasystem/stoa-backend#760 (#751).
 *
 * The shapes below copy that prose exactly. When the PRs land and the star
 * map's model reads these fields, these types should be replaced by the
 * model's own, not kept beside them.
 *
 * School years are HarmoS years (3-11, 12 for upper secondary), the unit the
 * backend's `SCHOOL_YEAR` table gives: HarmoS 3 is the first primary class.
 */

export type ZoneLocale = 'de' | 'en' | 'fr' | 'it'
export type ZoneNames = Record<ZoneLocale, string>

/** The HarmoS years of a zone's earliest and latest star. */
export type ZoneYears = { from: number; to: number }

/**
 * A constellation zone, one node of the network (#753):
 * `{zoneId, subjectId, names (de, en, fr, it), unitIds, years}`. `unitIds` are
 * its stars on this map in the order they are learnt; `years` is None when no
 * star says (today every german zone: they have no stars yet).
 */
export type NetworkZone = {
  zoneId: string
  subjectId: string
  names: ZoneNames
  unitIds: readonly string[]
  years: ZoneYears | null
}

/** `{from, to}`: some star in zone `from` is a prerequisite of some star in `to`. */
export type ZoneDependency = { from: string; to: string }

/** star id -> its `schoolYear` (#751): the HarmoS year it belongs to, or null. */
export type StarSchoolYears = Readonly<Record<string, number | null | undefined>>

/**
 * A horizon chapter (stoasystem/stoa-backend#754): a far chapter with names
 * and dependencies but no exercises, only ever a lighthouse. Provisional: #754
 * has no shape yet, so this is the least the layout needs -- which zones it
 * sits on. An empty list is the normal case until #754 lands.
 */
export type HorizonChapter = {
  chapterId: string
  subjectId: string
  names: ZoneNames
  /** The zones it builds on. */
  zoneIds: readonly string[]
}
