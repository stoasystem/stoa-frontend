/**
 * `/me`, the account page (#46): profile, language, notification preferences
 * and the password change, inside the app shell. The password change is the
 * same flow as /settings/password (same calls, same checks, same messages);
 * these drive it through the real API layer against a mocked backend, and
 * the real router, so the forced change is seen to route as before.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { Suspense } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '@/app/router/AppRoutes'
import { Button as UiButton } from '@/components/ui/button'
import i18n from '@/i18n'
import enAuth from '@/i18n/locales/en/auth.json'
import enCommon from '@/i18n/locales/en/common.json'
import enStarmap from '@/i18n/locales/en/starmap.json'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { UserRole } from '@/types/user'
import { mswServer } from '../mswServer'
import { ANSWER_STYLES, GRADES } from '../fakes/profileChoices'

const copy = enAuth.changePassword

type Seen = {
  request: unknown[]
  confirm: unknown[]
  preferences: unknown[]
  profile: unknown[]
  log: string[]
  withdrawStyle: (code: string) => void
}

const DEFAULT_MATRIX = {
  admin_operations: { in_app: true, realtime: true, push: true },
  teacher_responses: { in_app: true, realtime: true, push: true },
}

function backend({
  request = () => HttpResponse.json({ status: 'sent', maskedRecipient: 'l******@example.com', expiresAt: 1_790_000_000 }),
  confirm = () => HttpResponse.json({ status: 'changed' }),
  grade = '',
  saveGrade,
  answerStyle = 'standard',
  answerStyles = ANSWER_STYLES,
}: {
  request?: () => Response
  confirm?: () => Response
  grade?: string
  saveGrade?: () => Response
  answerStyle?: string
  /** `choices.answerStyle`; what a write is checked against, as the backend does (stoa-backend#314). */
  answerStyles?: { code: string; label: string }[]
} = {}): Seen {
  const seen: Seen = { request: [], confirm: [], preferences: [], profile: [], log: [], withdrawStyle: () => {} }
  let storedGrade = grade
  let storedStyle = answerStyle
  let offeredStyles = answerStyles
  const profileBody = () => ({
    userId: 'u-1',
    grade: storedGrade,
    primarySubjects: ['math'],
    answerStyle: storedStyle,
    schoolSystem: null,
    choices: { grade: GRADES, answerStyle: offeredStyles },
  })
  // A style the backend stops offering between the page's read and the write.
  seen.withdrawStyle = (code: string) => {
    offeredStyles = offeredStyles.filter((choice) => choice.code !== code)
  }
  let matrix: Record<string, unknown> = structuredClone(DEFAULT_MATRIX)
  const preferencesBody = () => ({
    userId: 'u-1',
    preferences: matrix,
    supportedCategories: Object.keys(DEFAULT_MATRIX),
    supportedChannels: ['in_app', 'push', 'realtime'],
    updatedAt: null,
  })
  mswServer.use(
    http.get('https://api.test/notifications', () => HttpResponse.json({ items: [], count: 0 })),
    http.get('https://api.test/notifications/preferences', () => {
      seen.log.push('read')
      return HttpResponse.json(preferencesBody())
    }),
    http.patch('https://api.test/notifications/preferences', async ({ request: req }) => {
      const body = (await req.json()) as { preferences: Record<string, unknown> }
      seen.log.push('write')
      seen.preferences.push(body)
      await delay(40)
      matrix = body.preferences
      seen.log.push('written')
      return HttpResponse.json(preferencesBody())
    }),
    http.get('https://api.test/students/me/profile', () => HttpResponse.json(profileBody())),
    http.patch('https://api.test/students/me/profile', async ({ request: req }) => {
      const body = (await req.json()) as { grade?: string; answerStyle?: string }
      seen.profile.push(body)
      if (saveGrade) return saveGrade()
      if (body.answerStyle !== undefined && body.answerStyle !== '' && !offeredStyles.some((choice) => choice.code === body.answerStyle)) {
        // As stoa-backend#314: nothing in this request is saved.
        return HttpResponse.json(
          { detail: { code: 'profile_choice_unknown', message: 'Choose an answer style from the list.', fields: ['answerStyle'], action: 'correct_input' } },
          { status: 422 },
        )
      }
      storedGrade = body.grade ?? storedGrade
      if (body.answerStyle !== undefined) storedStyle = body.answerStyle || 'standard'
      return HttpResponse.json(profileBody())
    }),
    http.post('https://api.test/auth/password-change/request', async ({ request: req }) => {
      seen.request.push(await req.json())
      return request()
    }),
    http.post('https://api.test/auth/password-change/confirm', async ({ request: req }) => {
      seen.confirm.push(await req.json())
      return confirm()
    }),
  )
  return seen
}

