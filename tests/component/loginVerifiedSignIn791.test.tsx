/**
 * Verifying the email on the sign-in form leads back to signing in (#791).
 *
 * A sign-in refused with `email_verification_required` shows the
 * verification panel inside the form. Once the code is confirmed, the panel's
 * "Sign in" was a link to /login -- the page it is already on -- so it did
 * nothing, and the panel stayed over the form. It now clears the refusal and
 * hands the form back, with the email and password still in it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LoginForm } from '@/components/auth/LoginForm'
import i18n from '@/i18n'
import enAuth from '@/i18n/locales/en/auth.json'
import { mswServer } from '../mswServer'

const logins: unknown[] = []

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'bypass' }))
afterAll(() => mswServer.close())
beforeEach(async () => {
  await i18n.changeLanguage('en')
  sessionStorage.clear()
  logins.length = 0
  mswServer.use(
    http.post('https://api.test/auth/login', async ({ request }) => {
      logins.push(await request.json())
      return HttpResponse.json(
        { detail: { code: 'email_verification_required', message: 'Verify your email.' } },
        { status: 403 },
      )
    }),
    http.post('https://api.test/auth/email-verification/confirm', () => HttpResponse.json({ status: 'confirmed' })),
  )
})
afterEach(() => mswServer.resetHandlers())

function renderForm() {
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginForm initialEmail="reader@test.stoaedu.ch" />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

describe('signing in after verifying the email on the sign-in form', () => {
  it('goes back to the form, with the password kept and focused', async () => {
    renderForm()
    const password = screen.getByLabelText(enAuth.register.password)
    fireEvent.change(password, { target: { value: 'right-password-1' } })
    fireEvent.submit(password.closest('form')!)

    fireEvent.change(await screen.findByLabelText(enAuth.verification.codeLabel), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: enAuth.verification.confirmCta }))
    await screen.findByRole('heading', { name: enAuth.verification.confirmedTitle })

    // The panel's own "Sign in", beside the form's submit button of that name.
    fireEvent.click(screen.getByText(enAuth.verification.signInCta, { selector: 'a, button[type="button"]' }))

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: enAuth.verification.confirmedTitle })).not.toBeInTheDocument(),
    )
    expect(screen.getAllByRole('button', { name: enAuth.verification.signInCta })).toHaveLength(1)
    expect(password).toHaveValue('right-password-1')
    expect(password).toHaveFocus()
    expect(screen.queryByRole('link', { name: enAuth.verification.signInCta })).not.toBeInTheDocument()
  })
})
