/**
 * The Help page's small faults (#791): an email link that opened an empty tab,
 * four chips that looked like filters but did nothing, and a two-column grid
 * holding one card.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SupportPage } from '@/pages/support/SupportPage'
import { type CurrentUser, useAuthStore } from '@/store/authStore'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { returnObjects?: boolean }) => (options?.returnObjects ? [] : key),
    i18n: { resolvedLanguage: 'en', language: 'en', changeLanguage: vi.fn() },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}))
vi.mock('@/hooks/notifications/useNotificationsQuery', () => ({
  useNotificationsQuery: () => ({ data: { items: [] }, isLoading: false, isError: false }),
  useUnreadNotificationCountQuery: () => ({ data: 0 }),
  useMarkNotificationReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveNotificationMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled', isLive: false }),
}))

afterEach(() => useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false }))

function renderSupport(signedIn: boolean) {
  useAuthStore.setState(
    signedIn
      ? {
        user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'parent' } as CurrentUser,
        accessToken: 'token',
        isAuthenticated: true,
      }
      : { user: null, accessToken: null, isAuthenticated: false },
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/support']}>
        <SupportPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe.each([true, false])('Help (signed in: %s)', (signedIn) => {
  it('opens the email in the mail app, not in a new empty tab', () => {
    renderSupport(signedIn)
    const mail = Array.from(document.querySelectorAll('a[href^="mailto:"]'))

    expect(mail.length).toBeGreaterThan(0)
    for (const link of mail) expect(link).not.toHaveAttribute('target')
  })

  it('lists what it covers as plain text, not as chips that look pressable', () => {
    renderSupport(signedIn)
    const topics = document.querySelector('[data-support-topics]')!

    expect(topics.tagName).toBe('UL')
    expect(Array.from(topics.querySelectorAll('li'), (item) => item.textContent?.replace('·', ''))).toEqual([
      'support:tags.faq',
      'support:tags.problems',
      'support:tags.teacherHelp',
      'support:tags.contact',
    ])
    expect(topics.querySelector('.rounded-md, button')).toBeNull()
  })

  // The page spaces its blocks with space-y-6, a margin below each: a margin
  // reset on the list took that away and the line touched the first card.
  it('keeps the page’s gap under the topics line', () => {
    renderSupport(signedIn)
    const topics = document.querySelector('[data-support-topics]')!
    expect(topics.className).not.toMatch(/(^|\s)(m|my|mb)-0(\s|$)/)
  })

  it('draws the one contact card without an empty column beside it', () => {
    renderSupport(signedIn)
    const card = screen.getByText('support:contact').closest('section')!

    expect(card.className).not.toMatch(/grid-cols/)
  })
})
