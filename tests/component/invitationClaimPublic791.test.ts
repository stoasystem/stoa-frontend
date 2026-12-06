/**
 * An invitation link is claimed as the link's, never as a session (#791).
 *
 * `POST /auth/invitations/claim` is a public route in the backend's route
 * inventory: the invitation token is the credential. The tab the link opens in may hold an older session -- one
 * that expired, or one another tab has since signed out of or replaced. That
 * session must neither go out with the claim nor be ended by it: before #791
 * the claim carried the stale token, and a tab whose sign-in had been replaced
 * elsewhere was sent to /login instead of claiming.
 *
 * This goes through the real `httpClient`, so what is asserted is what leaves
 * the browser.
 */
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { signInTab } from '@/lib/tabAccount'
import { claimInvitation } from '@/services/admin/accountsApi'
import { currentSessionToken, useAuthStore } from '@/store/authStore'
import { mswServer } from '../mswServer'

const API = 'https://api.test'

let carried: Record<string, string | null>
const refreshes = vi.fn()
const assign = vi.fn()

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  carried = {}
  const note = (request: Request) => {
    carried[new URL(request.url).pathname] = request.headers.get('authorization')
  }
  mswServer.use(
    http.post(`${API}/auth/refresh`, () => {
      refreshes()
      return HttpResponse.json({ detail: 'no' }, { status: 401 })
    }),
    http.post(`${API}/auth/invitations/claim`, ({ request }) => {
      note(request)
      return HttpResponse.json({ status: 'claimed', userId: 'u-new', role: 'student', accountNumber: 'S-1' })
    }),
  )
  vi.stubGlobal('location', { ...window.location, pathname: '/activate', assign })
})
afterEach(() => {
  mswServer.resetHandlers()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.clear()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
  refreshes.mockClear()
  assign.mockClear()
})
afterAll(() => mswServer.close())

describe('claiming an invitation in a tab that still holds an old session', () => {
  it('sends no token with the claim and does not go to sign-in', async () => {
    signInTab('stale-access', 'stale-refresh', { id: 'p-1', email: 'pia@example.com', role: 'parent' })

    await claimInvitation({ token: 'invite-1', password: 'a-long-password-1' })

    expect(carried).toEqual({ '/auth/invitations/claim': null })
    expect(assign).not.toHaveBeenCalled()
    expect(refreshes).not.toHaveBeenCalled()
  })

  it('claims even when the browser has since signed this tab’s account out elsewhere', async () => {
    signInTab('stale-access', 'stale-refresh', { id: 'p-1', email: 'pia@example.com', role: 'parent' })
    // Another tab signed out: the browser's sign-in is gone, this tab's copy is stale.
    localStorage.clear()

    await claimInvitation({ token: 'invite-1', password: 'a-long-password-1' })

    expect(carried).toEqual({ '/auth/invitations/claim': null })
    expect(assign).not.toHaveBeenCalledWith('/login')
  })

  it('neither renews nor ends a session over a 401 there', async () => {
    signInTab('stale-access', 'stale-refresh', { id: 'p-1', email: 'pia@example.com', role: 'parent' })
    mswServer.use(
      http.post(`${API}/auth/invitations/claim`, () =>
        HttpResponse.json({ detail: { code: 'invitation_invalid', message: 'no' } }, { status: 401 }),
      ),
    )

    const error = await claimInvitation({ token: 'invite-1', password: 'a-long-password-1' }).catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 401, code: 'invitation_invalid' })
    expect(refreshes).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
    expect(currentSessionToken()).toBe('stale-access')
  })
})
