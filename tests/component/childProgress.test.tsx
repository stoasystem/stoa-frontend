/**
 * A parent sees what the child's own home shows: the stars lit per subject and
 * the next one, the streak, the reviews due, the last four weeks and the stars
 * lit last, on the child's page; the running week under each child on the
 * Overview.
 */
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { ChildProgressGroups } from '@/components/parent/ChildProgressGroups'
import enParent from '@/i18n/locales/en/parent.json'
import { ParentDashboardPage } from '@/pages/parent/ParentDashboardPage'
import type { ChildLearningProgress } from '@/types/parent'

const state = vi.hoisted(() => ({ progress: {} as Record<string, unknown>, refetch: vi.fn() }))
const read = (data: unknown) => ({ isLoading: false, isError: false, data, refetch: state.refetch })

vi.mock('@/layouts/DashboardLayout', () => ({ DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/hooks/parent/useChildLearningProgressQuery', () => ({ useChildLearningProgressQuery: (id: string) => state.progress[id] }))
vi.mock('@/hooks/parent/useParentAccountOperationsQuery', () => ({ useParentAccountOperationsQuery: () => read(undefined) }))
vi.mock('@/hooks/parent/useParentUsagePeriodQuery', () => ({ useParentUsagePeriodQuery: () => read(undefined) }))
vi.mock('@/hooks/parent/useParentChildrenQuery', () => ({
  useParentChildrenQuery: () =>
    read({ items: ['child-1', 'child-2'].map((id) => ({ id, userId: id, name: id, email: '', grade: null, subjects: [], relationship: 'child' })) }),
}))

const PROGRESS: ChildLearningProgress = {
  studyStreak: 1,
  practisedToday: true,
  reviewDue: 5,
  subjects: [
    { subjectId: 'math', lit: 23, inProgress: 1, total: 96, next: { unitId: 'u1', title: 'Adding fractions', started: true } },
    { subjectId: 'physics', lit: 4, inProgress: 0, total: 41, next: { unitId: 'u2', title: 'Refraction', started: false } },
    { subjectId: 'german', lit: 8, inProgress: 0, total: 8, next: null },
  ],
  weeks: [
    { weekStart: '2026-12-07', starsLit: 1, lessonsCompleted: 2, studyDays: 2 },
    { weekStart: '2026-12-14', starsLit: 0, lessonsCompleted: 0, studyDays: 0 },
    { weekStart: '2026-12-21', starsLit: 3, lessonsCompleted: 6, studyDays: 5 },
    { weekStart: '2026-12-28', starsLit: 2, lessonsCompleted: 1, studyDays: 4 },
  ],
  recentlyLit: [{ unitId: 'u9', title: 'Linear equations', subjectId: 'math', litAt: '2026-12-30T10:00:00Z' }],
}

const initialLanguage = i18n.language
beforeEach(async () => {
  await i18n.changeLanguage('en')
  state.refetch.mockReset()
  state.progress = { 'child-1': read(PROGRESS) }
})
afterAll(() => i18n.changeLanguage(initialLanguage))

const show = () => render(<MemoryRouter><ChildProgressGroups childId="child-1" /></MemoryRouter>)

describe("the child's progress, for their parent", () => {
  it('counts the stars of each subject and names the next one', () => {
    show()
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-child-stars] [data-row]'))
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Working on: Adding fractions')
    expect(rows[0]).toHaveTextContent('23 of 96 lit')
    expect(rows[1]).toHaveTextContent('Next: Refraction')
    // Everything lit: no next star, the bar full.
    expect(rows[2]).not.toHaveTextContent('Next')
    expect(within(rows[2]).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '8')
  })

  it('lists the weeks newest first and says a week without practice in words', () => {
    show()
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-child-weeks] [data-row]'))
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent(enParent.summary.thisWeek)
    expect(rows[0]).toHaveTextContent('2 stars lit · 1 lesson completed')
    expect(rows[0]).toHaveTextContent('4 days of practice')
    expect(rows[2]).toHaveTextContent(enParent.learning.quietWeek)
    expect(within(rows[2]).queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByText(enParent.learning.streak_one)).toBeInTheDocument()
    expect(screen.getByText(enParent.learning.reviewDue_other)).toBeInTheDocument()
  })

  it('names the stars lit last, and has no such list for a child without one', () => {
    const { unmount } = show()
    expect(screen.getByText('Linear equations')).toBeInTheDocument()
    unmount()
    state.progress['child-1'] = read({ ...PROGRESS, subjects: [], recentlyLit: [] })
    show()
    expect(screen.queryByText(enParent.learning.latestStars)).not.toBeInTheDocument()
    expect(screen.getByText(enParent.learning.noSubjects)).toBeInTheDocument()
  })

  it('a failed read can be read again', () => {
    state.progress['child-1'] = { ...read(undefined), isError: true }
    show()
    expect(screen.getByText(enParent.learning.loadFailed)).toBeInTheDocument()
    screen.getByRole('button').click()
    expect(state.refetch).toHaveBeenCalledOnce()
  })
})

it("the Overview has each child's running week under their row, and the row alone while there is none", () => {
  state.progress['child-2'] = { ...read(undefined), isError: true }
  render(
    <MemoryRouter initialEntries={['/parent']}>
      <Routes><Route path="/parent" element={<ParentDashboardPage />} /></Routes>
    </MemoryRouter>,
  )
  const children = Array.from(document.querySelectorAll<HTMLElement>('[data-child]'))
  expect(children).toHaveLength(2)
  const figures = within(children[0]).getAllByRole('definition').map((figure) => figure.textContent)
  expect(figures).toEqual(['4', '2', '1', '1'])
  expect(children[1].querySelector('[data-child-glance]')).toBeNull()
  expect(children[1].querySelector('a')).toHaveAttribute('href', '/parent/children/child-2')
})
