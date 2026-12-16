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
import { ParentDashboardSkeleton } from '@/components/parent/ParentDashboardSkeleton'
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
import { ChildSummaryPage } from '@/pages/parent/ChildSummaryPage'
import { ParentAccountOperationsPage } from '@/pages/parent/ParentAccountOperationsPage'
import { ParentChildProgressPage } from '@/pages/parent/ParentChildProgressPage'
import { ParentDashboardPage } from '@/pages/parent/ParentDashboardPage'
import { ParentReportsPage } from '@/pages/parent/ParentReportsPage'
import { httpClient } from '@/services/api/httpClient'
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
vi.mock('@/hooks/parent/useParentUsagePeriodQuery', () => ({ useParentUsagePeriodQuery: () => read() }))
vi.mock('@/hooks/parent/useChildReportQuery', () => ({
  useChildReportQuery: () => state.reads.report,
  useChildReportForWeekQuery: (_childId: string, week: string | null) => {
    state.weekAsked.push(week)
    return week ? state.reads.weekReport : read()
  },
}))
vi.mock('@/hooks/parent/useChildLearningSummaryQuery', () => ({ useChildLearningSummaryQuery: () => state.reads.summary }))
vi.mock('@/hooks/parent/useChildLearningProfileQuery', () => ({ useChildLearningProfileQuery: () => state.reads.profile }))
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
  it('draws as many columns as it has cards', () => {
    openAccount()
    const facts = document.querySelector('[data-account-facts]') as HTMLElement
    expect(facts.children).toHaveLength(2)
    expect(facts.className).toContain('sm:grid-cols-2')
    expect(facts.className).not.toMatch(/grid-cols-3/)

    const row = document.querySelector('[data-child-operations-row] .grid') as HTMLElement
    // The name and four figures, and a template of the name plus four.
    expect(row.children).toHaveLength(5)
    expect(row.className).toContain('repeat(4,')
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
    // The verification card is the parent's own; the child's is on the child's row.
    const evidence = screen.getByText(enParent.accountOps.evidence.ownTitle).closest('.stoa-card') as HTMLElement
    expect(within(evidence).queryByText(enParent.accountOps.evidence.child)).not.toBeInTheDocument()
    expect(evidence).not.toHaveTextContent('nina@example.ch')
    expect(evidence).toHaveTextContent('rita@example.ch')
    expect(screen.getAllByText('nina@example.ch')).toHaveLength(1)
  })

  it('names a parent without a name by their email, once', () => {
    state.reads.account = read(accountOps({ parent: { userId: 'parent-1', name: '', email: 'rita@example.ch', role: 'parent', verification: verified } }))
    openAccount()
    expect(screen.getAllByText('rita@example.ch')).toHaveLength(1)
  })

  it('puts the email settings and deleting the account before the details', () => {
    openAccount()
    const settings = screen.getByText(enParent.notificationSettings.title)
    const remove = document.querySelector('[data-delete-account]') as HTMLElement
    const details = screen.getByText(enParent.accountOps.childOperations)
    const usage = screen.getByText(enParent.accountOps.usageSummary)
    expect(settings.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(remove.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(remove.compareDocumentPosition(usage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('leads back to the Overview', () => {
    openAccount()
    // The breadcrumb and the Back button.
    const links = screen.getAllByRole('link', { name: enParent.dashboardTitle })
    expect(links).toHaveLength(2)
    for (const link of links) expect(link).toHaveAttribute('href', '/parent')
    expect(within(screen.getByRole('navigation')).getByRole('link')).toHaveAttribute('href', '/parent')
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

describe('2. practice progress lists the focus areas it counts', () => {
  it('names each one, by its label or its topic in words', () => {
    at('/parent/children/child-1/progress', '/parent/children/:childId/progress', <ParentChildProgressPage />)
    const list = document.querySelector('[data-focus-areas]') as HTMLElement
    expect(within(list).getByText('Adding fractions')).toBeInTheDocument()
    expect(within(list).getByText('Linear equations')).toBeInTheDocument()
    expect(within(list).queryByText('linear-equations')).not.toBeInTheDocument()
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('3. the child page', () => {
  const openChild = () => at('/parent/children/child-1', '/parent/children/:childId', <ChildSummaryPage />)

  it('lists the weak topics once', () => {
    openChild()
    expect(screen.queryByText(enParent.summary.weakTopics)).not.toBeInTheDocument()
    expect(screen.getAllByText('Bruchrechnen')).toHaveLength(1)
  })

  it("still lists the summary's weak topics when the profile has none", () => {
    state.reads.profile = read({ ...PROFILE, weakTopics: [] })
    openChild()
    expect(document.querySelector('[data-summary-weak-topics]')).toHaveTextContent('Bruchrechnen')
  })

  it("keeps the week's four figures together", () => {
    openChild()
    const week = document.querySelector('[data-week-stats]') as HTMLElement
    expect(within(week).getByText(enParent.summary.thisWeek)).toBeInTheDocument()
    expect(within(week).getAllByText(/^\d+$/).map((node) => node.textContent)).toEqual(['3', '2', '4', '1'])
    expect(within(week).getByText(enParent.summary.teacherHelp)).toBeInTheDocument()
    // No second card for it at the foot of the page.
    expect(screen.getAllByText(enParent.summary.teacherHelpDescription)).toHaveLength(1)
    expect(within(week).getByText(enParent.summary.teacherHelpDescription)).toBeInTheDocument()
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
      expect(container.firstElementChild?.className).toContain('max-w-6xl')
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