let client: QueryClient
let pathname = ''
let go: (to: string) => void = () => {}
function LocationProbe() {
  pathname = useLocation().pathname
  go = useNavigate()
  return null
}

function openAt(path: string, role: UserRole = 'student', options: { mustChangePassword?: boolean } = {}) {
  useAuthStore.setState({
    user: {
      id: 'u-1',
      name: 'Lina Meier',
      email: 'lina@example.com',
      role,
      mustChangePassword: options.mustChangePassword ?? false,
    } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Suspense fallback={null}>
            <AppRoutes />
          </Suspense>
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

async function sendCode(user: ReturnType<typeof userEvent.setup>, current = 'Old!Pass123') {
  await user.type(await screen.findByLabelText(copy.currentPasswordLabel), current)
  await user.click(screen.getByRole('button', { name: copy.sendCodeCta }))
}

beforeAll(async () => {
  mswServer.listen({ onUnhandledRequest: 'error' })
  // /me is a lazy page. Its first import is the whole module graph, cold:
  // half a second alone, over a second with the full suite running beside
  // it -- past findBy's one-second wait, so whichever test ran first failed
  // (#94). What this file tests is the page, not how fast it loads. The
  // forced change lands on /settings/password, another lazy page (#133).
  await Promise.all([import('@/pages/me/MePage'), import('@/pages/auth/ChangePasswordPage')])
})
beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => {
  mswServer.resetHandlers()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})
afterAll(() => mswServer.close())

describe('/me', () => {
  it('shows the profile, the language, the notification switch and the password form inside the shell', async () => {
    backend()
    openAt('/me')

    expect(await screen.findByRole('heading', { level: 1, name: enCommon.studentRoutes.me.title })).toBeInTheDocument()
    expect(document.querySelector('[data-top-bar]')).not.toBeNull()
    expect(screen.getByRole('button', { name: enCommon.accountMenu.open })).toBeInTheDocument()

    // Read-only: no endpoint edits them.
    expect(screen.getAllByText('lina@example.com').length).toBeGreaterThan(0)
    expect(screen.queryByRole('textbox', { name: enCommon.me.profile.email })).toBeNull()

    const languages = screen.getByRole('radiogroup', { name: enCommon.me.language.heading })
    expect(within(languages).getAllByRole('radio')).toHaveLength(4)
    expect(within(languages).getByRole('radio', { name: 'English' })).toBeChecked()

    expect(
      await screen.findByRole('switch', { name: enCommon.me.notifications.categories.teacher_responses.title }),
    ).toBeChecked()

    const password = screen.getByRole('region', { name: enCommon.me.password.heading })
    expect(within(password).getByLabelText(copy.currentPasswordLabel)).toHaveAttribute('type', 'password')
    expect(within(password).getByRole('button', { name: copy.sendCodeCta })).toBeInTheDocument()
  })

  it('shows an administrator the page without the student notification switch', async () => {
    backend()
    openAt('/me', 'admin')

    expect(await screen.findByLabelText(copy.currentPasswordLabel)).toBeInTheDocument()
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByRole('region', { name: enCommon.me.grade.heading })).toBeNull()
  })

  it.each(['admin', 'organization_admin'] as const)('shows %s no answer style and sends none (#597)', async (role) => {
    const seen = backend()
    openAt('/me', role)

    expect(await screen.findByLabelText(copy.currentPasswordLabel)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: enCommon.me.answerStyle.heading })).toBeNull()
    expect(screen.queryByRole('combobox', { name: enCommon.me.answerStyle.label })).toBeNull()
    expect(seen.profile).toEqual([])
  })

  it('switches the language from the list', async () => {
    const user = userEvent.setup()
    backend()
    mswServer.use(
      http.patch('https://api.test/auth/me/preferences/locale', () =>
        HttpResponse.json({ preferredLocale: 'de', effectiveLocale: 'de', supportedLocales: ['de', 'en', 'fr', 'it'] }),
      ),
    )
    openAt('/me')

    await user.click(await screen.findByRole('radio', { name: 'Deutsch' }))

    await waitFor(() => expect(i18n.language).toBe('de'))
    expect(await screen.findByRole('radio', { name: 'Deutsch' })).toBeChecked()
  })
})

