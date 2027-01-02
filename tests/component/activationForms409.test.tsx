/**
 * The two activation pages keep focus, read their password rules, tie their
 * errors to their fields, and resume with the whole token (#409).
 *
 * - Once activation succeeds the form goes, and focus went down to the page
 *   with it (WCAG 2.4.3): it moves to the title saying it worked.
 * - The password rules sat under the field without being read with it (1.3.1,
 *   3.3.2), and an error marked no field (3.3.1).
 * - The teacher page's "sign in to finish" link put the raw token inside the
 *   `next` it sends to the sign-in, so a token with `#` or `&` was cut there
 *   once the sign-in decoded `next`.
 *
 * Through the real API layer against a mocked backend.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import enAdmin from '@/i18n/locales/en/admin.json'
import enAuth from '@/i18n/locales/en/auth.json'
import enErrors from '@/i18n/locales/en/errors.json'
import { getPostLoginPath } from '@/lib/authRoutes'
import { ActivateAccountPage } from '@/pages/auth/ActivateAccountPage'
import { TeacherActivatePage } from '@/pages/auth/TeacherActivatePage'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { mswServer } from '../mswServer'

const TOKEN = 'invitation-token-32-characters-long'
const GOOD = 'ValidPass12!'

const refused = (code: string) => HttpResponse.json({ detail: { code, message: 'refused' } }, { status: 400 })

function renderAt(path: string, url: string, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={page} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

type Page = {
  name: string
  open: (token?: string) => void
  claimUrl: string
  copy: {
    confirmPassword: string
    submit: string
    success: string
    successTitle: string
    deadLinkTitle: string
    title: string
    passwordMismatch: string
    signIn: string
    missingToken: string
    errors: { password_rejected: string; invitation_expired: string; invitation_invalid: string; account_exists: string }
  }
  passwordLabel: string
  /** The rules this page holds a password to: a teacher's asks for 12 characters. */
  rules: string
}

const PAGES: Page[] = [
  {
    name: 'the account activation',
    open: (token = TOKEN) =>
      renderAt('/activate', `/activate?token=${encodeURIComponent(token)}`, <ActivateAccountPage />),
    claimUrl: 'https://api.test/auth/invitations/claim',
    copy: enAdmin.activation,
    passwordLabel: enAuth.register.password,
    rules: enErrors.passwordRequirements,
  },
  {
    name: 'the teacher activation',
    open: (token = TOKEN) =>
      renderAt('/teacher-activate', `/teacher-activate?token=${encodeURIComponent(token)}`, <TeacherActivatePage />),
    claimUrl: 'https://api.test/teacher-applications/activation/claim',
    copy: enAuth.activate,
    passwordLabel: enAuth.register.password,
    rules: enErrors.teacherPasswordRequirements,
  },
]

function serveClaim(page: Page, reply: () => Response) {
  mswServer.use(http.post(page.claimUrl, reply))
}

async function claim(page: Page, { password = GOOD, confirm = password }: { password?: string; confirm?: string } = {}) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(page.passwordLabel), password)
  await user.type(screen.getByLabelText(page.copy.confirmPassword), confirm)
  await user.click(screen.getByRole('button', { name: page.copy.submit }))
}

/** Exactly the field labelled `label` is marked invalid and reads the alert; with null, none is. */
async function expectOnlyInvalid(label: string | null, message: string) {
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(message)
  expect(alert.id).not.toBe('')
  for (const field of document.querySelectorAll<HTMLInputElement>('form input')) {
    const name = document.querySelector(`label[for="${field.id}"]`)?.textContent
    if (name === label) {
      expect(field, name).toHaveAttribute('aria-invalid', 'true')
      expect(field.getAttribute('aria-describedby')?.split(' ')[0]).toBe(alert.id)
      expect(field).toHaveAccessibleDescription(expect.stringContaining(message))
    } else {
      expect(field, name ?? field.id).not.toHaveAttribute('aria-invalid')
      expect(field.getAttribute('aria-describedby') ?? '').not.toContain(alert.id)
    }
  }
}

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }))
beforeEach(async () => {
  await i18n.changeLanguage('en')
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})
afterEach(() => {
  mswServer.resetHandlers()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})
