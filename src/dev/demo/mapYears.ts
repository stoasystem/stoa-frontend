/*
 * The design preview's school years on the star map (the map's fold, fog and
 * lighthouses, 2026-12-17): `mapYears=1` adds what stoa-backend#760 adds to
 * `GET /practice/knowledge-map` -- each star's `schoolYear` -- taken from a
 * real response (`tests/fixtures/learningNetwork828.json`, 235 stars of the
 * 41 constellations). Without it the preview's sky has no years, as
 * production's has until #760 ships, and nothing folds.
 *
 * The constellations' stars the demo sky lacks are added, with a state made
 * up from their year against the demo student's: earlier years lit, their own
 * year half begun, later ones ready. Their names are their ids made readable.
 *
 * `mapGaps=1` makes the demo student new to the platform with gaps in the
 * roots: nothing lit below their year, a wrong answer in fractions
 * (stoa-backend#765's `wrongAnswers`), a lost star quiz in measures
 * (`starQuizLost`), and a shapes star in progress whose prerequisite is not
 * lit. `mapLit=<constellation>,...` lights every star of those, to show a
 * lighthouse route's walked part. `mapFresh=1`: nothing lit and nothing begun,
 * the recommendation as it was. `mapNext=<constellation>` (#904): the next step
 * of its subject is there, the first half of its stars lit and the one after
 * them recommended and in progress (with `mapFresh=1`, none lit or begun).
 *
 * Two horizon chapters (stoa-backend#763/#754's shape; the backend sends none
 * yet), so a horizon lighthouse can be seen.
 */
import fixture from '../../../tests/fixtures/learningNetwork828.json'
import type { KnowledgeMapResponse, KnowledgeMapStar } from '@/types/practice'

type FixtureZone = (typeof fixture.zones)[number]
type Star = KnowledgeMapResponse['stars'][number]

export const DEMO_HORIZON_CHAPTERS = [
  {
    chapterId: 'horizon-math-fourier-analysis',
    subjectId: 'math',
    names: { de: 'Fourier-Analyse', en: 'Fourier analysis', fr: 'Analyse de Fourier', it: 'Analisi di Fourier' },
    zoneIds: ['math-calculus', 'math-trig-functions', 'math-sequences'],
  },
  {
    chapterId: 'horizon-math-linear-algebra',
    subjectId: 'math',
    names: { de: 'Lineare Algebra', en: 'Linear algebra', fr: 'Algèbre linéaire', it: 'Algebra lineare' },
    zoneIds: ['math-vectors', 'math-linear-equations'],
  },
]

/** "gleichungen-lineare-funktionen" -> "Lineare funktionen": the id without its topic prefix. */
function readableName(unitId: string): string {
  const words = unitId.split('-')
  const rest = (words.length > 1 ? words.slice(1) : words).join(' ')
  return rest.charAt(0).toUpperCase() + rest.slice(1)
}

function stateFor(year: number | null, studentYear: number | null, index: number): KnowledgeMapStar['state'] {
  if (year === null || studentYear === null) return 'ready'
  if (year < studentYear) return 'lit'
  if (year === studentYear) return index % 2 === 0 ? 'lit' : 'in_progress'
  return 'ready'
}

/** The gaps `mapGaps=1` puts in the roots: constellation -> what its first star carries. */
const DEMO_GAPS: Record<string, Partial<Star>> = {
  'math-fractions-decimals': { wrongAnswers: 2 },
  'math-quantities': { starQuizLost: true },
  'math-plane-shapes': { state: 'in_progress', unlitPrerequisiteIds: ['zahlen-zahlenraum-bis-20'] },
}

function withGaps(stars: Star[], studentYear: number | null): Star[] {
  const firstOf = new Map((fixture.zones as FixtureZone[]).map((zone) => [zone.unitIds[0], zone.zoneId]))
  return stars.map((star) => {
    const below = studentYear !== null && typeof star.schoolYear === 'number' && star.schoolYear < studentYear
    const fresh = below && star.state === 'lit' ? { ...star, state: 'ready' as const } : star
    const zoneId = firstOf.get(star.unitId)
    return zoneId && DEMO_GAPS[zoneId] ? { ...fresh, ...DEMO_GAPS[zoneId] } : fresh
  })
}