describe('changing the password on /me', () => {
  it('walks current password, emailed code and new password, then says it is done', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')

    await sendCode(user)
    expect(await screen.findByText(copy.sentBody.replace('{{email}}', 'l******@example.com'))).toBeInTheDocument()
    expect(seen.request).toEqual([{ currentPassword: 'Old!Pass123' }])

    await user.type(screen.getByLabelText(copy.codeLabel), '123456')
    await user.type(screen.getByLabelText(copy.newPasswordLabel), 'New!Pass123')
    await user.type(screen.getByLabelText(copy.confirmPasswordLabel), 'New!Pass123')
    await user.click(screen.getByRole('button', { name: copy.submit }))

    expect(await screen.findByText(copy.successBody)).toBeInTheDocument()
    expect(seen.confirm).toEqual([{ currentPassword: 'Old!Pass123', code: '123456', newPassword: 'New!Pass123' }])
    // Still signed in, still on /me: Cognito's change_password revokes nothing.
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    expect(pathname).toBe('/me')
  })

  it('offers another change after one went through, starting from empty fields', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')
    await completeChange(user, 'Old!Pass123')

    await user.click(screen.getByRole('button', { name: enCommon.me.password.again }))

    const current = await screen.findByLabelText(copy.currentPasswordLabel)
    expect(current).toHaveValue('')
    expect(screen.queryByText(copy.successBody)).toBeNull()
    expect(screen.getByText(copy.body)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(pathname).toBe('/me')

    // Nothing of the first change is left in the second step either.
    await sendCode(user, 'New!Pass123')
    expect(await screen.findByLabelText(copy.codeLabel)).toHaveValue('')
    expect(screen.getByLabelText(copy.newPasswordLabel)).toHaveValue('')
    expect(screen.getByLabelText(copy.confirmPasswordLabel)).toHaveValue('')

    await user.type(screen.getByLabelText(copy.codeLabel), '654321')
    await user.type(screen.getByLabelText(copy.newPasswordLabel), 'Third!Pass123')
    await user.type(screen.getByLabelText(copy.confirmPasswordLabel), 'Third!Pass123')
    await user.click(screen.getByRole('button', { name: copy.submit }))
    expect(await screen.findByText(copy.successBody)).toBeInTheDocument()

    expect(seen.request).toEqual([{ currentPassword: 'Old!Pass123' }, { currentPassword: 'New!Pass123' }])
    expect(seen.confirm).toEqual([
      { currentPassword: 'Old!Pass123', code: '123456', newPassword: 'New!Pass123' },
      { currentPassword: 'New!Pass123', code: '654321', newPassword: 'Third!Pass123' },
    ])
  })

  // A mutation keeps what it was called with; for these that is passwords.
  it('keeps no password in the query client once "Change it again" has reset the form', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/me')
    await completeChange(user, 'Old!Pass123')

    await user.click(screen.getByRole('button', { name: enCommon.me.password.again }))
    await screen.findByLabelText(copy.currentPasswordLabel)

    await waitFor(() => {
      const held = client
        .getMutationCache()
        .getAll()
        .map((mutation) => JSON.stringify(mutation.state.variables ?? null))
      expect(held.filter((variables) => /Pass123|123456/.test(variables))).toEqual([])
    })
    // And an empty first step asks for the password again rather than resending one.
    await user.click(screen.getByRole('button', { name: copy.sendCodeCta }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('says so when the current password is wrong, and asks for no code', async () => {
    const user = userEvent.setup()
    backend({
      request: () =>
        HttpResponse.json(
          { detail: { code: 'password_change_credentials_invalid', message: 'Check the current password and try again.' } },
          { status: 400 },
        ),
    })
    openAt('/me')

    await sendCode(user, 'Wrong!Pass1')

    expect(await screen.findByRole('alert')).toHaveTextContent(copy.errors.password_change_credentials_invalid)
    expect(screen.queryByLabelText(copy.codeLabel)).toBeNull()
    // A 400, not a 401: the session is fine and the visitor stays signed in.
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
  })

  it('falls back to the general message when the server fails', async () => {
    const user = userEvent.setup()
    backend({ request: () => new HttpResponse(null, { status: 500 }) })
    openAt('/me')

    await sendCode(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(copy.failed)
    expect(screen.queryByLabelText(copy.codeLabel)).toBeNull()
  })

  it('reports a failed confirmation and keeps the code step open', async () => {
    const user = userEvent.setup()
    backend({
      confirm: () =>
        HttpResponse.json({ detail: { code: 'password_change_verification_failed', message: 'x' } }, { status: 400 }),
    })
    openAt('/me')

    await sendCode(user)
    await user.type(await screen.findByLabelText(copy.codeLabel), '000000')
    await user.type(screen.getByLabelText(copy.newPasswordLabel), 'New!Pass123')
    await user.type(screen.getByLabelText(copy.confirmPasswordLabel), 'New!Pass123')
    await user.click(screen.getByRole('button', { name: copy.submit }))

    expect(await screen.findByRole('alert')).toHaveTextContent(copy.errors.password_change_verification_failed)
    expect(screen.getByLabelText(copy.codeLabel)).toBeInTheDocument()
  })

  it('checks the new password before calling the backend, as /settings/password does', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')

    await sendCode(user)
    await user.type(await screen.findByLabelText(copy.codeLabel), '123456')
    await user.type(screen.getByLabelText(copy.newPasswordLabel), 'weakpass')
    await user.type(screen.getByLabelText(copy.confirmPasswordLabel), 'weakpass')
    await user.click(screen.getByRole('button', { name: copy.submit }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/./)
    expect(seen.confirm).toEqual([])
  })

  // The avatar menu has no "Change password" for a student: the Profile item
  // opens this page. The old address still lands on the section.
  it('opens at its password section from /me#password', async () => {
    backend()
    openAt('/me#password')

    await waitFor(() => expect(screen.getByRole('heading', { name: enCommon.me.password.heading })).toHaveFocus())
    expect(pathname).toBe('/me')
  })

  // Card 138: the collection has its own page; old links and bookmarks to /me#sternbilder follow it there.
  it('takes /me#sternbilder to the collection of constellations on /me/album', async () => {
    backend()
    openAt('/me#sternbilder')

    expect(await screen.findByRole('heading', { level: 1, name: enStarmap.collection137.title })).toBeInTheDocument()
    expect(pathname).toBe('/me/album')
  })
})

describe('the forced change after an administrator reset', () => {
  it('still takes a reset student from /me to /settings/password, with no way out', async () => {
    backend()
    openAt('/me', 'student', { mustChangePassword: true })

    expect(await screen.findByText(copy.forcedTitle)).toBeInTheDocument()
    expect(pathname).toBe('/settings/password')
    expect(screen.queryByRole('link', { name: enCommon.actions.back })).toBeNull()
  })

  it('releases the student once the change goes through', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })

    await sendCode(user, 'Temp!Pass123')
    await user.type(await screen.findByLabelText(copy.codeLabel), '123456')
    await user.type(screen.getByLabelText(copy.newPasswordLabel), 'New!Pass123')
    await user.type(screen.getByLabelText(copy.confirmPasswordLabel), 'New!Pass123')
    await user.click(screen.getByRole('button', { name: copy.submit }))

    expect(await screen.findByText(copy.successBody)).toBeInTheDocument()
    await waitFor(() => expect(useAuthStore.getState().user?.mustChangePassword).toBe(false))
    // Clearing the flag does not bounce the page to /me mid-sentence: the
    // student reads that it worked, then carries on home.
    expect(pathname).toBe('/settings/password')
    await user.click(screen.getByRole('link', { name: enCommon.actions.continue }))
    await waitFor(() => expect(pathname).toBe('/'))
  })
})

