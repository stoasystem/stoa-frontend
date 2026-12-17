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
 */
import fixture from '../../../tests/fixtures/learningNetwork828.json'
import type { KnowledgeMapResponse, KnowledgeMapStar } from '@/types/practice'

type FixtureZone = (typeof fixture.zones)[number]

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

export function withDemoNetwork(sky: KnowledgeMapResponse, studentYear: number | null, cross = false): KnowledgeMapResponse {
  const years = fixture.starSchoolYears as Record<string, number | null>
  const known = new Set(sky.stars.map((star) => star.unitId))
  const added = (fixture.zones as FixtureZone[]).flatMap((zone) =>
    zone.unitIds
      .filter((unitId) => !known.has(unitId))
      .map((unitId, index) => {
        const year = years[unitId] ?? null
        return {
          unitId,
          name: unitId,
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
  return { ...sky, stars: [...stars, ...added], zones: fixture.zones, zoneDependencies: cross ? [...fixture.zoneDependencies, ...DEMO_CROSS_DEPENDENCIES] : fixture.zoneDependencies } as KnowledgeMapResponse
}