/** The next step of its subject on `zoneId` (`mapNext`). */
function withNext({ nebulae }: Pick<KnowledgeMapResponse, 'nebulae'>, stars: Star[], zoneId: string, fresh: boolean): Star[] {
  const subjectOf = new Map(nebulae.map((nebula) => [nebula.topicId, nebula.subjectId]))
  const zones = fixture.zones as FixtureZone[]
  const units: readonly string[] | undefined = zones.find((zone) => zone.zoneId === zoneId)?.unitIds
  if (!units) return stars
  // At most one recommendation in a subject: whatever star of it had it gives it up.
  const subject = zoneId.split('-')[0]
  const at = fresh ? 0 : Math.floor(units.length / 2)
  return stars.map((star) => {
    const i = units.indexOf(star.unitId)
    if (i < 0) return star.recommendation && subjectOf.get(star.nebulaId) === subject ? { ...star, recommendation: null } : star
    if (i < at) return { ...star, state: 'lit' as const, recommendation: null }
    return { ...star, state: i === at && !fresh ? ('in_progress' as const) : ('ready' as const), recommendation: i === at ? ({ source: 'system', reason: fresh ? 'grade' : 'in_progress', relatedUnitId: null } as Star['recommendation']) : null }
  })
}

export function withDemoYears(
  sky: KnowledgeMapResponse,
  studentYear: number | null,
  { gaps = false, lit = [] as readonly string[], fresh = false, next = '' } = {},
): KnowledgeMapResponse {
  const years = fixture.starSchoolYears as Record<string, number | null>
  const known = new Set(sky.stars.map((star) => star.unitId))
  const added = (fixture.zones as FixtureZone[]).flatMap((zone) =>
    zone.unitIds
      .filter((unitId) => !known.has(unitId))
      .map((unitId, index): Star => {
        const year = years[unitId] ?? null
        return {
          unitId,
          name: readableName(unitId),
          nebulaId: zone.zoneId,
          order: index,
          state: stateFor(year, studentYear, index),
          unlitPrerequisiteIds: [],
          progress: 0,
          unmetExercises: 0,
          reviewDue: 0,
          recommendation: null,
          x: 0,
          y: 0,
          skills: [],
          chapter: { lessonCount: 0, lessonsDone: 0, nextLesson: null },
          schoolYear: year,
        }
      }),
  )
  const all = [...sky.stars.map((star) => ({ ...star, schoolYear: years[star.unitId] ?? null })), ...added]
  const litUnits = new Set((fixture.zones as FixtureZone[]).filter((zone) => lit.includes(zone.zoneId)).flatMap((zone) => zone.unitIds))
  const begun = fresh ? all.map((star) => ({ ...star, state: 'ready' as const, progress: 0, reviewDue: 0, chapter: { ...star.chapter, lessonsDone: 0 } })) : all
  const lighted = (gaps ? withGaps(begun, studentYear) : begun).map((star) => (litUnits.has(star.unitId) ? { ...star, state: 'lit' as const } : star))
  const stars = withNext(sky, lighted, next, fresh)
  return { ...sky, stars, horizonChapters: DEMO_HORIZON_CHAPTERS } as KnowledgeMapResponse
}

/**
 * What the fake Murmi may suggest (as stoa-backend#756 builds it): the
 * constellations in the fog and the horizon chapters, not all lit, not
 * already lighthouses.
 */
export async function demoLighthouseCandidates(sky: KnowledgeMapResponse, studentYear: number | null, lighthouses: readonly string[]): Promise<string[]> {
  const [{ allRegions, inRegion }, { foldConstellation }] = await Promise.all([
    import('@/features/starmap/constellation/regions'),
    import('@/features/starmap/fold/constellationFold'),
  ])
  const fogged = allRegions()
    .map((region) => ({ region, stars: sky.stars.filter((star) => inRegion(star, region)) }))
    .filter(({ region, stars }) => stars.length > 0 && foldConstellation(region.regionId, stars, studentYear).band === 'fog' && stars.some((star) => star.state !== 'lit'))
    .map(({ region }) => region.regionId)
  return [...fogged, ...DEMO_HORIZON_CHAPTERS.map((chapter) => chapter.chapterId)].filter((id) => !lighthouses.includes(id))
}