/** How long a test may wait for the lazy home page to load: well inside the 15 s test timeout. */
const HOME_LOAD_TIMEOUT_MS = 10_000

const otherStudent = (id: string, mustChangePassword = false) =>
  ({ id, name: 'Noah Keller', email: 'noah@example.com', role: 'student', mustChangePassword }) as CurrentUser

async function completeChange(
  user: ReturnType<typeof userEvent.setup>,
  current = 'Temp!Pass123',
  { code = '123456', next = 'New!Pass123' }: { code?: string; next?: string } = {},
) {
  await sendCode(user, current)
  await user.type(await screen.findByLabelText(copy.codeLabel), code)
  await user.type(screen.getByLabelText(copy.newPasswordLabel), next)
  await user.type(screen.getByLabelText(copy.confirmPasswordLabel), next)
  await user.click(screen.getByRole('button', { name: copy.submit }))
  expect(await screen.findByText(copy.successBody)).toBeInTheDocument()
}

// What the page stays for after a forced change must not outlive that
// change, that page or that account (#68 audit).
describe('the page a forced change stays on', () => {
  it('lets a reset student go nowhere else before the change is done', async () => {
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    expect(await screen.findByText(copy.forcedTitle)).toBeInTheDocument()

    for (const to of ['/', '/me', '/ask', '/assignments', '/settings/password?x=1']) {
      act(() => go(to))
      await waitFor(() => expect(pathname).toBe('/settings/password'))
    }
  })

  it('forwards to /me again once the student has left and comes back', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    await completeChange(user)

    act(() => go('/'))
    await waitFor(() => expect(pathname).toBe('/'))
    // The lazy home page must commit before we come back: the location probe
    // can render '/' while Suspense still retains the password page.
    // The home planet: the application's star map, empty until #48 (#131).
    // Its chunk pulls in the whole star map: measured 0.7–2.4 s to load here,
    // past findBy's default 1 s, which failed this test now and then.
    expect(
      await screen.findByRole('heading', { name: 'Your star map is on its way' }, { timeout: HOME_LOAD_TIMEOUT_MS }),
    ).toBeInTheDocument()
    act(() => go('/settings/password'))
    await waitFor(() => expect(pathname).toBe('/me'))
  })

  it('is gone after signing out and another student signing in', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    await completeChange(user)

    act(() => useAuthStore.getState().clearAuth())
    await waitFor(() => expect(pathname).toBe('/login'))
    act(() => useAuthStore.setState({ user: otherStudent('u-2'), accessToken: 't2', isAuthenticated: true }))
    act(() => go('/settings/password'))
    await waitFor(() => expect(pathname).toBe('/me'))
  })

  it('does not hold another account swapped into the store on the page', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    await completeChange(user)
    expect(pathname).toBe('/settings/password')

    act(() => useAuthStore.setState({ user: otherStudent('u-3'), accessToken: 't3', isAuthenticated: true }))

    await waitFor(() => expect(pathname).toBe('/me'))
  })
})

