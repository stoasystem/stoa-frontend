/**
 * #985: what the router shows while a page's code is on the wire.
 *
 * Before the application draws, index.html shows a placeholder on the night
 * sky. The sign-in page is drawn on that sky too, so while its code loads the
 * wait is on the sky as well: a light skeleton between them flashed dark,
 * light, dark. Every other page waits on the light skeleton as before.
 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { RouteFallback } from '@/app/router/RouteFallback'
import '@/i18n'
import { useAuthStore } from '@/store/authStore'

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RouteFallback />
    </MemoryRouter>,
  )
}

afterEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})

describe('the wait for a page', () => {
  it('is on the sky at the sign-in page', () => {
    at('/login')
    const wait = screen.getByRole('status', { name: 'Loading page' })
    expect(wait.closest('[data-surface="sky"]')).not.toBeNull()
    expect(document.querySelector('[data-page-skeleton]')).toBeNull()
  })

  it('is on the sky at / for a visitor with no session, who is shown the sign-in page there', () => {
    at('/')
    expect(screen.getByRole('status', { name: 'Loading page' }).closest('[data-surface="sky"]')).not.toBeNull()
  })

  it('is the light skeleton at / for a tab with a session, and on every other page', () => {
    useAuthStore.setState({ accessToken: 'token' })
    const home = at('/')
    expect(document.querySelector('[data-page-skeleton]')).not.toBeNull()
    expect(document.querySelector('[data-surface="sky"]')).toBeNull()
    home.unmount()

    useAuthStore.setState({ accessToken: null })
    for (const path of ['/register', '/teacher', '/parent']) {
      const page = at(path)
      expect(document.querySelector('[data-page-skeleton]'), path).not.toBeNull()
      expect(document.querySelector('[data-surface="sky"]'), path).toBeNull()
      page.unmount()
    }
  })
})
