/**
 * The bell's panel (#273, items 3 and 4).
 *
 * 3. Over a sky page the panel opens inside `<header data-surface="sky">`.
 *    Card 136 makes it a dark flat card there: brand-tokens.css points its
 *    light names at sky values, and check:contrast rates them as the theme
 *    "panel". The test below keeps the text readable on that card, so the old
 *    white-on-white title cannot come back.
 * 4. Escape or a click outside used to drop focus to <body>, and the panel had
 *    no role, no label and no aria-controls pointing at it.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotificationCenter } from '@/components/notifications/NotificationCenter'
import { type CurrentUser, useAuthStore } from '@/store/authStore'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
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

function renderBell() {
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <header data-surface="sky">
          <NotificationCenter onSky />
        </header>
        <p>outside</p>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return screen.getByRole('button', { name: /notifications\.openLabel/ })
}

describe('the bell panel (#273 item 4)', () => {
  it('is a labelled dialog the bell points at', async () => {
    const bell = renderBell()
    expect(bell).not.toHaveAttribute('aria-controls')
    await userEvent.click(bell)
    const panel = screen.getByRole('dialog', { name: 'notifications.title' })
    expect(bell).toHaveAttribute('aria-expanded', 'true')
    expect(bell).toHaveAttribute('aria-controls', panel.id)
    expect(panel).toHaveAttribute('data-notification-panel')
  })

  it('over the sky sets its own ink and the hard offset shadow (card 136)', async () => {
    await userEvent.click(renderBell())
    const panel = screen.getByRole('dialog', { name: 'notifications.title' })
    // Not the bar's inherited sky text colour, which left the title white on white.
    expect(panel.className).toContain('text-ink')
    expect(panel.className).toContain('shadow-[var(--shadow-hard)]')
    expect(panel.className).not.toContain('--platform-shadow-soft')
  })

  it('gives focus back to the bell on Escape', async () => {
    const bell = renderBell()
    await userEvent.click(bell)
    await userEvent.tab()
    expect(bell).not.toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bell).toHaveFocus()
  })

  it('keeps Escape to itself: the page behind does not act on the same key', async () => {
    const page = vi.fn((event: KeyboardEvent) => event.defaultPrevented)
    document.addEventListener('keydown', page)
    await userEvent.click(renderBell())
    await userEvent.keyboard('{Escape}')
    document.removeEventListener('keydown', page)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(page).toHaveReturnedWith(true)
  })

  it('gives focus back to the bell on a click outside that lands nowhere focusable', async () => {
    const bell = renderBell()
    await userEvent.click(bell)
    await userEvent.click(screen.getByText('outside'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(bell).toHaveFocus())
  })
})

describe('the panel on a sky page (#273 item 3)', () => {
  const css = readFileSync(path.resolve(__dirname, '../../src/styles/brand-tokens.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )
  function block(selector: string) {
    const start = css.indexOf(`${selector} {`)
    expect(start, selector).toBeGreaterThanOrEqual(0)
    const body = css.slice(start, css.indexOf('}', start))
    return {
      body,
      tokens: Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])),
    }
  }

  // Card 136: the panel is a dark flat card on the sky, and so is the account
  // menu, which is portalled out of the bar and carries the sky scope itself.
  const SELECTOR = '[data-surface="sky"] [data-notification-panel],\n[data-surface="sky"][data-sky-menu]'

  function resolve(name: string, ...scopes: Record<string, string>[]): string {
    const value = scopes.map((scope) => scope[name]).find(Boolean)
    expect(value, name).toBeDefined()
    const ref = value!.match(/^var\((--[\w-]+)\)$/)
    return ref ? resolve(ref[1], ...scopes) : value!
  }
  // A hex colour or an rgba() laid over `under`, as 0-255 channels.
  function rgb(colour: string, under?: number[]): number[] {
    const hex = colour.match(/^#([0-9a-f]{6})$/i)
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16))
    const [r, g, b, a = 1] = colour.match(/[\d.]+/g)!.map(Number)
    const base = under ?? [0, 0, 0]
    return [r, g, b].map((c, i) => c * a + base[i] * (1 - a))
  }
  function luminance(channels: number[]) {
    const [r, g, b] = channels.map((value) => {
      const c = value / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (fg: string, bg: string) => {
    const under = rgb(bg)
    const [hi, lo] = [luminance(rgb(fg, under)), luminance(under)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }

  it('is a dark card whose text reads on it, never the white card with white text', () => {
    const root = block(':root').tokens
    const sky = block('[data-surface="sky"]').tokens
    const panel = block(SELECTOR)
    expect(panel.body).not.toMatch(/color-scheme:\s*light/)
    const scopes = [panel.tokens, sky, root]
    const surface = resolve('--surface', ...scopes)
    expect(surface).toBe(sky['--sky-card'])
    expect(luminance(rgb(surface))).toBeLessThan(0.05)
    for (const ink of ['--ink', '--secondary', '--red'])
      expect(contrast(resolve(ink, ...scopes), surface), ink).toBeGreaterThanOrEqual(4.5)
    expect(contrast(resolve('--on-accent', ...scopes), resolve('--accent', ...scopes)), 'New badge').toBeGreaterThanOrEqual(4.5)
    expect(resolve('--shadow-float', ...scopes)).toBe(sky['--shadow-hard'])
  })

})
