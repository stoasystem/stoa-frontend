/*
 * The root fold on the learning-network page (#832): the knowledge map's star
 * fields feed the rule, a gap zone stays out of the fold inside a broken ring,
 * and a fold opens to show its zones as presumed, then closes again.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import { rootFoldOf, rootFoldStarOf, rootGapZoneIds } from '@/features/learningNetwork/rootGaps'
import i18n from '@/i18n'
import type { KnowledgeMapStar } from '@/types/practice'

const zones = fixture.zones as NetworkZone[]
const years = fixture.starSchoolYears as Record<string, number | null>
const zoneOf = (id: string) => zones.find((zone) => zone.zoneId === id)!

const sky = vi.hoisted(() => ({ current: { data: undefined as unknown, isPending: false, isError: false, refetch: () => {} } }))
const profile = vi.hoisted(() => ({ current: { data: { grade: 'grade_7_secondary' } as unknown, isPending: false } }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/practice/useKnowledgeMapQuery')>()),
  useKnowledgeMapQuery: () => sky.current,
}))
vi.mock('@/hooks/student/useStudentProfileQuery', () => ({ useStudentProfileQuery: () => profile.current }))

type MapStar = KnowledgeMapStar & { schoolYear?: number | null; wrongAnswers?: unknown; starQuizLost?: unknown }

function star(unitId: string, extra: Partial<MapStar> = {}): MapStar {
  return {
    unitId,
    name: unitId,
    nebulaId: 'n',
    order: 0,
    state: 'ready',
    unlitPrerequisiteIds: [],
    progress: 0,
    unmetExercises: 0,
    reviewDue: 0,
    recommendation: null,
    x: 0,
    y: 0,
    skills: [],
    chapter: { lessonCount: 0, lessonsDone: 0, nextLesson: null },
    schoolYear: years[unitId] ?? null,
    ...extra,
  }
}

/** A year-9 student new to the platform (nothing lit), with a wrong answer in fractions. */
function skyWithGap() {
  const gapStar = zoneOf('math-fractions').unitIds[0]
  const stars = zones.flatMap((zone) => zone.unitIds).map((id) => star(id, id === gapStar ? { wrongAnswers: 2 } : {}))
  return {
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: 0, enrolled: true }],
    nebulae: [],
    stars,
    prerequisites: [],
    summary: { lit: 0, total: 0, streakDays: 0, score: 0 },
    zones: fixture.zones,
    zoneDependencies: fixture.zoneDependencies,
  }
}

describe('what the page feeds the rule', () => {
  it('reads the evidence fields when a star carries them, and nothing of the wrong type', () => {
    expect(rootFoldStarOf(star('a', { wrongAnswers: 3, starQuizLost: true }))).toMatchObject({ wrongAnswers: 3, starQuizLost: true })
    expect(rootFoldStarOf(star('a', { wrongAnswers: '3', starQuizLost: 'yes' }))).toMatchObject({
      wrongAnswers: undefined,
      starQuizLost: undefined,
    })
  })

  it('folds every root of a new year-9 student with no evidence', () => {
    const stars = zones.flatMap((zone) => zone.unitIds).map((id) => star(id))
    expect(rootGapZoneIds({ zones, stars, studentYear: 9 })).toEqual([])
    expect(rootFoldOf({ zones, stars, studentYear: 9 }).folded).toContain('math-fractions')
  })

  it('leaves a root zone out for a wrong answer, and for a quiz still cooling down', () => {
    const fractions = zoneOf('math-fractions').unitIds[0]
    const measures = zoneOf('math-measures').unitIds[0]
    const stars = zones
      .flatMap((zone) => zone.unitIds)
      .map((id) =>
        id === fractions ? star(id, { wrongAnswers: 1 }) : id === measures ? star(id, { starQuizRetryAt: '2099-01-01T00:00:00Z' }) : star(id),
      )
    expect(rootGapZoneIds({ zones, stars, studentYear: 9 }).sort()).toEqual(['math-fractions', 'math-measures'])
  })
})

describe('the page', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 800, left: 0, top: 0 } as DOMRect)
  })
  afterEach(() => vi.restoreAllMocks())

  async function page() {
    await i18n.changeLanguage('en')
    const { LearningNetworkRoute } = await import('@/features/learningNetwork/LearningNetworkRoute')
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/map/math?network=1']}>
          <Routes>
            <Route path="/map/:subjectId" element={<LearningNetworkRoute subjectId="math" />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )
  }

  it('draws a gap zone outside the fold inside a broken ring, with its evidence', async () => {
    sky.current = { data: skyWithGap(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: 'grade_7_secondary' }, isPending: false }
    const { container } = await page()
    const gap = container.querySelector('[data-zone="math-fractions"]')!
    expect(gap.getAttribute('data-zone-root')).toBe('gap')
    expect(gap.querySelector('[data-root-glyph="gap"]')).not.toBeNull()
    expect(gap.querySelector('title')?.textContent).toBe('Gap in the foundations: answered wrong.')
    // A root without evidence stays folded, not drawn on its own.
    expect(container.querySelector('[data-zone="math-measures"]')).toBeNull()
  })

  it('opens the root fold to show its zones as presumed, and closes it again', async () => {
    sky.current = { data: skyWithGap(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: 'grade_7_secondary' }, isPending: false }
    const { container } = await page()
    const toggle = screen.getByRole('button', { name: /Show the foundations of Mathematics/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)
    const opened = container.querySelector('[data-band="root-open"] [data-zone="math-measures"]')!
    expect(opened.getAttribute('data-zone-root')).toBe('presumed')
    expect(opened.querySelector('[data-root-glyph="presumed"]')).not.toBeNull()
    // Presumed is not drawn as a star, and not with the gap's ring.
    expect(opened.querySelector('[data-glyph-state]')).toBeNull()
    expect(opened.querySelector('[data-root-glyph="gap"]')).toBeNull()
    // The gap zone is not in the fold, so it is not drawn twice.
    expect(container.querySelectorAll('[data-zone="math-fractions"]')).toHaveLength(1)
    expect(screen.getByText('Measures, perimeter and area: earlier school years, taken as mastered', { exact: false })).toBeTruthy()

    const close = screen.getByRole('button', { name: /Hide the foundations of Mathematics/ })
    expect(close.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(close)
    expect(container.querySelector('[data-band="root-open"] [data-zone]')).toBeNull()
  })
})
