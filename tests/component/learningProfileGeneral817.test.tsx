/**
 * #817: questions that count under no subject (stoa-backend#731). Asked from
 * the star map's home, where no subject is chosen, an answer that names no
 * star with a subject is counted in a row of its own: `subject` and
 * `rolloutState` null, the backend's "General" in the reader's language as its
 * `label`, last in `subjectActivity`. A weak topic the AI named in such a
 * question has `subject: null` too.
 *
 * The parent's topics page used to drop that row (it lists the profile's
 * subjects only) and wrote the weak topic's subject as the raw key
 * `subjects.null`; the organisation's demo page showed the row with no title.
 */
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { ChildTopicsPage } from '@/pages/parent/ChildTopicsPage'
import { StudentLearningProfilePage } from '@/pages/learning/StudentLearningProfilePage'
import type { LearningProfile, LearningSubjectActivity } from '@/types/learningProfile'
import type { ChildLearningSummary } from '@/types/parent'

const state = vi.hoisted(() => ({
  summary: { isLoading: false, isError: false, data: undefined as unknown },
  profile: { isLoading: false, isError: false, data: undefined as unknown },
}))

vi.mock('@/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@/hooks/parent/useChildLearningSummaryQuery', () => ({
  useChildLearningSummaryQuery: () => state.summary,
}))
vi.mock('@/hooks/parent/useChildLearningProfileQuery', () => ({
  useChildLearningProfileQuery: () => state.profile,
}))
vi.mock('@/hooks/learning/useLearningProfileQuery', () => ({
  useLearningProfileQuery: () => ({ ...state.profile, error: null }),
}))
vi.mock('@/hooks/practice/useCurriculumCatalogQuery', () => ({
  useCurriculumCatalogQuery: () => ({ data: undefined, isLoading: true, isError: false }),
}))
vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))

const SUMMARY: ChildLearningSummary = {
  student: { id: 'child-1', name: 'Nina Vogt', grade: '7' },
  questionsAskedThisWeek: 0,
  aiResolvedThisWeek: 0,
  teacherHelpRequestsThisWeek: 0,
  practiceLessonsCompletedThisWeek: 0,
  weakTopics: [],
  recentActivity: [],
}

/** The backend's word for the row, in each language (stoa-backend#736). */
const GENERAL = { de: 'Allgemein', en: 'General', fr: 'Général', it: 'Generale' } as const

function generalRow(label: string): LearningSubjectActivity {
  return {
    subject: null,
    label,
    rolloutState: null,
    questionCount: 3,
    aiResolvedCount: 3,
    teacherEscalationCount: 0,
    feedbackAverage: null,
  }
}

function profileIn(language: keyof typeof GENERAL): LearningProfile {
  return {
    studentId: 'child-1',
    subjects: [{ id: 'math', label: 'Mathematics', rolloutState: 'active' }],
    subjectActivity: [
      {
        subject: 'math',
        label: 'Mathematics',
        rolloutState: 'active',
        questionCount: 2,
        aiResolvedCount: 2,
        teacherEscalationCount: 0,
        feedbackAverage: null,
      },
      generalRow(GENERAL[language]),
    ],
    weakTopics: [
      {
        subject: null,
        topicId: 'ai-topic-1',
        label: 'Reading a timetable',
        count: 2,
        latestEvidenceAt: '2026-12-20T08:00:00Z',
        evidenceQuestionIds: ['q-1', 'q-2'],
      },
    ],
    strengthTopics: [{ subject: null, topicId: 'ai-topic-2', label: 'Telling the time', count: 1, evidenceQuestionIds: ['q-3'] }],
    updatedAt: '2026-12-28T09:00:00Z',
  }
}

const initialLanguage = i18n.language
const LANGUAGES = ['de', 'en', 'fr', 'it'] as const

beforeEach(() => {
  state.summary = { isLoading: false, isError: false, data: SUMMARY }
})

afterAll(async () => {
  await i18n.changeLanguage(initialLanguage)
})

describe('the parent’s topics page with questions under no subject (#817)', () => {
  it.each(LANGUAGES)('%s: lists the "General" row with its count, and names the weak topic’s subject', async (language) => {
    await i18n.changeLanguage(language)
    state.profile = { isLoading: false, isError: false, data: profileIn(language) }
    const { container } = render(
      <MemoryRouter initialEntries={['/parent/children/child-1/topics']}>
        <Routes>
          <Route path="/parent/children/:childId/topics" element={<ChildTopicsPage />} />
        </Routes>
      </MemoryRouter>,
    )

    const general = screen.getByText(GENERAL[language], { selector: '[data-row] span' }).closest<HTMLElement>('[data-row]')!
    expect(general).toHaveTextContent(i18n.t('practice:profile.questionCount', { count: 3 }))
    // After the subjects, not before them.
    const rows = Array.from(container.querySelectorAll('[data-row]'))
    expect(rows.indexOf(general)).toBeGreaterThan(rows.findIndex((row) => row.textContent?.includes(i18n.t('chat:subjects.math'))))

    const weak = screen.getByText('Reading a timetable').closest<HTMLElement>('[data-row]')!
    expect(within(weak).getByText(new RegExp(`^${i18n.t('practice:profile.generalSubject')} · `))).toBeInTheDocument()
    expect(container.textContent).not.toContain('subjects.null')
    expect(container.textContent).not.toContain('generalSubject')
  })

  it('names the row in the reader’s language when the backend sends no label', async () => {
    await i18n.changeLanguage('de')
    const profile = profileIn('de')
    state.profile = { isLoading: false, isError: false, data: { ...profile, subjectActivity: [generalRow('')] } }
    render(
      <MemoryRouter initialEntries={['/parent/children/child-1/topics']}>
        <Routes>
          <Route path="/parent/children/:childId/topics" element={<ChildTopicsPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getAllByText('Allgemein', { selector: '[data-row] span' }).length).toBeGreaterThan(0)
  })
})

describe('the organisation’s learning profile with questions under no subject (#817)', () => {
  it.each(LANGUAGES)('%s: the row without a subject has a title, and no topic shows a raw key', async (language) => {
    await i18n.changeLanguage(language)
    await i18n.loadNamespaces('admin')
    state.profile = { isLoading: false, isError: false, data: profileIn(language) }
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/students/child-1/learning-profile']}>
          <Routes>
            <Route path="/students/:studentId/learning-profile" element={<StudentLearningProfilePage />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )

    expect(screen.getByText(GENERAL[language], { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Reading a timetable')).toBeInTheDocument()
    expect(container.textContent).not.toContain('subjects.null')
    expect(container.textContent).not.toContain('null')
  })
})
