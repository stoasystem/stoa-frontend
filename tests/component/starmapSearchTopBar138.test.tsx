/**
 * Card 138 D follow-up: the star map's search moves up into the app's top bar,
 * left of the bell; the map's own top line keeps the constellation list and
 * the status strip. One search, portalled into the bar's place
 * (`TopBarSlotContext`): "/" still opens it, its panel still opens in the
 * stage, and Escape closes it. Other pages'
 * bars are unchanged: the place is empty and draws no box.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { AppLayout } from '@/layouts/AppLayout'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { fakeClock, recordingRenderer } from './starmapHarness'

vi.mock('@/hooks/notifications/useNotificationsQuery', () => ({
  useNotificationsQuery: () => ({ data: { items: [] }, isLoading: false, isError: false }),
  useUnreadNotificationCountQuery: () => ({ data: 0 }),
  useMarkNotificationReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveNotificationMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled' }),
}))

beforeEach(async () => {
  await i18n.changeLanguage('en')
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
})
afterEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
  vi.restoreAllMocks()
})

function shell(page: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <AppLayout surface="sky" bleed seamlessBar>
            {page}
          </AppLayout>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  )
}

function mapInShell(onJump = vi.fn()) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800, toJSON: () => ({}),
  } as DOMRect)
  const clock = fakeClock()
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const view = shell(<StarMapView map={map} target={{ layer: 'map' }} onNavigate={vi.fn()} onJump={onJump} scheduler={clock} createRendererFor={() => recordingRenderer()} />)
  act(() => {
    for (let i = 0; i < 10; i += 1) clock.advance(50)
  })
  return view
}

describe('the star map search in the top bar (card 138 D follow-up)', () => {
  it('stands in the bar left of the bell, not in the map’s top line; the constellation list stays on the map', () => {
    mapInShell()
    const bar = document.querySelector<HTMLElement>('[data-top-bar]')!
    const buttons = document.querySelectorAll('[data-starmap-search-button]')
    expect(buttons).toHaveLength(1)
    const search = buttons[0] as HTMLElement
    expect(bar.contains(search)).toBe(true)
    expect(search.closest('[data-top-bar-slot]')).not.toBeNull()
    expect(search).toHaveAttribute('data-search-place', 'topBar')
    expect(search).toHaveAttribute('aria-keyshortcuts', '/')
    // The shortcut works but is not drawn on the button: children read a bare "/" as a glitch.
    expect(search.querySelector('kbd')).toBeNull()
    expect(search.textContent).not.toContain('/')
    const stage = document.querySelector<HTMLElement>('[data-starmap-stage]')!
    expect(stage.contains(search)).toBe(false)
    // In the bar's row, before the bell and the avatar.
    const slot = bar.querySelector<HTMLElement>('[data-top-bar-slot]')!
    expect(slot.closest('[data-top-bar-row]')).not.toBeNull()
    expect(slot.nextElementSibling).not.toBeNull()
    // The map's top line: the status strip, no search, and no Constellations button (card 138 follow-up: the ▾ by a constellation's name).
    const tools = stage.querySelector<HTMLElement>('[data-starmap-tools-row]')!
    expect(tools.querySelector('[data-starmap-index-button]')).toBeNull()
    expect(tools.querySelector('[data-starmap-status]')).not.toBeNull()
    expect(tools.querySelector('[data-starmap-search-button]')).toBeNull()
  })

  it('opens with "/" in the stage, under the button in the bar; Escape closes it from the bar too', () => {
    const onJump = vi.fn()
    mapInShell(onJump)
    act(() => {
      fireEvent.keyDown(document.body, { key: '/' })
    })
    const dialog = screen.getByRole('dialog', { name: en.search138.label })
    const stage = document.querySelector<HTMLElement>('[data-starmap-stage]')!
    expect(stage.contains(dialog)).toBe(true)
    // Wide: right under the button in the bar, not centred under the map's top line.
    expect(dialog.className).toContain('right-5')
    expect(dialog.className).toContain('top-3')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'gemini' } })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    // 卡 140 换了星座表：双子座落在哪个区随表走，只要是数学里的一座。
    expect(onJump).toHaveBeenCalledWith({ subjectId: 'math', regionId: expect.stringMatching(/^math-/) })

    const button = document.querySelector<HTMLElement>('[data-top-bar] [data-starmap-search-button]')!
    act(() => {
      // A press focuses the button, as a pointer or the keyboard does in a browser.
      button.focus()
      fireEvent.click(button)
    })
    act(() => {
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    // Focus back on the button in the bar is checked in the browser: inside StarMapView jsdom leaves
    // it on the body, wherever the button stands (the map's own top line as well).
    expect(button).toHaveAttribute('data-state', 'closed')
  })

  it('leaves other pages’ bars as they were: the place is empty and has no box', () => {
    shell(<p>page</p>)
    const slot = document.querySelector<HTMLElement>('[data-top-bar-slot]')!
    expect(slot).not.toBeNull()
    expect(slot.childElementCount).toBe(0)
    expect(slot.className).toBe('contents')
    expect(document.querySelector('[data-starmap-search-button]')).toBeNull()
  })
})
