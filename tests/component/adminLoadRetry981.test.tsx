/**
 * #981: an administrator's page whose read failed offers "Try again", and
 * trying again reads it again. The accounts list, the moderation queue, the
 * teacher applications, the periods ending soon, the usage statistics, the
 * system health and one feature's health each ended at a sentence, so the only
 * way back was to reload the whole app. A part of a page that failed says so
 * in a line with the button beside it (`LoadError`, the teacher's pages' since
 * #331); a page with nothing else to show says it in the whole-page error,
 * without Murmi or "it is not your fault": administrators' pages have neither.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import i18n from '@/i18n'
import enCommon from '@/i18n/locales/en/common.json'
import { AdminAccountsPage } from '@/pages/admin/AdminAccountsPage'
import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage'
import { AdminEndingUsagePeriodsPage } from '@/pages/admin/AdminEndingUsagePeriodsPage'
import { AdminModerationPage } from '@/pages/admin/AdminModerationPage'
import { AdminSystemFeaturePage } from '@/pages/admin/AdminSystemFeaturePage'
import { AdminSystemHealthPage } from '@/pages/admin/AdminSystemHealthPage'
import { AdminTeacherApplicationsPage } from '@/pages/admin/AdminTeacherApplicationsPage'
import { listAccounts } from '@/services/admin/accountsApi'
import { getModerationCases } from '@/services/admin/adminApi'
import { getAnalyticsOverview, type AnalyticsOverview } from '@/services/admin/analyticsApi'
import { getSystemFeature, getSystemHealth, type FeatureHealth } from '@/services/admin/systemHealthApi'
import { listEndingUsagePeriods } from '@/services/admin/usagePeriodApi'
import { ApiError } from '@/services/api/httpClient'
import { listTeacherApplications } from '@/services/teacher/teacherApplicationApi'

vi.mock('@/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))

// Each page's one read, failing first and answering after.
vi.mock('@/services/admin/accountsApi', async (actual) => ({ ...(await actual<object>()), listAccounts: vi.fn() }))
vi.mock('@/services/admin/adminApi', async (actual) => ({ ...(await actual<object>()), getModerationCases: vi.fn() }))
vi.mock('@/services/admin/analyticsApi', async (actual) => ({ ...(await actual<object>()), getAnalyticsOverview: vi.fn() }))
vi.mock('@/services/admin/systemHealthApi', async (actual) => ({
  ...(await actual<object>()),
  getSystemHealth: vi.fn(),
  getSystemFeature: vi.fn(),
}))
vi.mock('@/services/admin/usagePeriodApi', async (actual) => ({ ...(await actual<object>()), listEndingUsagePeriods: vi.fn() }))
vi.mock('@/services/teacher/teacherApplicationApi', async (actual) => ({
  ...(await actual<object>()),
  listTeacherApplications: vi.fn(),
}))

const upstream = () => new ApiError('upstream', { status: 503 })

const feature: FeatureHealth = {
  key: 'practice',
  status: 'ok',
  requests: 10,
  errorRate: 0,
  p95Ms: 500,
  p95LimitMs: 1500,
  spark: null,
  probe: null,
  openAlarms: 0,
}

const overview: AnalyticsOverview = {
  generatedAt: '2026-11-25T08:00:00Z',
  days: 30,
  role: 'all',
  complete: true,
  kpis: {
    dau: 4,
    wau: 12,
    mau: 31,
    dauChange: null,
    wauChange: null,
    mauChange: null,
    questionsPerDayChange: null,
    costPerActiveUser: null,
    questionsPerDay: 8,
    escalationRate: null,
    aiP50Ms: null,
    teacherResponseP50Ms: null,
  },
  activeSeries: [],
  featureRanking: [],
  funnel: [],
  retention: [],
}

type Case = {
  name: string
  read: Mock
  answer: unknown
  path: string
  route: string
  page: ReactNode
  /** The whole page is the error (no Murmi, no comfort), not a line in a part of it. */
  wholePage: boolean
}

const CASES: Case[] = [
  {
    name: 'accounts',
    read: vi.mocked(listAccounts),
    answer: { items: [], count: 0, groups: {}, nextCursor: null },
    path: '/admin/users',
    route: '/admin/users',
    page: <AdminAccountsPage />,
    wholePage: false,
  },
  {
    name: 'moderation queue',
    read: vi.mocked(getModerationCases),
    answer: { items: [], count: 0, access_pattern: 'admin' },
    path: '/admin/moderation',
    route: '/admin/moderation',
    page: <AdminModerationPage />,
    wholePage: false,
  },
  {
    name: 'teacher applications',
    read: vi.mocked(listTeacherApplications),
    answer: { reviewState: 'pending_review', items: [], count: 0 },
    path: '/admin/teacher-applications',
    route: '/admin/teacher-applications',
    page: <AdminTeacherApplicationsPage />,
    wholePage: false,
  },
  {
    name: 'periods ending soon',
    read: vi.mocked(listEndingUsagePeriods),
    answer: { endingWithinDays: 14, count: 0, items: [] },
    path: '/admin/usage-periods',
    route: '/admin/usage-periods',
    page: <AdminEndingUsagePeriodsPage />,
    wholePage: false,
  },
  {
    name: 'usage statistics',
    read: vi.mocked(getAnalyticsOverview),
    answer: overview,
    path: '/admin/analytics',
    route: '/admin/analytics',
    page: <AdminAnalyticsPage />,
    wholePage: true,
  },
  {
    name: 'system health',
    read: vi.mocked(getSystemHealth),
    answer: { generatedAt: '2026-11-25T12:00:00Z', window: '24h', features: [feature], alarms: [], deploys: [], frontendErrors: null },
    path: '/admin/system',
    route: '/admin/system',
    page: <AdminSystemHealthPage />,
    wholePage: true,
  },
  {
    name: "one feature's health",
    read: vi.mocked(getSystemFeature),
    answer: {
      generatedAt: '2026-11-25T12:00:00Z',
      window: '24h',
      feature,
      series: null,
      routes: null,
      recentErrors: null,
      frontendErrors: null,
      probes: null,
      alarms: null,
      usage: null,
    },
    path: '/admin/system/practice',
    route: '/admin/system/:feature',
    page: <AdminSystemFeaturePage />,
    wholePage: true,
  },
]

function renderAt({ path, route, page }: Case) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={route} element={page} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  for (const { read } of CASES) read.mockReset()
})

describe('#981 an administrator tries a failed read again', () => {
  it.each(CASES)('$name: "Try again" reads it again', async (item) => {
    item.read.mockRejectedValueOnce(upstream()).mockResolvedValue(item.answer)
    const { container } = renderAt(item)

    const again = await screen.findByRole('button', { name: enCommon.actions.tryAgain })
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    if (item.wholePage) {
      expect(container.querySelector('[data-load-error]')).toBeNull()
    } else {
      expect(again.closest('[data-load-error]')).not.toBeNull()
    }
    // Administrators' pages show no Murmi and no comfort, failing or not.
    expect(container.querySelector('[data-murmi]')).toBeNull()
    expect(container.textContent).not.toContain(enCommon.state.notYourFault)
    expect(item.read).toHaveBeenCalledTimes(1)

    await userEvent.click(again)

    await waitFor(() => expect(item.read).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('button', { name: enCommon.actions.tryAgain })).not.toBeInTheDocument())
    expect(container.querySelector('[data-load-error]')).toBeNull()
    expect(container.querySelector('[data-murmi]')).toBeNull()
  })
})