afterAll(() => mswServer.close())

describe.each(PAGES)('$name', (page) => {
  it('reads the password rules with the password field, and takes no focus on arrival', () => {
    page.open()

    const password = screen.getByLabelText(page.passwordLabel)
    expect(password).toHaveAccessibleDescription(page.rules)
    expect(password).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText(page.copy.confirmPassword)).not.toHaveAttribute('aria-invalid')
    expect(password).not.toHaveFocus()
  })

  it('ties a mismatch to the confirmation field', async () => {
    page.open()

    await claim(page, { password: GOOD, confirm: 'ValidPass13!' })

    await expectOnlyInvalid(page.copy.confirmPassword, page.copy.passwordMismatch)
  })

  it('ties a password that breaks the rules to the password field: the rules line becomes the error, said once', async () => {
    page.open()

    await claim(page, { password: 'weakpass' })

    await expectOnlyInvalid(page.passwordLabel, page.rules)
    expect(screen.getByLabelText(page.passwordLabel)).toHaveAccessibleDescription(page.rules)
    expect(screen.getAllByText(page.rules)).toHaveLength(1)
  })

  it('ties a password the backend rejected to the password field', async () => {
    serveClaim(page, () => refused('password_rejected'))
    page.open()

    await claim(page)

    await expectOnlyInvalid(page.passwordLabel, page.copy.errors.password_rejected)
    // Read before the rules, which still stand under it.
    expect(screen.getByLabelText(page.passwordLabel)).toHaveAccessibleDescription(
      `${page.copy.errors.password_rejected} ${page.rules}`,
    )
  })

  it('marks no field for a refusal that is not about one, and keeps the form to try again', async () => {
    serveClaim(page, () => refused('account_exists'))
    page.open()

    await claim(page)

    await expectOnlyInvalid(null, page.copy.errors.account_exists)
    expect(screen.getByRole('button', { name: page.copy.submit })).toBeEnabled()
  })

  it.each(['invitation_expired', 'invitation_invalid'] as const)(
    'takes the form away once the link is refused as %s, with the focus on why and a way on (#980)',
    async (code) => {
      serveClaim(page, () => refused(code))
      page.open()

      await claim(page)

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(page.copy.errors[code])
      expect(alert).toHaveFocus()
      expect(screen.getByRole('heading', { level: 1, name: page.copy.deadLinkTitle })).toBeInTheDocument()
      expect(document.querySelector('form')).toBeNull()
      expect(screen.getByRole('link', { name: enAuth.login.howToGetAccount })).toHaveAttribute('href', '/register')
    },
  )

  it('shows no form for a link without its token, and takes no focus (#980)', () => {
    page.open('')

    expect(screen.getByRole('alert')).toHaveTextContent(page.copy.missingToken)
    expect(screen.getByRole('alert')).not.toHaveFocus()
    // Opened again from the email it may work: the title does not call it dead.
    expect(screen.getByRole('heading', { level: 1, name: page.copy.title })).toBeInTheDocument()
    expect(document.querySelector('form')).toBeNull()
  })

  it('puts focus on the title saying it worked, with the sign-in link next', async () => {
    serveClaim(page, () => HttpResponse.json({ status: 'activated', email: 'ada@example.com' }))
    page.open()

    await claim(page)

    const success = await screen.findByRole('heading', { level: 1, name: page.copy.successTitle })
    expect(screen.getByText(page.copy.success)).toBeInTheDocument()
    await waitFor(() => expect(success).toHaveFocus())
    expect(screen.queryByLabelText(page.passwordLabel)).toBeNull()
    await userEvent.setup().tab()
    expect(screen.getByRole('link', { name: page.copy.signIn })).toHaveFocus()
  })
})

