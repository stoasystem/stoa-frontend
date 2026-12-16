/**
 * A form already sending does not send again (#791).
 *
 * The submit buttons are disabled while a request is out, but a form is also
 * submitted by Enter in a field, and the activation forms and the password
 * change did not check that their request was still pending. A second Enter
 * sent the single-use invitation twice (the second refused over the first),
 * or mailed a second password-change code.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import enAdmin from '@/i18n/locales/en/admin.json'
import enAuth from '@/i18n/locales/en/auth.json'
import { ChangePasswordPage } from '@/pages/auth/ChangePasswordPage'
import { ActivateAccountPage } from '@/pages/auth/ActivateAccountPage'
import { TeacherActivatePage } from '@/pages/auth/TeacherActivatePage'
import { type CurrentUser, TOKEN_KEY, useAuthStore } from '@/store/authStore'
import { mswServer } from '../mswServer'

const API = 'https://api.test'
const GOOD = 'ValidPass12!'
let hits: Record<string, number>

function renderAt(path: string, url: string, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={page} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Answers `path` slowly, counting each request. */
function slow(path: string, body: Record<string, unknown>) {
  mswServer.use(
    http.post(`${API}${path}`, async () => {
      hits[path] = (hits[path] ?? 0) + 1
      await delay(100)
      return HttpResponse.json(body)
    }),
  )
}

/** Enter in a field, twice, before the first answer is in. */
function submitTwice(field: HTMLElement) {
  const form = field.closest('form')!
  fireEvent.submit(form)
  fireEvent.submit(form)
}

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }))
beforeEach(async () => {
  hits = {}
  await i18n.changeLanguage('en')
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})
afterEach(() => {
  mswServer.resetHandlers()
  sessionStorage.clear()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})
afterAll(() => mswServer.close())

describe('pressing Enter again while a form is sending', () => {
  it('claims an account invitation once', async () => {
    slow('/auth/invitations/claim', { status: 'claimed', userId: 'u-1', role: 'student', accountNumber: 'S-1' })
    renderAt('/activate', '/activate?token=invitation-token-32-characters-long', <ActivateAccountPage />)
    fireEvent.change(screen.getByLabelText(enAuth.register.password), { target: { value: GOOD } })
    fireEvent.change(screen.getByLabelText(enAdmin.activation.confirmPassword), { target: { value: GOOD } })

    submitTwice(screen.getByLabelText(enAuth.register.password))

    expect(await screen.findByText(enAdmin.activation.success)).toBeInTheDocument()
    expect(hits['/auth/invitations/claim']).toBe(1)
  })

  it('claims a teacher invitation once', async () => {
    slow('/teacher-applications/activation/claim', { status: 'activated', userId: 'u-2', email: 't@example.com' })
    renderAt('/teacher-activate', '/teacher-activate?token=invitation-token-32-characters-long', <TeacherActivatePage />)
    fireEvent.change(screen.getByLabelText(enAuth.register.password), { target: { value: GOOD } })
    fireEvent.change(screen.getByLabelText(enAuth.activate.confirmPassword), { target: { value: GOOD } })

    submitTwice(screen.getByLabelText(enAuth.register.password))

    expect(await screen.findByText(enAuth.activate.success)).toBeInTheDocument()
    expect(hits['/teacher-applications/activation/claim']).toBe(1)
  })

  it('asks for one password-change code, and confirms the change once', async () => {
    sessionStorage.setItem(TOKEN_KEY, 'token')
    useAuthStore.setState({
      user: { id: 'u-3', name: 'Ada', email: 'ada@example.com', role: 'parent' } as CurrentUser,
      accessToken: 'token',
      isAuthenticated: true,
    })
    slow('/auth/password-change/request', { status: 'sent', maskedRecipient: 'a***@example.com', expiresAt: 1_790_000_000 })
    slow('/auth/password-change/confirm', { status: 'changed' })
    renderAt('/settings/password', '/settings/password', <ChangePasswordPage />)

    const current = screen.getByLabelText(enAuth.changePassword.currentPasswordLabel)
    fireEvent.change(current, { target: { value: 'Old!Pass123' } })
    submitTwice(current)

    const code = await screen.findByLabelText(enAuth.changePassword.codeLabel)
    expect(hits['/auth/password-change/request']).toBe(1)
    fireEvent.change(code, { target: { value: '123456' } })
    fireEvent.change(screen.getByLabelText(enAuth.changePassword.newPasswordLabel), { target: { value: 'New!Pass123' } })
    fireEvent.change(screen.getByLabelText(enAuth.changePassword.confirmPasswordLabel), { target: { value: 'New!Pass123' } })
    submitTwice(code)

    await waitFor(() => expect(screen.queryByLabelText(enAuth.changePassword.codeLabel)).not.toBeInTheDocument())
    expect(hits['/auth/password-change/confirm']).toBe(1)
  })
})
