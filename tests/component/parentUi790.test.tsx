/**
 * #790: the parent pages, checked against the backend on 2026-12-06.
 *
 * 1. Account and family: an empty third column in the facts grid and a sixth
 *    in each child row; the operator's words (TTL, usage ledger, counter row,
 *    quota period, reconciliation) under the usage cards; each child's
 *    verification shown twice; the email settings and deleting the account
 *    at the very bottom; no way back; three names for one page; the parent's
 *    account number only while no child was linked; an email shown twice
 *    when there was no name.
 * 2. Practice progress counted the focus areas and never listed them.
 * 3. The child page listed the weak topics twice and stood the fourth weekly
 *    figure apart from the other three.
 * 4. The weekly report left out the AI answers and the mistakes, showed the
 *    report's internal id, said "Weekly report" twice without the child's
 *    name, and offered no earlier week.
 * 5. The voice switch said "off by default" while on, in the browser's date
 *    format; the renewal line linked an empty `mailto:`; no failed parent page
 *    could be read again; the Overview's skeleton was a three-column grid.
 *
 * Then the structure (2026-12): seven pages in two styles and two widths, two
 * ways back, up to three names for one page, cards inside cards, copy that
 * sold the product to someone using it, and a count STOA checks itself raised
 * as the parent's problem.
 *
 * Then the child page again (2026-12-25): everything about a child stood on it.
 * It is the week's figures and five ways on; the weak topics, subjects and
 * stars have a page, the voice switch another, and what the child did last is
 * the learning history's.
 *
 * Since 2027-01-02 it also shows what the child's own home does and the three
 * latest entries (childProgress.test.tsx): the week and five links were too little.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { TFunction } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { AccountMenu } from '@/components/shell/AccountMenu'
import { ChildVoiceQuestionsCard } from '@/components/parent/ChildVoiceQuestionsCard'
import { parentSupportState } from '@/components/parent/accountOperationsView'
import { ParentDashboardSkeleton } from '@/components/parent/ParentDashboardSkeleton'
import { practiceReason } from '@/components/parent/practiceReason'
import { ParentRenewalLine } from '@/components/usagePeriod/ParentRenewalLine'
import { UsagePeriodRenewalLine } from '@/components/usagePeriod/UsagePeriodRenewal'
import deCommon from '@/i18n/locales/de/common.json'
import deParent from '@/i18n/locales/de/parent.json'
import enCommon from '@/i18n/locales/en/common.json'
import enParent from '@/i18n/locales/en/parent.json'
import frCommon from '@/i18n/locales/fr/common.json'
import frParent from '@/i18n/locales/fr/parent.json'
import itCommon from '@/i18n/locales/it/common.json'
import itParent from '@/i18n/locales/it/parent.json'
import { ChildLearningHistoryPage } from '@/pages/parent/ChildLearningHistoryPage'
import { ChildReportPage } from '@/pages/parent/ChildReportPage'
import { ChildSettingsPage } from '@/pages/parent/ChildSettingsPage'
import { ChildSummaryPage } from '@/pages/parent/ChildSummaryPage'
import { ChildTopicsPage } from '@/pages/parent/ChildTopicsPage'
import { ParentAccountOperationsPage } from '@/pages/parent/ParentAccountOperationsPage'
import { ParentChildProgressPage } from '@/pages/parent/ParentChildProgressPage'
import { ParentDashboardPage } from '@/pages/parent/ParentDashboardPage'
import { ParentReportsPage } from '@/pages/parent/ParentReportsPage'
import { httpClient } from '@/services/api/httpClient'
import { parentQueryKeys } from '@/services/parent/parentQueryKeys'
import { getChildReportForWeek } from '@/services/parent/parentReportApi'
import { useAuthStore, type CurrentUser } from '@/store/authStore'
import type { ParentAccountOperations } from '@/types/parentAccountOperations'
import type { ParentChildReportDetail } from '@/types/parentReport'

type Read = { isLoading: boolean; isError: boolean; error?: unknown; data: unknown; refetch: () => unknown }
const read = (data: unknown = undefined): Read => ({ isLoading: false, isError: false, error: null, data, refetch: vi.fn() })

const state = vi.hoisted(() => ({
  reads: {} as Record<string, { isLoading: boolean; isError: boolean; error?: unknown; data: unknown; refetch: () => unknown }>,
  weekAsked: [] as Array<string | null>,
}))

vi.mock('@/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/hooks/parent/useParentChildrenQuery', () => ({ useParentChildrenQuery: () => state.reads.children }))
vi.mock('@/hooks/parent/useParentAccountOperationsQuery', () => ({ useParentAccountOperationsQuery: () => state.reads.account }))
vi.mock('@/hooks/parent/useParentUsagePeriodQuery', () => ({ useParentUsagePeriodQuery: () => state.reads.period }))
vi.mock('@/hooks/parent/useChildReportQuery', () => ({
  useChildReportQuery: () => state.reads.report,
  useChildReportForWeekQuery: (_childId: string, week: string | null) => {
    state.weekAsked.push(week)
    return week ? state.reads.weekReport : read()
  },
}))
vi.mock('@/hooks/parent/useChildLearningSummaryQuery', () => ({ useChildLearningSummaryQuery: () => state.reads.summary }))
vi.mock('@/hooks/parent/useChildLearningProfileQuery', () => ({ useChildLearningProfileQuery: () => state.reads.profile }))
vi.mock('@/hooks/parent/useChildLearningProgressQuery', () => ({ useChildLearningProgressQuery: () => read() }))
vi.mock('@/hooks/parent/useChildLearningHistoryQuery', () => ({ useChildLearningHistoryQuery: () => state.reads.history }))
vi.mock('@/hooks/learning/useLearningOperationsQueries', () => ({ useParentChildProgressQuery: () => state.reads.progress }))
vi.mock('@/hooks/notifications/useNotificationPreferences', () => ({
  useNotificationPreferencesQuery: () => read({ weeklyReportEmail: true }),
  useUpdateWeeklyReportEmailMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}))
vi.mock('@/features/account/DeleteAccountGroup', () => ({ DeleteAccountGroup: () => <section data-delete-account /> }))

const PARENT = { en: enParent, de: deParent, fr: frParent, it: itParent }
const COMMON = { en: enCommon, de: deCommon, fr: frCommon, it: itCommon }
const initialLanguage = i18n.language

const verified = { emailVerificationStatus: 'verified', accountActivationStatus: 'active', supportAction: 'none' }

function accountOps(overrides: Partial<ParentAccountOperations> = {}): ParentAccountOperations {
  return {
    parentId: 'parent-1',
    parent: { userId: 'parent-1', name: 'Rita Vogt', email: 'rita@example.ch', role: 'parent', verification: verified },
    billing: {},
    children: [
      {
        studentId: 'child-1',
        // No name: the row shows the email, once.
        profile: { userId: 'child-1', name: '', email: 'nina@example.ch', role: 'student', verification: verified },
        binding: { status: 'active' },
      },
    ],
    usage: [
      'counter_matches_ledger',
      'no_usage',
      'ledger_only',
      'counter_over_limit',
      'counter_stale',
      'counter_without_ledger',
      'ledger_without_counter',
      'count_mismatch',
    ].map((code, index) => ({
      studentId: 'child-1',
      quotaPeriod: '2026-12-0' + (index + 1),
      action: 'question_submission',
      consumed: 4,
      limit: 10,
      remaining: 6,
      supportAction: null,
      explanationCode: code,
      explanationParams: { counter: 12, ledger: 3, limit: 10 },
      unreconciled: code !== 'counter_matches_ledger',
    })),
    supportState: { state: 'ready', blockers: [], warnings: [] },
    ...overrides,
  }
}

function report(overrides: Partial<ParentChildReportDetail> = {}): ParentChildReportDetail {
  return {
    reportId: 'rep_7f3a91c2-internal',
    parentId: 'parent-1',
    studentId: 'child-1',
    weekStart: '2026-11-23',
    weekEnd: '2026-11-29',
    usageCount: 9,
    aiResolved: 7,
    teacherResolved: 1,
    weakKnowledgePoints: [],
    recommendations: '',
    recommendationItems: [],
    stats: { questionsAsked: 9, aiResolved: 7, teacherHelpRequests: 1, practiceLessonsCompleted: 3, mistakesLogged: 5 },
    summary: 'A steady week.',
    strengths: [],
    weakTopics: [],
    generatedAt: '2026-11-30T06:00:00Z',
    emailStatus: 'sent',
    reportStatus: 'email_sent',
    ...overrides,
  }
}

const SUMMARY = {
  student: { id: 'child-1', name: 'Nina Vogt', grade: '7' },
  questionsAskedThisWeek: 3,
  aiResolvedThisWeek: 2,
  teacherHelpRequestsThisWeek: 1,
  practiceLessonsCompletedThisWeek: 4,
  weakTopics: ['bruchrechnen'],
  recentActivity: [],
}

const PROFILE = {
  studentId: 'child-1',
  subjects: [{ id: 'math', labelKey: 'subjects.math', rolloutState: 'active' }],
  subjectActivity: [],
  weakTopics: [{ subject: 'math', topicId: 'bruchrechnen', label: 'Bruchrechnen', count: 2, evidenceQuestionIds: [] }],
  strengthTopics: [],
  updatedAt: '2026-12-01T09:00:00Z',
}

function Search() {
  return <output data-search>{useLocation().search}</output>
}

function at(path: string, pattern: string, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path={pattern}
            element={
              <>
                {page}
                <Search />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  state.weekAsked = []
  state.reads = {
    children: read({ items: [] }),
    period: read(),
    account: read(accountOps()),
    report: read({ status: 'available', report: report() }),
    weekReport: read({ status: 'missing', report: null }),
    summary: read(SUMMARY),
    profile: read(PROFILE),
    history: read({ items: [] }),
    progress: read({
      studentId: 'child-1',
      weakAreas: [
        { subject: 'math', topicId: 'fractions', label: 'Adding fractions', count: 3, score: 0.6 },
        { subject: 'math', topicId: 'linear-equations', label: '', count: 2, score: 0.4 },
      ],
      recommendations: [],
      sequencingSummary: {},
      assignedPracticeCount: 0,
      completedPracticeCount: 0,
      freshness: {},
      assignments: [],
      completedAssignments: [],
    }),
  }
  useAuthStore.setState({ user: { id: 'parent-1', role: 'parent', accountNumber: 'P-4711' } as CurrentUser })
})

afterEach(() => {
  vi.restoreAllMocks()
  useAuthStore.setState({ user: null })
})

afterAll(async () => {
  await i18n.changeLanguage(initialLanguage)
})

const openAccount = () => at('/parent/account-operations', '/parent/account-operations', <ParentAccountOperationsPage />)

describe('1. account and family', () => {
  it('says a child once: linked, what is used, verified', () => {
    openAccount()
    const row = document.querySelector('[data-child-operations-row]') as HTMLElement
    expect(within(row).getByText(enParent.accountOps.linked)).toBeInTheDocument()
    expect(within(row).getByText(enParent.accountOps.usageUnavailable)).toBeInTheDocument()
    expect(row.querySelector('[data-tone]')).toHaveTextContent(enParent.accountOps.states.verified)
    // Nothing to do, so no next step.
    expect(row.querySelector('[data-verify-contact]')).toBeNull()
  })

  for (const [language, parent] of Object.entries(PARENT)) {
    it(`tells a parent about usage without the operator's words, in ${language}`, async () => {
      await i18n.changeLanguage(language)
      openAccount()
      const words = document.body.textContent ?? ''
      for (const operatorWord of [/TTL/, /ledger/i, /counter row/i, /quota period/i, /reconcil/i, /Protokoll/, /Kontingent/, /Zähler/, /compteur/i, /registro/i, /contatore/i, /riconcili/i, /rapprochement/i]) {
        expect(words).not.toMatch(operatorWord)
      }
      // Every operator sentence is gone; a parent's sentence stands where one applies.
      for (const sentence of Object.values(parent.accountOps.usageExplanations)) {
        if (sentence.length > 20) expect(words).not.toContain(sentence.split('{{')[0])
      }
      expect(screen.getByText(parent.accountOps.parentUsageNotes.no_usage)).toBeInTheDocument()
      expect(screen.getAllByText(parent.accountOps.parentUsageNotes.count_mismatch).length).toBeGreaterThan(0)
      // The count that is right says so in its badge and nothing more.
      expect(document.querySelectorAll('[data-usage-note]')).toHaveLength(7)
    })
  }

  it("shows the parent's account number with a child linked", () => {
    openAccount()
    expect(screen.getByTestId('parent-account-number')).toHaveTextContent('P-4711')
    expect(screen.getByText(enParent.accountOps.accountNumberHint)).toBeInTheDocument()
  })

  it('shows each child’s verification once, and an email without a name once', () => {
    openAccount()
    const signIn = screen.getByText(enParent.accountOps.evidence.ownTitle).closest('[data-row]') as HTMLElement
    expect(signIn).toHaveTextContent('rita@example.ch')
    expect(signIn.querySelector('[data-tone]')).toHaveTextContent(enParent.accountOps.states.verified)
    expect(screen.getAllByText('nina@example.ch')).toHaveLength(1)
  })

  it('names a parent without a name by their email, once', () => {
    state.reads.account = read(accountOps({ parent: { userId: 'parent-1', name: '', email: 'rita@example.ch', role: 'parent', verification: verified } }))
    openAccount()
    expect(screen.getAllByText('rita@example.ch')).toHaveLength(1)
  })

  it('tells a family with an unverified email whom to write to, and nothing of how the code stands', () => {
    const { unmount } = openAccount()
    expect(document.querySelector('[data-verify-contact]')).toBeNull()
    unmount()

    const pending = {
      emailVerificationStatus: 'pending_verification',
      emailVerificationRequired: true,
      accountActivationStatus: 'pending_email_verification',
      supportRecoveryState: 'resend_available',
      supportAction: 'resend_verification_code',
      resendAllowed: true,
      emailVerificationResendCount: 2,
    }
    const parent = { userId: 'parent-1', name: '', email: 'rita@example.ch', role: 'parent', verification: pending }
    const [child] = accountOps().children
    state.reads.account = read(
      accountOps({ parent, children: [{ ...child, profile: { ...child.profile, verification: pending } }] }),
    )
    openAccount()
    const signIn = screen.getByText(enParent.accountOps.evidence.ownTitle).closest('[data-row]') as HTMLElement
    const childRow = document.querySelector('[data-child-operations-row]') as HTMLElement
    for (const row of [signIn, childRow]) {
      expect(within(row).getByText(enParent.accountOps.states.pending_verification)).toBeInTheDocument()
      expect(row).toHaveTextContent('To sort this out, contact STOA: info@stoaedu.ch')
      expect(within(row).getByRole('link', { name: 'info@stoaedu.ch' })).toHaveAttribute('href', 'mailto:info@stoaedu.ch')
    }
    // No button here sends a code, and its state is the operator's.
    const { states, evidence } = enParent.accountOps
    for (const operator of [states.resend_verification_code, states.pending_email_verification, states.resend_available, evidence.resendCount]) {
      expect(screen.queryByText(operator, { exact: false })).not.toBeInTheDocument()
    }
  })

  it('keeps the account number when the account cannot be read', () => {
    state.reads.account = { isLoading: false, isError: true, data: undefined, refetch: vi.fn() }
    openAccount()
    expect(screen.getByTestId('parent-account-number')).toHaveTextContent('P-4711')
  })

  it('goes from the account to the children, the usage, the email settings, and ends at deleting it (#651)', () => {
    openAccount()
    const order = [
      screen.getByText(enParent.accountOps.yourAccount),
      screen.getByText(enParent.accountOps.childOperations),
      screen.getByText(enParent.accountOps.usageSummary),
      screen.getByText(enParent.notificationSettings.title),
      document.querySelector('[data-delete-account]') as HTMLElement,
    ]
    for (let index = 1; index < order.length; index += 1) {
      expect(order[index - 1].compareDocumentPosition(order[index]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(order[4].nextElementSibling).toBeNull()
  })

  it('does not hand a parent what STOA is still checking', () => {
    const checking = { state: 'attention', blockers: [], warnings: ['usage_unreconciled'] }
    expect(parentSupportState(checking)).toEqual({ state: 'ready', blockers: [], warnings: [] })
    expect(parentSupportState({ ...checking, warnings: ['usage_unreconciled', 'child_email_unverified'] })).toEqual({
      state: 'attention',
      blockers: [],
      warnings: ['child_email_unverified'],
    })
    expect(parentSupportState({ state: 'blocked', blockers: ['parent_email_unverified'], warnings: ['usage_unreconciled'] })).toEqual({
      state: 'blocked',
      blockers: ['parent_email_unverified'],
      warnings: [],
    })
    // A state with no reason given stays as sent.
    expect(parentSupportState({ state: 'attention', blockers: [], warnings: [] }).state).toBe('attention')

    state.reads.account = read(accountOps({ supportState: checking }))
    openAccount()
    expect(screen.getByText(enParent.accountOps.ready)).toBeInTheDocument()
    expect(screen.queryByText(enParent.overview.state.attention)).not.toBeInTheDocument()
    // The usage row itself still says so.
    expect(screen.getAllByText(enParent.accountOps.reconciling).length).toBeGreaterThan(0)
  })

  for (const [language, parent] of Object.entries(PARENT)) {
    it(`has one name on the Overview, in the tab and in its header, in ${language}`, async () => {
      await i18n.changeLanguage(language)
      const common = COMMON[language as keyof typeof COMMON]
      expect(parent.accountOps.title).toBe(parent.overview.account)
      expect(common.routes.parentAccountOperations.title).toBe(parent.overview.account)
      openAccount()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(parent.overview.account)
    })

    it(`calls it the same in the avatar menu, and a student's still Profile, in ${language}`, async () => {
      await i18n.changeLanguage(language)
      const common = COMMON[language as keyof typeof COMMON]
      const openMenu = async () => {
        fireEvent.pointerDown(screen.getByRole('button', { name: common.accountMenu.open }), { button: 0, ctrlKey: false })
        return screen.findByRole('menu')
      }

      const parentView = at('/parent', '/parent', <AccountMenu />)
      const parentMenu = await openMenu()
      expect(within(parentMenu).getByRole('menuitem', { name: parent.overview.account })).toHaveAttribute('href', '/parent/account-operations')
      expect(within(parentMenu).queryByRole('menuitem', { name: common.navigation.profile })).toBeNull()
      parentView.unmount()

      useAuthStore.setState({ user: { id: 'student-1', role: 'student', name: 'Nina' } as CurrentUser })
      at('/', '/', <AccountMenu />)
      const studentMenu = await openMenu()
      expect(within(studentMenu).getByRole('menuitem', { name: common.navigation.profile })).toHaveAttribute('href', '/me')
      expect(within(studentMenu).queryByRole('menuitem', { name: parent.overview.account })).toBeNull()
    })
  }
})

describe('2. the practice page', () => {
  it('leaves the weak topics to Topics and stars, and says how many are there', () => {
    at('/parent/children/child-1/progress', '/parent/children/:childId/progress', <ParentChildProgressPage />)
    expect(screen.queryByText('Adding fractions')).not.toBeInTheDocument()
    expect(screen.queryByText(enParent.summary.weakTopics)).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: new RegExp(enParent.topics.title) })
    expect(link).toHaveAttribute('href', '/parent/children/child-1/topics')
    expect(link).toHaveTextContent('2 weak topics')
  })

  it('gives a reason only where the backend gives one', () => {
    const t = i18n.getFixedT('en') as TFunction
    const reason = (rationale: string | null) => practiceReason({ rationale }, t)
    expect(reason('Teacher-approved practice was assigned for linear-equations based on recent learning signals.')).toBe(
      'A teacher approved this practice on Linear equations.',
    )
    expect(reason('Assigned from reviewed curriculum exercise.')).toBeTruthy()
    // These would fit any exercise.
    for (const empty of [
      null,
      '',
      'Teacher-approved practice was assigned for the current learning target based on recent learning signals.',
      'Reviewed practice was prepared for fractions based on recent learning signals.',
      'Continue with one short reviewed practice item to keep learning memory fresh.',
      'Recommendations are based on recent learning and assignment signals.',
    ]) {
      expect(reason(empty), String(empty)).toBeNull()
    }
  })
})

describe('3. the child page and the pages it leads to', () => {
  const openChild = () => at('/parent/children/child-1', '/parent/children/:childId', <ChildSummaryPage />)
  const openTopics = () => at('/parent/children/child-1/topics', '/parent/children/:childId/topics', <ChildTopicsPage />)
  const openSettings = () => at('/parent/children/child-1/settings', '/parent/children/:childId/settings', <ChildSettingsPage />)
  const links = () => Array.from(document.querySelectorAll('a[data-row]')).map((row) => row.getAttribute('href'))
  const FULL = {
    ...SUMMARY,
    weakTopics: ['bruchrechnen', 'Winkel'],
    recentActivity: [
      { id: 'a1', type: 'question', title: 'How do I add 1/3?', summary: '', subject: 'math', createdAt: '2026-12-20T10:00:00Z' },
      { id: 'a2', type: 'report', title: 'Weekly report available', summary: '', subject: null, createdAt: '2026-12-14T06:00:00Z' },
    ],
    starAnswers: [{ unitId: 'u1', title: 'Fractions', independent: 3, askedAi: 0 }],
  }

  // What stands between the figures and the ways on: childProgress.test.tsx.
  it('is the figures, what the child did last and five ways on', async () => {
    const get = vi.spyOn(httpClient, 'get')
    state.reads.summary = read(FULL)
    openChild()
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Nina Vogt', enParent.summary.thisWeek, enParent.learning.latestActivity])
    expect(links()).toEqual(['report', 'topics', 'history', 'progress', 'settings'].map((page) => `/parent/children/child-1/${page}`))
    expect(document.querySelectorAll('[data-latest-activity] [data-row]')).toHaveLength(2)
    expect(document.querySelectorAll('[data-row]')).toHaveLength(7)
    for (const moved of ['Fractions', enParent.summary.weakTopics, enParent.summary.subjects, enParent.voiceQuestions.label]) {
      expect(screen.queryByText(moved), moved).not.toBeInTheDocument()
    }
    // The line under the settings names what is there and reads nothing for it.
    expect(get).not.toHaveBeenCalled()
  })

  for (const [language, parent] of Object.entries(PARENT)) {
    it(`says under a name only what the summary holds, in ${language}`, async () => {
      await i18n.changeLanguage(language)
      state.reads.summary = read(FULL)
      const { unmount } = openChild()
      const row = (title: string) => screen.getByText(title).closest('[data-row]') as HTMLElement
      expect(row(parent.topics.title)).toHaveTextContent(
        parent.topics.weakCount_other.replace('{{count}}', '2'),
      )
      expect(row(parent.history.title)).toHaveTextContent(parent.history.latest.split('{{')[0].trim())
      expect(row(parent.history.title)).toHaveTextContent('20')
      expect(row(parent.settings.title)).toHaveTextContent(parent.voiceQuestions.title)
      unmount()

      // Not started, or a backend that sends no stars: no line rather than a zero.
      state.reads.summary = read({ ...SUMMARY, weakTopics: [], starAnswers: undefined })
      openChild()
      expect(row(parent.topics.title).textContent).toBe(parent.topics.title)
      expect(row(parent.history.title).textContent).toBe(parent.history.title)
    })
  }

  it('does not wait for the learning profile', () => {
    state.reads.profile = { isLoading: true, isError: false, data: undefined, refetch: vi.fn() }
    openChild()
    expect(links()).toHaveLength(5)
  })

  it('says whether voice is on once the settings have been read', () => {
    const client = new QueryClient()
    client.setQueryData(parentQueryKeys.childVoiceQuestions('child-1'), { studentId: 'child-1', allowed: true })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/parent/children/child-1']}>
          <Routes>
            <Route path="/parent/children/:childId" element={<ChildSummaryPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByRole('link', { name: new RegExp(`^${enParent.settings.title}`) })).toHaveTextContent(enParent.settings.voiceOn)
  })

  it('topics: the weak topics, the subjects, then the stars, each once', () => {
    state.reads.summary = read(FULL)
    openTopics()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      enParent.summary.weakTopics,
      enParent.summary.subjects,
      enParent.summary.starAnswers,
    ])
    expect(screen.getAllByText('Bruchrechnen')).toHaveLength(1)
    expect(screen.getByText('Fractions')).toBeInTheDocument()
  })

  it('topics: every weak topic sent, all ten of them', () => {
    const weakTopics = Array.from({ length: 10 }, (_, index) => ({ subject: 'math', topicId: `t${index}`, label: `Weak topic ${index}`, count: 1, evidenceQuestionIds: [] }))
    state.reads.profile = read({ ...PROFILE, weakTopics })
    openTopics()
    expect(document.querySelectorAll('[data-weak-topics] [data-row]')).toHaveLength(10)
  })

  it('topics: a failed profile can be read again, with the stars still there', () => {
    const refetch = vi.fn()
    state.reads.summary = read(FULL)
    state.reads.profile = { isLoading: false, isError: true, data: undefined, refetch }
    openTopics()
    expect(screen.getByText('Fractions')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: enCommon.actions.tryAgain }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('topics: says so for a child who has not started', () => {
    state.reads.summary = read({ ...SUMMARY, weakTopics: [], starAnswers: [] })
    state.reads.profile = read({ ...PROFILE, weakTopics: [] })
    openTopics()
    expect(screen.getByText(enParent.summary.noWeakTopics)).toBeInTheDocument()
    expect(screen.getByText(enParent.summary.starAnswersNone)).toBeInTheDocument()
  })

  it('settings: a switch that could not be read can be read again', async () => {
    const get = vi.spyOn(httpClient, 'get').mockRejectedValueOnce(new Error('down')).mockResolvedValue({ data: { studentId: 'child-1', allowed: false } })
    openSettings()
    expect(await screen.findByRole('alert')).toHaveTextContent(enParent.voiceQuestions.loadFailed)
    fireEvent.click(screen.getByRole('button', { name: enCommon.actions.tryAgain }))
    expect(await screen.findByRole('switch', { name: enParent.voiceQuestions.label })).toHaveAttribute('aria-checked', 'false')
    expect(get).toHaveBeenCalledTimes(2)
  })

  it("still lists the summary's weak topics when the profile has none", () => {
    state.reads.profile = read({ ...PROFILE, weakTopics: [] })
    openTopics()
    const weak = document.querySelector('[data-weak-topics]')
    expect(weak).toHaveTextContent('Bruchrechnen')
    expect(weak).not.toHaveTextContent(enParent.summary.noWeakTopics)
  })

  it("keeps the week's four figures together", () => {
    openChild()
    const week = document.querySelector('[data-week-stats]') as HTMLElement
    expect(screen.getByRole('heading', { name: enParent.summary.thisWeek })).toBeInTheDocument()
    expect(within(week).getAllByText(/^\d+$/).map((node) => node.textContent)).toEqual(['3', '2', '4', '1'])
    expect(within(week).getByText(enParent.summary.teacherHelp)).toBeInTheDocument()
  })

  it('folds what happens to a recording, and keeps the switch, its state and the privacy notice in view', async () => {
    vi.spyOn(httpClient, 'get').mockResolvedValue({ data: { studentId: 'child-1', allowed: false } })
    openSettings()
    const processing = await screen.findByText(enParent.voiceQuestions.processing)
    const fold = processing.closest('details') as HTMLDetailsElement
    expect(fold.open).toBe(false)
    expect(within(fold).getByText(enParent.voiceQuestions.processingTitle)).toBeVisible()
    for (const outside of [
      screen.getByRole('switch', { name: enParent.voiceQuestions.label }),
      screen.getByText(enParent.voiceQuestions.off),
      screen.getByRole('link', { name: enParent.voiceQuestions.privacyLink }),
    ]) {
      expect(fold.contains(outside)).toBe(false)
    }
  })
})

describe('4. the weekly report', () => {
  const openReport = (search = '') =>
    at(`/parent/children/child-1/report${search}`, '/parent/children/:childId/report', <ChildReportPage />)

  it('shows every figure, and not the internal id', () => {
    openReport()
    const stats = document.querySelector('[data-report-stats]') as HTMLElement
    expect(within(stats).getByText(enParent.report.aiResolved).parentElement).toHaveTextContent('7')
    expect(within(stats).getByText(enParent.report.mistakesLogged).parentElement).toHaveTextContent('5')
    expect(document.body).not.toHaveTextContent('rep_7f3a91c2-internal')
    expect(screen.queryByText('Report ID')).not.toBeInTheDocument()
  })

  it("says Weekly report once, with the child's name", () => {
    openReport()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Weekly report for Nina Vogt')
    expect(screen.queryAllByText(enParent.weeklyReport, { exact: true })).toHaveLength(1) // the breadcrumb only
  })

  it('says the week once', () => {
    openReport()
    expect(document.body.textContent?.match(/23 Nov/g)).toHaveLength(1)
  })

  it('opens the week before and comes back to the latest', () => {
    openReport('?from=reports')
    const weeks = within(document.querySelector('[data-report-weeks]') as HTMLElement)
    // The latest week: back, never forward.
    expect(weeks.queryByText(enParent.report.nextWeek)).not.toBeInTheDocument()
    fireEvent.click(weeks.getByText(enParent.report.previousWeek))
    expect(document.querySelector('[data-search]')).toHaveTextContent('?from=reports&week=2026-11-16')
    expect(state.weekAsked).toContain('2026-11-16')
  })

  it('from an earlier week, goes forward up to the latest and says when a week has none', () => {
    openReport('?week=2026-11-09')
    expect(screen.getByText(/There is no weekly report for the week/)).toBeInTheDocument()
    const weeks = within(document.querySelector('[data-report-weeks]') as HTMLElement)
    expect(weeks.getByText(enParent.report.nextWeek).closest('a')).toHaveAttribute('href', '/parent/children/child-1/report?week=2026-11-16')
    expect(weeks.getByText(enParent.report.latestWeek).closest('a')).toHaveAttribute('href', '/parent/children/child-1/report')
  })

  it('asks the backend for one week by its Monday', async () => {
    const get = vi.spyOn(httpClient, 'get').mockResolvedValue({ data: { status: 'missing', report: null } })
    await getChildReportForWeek('child-1', '2026-11-16')
    expect(get).toHaveBeenCalledWith('/parents/me/children/child-1/reports/2026-11-16')
  })
})

describe('5. the voice switch, the renewal line, retries and the skeleton', () => {
  it('writes the date the Swiss way', async () => {
    vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: { studentId: 'child-1', allowed: true, changedAt: '2026-11-10T08:00:00Z', changedByMe: true },
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <ChildVoiceQuestionsCard childId="child-1" childName="Lena" />
          </MemoryRouter>
        </I18nextProvider>
      </QueryClientProvider>,
    )
    const changed = await screen.findByText(/Last changed by you/)
    // en-CH, not the browser's en-US "November 10, 2026".
    expect(changed).toHaveTextContent('10 November 2026')
    expect(document.querySelector('[data-child-voice-questions-state]')).toHaveTextContent(enParent.voiceQuestions.on)
  })

  it('wraps a period with who pays for it, rather than cutting it on a phone', async () => {
    await i18n.changeLanguage('de')
    state.reads.period = read({
      own: { endsAt: '2027-12-15', state: 'active', daysLeft: 300 },
      children: [{ studentId: 'child-1', name: 'Nina Vogt', endsAt: '2027-12-15', state: 'active', paidBy: 'self' }],
      renewalContactEmail: '',
    })
    at('/parent', '/parent', <ParentDashboardPage />)
    const line = screen.getByText(new RegExp(deParent.overview.period.paidBy.self))
    expect(line).toHaveClass('whitespace-normal')
  })

  it('does not link an empty address', () => {
    const t = i18n.getFixedT('en', 'parent') as TFunction
    const { container, rerender } = render(
      <ParentRenewalLine t={t} i18nKey="usagePeriodBanner.renew" fallbackKey="usagePeriodBanner.renewNoEmail" email="" />,
    )
    expect(container.querySelector('a')).toBeNull()
    expect(container).toHaveTextContent(enParent.usagePeriodBanner.renewNoEmail)
    rerender(<ParentRenewalLine t={t} i18nKey="usagePeriodBanner.renew" fallbackKey="usagePeriodBanner.renewNoEmail" email="help@stoaedu.ch" />)
    expect(container.querySelector('a')).toHaveAttribute('href', 'mailto:help@stoaedu.ch')

    const student = render(<UsagePeriodRenewalLine paidBy={null} renewalContactEmail="  " />)
    expect(student.container.querySelector('a')).toBeNull()
    expect(student.container).toHaveTextContent(enCommon.usagePeriod.renewal.contactNoEmail)
  })

  const PAGES: Array<[string, keyof typeof state.reads, string, string, ReactNode]> = [
    ['Overview', 'children', '/parent', '/parent', <ParentDashboardPage key="o" />],
    ['Reports', 'children', '/parent/reports', '/parent/reports', <ParentReportsPage key="r" />],
    ['Account and family', 'account', '/parent/account-operations', '/parent/account-operations', <ParentAccountOperationsPage key="a" />],
    ['practice progress', 'progress', '/parent/children/child-1/progress', '/parent/children/:childId/progress', <ParentChildProgressPage key="p" />],
    ['child summary', 'summary', '/parent/children/child-1', '/parent/children/:childId', <ChildSummaryPage key="s" />],
    ['topics and stars', 'summary', '/parent/children/child-1/topics', '/parent/children/:childId/topics', <ChildTopicsPage key="t" />],
    ['settings', 'summary', '/parent/children/child-1/settings', '/parent/children/:childId/settings', <ChildSettingsPage key="e" />],
    ['learning history', 'history', '/parent/children/child-1/history', '/parent/children/:childId/history', <ChildLearningHistoryPage key="h" />],
    ['weekly report', 'report', '/parent/children/child-1/report', '/parent/children/:childId/report', <ChildReportPage key="w" />],
  ]
  for (const [name, key, path, pattern, page] of PAGES) {
    it(`${name}: a failed read can be read again`, () => {
      const refetch = vi.fn()
      state.reads[key] = { isLoading: false, isError: true, error: new Error('down'), data: undefined, refetch }
      at(path, pattern, page)
      fireEvent.click(screen.getAllByRole('button', { name: enCommon.actions.tryAgain })[0])
      expect(refetch).toHaveBeenCalledTimes(1)
    })
  }

  it('child summary and learning history wait in the page container, with the shared loading line', () => {
    for (const [key, message, path, pattern, page] of [
      ['summary', enParent.summary.loading, '/parent/children/child-1', '/parent/children/:childId', <ChildSummaryPage key="s" />],
      ['history', enParent.history.loading, '/parent/children/child-1/history', '/parent/children/:childId/history', <ChildLearningHistoryPage key="h" />],
    ] as const) {
      state.reads[key] = { isLoading: true, isError: false, data: undefined, refetch: vi.fn() }
      const { unmount, container } = at(path, pattern, page)
      const status = screen.getByText(message).closest('[role="status"]') as HTMLElement
      // LoadingState: the line beside Murmi, not a bare paragraph.
      expect(status.tagName).toBe('DIV')
      expect(status.children.length).toBeGreaterThan(1)
      // Inside the page's PageContainer, as every other parent page.
      expect(container.firstElementChild?.className).toContain('max-w-[880px]')
      expect(container.firstElementChild?.contains(status)).toBe(true)
      unmount()
    }
  })

  it('the Overview skeleton is one column of rows, as the loaded page', () => {
    const { container } = render(<ParentDashboardSkeleton showHeader={false} />)
    expect(container.innerHTML).not.toMatch(/grid-cols/)
    expect(container.querySelectorAll('[data-skeleton-row]').length).toBeGreaterThan(0)
  })
})

describe('6. one frame, one name per page', () => {
  const child = '/parent/children/child-1'
  const pattern = '/parent/children/:childId'
  const PAGES = (parent: typeof enParent): Array<[string, string, ReactNode, string[]]> => [
    ['/parent', '/parent', <ParentDashboardPage key="o" />, []],
    ['/parent/reports', '/parent/reports', <ParentReportsPage key="r" />, []],
    ['/parent/account-operations', '/parent/account-operations', <ParentAccountOperationsPage key="a" />, [parent.accountOps.title]],
    [child, pattern, <ChildSummaryPage key="s" />, ['Nina Vogt']],
    [`${child}/report`, `${pattern}/report`, <ChildReportPage key="w" />, ['Nina Vogt', parent.weeklyReport]],
    [`${child}/progress`, `${pattern}/progress`, <ParentChildProgressPage key="p" />, ['Nina Vogt', parent.progress.title]],
    [`${child}/topics`, `${pattern}/topics`, <ChildTopicsPage key="t" />, ['Nina Vogt', parent.topics.title]],
    [`${child}/settings`, `${pattern}/settings`, <ChildSettingsPage key="e" />, ['Nina Vogt', parent.settings.title]],
    [`${child}/history`, `${pattern}/history`, <ChildLearningHistoryPage key="h" />, ['Nina Vogt', parent.history.title]],
  ]

  it('every page has the same width, one h1, and the breadcrumb as its one way back', () => {
    for (const [path, route, page, trail] of PAGES(enParent)) {
      const { container, unmount } = at(path, route, page)
      expect(container.firstElementChild?.className, path).toContain('max-w-[880px]')
      expect(screen.getAllByRole('heading', { level: 1 }), path).toHaveLength(1)
      const crumbs = screen.queryByRole('navigation', { name: enCommon.a11y.breadcrumb })
      expect(crumbs ? Array.from(crumbs.querySelectorAll('li')).map((item) => item.textContent) : [], path).toEqual(
        trail.length > 0 ? [enParent.dashboardTitle, ...trail] : [],
      )
      if (trail.length > 0) {
        const ways = screen.getAllByRole('link', { name: enParent.dashboardTitle })
        expect(ways, path).toHaveLength(1)
        expect(ways[0]).toHaveAttribute('href', '/parent')
      }
      unmount()
    }
  })

  for (const [language, parent] of Object.entries(PARENT)) {
    it(`calls a page the same in its links, its breadcrumb and the tab, in ${language}`, async () => {
      await i18n.changeLanguage(language)
      const { routes } = COMMON[language as keyof typeof COMMON]
      expect(routes.childProgress.title).toBe(parent.progress.title)
      expect(routes.childHistory.title).toBe(parent.history.title)
      expect(routes.childReport.title).toBe(parent.weeklyReport)
      expect(routes.childTopics.title).toBe(parent.topics.title)
      expect(routes.childSettings.title).toBe(parent.settings.title)
      expect(routes.childSummary.title).toBe(parent.childSummary)

      const childPage = at(child, pattern, <ChildSummaryPage />)
      for (const [name, page] of [[parent.weeklyReport, 'report'], [parent.topics.title, 'topics'], [parent.history.title, 'history'], [parent.progress.title, 'progress'], [parent.settings.title, 'settings']]) {
        expect(screen.getByText(name).closest('a')).toHaveAttribute('href', `${child}/${page}`)
      }
      childPage.unmount()

      state.reads.children = read({ items: [{ id: 'child-1', name: 'Nina Vogt', grade: null, subjects: [] }] })
      at('/parent/reports', '/parent/reports', <ParentReportsPage />)
      expect(document.querySelectorAll('a[data-row]')).toHaveLength(3)
      for (const name of [parent.childSummary, parent.weeklyReport, parent.progress.title]) {
        expect(screen.getByText(name)).toBeInTheDocument()
      }
    })
  }
})
