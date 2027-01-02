/**
 * #985: what the router shows while a page's code is on the wire.
 *
 * Before the application draws, index.html shows a placeholder on the night
 * sky. A page drawn on that sky waits on the sky too, so nobody sees a light
 * skeleton between two dark screens. Which pages those are, the route says
 * (`sky` in routeManifest.ts): the sign-in, registration and activation pages,
 * the sign-in-required page, and for students the student's pages, the home,
 * the forbidden page and the 404. Pages of teachers, parents and
 * administrators wait on the light skeleton, as before.
 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { RouteFallback } from '@/app/router/RouteFallback'
import '@/i18n'
import { rememberTabAccount } from '@/lib/tabAccount'
import { useAuthStore, type CurrentUser } from '@/store/authStore'

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RouteFallback />
    </MemoryRouter>,
  )
}

function waitsOnSky(path: string): boolean {
  const view = at(path)
  const wait = screen.getByRole('status', { name: 'Loading page' })
  const sky = wait.closest('[data-surface="sky"]') !== null
  const skeleton = document.querySelector('[data-page-skeleton]') !== null
  view.unmount()
  expect(sky, `${path}: on the sky or the light skeleton, never both`).toBe(!skeleton)
  return sky
}

function signIn(role: string) {
  useAuthStore.setState({ user: { id: 'u-1', email: 'a@example.test', role } as CurrentUser, accessToken: 'token', isAuthenticated: true })
}

afterEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
  sessionStorage.clear()
})

const ALWAYS_SKY = ['/login', '/register', '/activate', '/teacher-activate', '/unauthorized']
const SKY_FOR_STUDENTS = ['/', '/forbidden', '/no-such-page']

describe('the wait for a page', () => {
  it('is on the sky for a visitor with no session, on every page they can be shown', () => {
    for (const path of [...ALWAYS_SKY, ...SKY_FOR_STUDENTS]) expect(waitsOnSky(path), path).toBe(true)
  })

  it("is on the sky for a student, on the student's own pages too", () => {
    signIn('student')
    for (const path of [...ALWAYS_SKY, ...SKY_FOR_STUDENTS, '/map/math', '/ask/c-1']) expect(waitsOnSky(path), path).toBe(true)
  })

  it('is the light skeleton for a teacher, parent or administrator, except on the pages that are on the sky for everyone', () => {
    for (const role of ['teacher', 'parent', 'admin']) {
      signIn(role)
      for (const path of ALWAYS_SKY) expect(waitsOnSky(path), `${role} ${path}`).toBe(true)
      for (const path of [...SKY_FOR_STUDENTS, '/teacher', '/parent', '/classroom/c-1']) expect(waitsOnSky(path), `${role} ${path}`).toBe(false)
    }
  })

  it('goes by the role the tab remembers while its account is read, a student when it remembers nobody', () => {
    useAuthStore.setState({ user: null, accessToken: 'token', isAuthenticated: false })
    expect(waitsOnSky('/forbidden')).toBe(true)
    rememberTabAccount({ email: 'p@example.test', role: 'parent' })
    expect(waitsOnSky('/forbidden')).toBe(false)
    expect(waitsOnSky('/register')).toBe(true)
  })
})