const setUserFields = (patch: Record<string, unknown>) =>
  act(() => useAuthStore.setState({ user: { ...(useAuthStore.getState().user as CurrentUser), ...patch } as CurrentUser }))

describe('a forced change the account data moves under', () => {
  it('stays forced when a refetched account arrives without its id', async () => {
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    expect(await screen.findByText(copy.forcedTitle)).toBeInTheDocument()

    setUserFields({ id: undefined })
    for (const to of ['/me', '/', '/ask']) {
      act(() => go(to))
      await waitFor(() => expect(pathname).toBe('/settings/password'))
    }
    expect(screen.getByText(copy.forcedTitle)).toBeInTheDocument()
  })

  it('is forced again when a late /auth/me raises the flag after the change', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    await completeChange(user)

    setUserFields({ mustChangePassword: true })
    act(() => go('/'))
    await waitFor(() => expect(pathname).toBe('/settings/password'))
  })

  it('keeps another forced student swapped in on the page', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/settings/password', 'student', { mustChangePassword: true })
    await completeChange(user)

    act(() => useAuthStore.setState({ user: otherStudent('u-9', true) }))
    act(() => go('/me'))
    await waitFor(() => expect(pathname).toBe('/settings/password'))
  })
})

describe('the password fields on /me', () => {
  it('ask the browser for the right kind of password, and carry no name to leak into a URL', async () => {
    const user = userEvent.setup()
    backend()
    openAt('/me')

    const current = await screen.findByLabelText(copy.currentPasswordLabel)
    expect(current).toHaveAttribute('type', 'password')
    expect(current).toHaveAttribute('autocomplete', 'current-password')
    expect(current).not.toHaveAttribute('name')
    // A password manager's paste reaches the field.
    await user.click(current)
    await user.paste('Pasted!Pass1')
    expect(current).toHaveValue('Pasted!Pass1')
    await user.click(screen.getByRole('button', { name: copy.sendCodeCta }))

    const fresh = await screen.findByLabelText(copy.newPasswordLabel)
    const confirm = screen.getByLabelText(copy.confirmPasswordLabel)
    const code = screen.getByLabelText(copy.codeLabel)
    expect(fresh).toHaveAttribute('autocomplete', 'new-password')
    expect(confirm).toHaveAttribute('autocomplete', 'new-password')
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    for (const field of [fresh, confirm, code]) expect(field).not.toHaveAttribute('name')
    expect(pathname).toBe('/me')
    expect(window.location.href).not.toContain('Pasted')
  })

  it('go back to the first step on "request a new code" without submitting the second', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')

    await sendCode(user)
    await screen.findByLabelText(copy.codeLabel)
    await user.click(screen.getByRole('button', { name: copy.requestNewCode }))

    expect(seen.confirm).toEqual([])
    expect(await screen.findByLabelText(copy.currentPasswordLabel)).toBeInTheDocument()
  })
})

