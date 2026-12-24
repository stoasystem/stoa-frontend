/**
 * Loading, empty and failed states, as a reader meets them: a failed read can
 * be asked for again, a switch already on screen is not called unavailable,
 * and the wait for the account is as dark as the student's page after it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountLoadStatus } from '@/app/router/AccountLoadStatus'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { ChildVoiceQuestionsCard } from '@/components/parent/ChildVoiceQuestionsCard'
import { ParentNotificationSettingsCard } from '@/components/parent/ParentNotificationSettingsCard'
import { TeacherNotificationSettingsCard } from '@/components/teacher/TeacherNotificationSettingsCard'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { NotificationPreferencesGroup } from '@/features/account/NotificationPreferencesGroup'
import { CollectionAlbum } from '@/features/collection/CollectionAlbum'
import { useSolarHome } from '@/features/solarSystem/useSolarHome'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import enCommon from '@/i18n/locales/en/common.json'
import enParent from '@/i18n/locales/en/parent.json'
import enPractice from '@/i18n/locales/en/practice.json'
import enStarmap from '@/i18n/locales/en/starmap.json'
import enTeacher from '@/i18n/locales/en/teacher.json'
import { rememberTabAccount } from '@/lib/tabAccount'
import { StudentAssignmentsPage } from '@/pages/learning/StudentAssignmentsPage'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { mswServer } from '../mswServer'

vi.mock('@/layouts/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => children }))

const API = 'https://api.test'

function providers(path = '/', source?: () => StarMapSource) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          {source ? <StarMapSourceContext.Provider value={source()}>{children}</StarMapSourceContext.Provider> : children}
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>
  )
  return { client, wrapper }
}

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'bypass' }))
beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({
    user: { id: 's-1', name: 'Ada', email: 'ada@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
})
afterEach(() => {
  mswServer.resetHandlers()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})
afterAll(() => {
  mswServer.close()
  localStorage.clear()
})

describe('the wait for the account', () => {
  const remember = (role?: string) => {
    useAuthStore.setState({ user: null })
    if (role) rememberTabAccount({ id: 'x', email: 'x@example.com', role })
  }

  it.each([
    ['/', 'student', true],
    ['/', undefined, true],
    ['/me', 'student', true],
    ['/chapter/u-1', undefined, true],
    ['/me', 'admin', false],
    ['/', 'parent', false],
    ['/teacher', 'teacher', false],
    ['/parent', undefined, false],
    ['/classroom/c-1', undefined, false],
    ['/login', 'student', false],
  ])('at %s, remembering %s: on the sky is %s', (path, role, sky) => {
    mswServer.use(http.get(`${API}/auth/me`, () => new Promise<never>(() => {})))
    remember(role)
    render(<AccountLoadStatus />, providers(path))
    const wait = screen.getByRole('status')
    expect(wait.classList.contains('bg-sky')).toBe(sky)
    expect(wait.classList.contains('bg-ground')).toBe(!sky)
    expect(wait.getAttribute('data-surface')).toBe(sky ? 'sky' : null)
  })

  it('stays on the sky when the read fails', async () => {
    mswServer.use(http.get(`${API}/auth/me`, () => new HttpResponse(null, { status: 500 })))
    remember('student')
    render(<AccountLoadStatus />, providers('/'))
    expect((await screen.findByRole('alert')).closest('[data-surface="sky"]')).toHaveClass('bg-sky')
  })
})

describe('the student home after a failed read', () => {
  const map = demoStarMap('math', 500, i18n.getFixedT('en', 'starmap'), { language: 'en' })

  it('is the solar system once the retry succeeds, and then stays', () => {
    let status: StarMapSource['status'] = 'error'
    const { wrapper } = providers('/', () => ({ read: () => map, demo: false, status }))
    const { result, rerender } = renderHook(() => useSolarHome(), { wrapper })
    expect(result.current).toBe('starmap')
    status = 'pending'
    rerender()
    expect(result.current).toBe('pending')
    status = 'success'
    rerender()
    expect(result.current).toBe('galaxy')
    status = 'error'
    rerender()
    expect(result.current).toBe('galaxy')
  })
})

describe('a failed read offers another try', () => {
  it('in the constellation album, and says so aloud', () => {
    const retry = vi.fn()
    const empty = { stars: [], nebulae: [], subjects: [] } as never
    render(<CollectionAlbum />, providers('/me/album', () => ({ read: () => empty, demo: false, status: 'error', retry })))
    expect(screen.getByRole('alert')).toHaveTextContent(enCommon.me136.failed)
    fireEvent.click(screen.getByRole('button', { name: enStarmap.skyError.retry }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('on the assignments page, and shows them once it succeeds', async () => {
    let fail = true
    mswServer.use(
      http.get(`${API}/adaptive/students/me/assignments`, () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ items: [], count: 0 }),
      ),
    )
    render(<StudentAssignmentsPage />, providers('/assignments'))
    const button = await screen.findByRole('button', { name: enStarmap.skyError.retry })
    fail = false
    fireEvent.click(button)
    expect(await screen.findByText(enPractice.assignments.empty)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('a setting whose later read fails', () => {
  const matrix = { teacher_responses: { in_app: true, realtime: true, push: false } }

  it.each([
    ['student', <NotificationPreferencesGroup key="s" />, enCommon.me.notifications.unavailable],
    ['parent', <ParentNotificationSettingsCard key="p" />, enParent.notificationSettings.unavailable],
    ['teacher', <TeacherNotificationSettingsCard key="t" />, enTeacher.profile.notifications.unavailable],
    ['child voice', <ChildVoiceQuestionsCard key="c" childId="c-1" childName="Lena" />, enParent.voiceQuestions.loadFailed],
  ])('keeps the switch and does not call it unavailable (%s)', async (_, card, unavailable) => {
    let fail = false
    const answer = (body: object) => () => (fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(body))
    mswServer.use(
      http.get(`${API}/notifications/preferences`, answer({
        userId: 'u', preferences: matrix, supportedCategories: ['teacher_responses'], supportedChannels: ['in_app'], updatedAt: null,
      })),
      http.get(`${API}/parents/me/children/c-1/voice-questions`, answer({ studentId: 'c-1', allowed: true })),
    )
    const { client, wrapper } = providers()
    render(card, { wrapper })
    await screen.findByRole('switch')
    fail = true
    await act(() => client.refetchQueries())
    await waitFor(() => expect(client.getQueryCache().getAll().some((query) => query.state.status === 'error')).toBe(true))
    expect(screen.getByRole('switch')).toBeInTheDocument()
    expect(screen.queryByText(unavailable)).toBeNull()
  })
})

describe('the page skeleton', () => {
  it('leaves out its title where the page already has one', () => {
    const { container, rerender } = render(<PageSkeleton rows={4} />)
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(6)
    rerender(<PageSkeleton rows={4} header={false} />)
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(4)
    expect(screen.getByRole('status')).toHaveAttribute('data-page-skeleton')
  })
})
