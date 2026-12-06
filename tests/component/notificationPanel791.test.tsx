/**
 * The bell's panel on a phone, and what it says when an action fails (#791).
 *
 * - On a phone the panel was fixed 56 px from the top: under a notch it sat in
 *   the bar, and under a parent's or teacher's second row of tabs it covered
 *   them. It now hangs below the top bar as measured.
 * - A read or an archive the backend refused was dropped without a word.
 * - A read notification with nowhere to go looked pressable and did nothing.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationCenter } from '@/components/notifications/NotificationCenter'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/common.json'
import en from '@/i18n/locales/en/common.json'
import fr from '@/i18n/locales/fr/common.json'
import italian from '@/i18n/locales/it/common.json'
import { ApiError, httpClient } from '@/services/api/httpClient'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { NotificationEvent } from '@/types/notification'

vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled', isLive: false }),
}))

function notice(n: number, status: NotificationEvent['status']): NotificationEvent {
  return {
    eventId: `e-${n}`,
    recipientRole: 'parent',
    eventType: 'system_notice',
    targetType: 'system',
    targetId: `t-${n}`,
    title: `Notice ${n}`,
    summary: `Summary ${n}`,
    status,
    createdAt: new Date(Date.UTC(2026, 9, 1) + n * 60_000).toISOString(),
    metadata: {},
  }
}

let store: NotificationEvent[] = []
let refuse = false

beforeEach(async () => {
  await i18n.changeLanguage('en')
  refuse = false
  vi.spyOn(httpClient, 'get').mockImplementation(async (url: string) => {
    if (url !== '/notifications') throw new Error(`unexpected GET ${url}`)
    return { data: { items: store, count: store.length } }
  })
  vi.spyOn(httpClient, 'post').mockImplementation(async (url: string) => {
    if (refuse) throw new ApiError('Service unavailable', { status: 503 })
    return { data: {} }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})

/** The bell inside a top bar whose bottom edge is `barBottom` px down. */
async function openPanel(events: NotificationEvent[], barBottom = 56) {
  store = events
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Pia', email: 'pia@example.com', role: 'parent' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <MemoryRouter>
        <header data-top-bar>
          <NotificationCenter />
        </header>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const bar = document.querySelector<HTMLElement>('[data-top-bar]')!
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ bottom: barBottom } as DOMRect)
  await userEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
  const panel = screen.getByRole('dialog', { name: 'Notifications' })
  await within(panel).findByText(events[0].title)
  return panel
}

describe('the panel on a phone', () => {
  it('hangs below the whole top bar: safe area, bar and second row of tabs', async () => {
    // 47 safe area + 44 row + 47 tabs: 138 px down.
    const panel = await openPanel([notice(1, 'read')], 138)

    expect(panel.style.getPropertyValue('--notification-panel-top')).toBe('146px')
    expect(panel.className).toContain('top-[var(--notification-panel-top')
    expect(panel.className).not.toMatch(/(^|\s)top-14(\s|$)/)
  })
})

describe('an action the backend refuses', () => {
  it('says the archive failed', async () => {
    const panel = await openPanel([notice(1, 'read')])
    refuse = true

    await userEvent.click(within(panel).getByRole('button', { name: 'Archive “Notice 1”' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(en.notifications.actionFailed)
  })

  it('says marking as read failed, and clears that when the next action goes through', async () => {
    const panel = await openPanel([notice(2, 'created'), notice(1, 'read')])
    refuse = true

    await userEvent.click(within(panel).getByRole('button', { name: /^Notice 2/ }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent(en.notifications.actionFailed)

    refuse = false
    await userEvent.click(within(panel).getByRole('button', { name: 'Archive “Notice 1”' }))
    await waitFor(() => expect(within(panel).queryByRole('alert')).toBeNull())
  })

  it.each([['de', de], ['en', en], ['fr', fr], ['it', italian]] as const)('has its words in %s', (_, copy) => {
    expect(copy.notifications.actionFailed.length).toBeGreaterThan(0)
  })
})

describe('an item that does nothing when chosen', () => {
  it('does not look pressable once read, with nowhere to go', async () => {
    const panel = await openPanel([notice(2, 'created'), notice(1, 'read')])

    const unread = within(panel).getByRole('button', { name: /^Notice 2/ })
    const read = within(panel).getByRole('button', { name: /^Notice 1/ })
    expect(unread).toHaveClass('cursor-pointer')
    expect(read).not.toHaveClass('cursor-pointer')
    expect(read).toHaveClass('cursor-default')
  })
})