describe('notification preferences on /me', () => {
  it('lets the switch\'s explanation take two lines, since it says what the switch does (#184)', async () => {
    backend()
    openAt('/me')
    await screen.findByRole('switch', { name: enCommon.me.notifications.categories.teacher_responses.title })
    // On a phone one line cut it after "when a teacher", before what they do.
    const subtitle = screen.getByText(enCommon.me.notifications.categories.teacher_responses.body)
    expect(subtitle).toHaveClass('line-clamp-2')
    expect(subtitle).not.toHaveClass('truncate')
  })

  it('turns teacher replies off in the bell and live, and sends the whole matrix back', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')

    const toggle = await screen.findByRole('switch', {
      name: enCommon.me.notifications.categories.teacher_responses.title,
    })
    await user.click(toggle)

    await waitFor(() => expect(seen.preferences).toHaveLength(1))
    // The backend rebuilds the matrix from its defaults and the body, so every
    // other category and channel must be sent as it was.
    expect(seen.preferences[0]).toEqual({
      preferences: {
        ...DEFAULT_MATRIX,
        teacher_responses: { in_app: false, realtime: false, push: true },
      },
    })
    await waitFor(() => expect(toggle).not.toBeChecked())
  })

  it('applies the change to the matrix as the server has it now, not as the page loaded it', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')
    const toggle = await screen.findByRole('switch', {
      name: enCommon.me.notifications.categories.teacher_responses.title,
    })

    // Meanwhile, on another device: admin notices no longer pushed.
    const elsewhere = {
      ...DEFAULT_MATRIX,
      admin_operations: { in_app: true, realtime: true, push: false },
    }
    mswServer.use(
      http.get('https://api.test/notifications/preferences', () =>
        HttpResponse.json({
          userId: 'u-1',
          preferences: elsewhere,
          supportedCategories: Object.keys(DEFAULT_MATRIX),
          supportedChannels: ['in_app', 'push', 'realtime'],
        }),
      ),
    )
    await user.click(toggle)

    await waitFor(() => expect(seen.preferences).toHaveLength(1))
    expect(seen.preferences[0]).toEqual({
      preferences: {
        ...elsewhere,
        teacher_responses: { in_app: false, realtime: false, push: true },
      },
    })
  })

  it('writes one toggle after another, each built from its own fresh read', async () => {
    const seen = backend()
    openAt('/me')
    const toggle = await screen.findByRole('switch', {
      name: enCommon.me.notifications.categories.teacher_responses.title,
    })
    seen.log.length = 0

    // Two toggles in the same tick, before the switch can disable itself.
    act(() => {
      toggle.click()
      toggle.click()
    })

    await waitFor(() => expect(seen.log).toHaveLength(6))
    expect(seen.log).toEqual(['read', 'write', 'written', 'read', 'write', 'written'])
  })

  it('writes nothing when the fresh read fails', async () => {
    const user = userEvent.setup()
    const seen = backend()
    openAt('/me')
    const toggle = await screen.findByRole('switch', {
      name: enCommon.me.notifications.categories.teacher_responses.title,
    })
    mswServer.use(http.get('https://api.test/notifications/preferences', () => new HttpResponse(null, { status: 500 })))

    await user.click(toggle)

    expect(await screen.findByRole('alert')).toHaveTextContent(enCommon.me.notifications.saveFailed)
    expect(seen.preferences).toEqual([])
  })

  it('says so when the change is refused', async () => {
    const user = userEvent.setup()
    backend()
    mswServer.use(http.patch('https://api.test/notifications/preferences', () => new HttpResponse(null, { status: 500 })))
    openAt('/me')

    await user.click(
      await screen.findByRole('switch', { name: enCommon.me.notifications.categories.teacher_responses.title }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(enCommon.me.notifications.saveFailed)
  })
})