describe('the account activation, its date of birth', () => {
  it('reads its hint, and is the field a refused date is tied to', async () => {
    serveClaim(PAGES[0], () => refused('date_of_birth_invalid'))
    PAGES[0].open()
    const dateOfBirth = screen.getByLabelText(enAdmin.activation.dateOfBirth)
    expect(dateOfBirth).toHaveAccessibleDescription(enAdmin.activation.dateOfBirthHint)

    await claim(PAGES[0])

    await expectOnlyInvalid(enAdmin.activation.dateOfBirth, enAdmin.activation.errors.date_of_birth_invalid)
    expect(dateOfBirth).toHaveAccessibleDescription(
      `${enAdmin.activation.errors.date_of_birth_invalid} ${enAdmin.activation.dateOfBirthHint}`,
    )
  })
})

describe('the teacher activation, its longer password', () => {
  it('refuses 11 characters with a sentence that says 12 (#980)', async () => {
    PAGES[1].open()

    await claim(PAGES[1], { password: 'ValidPass1!' })

    await expectOnlyInvalid(PAGES[1].passwordLabel, '12 characters')
    expect(screen.queryByText(/8 characters/)).toBeNull()
  })
})

describe('the teacher activation, signed in already', () => {
  it('keeps both ways on when the finish is refused: the account may be the wrong one', async () => {
    mswServer.use(
      http.post('https://api.test/teacher-applications/activation/consume', () => refused('invitation_invalid')),
    )
    useAuthStore.setState({
      user: { id: 't-1', name: 'Ada', email: 'ada@example.com', role: 'teacher' } as CurrentUser,
      accessToken: 'token',
      isAuthenticated: true,
    })
    PAGES[1].open()

    await userEvent.setup().click(screen.getByRole('button', { name: enAuth.activate.finish }))

    expect(await screen.findByRole('alert')).toHaveTextContent(enAuth.activate.errors.invitation_invalid)
    expect(screen.getByRole('button', { name: enAuth.activate.finish })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Ada/ })).toBeEnabled()
  })

  it('puts focus on the title saying it worked once the finish step goes through', async () => {
    mswServer.use(
      http.post('https://api.test/teacher-applications/activation/consume', () =>
        HttpResponse.json({ status: 'activated', email: 'ada@example.com' }),
      ),
    )
    useAuthStore.setState({
      user: { id: 't-1', name: 'Ada', email: 'ada@example.com', role: 'teacher' } as CurrentUser,
      accessToken: 'token',
      isAuthenticated: true,
    })
    PAGES[1].open()

    await userEvent.setup().click(screen.getByRole('button', { name: enAuth.activate.finish }))

    const success = await screen.findByRole('heading', { level: 1, name: enAuth.activate.successTitle })
    await waitFor(() => expect(success).toHaveFocus())
  })
})

describe('the teacher activation, sent to sign in first', () => {
  /** The "sign in to finish" link the page shows once the claim says to resume. */
  async function resumeLink(token: string) {
    serveClaim(PAGES[1], () => refused('activation_resume_required'))
    PAGES[1].open(token)
    await claim(PAGES[1])
    return (await screen.findByRole('link', { name: enAuth.activate.resumeSignIn })).getAttribute('href') ?? ''
  }

  /** The token the activation page reads after the sign-in has followed that link. */
  function tokenAfterSignIn(href: string) {
    const login = new URL(href, window.location.origin)
    expect(login.pathname).toBe('/login')
    const landing = getPostLoginPath({ role: 'teacher' }, { search: login.search })
    const page = new URL(landing, window.location.origin)
    expect(page.pathname).toBe('/teacher-activate')
    expect(page.hash).toBe('')
    return page.searchParams.get('token')
  }

  it.each([
    ['a # and an &', 'inv#tok&role=admin'],
    ['every character a query treats as its own', 'a#b&c=d?e/f%25g+h i'],
  ])('keeps a token with %s whole', async (_, token) => {
    expect(tokenAfterSignIn(await resumeLink(token))).toBe(token)
  })

  it('leaves the link for a token of URL-safe characters as it was', async () => {
    const href = await resumeLink(TOKEN)

    expect(href).toBe(`/login?next=${encodeURIComponent(`/teacher-activate?token=${TOKEN}`)}`)
    expect(tokenAfterSignIn(href)).toBe(TOKEN)
  })
})
