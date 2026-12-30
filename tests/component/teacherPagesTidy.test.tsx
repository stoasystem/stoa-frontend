/**
 * The teacher pages as one set: the request page in the order the teacher
 * works in, the queue with what waits first, the profile and availability as
 * the same quiet groups, the student's formulas drawn as maths, and "Try
 * again" beside every read that failed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Row } from '@/components/base'
import { TeacherSlaBadge } from '@/components/teacher/TeacherSlaBadge'
import { DeleteAccountGroup } from '@/features/account/DeleteAccountGroup'
import i18n from '@/i18n'
import enCommon from '@/i18n/locales/en/common.json'
import en from '@/i18n/locales/en/teacher.json'
import { TeacherAssignPracticePage } from '@/pages/teacher/TeacherAssignPracticePage'
import { TeacherAvailabilityPage } from '@/pages/teacher/TeacherAvailabilityPage'
import { TeacherDashboardPage } from '@/pages/teacher/TeacherDashboardPage'
import { TeacherHelpRequestDetailPage } from '@/pages/teacher/TeacherHelpRequestDetailPage'
import { TeacherProfilePage } from '@/pages/teacher/TeacherProfilePage'
import { ApiError } from '@/services/api/httpClient'
import * as teacherApi from '@/services/teacher/teacherApi'
import * as availabilityApi from '@/services/teacher/teacherAvailabilityApi'
import { useAuthStore } from '@/store/authStore'
import type { TeacherHelpRequestDetail, TeacherHelpRequestSummary, TeacherProfile } from '@/types/teacher'

vi.mock('@/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@/services/teacher/teacherApi', async (orig) => ({
  ...(await orig<typeof import('@/services/teacher/teacherApi')>()),
  getTeacherProfile: vi.fn(),
  getTeacherStats: vi.fn(),
  getTeacherHelpRequests: vi.fn(),
  getTeacherHelpRequestDetail: vi.fn(),
}))
vi.mock('@/services/teacher/teacherAvailabilityApi', () => ({
  getTeacherWeeklyAvailability: vi.fn(),
  updateTeacherWeeklyAvailability: vi.fn(),
}))
vi.mock('@/hooks/notifications/useNotificationPreferences', () => ({
  useNotificationPreferencesQuery: () => ({ data: { dispatchEmail: true }, isLoading: false, isError: false }),
  useUpdateDispatchEmailMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const TRY_AGAIN = { name: enCommon.actions.tryAgain }
const down = () => new ApiError('down', { status: 503 })

function show(page: ReactNode, path = '/', route = '*') {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={route} element={page} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

const showDetail = () => show(<TeacherHelpRequestDetailPage />, '/teacher/requests/r1', '/teacher/requests/:requestId')

function detail(over: Partial<TeacherHelpRequestDetail> = {}): TeacherHelpRequestDetail {
  return {
    requestId: 'r1',
    conversationId: 'c1',
    student: { id: 's1', name: 'Lea Muster', grade: 'grade_8_secondary' },
    subject: 'math',
    status: 'in_progress',
    requestMessage: 'Why is $\\sin 30^\\circ$ one half? <b>please</b>',
    messages: [
      { id: 'm1', conversationId: 'c1', role: 'student', content: 'And $x^2$?', createdAt: '2026-12-01T10:00:00Z', status: 'sent' },
    ],
    notes: [],
    ...over,
  }
}

function row(requestId: string, status: TeacherHelpRequestSummary['status']): TeacherHelpRequestSummary {
  return {
    requestId,
    conversationId: `c-${requestId}`,
    studentName: requestId,
    subject: 'math',
    grade: 'grade_8_secondary',
    status,
    priority: 'medium',
    createdAt: '2026-12-01T10:00:00Z',
  }
}

const PROFILE: TeacherProfile = {
  id: 'teacher-id-1',
  userId: 'teacher-id-1',
  name: 'Anna Brunner',
  email: 'anna@example.com',
  accountStatus: 'active',
  availabilityStatus: 'available',
  subjects: ['math'],
  weeklyAvailability: [{ dayOfWeek: 'monday', startTime: '16:00', endTime: '18:00' }],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
}

const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeEach(async () => {
  vi.clearAllMocks()
  useAuthStore.setState({ user: { id: 'teacher-id-1', email: 'anna@example.com', name: 'Anna', role: 'teacher' } as never })
  vi.mocked(teacherApi.getTeacherStats).mockResolvedValue({ pendingRequests: 1, resolvedToday: 1, averageResponseTimeMinutes: 5 })
  vi.mocked(teacherApi.getTeacherHelpRequests).mockResolvedValue({ items: [] })
  await i18n.changeLanguage('en')
})

describe('a help request', () => {
  it('is titled by its student, with one way back', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockResolvedValue(detail())
    showDetail()
    expect(await screen.findByRole('heading', { level: 1, name: 'Lea Muster' })).toBeInTheDocument()
    expect(screen.getByText(/^Mathematics · Year 8/)).toBeInTheDocument()
    expect(document.querySelectorAll('a[href="/teacher"]')).toHaveLength(1)
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('goes from the request to the reply, then the earlier replies, and practice last', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockResolvedValue(
      detail({ notes: [{ id: 'n1', note: 'Draw it.', createdAt: '2026-12-01T10:05:00Z', teacher: { id: 't', name: 'Anna' } }] }),
    )
    showDetail()
    const request = await screen.findByRole('heading', { name: en.detail.requestSummary })
    const reply = screen.getByRole('textbox')
    const earlier = screen.getByRole('heading', { name: en.detail.earlierReplies })
    const practice = screen.getByRole('link', { name: 'Recommend practice for Lea Muster' })
    expect(before(request, reply)).toBe(true)
    expect(before(reply, earlier)).toBe(true)
    expect(before(earlier, practice)).toBe(true)
  })

  it('is not called a dashboard to a screen reader while it loads', () => {
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockReturnValue(new Promise(() => {}))
    showDetail()
    expect(screen.getByRole('status', { name: enCommon.a11y.loadingPage })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(enCommon.a11y.loadingDashboard)
  })

  it('has no box for replies there are none of', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockResolvedValue(detail())
    showDetail()
    await screen.findByRole('textbox')
    expect(screen.queryByRole('heading', { name: en.detail.earlierReplies })).toBeNull()
  })

  it('draws the student’s formulas as maths and shows their markup as typed', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockResolvedValue(detail())
    showDetail()
    await screen.findByRole('textbox')
    const message = document.querySelector('[data-request-message]')!
    expect(message.querySelector('.katex')).not.toBeNull()
    expect(message.querySelector('b')).toBeNull()
    expect(message).toHaveTextContent('<b>please</b>')
    expect(document.querySelector('[data-message-id="m1"] .katex')).not.toBeNull()
  })

  it('offers to read a failed request again', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockRejectedValue(down())
    showDetail()
    // The query tries again by itself first (`retryUnlessOutOfReach`).
    expect(await screen.findByRole('alert', {}, { timeout: 12_000 })).toHaveTextContent(en.detail.loadFailed)
    vi.mocked(teacherApi.getTeacherHelpRequestDetail).mockResolvedValue(detail())
    expect(screen.getByRole('heading', { level: 1, name: en.detail.title })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', TRY_AGAIN))
    expect(await screen.findByRole('heading', { level: 1, name: 'Lea Muster' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  }, 20_000)
})

describe('the response time', () => {
  const badge = (status: 'within_target' | 'at_risk' | 'breached' | 'unknown') =>
    show(<TeacherSlaBadge sla={{ status, targetMinutes: 30 }} />).container.querySelector('[data-tone]')!

  it('says only the target while nothing else is known', () => {
    expect(badge('unknown')).toHaveTextContent(/^Target 30 minutes$/)
  })

  it('has the tones of the list', () => {
    expect(badge('within_target')).toHaveAttribute('data-tone', 'neutral')
    expect(badge('at_risk')).toHaveAttribute('data-tone', 'gold')
    expect(badge('breached')).toHaveAttribute('data-tone', 'danger')
  })
})

describe('the queue', () => {
  it('puts what still waits first, each part in the order it came', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequests).mockResolvedValue({
      items: [row('done-1', 'resolved'), row('open-1', 'pending'), row('done-2', 'resolved'), row('open-2', 'in_progress'), row('open-3', 'pending')],
    })
    show(<TeacherDashboardPage />)
    await screen.findByText('open-1')
    const order = [...document.querySelectorAll('a[href^="/teacher/requests/"]')].map((link) => link.getAttribute('href')!.split('/').pop())
    expect(order).toEqual(['open-1', 'open-2', 'open-3', 'done-1', 'done-2'])
  })

  it('marks neither the everyday priority nor a text answer', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequests).mockResolvedValue({ items: [{ ...row('a', 'pending'), mode: 'text' }] })
    show(<TeacherDashboardPage />)
    const link = (await screen.findByText('a')).closest('a')!
    expect([...link.querySelectorAll('[data-tone]')].map((pill) => pill.textContent)).toEqual(['Pending'])
  })

  it('offers to read a failed list again', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequests).mockRejectedValueOnce(down()).mockResolvedValue({ items: [row('a', 'pending')] })
    show(<TeacherDashboardPage />)
    expect(await screen.findByText(en.loadRequestsFailed)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', TRY_AGAIN))
    expect(await screen.findByText('a')).toBeInTheDocument()
  })

  it('leaves every other row’s trailing part beside its text', () => {
    show(<Row title="Plain" trailing={<i data-testid="end" />} />)
    expect(screen.getByTestId('end').closest('.flex-col')).toBeNull()
  })
})

describe('availability', () => {
  const own = { subjects: ['math'], weeklyAvailability: [], status: 'paused' as const }

  it('is the switch and the form, with no copy of what the form says', async () => {
    vi.mocked(availabilityApi.getTeacherWeeklyAvailability).mockResolvedValue(own)
    show(<TeacherAvailabilityPage />)
    const card = await screen.findByRole('region', { name: en.availability.dispatch.title })
    expect(card.querySelectorAll('p:not([role])').length).toBeLessThanOrEqual(3)
    expect(within(card).getByText(en.availability.dispatch.explain.paused)).toBeInTheDocument()
    expect(within(card).getByText(en.availability.dispatch.rules)).toBeInTheDocument()
    expect(screen.queryByText(/Current availability|Teacher operations/)).toBeNull()
  })

  it('offers to read it again after a failure', async () => {
    vi.mocked(availabilityApi.getTeacherWeeklyAvailability).mockRejectedValueOnce(down()).mockResolvedValue(own)
    show(<TeacherAvailabilityPage />)
    await userEvent.click(await screen.findByRole('button', TRY_AGAIN))
    expect(await screen.findByRole('region', { name: en.availability.dispatch.title })).toBeInTheDocument()
  })
})

describe('the profile', () => {
  it('shows who, what and when, with the way to change it, and deleting last', async () => {
    vi.mocked(teacherApi.getTeacherProfile).mockResolvedValue(PROFILE)
    show(<TeacherProfilePage />)
    expect(await screen.findByText('Anna Brunner')).toBeInTheDocument()
    expect(screen.getByText('Monday · 16:00–18:00')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: en.profile.changeAvailability })).toHaveAttribute('href', '/teacher/availability')
    expect(document.body).not.toHaveTextContent('teacher-id-1')
    // An account in use says nothing about it.
    expect(screen.queryByText(en.profile.accountStatus.active)).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).pop()).toHaveTextContent(enCommon.me.deleteAccount.heading)
  })

  it('wraps the way to change the hours, rather than cutting it on a phone', async () => {
    vi.mocked(teacherApi.getTeacherProfile).mockResolvedValue({ ...PROFILE, availabilityStatus: 'paused' })
    show(<TeacherProfilePage />)
    expect(await screen.findByText(en.profile.changeAvailability)).toHaveClass('whitespace-normal')
  })

  it('says when the account is not active, and when the teacher is paused', async () => {
    vi.mocked(teacherApi.getTeacherProfile).mockResolvedValue({ ...PROFILE, accountStatus: 'pending_review', availabilityStatus: 'paused' })
    show(<TeacherProfilePage />)
    await screen.findByText('Anna Brunner')
    expect(screen.getByText(en.profile.accountStatus.pending_review)).toHaveAttribute('data-tone', 'gold')
    expect(screen.getByText(en.profile.paused)).toHaveAttribute('data-tone', 'gold')
  })

  it('offers to read it again after a failure', async () => {
    vi.mocked(teacherApi.getTeacherProfile).mockRejectedValueOnce(down()).mockResolvedValue(PROFILE)
    show(<TeacherProfilePage />)
    await userEvent.click(await screen.findByRole('button', TRY_AGAIN))
    expect(await screen.findByText('Anna Brunner')).toBeInTheDocument()
  })
})

describe('recommending practice', () => {
  it('leads back to the requests, and reads the students again after a failure', async () => {
    vi.mocked(teacherApi.getTeacherHelpRequests).mockRejectedValue(down())
    show(<TeacherAssignPracticePage />)
    expect(document.querySelector('a[href="/teacher"]')).toHaveTextContent(en.detail.backLabel)
    await userEvent.click(await screen.findByRole('button', TRY_AGAIN))
    await waitFor(() => expect(teacherApi.getTeacherHelpRequests).toHaveBeenCalledTimes(2))
  })
})

describe('deleting the account', () => {
  it.each(['en', 'de', 'fr', 'it'])('tells a teacher what happens to their requests and replies (%s)', async (language) => {
    await i18n.changeLanguage(language)
    show(<DeleteAccountGroup />)
    const bundle = i18n.getResourceBundle(language, 'common') as typeof enCommon
    const { consequencesTeacher, consequencesTeacher_formal: formal, consequences, consequences_formal: other } = bundle.me.deleteAccount
    expect([consequencesTeacher, formal].some((text) => screen.queryByText(text))).toBe(true)
    expect(screen.queryByText(consequences)).toBeNull()
    expect(screen.queryByText(other)).toBeNull()
  })
})