describe('the year group on /me (#154, #591)', () => {
  const grade = enCommon.me.grade

  it("offers the backend's year groups in its order, and saves the code chosen", async () => {
    const seen = backend()
    const user = userEvent.setup()
    openAt('/me')

    const section = await screen.findByRole('region', { name: grade.heading })
    const field = within(section).getByRole('combobox', { name: grade.label })
    await waitFor(() => expect(field).toBeEnabled())
    // Nothing chosen yet: the empty first option, then the backend's list as it gave it.
    expect(field).toHaveValue('')
    expect(within(field).getAllByRole('option').map((option) => option.textContent)).toEqual([grade.placeholder, ...GRADES.map((choice) => choice.label)])
    const save = within(section).getByRole('button', { name: grade.save })
    expect(save).toBeDisabled()

    await user.selectOptions(field, 'Year 6 (primary school)')
    await user.click(save)

    await waitFor(() => expect(within(section).getByRole('status')).toHaveTextContent(grade.saved))
    expect(seen.profile).toEqual([{ grade: 'grade_6_primary' }])
    expect(field).toHaveValue('grade_6_primary')
    expect(save).toBeDisabled()
  })

  it('shows the year group already stored', async () => {
    backend({ grade: 'grade_8_secondary' })
    openAt('/me')

    const section = await screen.findByRole('region', { name: grade.heading })
    await waitFor(() => expect(within(section).getByRole('combobox', { name: grade.label })).toHaveValue('grade_8_secondary'))
  })

  it('selects nothing for old text the backend cannot read', async () => {
    backend({ grade: '6. Klasse' })
    openAt('/me')

    const section = await screen.findByRole('region', { name: grade.heading })
    const field = within(section).getByRole('combobox', { name: grade.label })
    await waitFor(() => expect(field).toBeEnabled())
    expect(field).toHaveValue('')
    expect(within(section).getByRole('button', { name: grade.save })).toBeDisabled()
  })

  it('says so when the year group was not saved, and keeps what was chosen', async () => {
    const seen = backend({ saveGrade: () => HttpResponse.json({ detail: 'nope' }, { status: 503 }) })
    const user = userEvent.setup()
    openAt('/me')

    const section = await screen.findByRole('region', { name: grade.heading })
    const field = within(section).getByRole('combobox', { name: grade.label })
    await waitFor(() => expect(field).toBeEnabled())
    await user.selectOptions(field, 'grade_6_primary')
    await user.click(within(section).getByRole('button', { name: grade.save }))

    expect(await within(section).findByRole('alert')).toHaveTextContent(grade.saveFailed)
    expect(seen.profile).toHaveLength(1)
    expect(field).toHaveValue('grade_6_primary')
  })

  it('says it is saved in a status line already on the page (#410)', async () => {
    backend()
    const user = userEvent.setup()
    openAt('/me')

    const section = await screen.findByRole('region', { name: grade.heading })
    const field = within(section).getByRole('combobox', { name: grade.label })
    await waitFor(() => expect(field).toBeEnabled())
    // A live region put on the page together with its words is not read out.
    const line = within(section).getByRole('status')
    expect(line).toBeEmptyDOMElement()

    await user.selectOptions(field, 'grade_6_primary')
    await user.click(within(section).getByRole('button', { name: grade.save }))
    await waitFor(() => expect(line).toHaveTextContent(grade.saved))
    expect(within(section).getByRole('status')).toBe(line)
  })

  it("is where Ask's hint leads, with the field ready to choose from", async () => {
    backend()
    openAt('/me#me-grade')

    const section = await screen.findByRole('region', { name: grade.heading })
    const field = within(section).getByRole('combobox', { name: grade.label })
    await waitFor(() => expect(field).toHaveFocus())
  })
})

