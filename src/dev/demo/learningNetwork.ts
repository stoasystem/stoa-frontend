/*
 * The design preview's learning network (#829): `networkData=1` adds what
 * stoa-backend#758 (zones) and #760 (schoolYear) will add to
 * `GET /practice/knowledge-map`, taken from the real response the layout's
 * tests pin (`tests/fixtures/learningNetwork828.json`: 41 zones, 81
 * dependencies). Without it the preview's sky has no zones, as production's
 * has today, and the network page shows its "not ready" state.
 *
 * The fixture's stars are not the demo sky's, so they are added with a state
 * made up from their school year against the demo student's: earlier years
 * lit, their own year half begun, later ones ready -- enough to see every glyph.
 * Their names are their ids made readable ("gleichungen-lineare-funktionen"
 * -> "Lineare funktionen"), enough for the entered zone's line (#831).
 *
 * Two horizon chapters (#831) in the provisional shape of `networkInput.ts`
 * (stoa-backend#754 has none yet), so a horizon node and its card show.
 *
 * `networkGaps=1` (#832) makes the demo student one with gaps in the roots:
 * new to the platform, nothing lit below their year, a wrong answer in
 * fractions, a star quiz still cooling down in measures, and a shapes star in
 * progress whose prerequisite is not lit. The wrong answer is the field
 * stoa-backend#762 will add; no backend sends it yet.
 */
import fixture from '../../../tests/fixtures/learningNetwork828.json'
import type { KnowledgeMapResponse, KnowledgeMapStar } from '@/types/practice'

type FixtureZone = (typeof fixture.zones)[number]

const DEMO_HORIZON_CHAPTERS = [
  {
    chapterId: 'horizon-fourier-analysis',
    subjectId: 'math',
    names: { de: 'Fourier-Analyse', en: 'Fourier analysis', fr: 'Analyse de Fourier', it: 'Analisi di Fourier' },
    zoneIds: ['math-functions', 'math-sequences'],
  },
  {
    chapterId: 'horizon-linear-algebra',
    subjectId: 'math',
    names: { de: 'Lineare Algebra', en: 'Linear algebra', fr: 'Algèbre linéaire', it: 'Algebra lineare' },
    zoneIds: ['math-vectors', 'math-equations'],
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

/**
 * `networkCross=1` (#830): math <-> physics lines the real data does not have yet
 * (stoa-backend#752 not done), so the preview can show how a line between two
 * subjects is drawn. Made up: trigonometry leads to waves, energy to vectors.
 */
export const DEMO_CROSS_DEPENDENCIES = [
  { from: 'math-functions', to: 'physics-waves-sound-light' },
  { from: 'math-equations', to: 'physics-motion-energy' },
]

/** The gaps `networkGaps=1` puts in the roots: zone -> what its first star carries. */
const DEMO_GAPS: Record<string, Partial<KnowledgeMapStar> & { wrongAnswers?: number }> = {
  'math-fractions': { wrongAnswers: 2 },
  'math-measures': { starQuizRetryAt: '2099-01-01T00:00:00Z' },
  'math-shapes': { state: 'in_progress', unlitPrerequisiteIds: ['math-measures'] },
}

function withGaps<T extends KnowledgeMapStar & { schoolYear?: number | null }>(stars: T[], studentYear: number | null): T[] {
  const firstOf = new Map((fixture.zones as FixtureZone[]).map((zone) => [zone.unitIds[0], zone.zoneId]))
  return stars.map((star) => {
    const below = studentYear !== null && typeof star.schoolYear === 'number' && star.schoolYear < studentYear
    const fresh = below && star.state === 'lit' ? { ...star, state: 'ready' as const } : star
    const zoneId = firstOf.get(star.unitId)
    return zoneId && DEMO_GAPS[zoneId] ? { ...fresh, ...DEMO_GAPS[zoneId] } : fresh
  })
}

export function withDemoNetwork(sky: KnowledgeMapResponse, studentYear: number | null, { cross = false, gaps = false } = {}): KnowledgeMapResponse {
  const years = fixture.starSchoolYears as Record<string, number | null>
  const known = new Set(sky.stars.map((star) => star.unitId))
  const added = (fixture.zones as FixtureZone[]).flatMap((zone) =>
    zone.unitIds
      .filter((unitId) => !known.has(unitId))
      .map((unitId, index) => {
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
        } satisfies KnowledgeMapStar & { schoolYear: number | null }
      }),
  )
  const stars = sky.stars.map((star) => ({ ...star, schoolYear: years[star.unitId] ?? null }))
  const all = [...stars, ...added]
  return {
    ...sky,
    stars: gaps ? withGaps(all, studentYear) : all,
    zones: fixture.zones,
    zoneDependencies: cross ? [...fixture.zoneDependencies, ...DEMO_CROSS_DEPENDENCIES] : fixture.zoneDependencies,
    horizonChapters: DEMO_HORIZON_CHAPTERS,
  } as KnowledgeMapResponse
}
