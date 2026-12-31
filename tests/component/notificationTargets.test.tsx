/**
 * The bell (#13 point 5, #46): every notification can be clicked; one with a
 * target opens it, and every target is a page that admits the role it is
 * shown to (the same check the account menu's links pass).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, matchPath, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAdmitted } from '@/app/router/AppRoutes'
import { askPathFor, navAreaForRole, pageRoutes } from '@/app/router/routeManifest'
import { NotificationCenter } from '@/components/notifications/NotificationCenter'
import {
  NOTIFICATION_EVENT_TARGETS,
  NOTIFICATION_TARGETS,
  notificationTargetPath,
} from '@/components/notifications/notificationTargets'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { NotificationEvent } from '@/types/notification'
import type { UserRole } from '@/types/user'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))

const { items, markRead, archive } = vi.hoisted(() => ({
  items: { current: [] as unknown[] },
  markRead: vi.fn(),
  archive: vi.fn(),
}))
vi.mock('@/hooks/notifications/useNotificationsQuery', () => ({
  useNotificationsQuery: () => ({ data: { items: items.current }, isLoading: false, isError: false }),
  useUnreadNotificationCountQuery: () => ({ data: 0 }),
  useMarkNotificationReadMutation: () => ({ mutate: markRead, isPending: false }),
  useArchiveNotificationMutation: () => ({ mutate: archive, isPending: false }),
}))
vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled', isLive: false }),
}))

function event(overrides: Partial<NotificationEvent>): NotificationEvent {
  return {
    eventId: 'e-1',
    recipientRole: 'student',
    eventType: 'teacher_reply',
    targetType: 'question',
    targetId: 'q-1',
    title: 'Teacher replied',
    summary: 'Your teacher added a reply to your question.',
    status: 'created',
    createdAt: '2026-09-28T10:00:00Z',
    metadata: {},
    ...overrides,
  }
}

let pathname = ''
let search = ''
function LocationProbe() {
  const location = useLocation()
  pathname = location.pathname
  search = location.search
  return null
}

function renderBell(role: UserRole, events: NotificationEvent[]) {
  items.current = events
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/somewhere']}>
        <NotificationCenter />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function openBell() {
  await userEvent.click(screen.getByRole('button', { name: /notifications\.openLabel/ }))
}

beforeEach(() => {
  markRead.mockClear()
  archive.mockClear()
})
afterEach(() => useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false }))

describe('a notification in the bell', () => {
  it('opens its Ask conversation once the backend names one (stoa-backend#65)', async () => {
    renderBell('student', [event({ eventId: 'e-7', targetType: 'conversation', targetId: 'c-42' })])
    await openBell()

    await userEvent.click(screen.getByRole('button', { name: /Teacher replied/ }))

    expect(pathname).toBe('/ask/c-42')
    expect(markRead).toHaveBeenCalledWith('e-7', expect.objectContaining({ onError: expect.any(Function) }))
    // The panel closes behind it.
    expect(screen.queryByRole('button', { name: /Teacher replied/ })).toBeNull()
  })

  it('opens Ask for a teacher notification on the old question path, until then', async () => {
    renderBell('student', [event({ targetType: 'question', targetId: 'q-9' })])
    await openBell()

    // The backend's English for a question reply is shown translated (keys here).
    await userEvent.click(screen.getByRole('button', { name: /notifications\.events\.replyQuestion\.title/ }))

    expect(pathname).toBe('/ask')
  })

  // The avatar menu leads there too (#400); the backend sends none of these yet.
  it('opens /assignments for an assignment notification (#13 point 3)', async () => {
    renderBell('student', [event({ targetType: 'assignment', targetId: 'a-1', title: 'New assignment' })])
    await openBell()

    await userEvent.click(screen.getByRole('button', { name: /New assignment/ }))

    expect(pathname).toBe('/assignments')
  })

  it('opens moderation for an administrator, at the case it names (#411)', async () => {
    renderBell('admin', [event({ targetType: 'moderation_case', targetId: 'm-1', title: 'Case updated' })])
    await openBell()

    await userEvent.click(screen.getByRole('button', { name: /^Case updated/ }))

    expect(pathname).toBe('/admin/moderation')
    expect(search).toBe('?case=m-1')
  })

  // stoa-backend#141: the offer names the help request itself, which the
  // dispatch email links to as well (#511).
  it('opens the help request offered to a teacher', async () => {
    renderBell('teacher', [
      event({
        eventId: 'e-8',
        recipientRole: 'teacher',
        eventType: 'teacher_help_dispatched',
        targetType: 'question',
        targetId: 'req-42',
        title: 'Neue Hilfeanfrage für Sie',
        summary: 'Fach: Mathematik. Bitte nehmen Sie die Anfrage innerhalb von 10 Minuten an.',
      }),
    ])
    await openBell()

    // The backend wrote it in the teacher's language; it is shown as sent.
    await userEvent.click(screen.getByRole('button', { name: /Neue Hilfeanfrage für Sie/ }))

    expect(pathname).toBe('/teacher/requests/req-42')
    expect(markRead).toHaveBeenCalledWith('e-8', expect.objectContaining({ onError: expect.any(Function) }))
  })

  // stoa-backend#530: an offer left 10 minutes paused the teacher, who
  // resumes on the availability page (#717).
  it('opens availability for a teacher whose dispatch was paused', async () => {
    renderBell('teacher', [
      event({
        eventId: 'e-9',
        recipientRole: 'teacher',
        eventType: 'teacher_dispatch_paused',
        targetType: 'teacher_availability',
        targetId: 'u-1',
        title: 'Annahme pausiert',
        summary: 'Eine Anfrage wurde 10 Minuten nicht angenommen.',
        metadata: { dispatch_id: 'd-1' },
      }),
    ])
    await openBell()

    // Written by the backend in the teacher's language; shown as sent.
    await userEvent.click(screen.getByRole('button', { name: /Annahme pausiert/ }))

    expect(pathname).toBe('/teacher/availability')
    expect(markRead).toHaveBeenCalledWith('e-9', expect.objectContaining({ onError: expect.any(Function) }))
  })

  it("still opens a teacher's queue for a question, which is not a help request", async () => {
    renderBell('teacher', [
      event({ recipientRole: 'teacher', eventType: 'teacher_requested', targetType: 'question', targetId: 'q-3', title: 'Help wanted' }),
    ])
    await openBell()

    await userEvent.click(screen.getByRole('button', { name: /Help wanted/ }))

    expect(pathname).toBe('/teacher')
  })

  it('is only marked read when there is no page for it, and stays open', async () => {
    renderBell('parent', [event({ eventId: 'e-3', targetType: 'subscription_request', title: 'Subscription updated' })])
    await openBell()

    const item = screen.getByRole('button', { name: /Subscription updated/ })
    await userEvent.click(item)

    expect(markRead).toHaveBeenCalledWith('e-3', expect.objectContaining({ onError: expect.any(Function) }))
    expect(pathname).toBe('/somewhere')
    expect(item).toBeInTheDocument()
  })

  it('does not mark an item read twice', async () => {
    renderBell('student', [event({ status: 'read', targetType: 'conversation', targetId: 'c-1' })])
    await openBell()

    await userEvent.click(screen.getByRole('button', { name: /Teacher replied/ }))

    expect(markRead).not.toHaveBeenCalled()
    expect(pathname).toBe('/ask/c-1')
  })

  it('can still be archived without being opened', async () => {
    renderBell('student', [event({ eventId: 'e-5', targetType: 'conversation', targetId: 'c-1' })])
    await openBell()

    const row = document.querySelector('[data-notification="e-5"]') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'notifications.archiveItem' }))

    expect(archive.mock.calls[0][0]).toBe('e-5')
    expect(pathname).toBe('/somewhere')
  })
})

const ALL_ROLES: UserRole[] = [
  'student',
  'parent',
  'teacher',
  'admin',
  'organization_admin',
  'school_teacher',
  'school_viewer',
]

// A target may carry a query (`?case=`, #411); the route is its path's.
function routeFor(path: string) {
  const [pathname] = path.split('?')
  return pageRoutes.find((route) => route.path !== '*' && matchPath({ path: route.path, end: true }, pathname))
}

describe('every notification target', () => {
  it.each(ALL_ROLES)('is a page that admits a %s', (role) => {
    const area = navAreaForRole(role)
    const targets = [
      ...Object.keys(NOTIFICATION_TARGETS[area]).map((targetType) =>
        notificationTargetPath({ targetType, targetId: 'id-1' }, role),
      ),
      ...Object.entries(NOTIFICATION_EVENT_TARGETS[area] ?? {}).flatMap(([eventType, byTarget]) =>
        Object.keys(byTarget).map((targetType) =>
          notificationTargetPath({ eventType, targetType, targetId: 'id-1' } as NotificationEvent, role),
        ),
      ),
    ]

    const refused = targets.filter((path) => {
      const route = path ? routeFor(path) : undefined
      return !route || !isAdmitted(route.access, { role }, true)
    })
    expect(refused).toEqual([])
  })

  it('never follows a target type onto an object prototype', () => {
    expect(notificationTargetPath({ targetType: 'constructor', targetId: 'x' }, 'student')).toBeNull()
    expect(notificationTargetPath({ targetType: 'toString', targetId: 'x' }, 'admin')).toBeNull()
  })

  it.each([
    '..',
    '../admin',
    '%2e%2e',
    'a/b',
    'a%2Fb',
    '//evil.com',
    '/\\evil.com',
    'c-1?x=1',
    'c-1#x',
    'javascript:alert(1)',
    'c-1/..',
    'x'.repeat(200),
  ])('keeps a conversation id that is not an id (%s) out of the address', (targetId) => {
    expect(notificationTargetPath({ targetType: 'conversation', targetId }, 'student')).toBe('/ask')
  })

  it.each(['..', '../admin', '//evil.com', 'r-1/..', 'javascript:alert(1)', 'r-1?x=1', 123, null])(
    'keeps an offered request id that is not an id (%s) out of the address',
    (targetId) => {
      const offered = { eventType: 'teacher_help_dispatched', targetType: 'question', targetId } as unknown as NotificationEvent
      expect(notificationTargetPath(offered, 'teacher')).toBe('/teacher')
    },
  )

  it('leads any other role where its own target type does, never to the request', () => {
    const offered = { eventType: 'teacher_help_dispatched', targetType: 'question', targetId: 'req-1' } as const
    expect(notificationTargetPath(offered, 'student')).toBe('/ask')
    expect(notificationTargetPath(offered, 'admin')).toBeNull()
  })

  // Only an event the payload names reaches an event's own target: a target
  // type spelled like one, or an event type off an object prototype, does not.
  it.each([
    [{ targetType: 'teacher_help_dispatched:question', targetId: 'req-1' }, null],
    [{ targetType: 'teacher_help_dispatched', targetId: 'req-1' }, null],
    [{ eventType: 'constructor', targetType: 'question', targetId: 'req-1' }, '/teacher'],
    [{ eventType: '__proto__', targetType: 'question', targetId: 'req-1' }, '/teacher'],
    [{ eventType: 'teacher_help_dispatched', targetType: 'constructor', targetId: 'req-1' }, null],
    [{ eventType: 'teacher_help_dispatched', targetType: 'conversation', targetId: 'req-1' }, null],
  ])('reaches an offered request only by its event (%o)', (payload, path) => {
    expect(notificationTargetPath(payload as unknown as NotificationEvent, 'teacher')).toBe(path)
  })

  // #717: a paused teacher's notification leads to availability, and only by
  // its event; no other role has the page, so none has a target.
  it('reaches availability only by the pause event, and only as a teacher', () => {
    const paused = { eventType: 'teacher_dispatch_paused', targetType: 'teacher_availability', targetId: 'u-1' } as const
    expect(notificationTargetPath(paused, 'teacher')).toBe('/teacher/availability')
    expect(notificationTargetPath({ ...paused, targetId: '' }, 'teacher')).toBe('/teacher/availability')
    expect(notificationTargetPath({ targetType: 'teacher_availability', targetId: 'u-1' }, 'teacher')).toBeNull()
    for (const role of ALL_ROLES.filter((role) => role !== 'teacher')) {
      expect(notificationTargetPath(paused, role)).toBeNull()
    }
  })

  it('trims a conversation id the backend padded', () => {
    expect(notificationTargetPath({ targetType: 'conversation', targetId: ' c-1 ' }, 'student')).toBe('/ask/c-1')
  })

  // The payload is not trusted to match its type: a malformed field is no
  // target, never a throw during the bell's render.
  it.each([123, null, undefined, { a: 1 }])('treats a conversation id of %s as no id', (targetId) => {
    const malformed = { targetType: 'conversation', targetId } as unknown as NotificationEvent
    expect(notificationTargetPath(malformed, 'student')).toBe('/ask')
  })

  it.each([null, 7, '__proto__', 'hasOwnProperty'])('gives a target type of %s no target', (targetType) => {
    const malformed = { targetType, targetId: 'c-1' } as unknown as NotificationEvent
    for (const role of ALL_ROLES) expect(notificationTargetPath(malformed, role)).toBeNull()
  })

  it.each([123, null, undefined, { a: 1 }, ['c-1']])('lets askPathFor itself take %s without throwing', (id) => {
    expect(askPathFor(id)).toBe('/ask')
  })

  it('gives a role it does not know no target', () => {
    expect(notificationTargetPath({ targetType: 'conversation', targetId: 'c-1' }, 'superuser' as UserRole)).toBeNull()
  })
})

describe('a malformed notification in the bell', () => {
  it('renders, and opens Ask, when its conversation id is not a string', async () => {
    renderBell('student', [
      { ...event({ targetType: 'conversation', title: 'Teacher joined' }), targetId: 123 } as unknown as NotificationEvent,
    ])
    await openBell()

    await userEvent.click(screen.getByRole('button', { name: /Teacher joined/ }))

    expect(pathname).toBe('/ask')
  })
})