describe('the answer style on /me (#597)', () => {
  const style = enCommon.me.answerStyle

  async function openStyle(path = '/me') {
    openAt(path)
    const section = await screen.findByRole('region', { name: style.heading })
    const field = within(section).getByRole('combobox', { name: style.label })
    await waitFor(() => expect(field).toBeEnabled())
    return { section, field, save: within(section).getByRole('button', { name: style.save }) }
  }

  it("offers the backend's styles in its order, with the stored one chosen and its Murmi", async () => {
    backend({ answerStyle: 'encouraging' })
    const { section, field, save } = await openStyle()

    expect(field).toHaveValue('encouraging')
    expect(within(field).getAllByRole('option').map((option) => option.textContent)).toEqual([style.placeholder, ...ANSWER_STYLES.map((choice) => choice.label)])
    expect(section.querySelector('[data-murmi]')).toHaveAttribute('data-murmi', 'offering')
    expect(field).toHaveAccessibleDescription(style.about.encouraging)
    expect(save).toBeDisabled()
  })

  it('reads a student who never chose as the default style', async () => {
    backend()
    const { section, field } = await openStyle()

    expect(field).toHaveValue('standard')
    expect(section.querySelector('[data-murmi]')).toHaveAttribute('data-murmi', 'calm')
  })

  it('saves the code chosen, alone, and Murmi follows the choice', async () => {
    const seen = backend()
    const user = userEvent.setup()
    const { section, field, save } = await openStyle()

    await user.selectOptions(field, 'Short and precise')
    expect(section.querySelector('[data-murmi]')).toHaveAttribute('data-murmi', 'steps')
    expect(field).toHaveAccessibleDescription(style.about.concise)
    await user.click(save)

    await waitFor(() => expect(within(section).getByRole('status')).toHaveTextContent(style.saved))
    expect(seen.profile).toEqual([{ answerStyle: 'concise' }])
    expect(field).toHaveValue('concise')
    expect(save).toBeDisabled()
  })

  it('takes the empty first option as the default style, not as nothing', async () => {
    backend({ answerStyle: 'vivid' })
    const user = userEvent.setup()
    const { field, save } = await openStyle()

    await user.selectOptions(field, '')
    expect(field).toHaveValue('standard')
    expect(save).toBeEnabled()
  })

  it('says a style the backend no longer offers was refused, and reads the list again', async () => {
    const seen = backend()
    const user = userEvent.setup()
    const { section, field, save } = await openStyle()

    await user.selectOptions(field, 'vivid')
    seen.withdrawStyle('vivid')
    await user.click(save)

    expect(await within(section).findByRole('alert')).toHaveTextContent(style.unknown)
    expect(seen.profile).toEqual([{ answerStyle: 'vivid' }])
    await waitFor(() => expect(within(field).queryByRole('option', { name: 'With comparisons and examples' })).toBeNull())
  })

  it('says so in place when it was not saved, and leaves the year group alone', async () => {
    backend({ grade: 'grade_8_secondary' })
    mswServer.use(http.patch('https://api.test/students/me/profile', () => HttpResponse.json({ detail: 'nope' }, { status: 503 })))
    const user = userEvent.setup()
    const { section, field, save } = await openStyle()

    await user.selectOptions(field, 'concise')
    await user.click(save)

    expect(await within(section).findByRole('alert')).toHaveTextContent(style.saveFailed)
    expect(field).toHaveValue('concise')
    const gradeSection = screen.getByRole('region', { name: enCommon.me.grade.heading })
    expect(within(gradeSection).getByRole('combobox', { name: enCommon.me.grade.label })).toHaveValue('grade_8_secondary')
    expect(within(gradeSection).queryByRole('alert')).toBeNull()
  })

  it('is not shown by a backend that offers no styles', async () => {
    backend({ answerStyles: [] })
    openAt('/me')

    await screen.findByRole('region', { name: enCommon.me.grade.heading })
    await waitFor(() => expect(screen.getByRole('combobox', { name: enCommon.me.grade.label })).toBeEnabled())
    expect(screen.queryByRole('region', { name: style.heading })).toBeNull()
  })
})

/*
 * #990: the student's /me is on the sky, and its filled buttons are the gold
 * `onSky`, not the cool blue the page's --accent is remapped to. Disabled and
 * submitting included. The administrator's light /me keeps the accent.
 */
describe('the gold buttons on the student’s /me (#990)', () => {
  const filledOnPage = () => [...document.querySelectorAll<HTMLElement>('main [data-variant="filled"]')]

  it('draws every filled button on the student’s /me gold, disabled and while sending', async () => {
    const user = userEvent.setup()
    backend({
      request: () => new Promise<Response>(() => {}) as unknown as Response,
    })
    openAt('/me')

    const grade = await screen.findByRole('region', { name: enCommon.me.grade.heading })
    const gradeSave = within(grade).getByRole('button', { name: enCommon.me.grade.save })
    // Nothing changed yet: disabled, and gold all the same.
    expect(gradeSave).toBeDisabled()
    expect(gradeSave).toHaveAttribute('data-variant', 'onSky')
    const style = screen.getByRole('region', { name: enCommon.me.answerStyle.heading })
    expect(within(style).getByRole('button', { name: enCommon.me.answerStyle.save })).toHaveAttribute('data-variant', 'onSky')

    const password = screen.getByRole('region', { name: enCommon.me.password.heading })
    expect(within(password).getByRole('button', { name: copy.sendCodeCta })).toHaveAttribute('data-variant', 'onSky')
    await sendCode(user)
    // The request never answers: the button stays on "Sending…".
    const sending = await within(password).findByRole('button', { name: enCommon.actions.sending })
    expect(sending).toBeDisabled()
    expect(sending).toHaveAttribute('data-variant', 'onSky')

    expect(filledOnPage()).toEqual([])
  })

  it('leaves the administrator’s light /me on the accent', async () => {
    backend()
    openAt('/me', 'admin')

    const send = await screen.findByRole('button', { name: copy.sendCodeCta })
    expect(send).toHaveAttribute('data-variant', 'filled')
    expect(document.querySelector('main [data-variant="onSky"]')).toBeNull()
  })

  it('paints the other button set’s `onSky` gold too, not Ask’s cool blue', () => {
    render(<UiButton variant="onSky">x</UiButton>)
    const classes = screen.getByRole('button', { name: 'x' }).className

    expect(classes).toContain('var(--on-sky-button)')
    expect(classes).toContain('var(--on-sky-button-edge)')
    expect(classes).not.toContain('--accent-on-sky')
  })
})
