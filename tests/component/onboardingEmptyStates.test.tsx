/**
 * Empty states that guide without a tour: the album with nothing collected
 * shows the one constellation to go for and takes the student there; the
 * search, open and empty, offers a constellation and a star of the subject as
 * examples; and the help star's dialog can bring the one-time tips back.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConstellationSearch } from '@/features/starmap/components/ConstellationSearch'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { regionsOf } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import { ONCE_HINTS, markShown, onceKey, resetTips, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { useContextTip } from '@/features/starmap/onboarding/ContextTips'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import { clusterPath } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import { MeAlbumPage } from '@/pages/me/MeAlbumPage'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { lightFirst, sky137, unitsOf } from '../fakes/constellationSky137'
import { fakeClock, recordingRenderer, skyMap } from './starmapHarness'

vi.mock('@/layouts/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => children }))

const album = en.emptyStates.album

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function openAlbum(map: StarMap) {
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  const source: StarMapSource = { read: () => map, demo: false, status: 'success' }
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <StarMapSourceContext.Provider value={source}>
          <MemoryRouter initialEntries={['/me/album']}>
            <Routes>
              <Route path="/me/album" element={<MeAlbumPage />} />
              <Route path="/map/*" element={<Where />} />
            </Routes>
          </MemoryRouter>
        </StarMapSourceContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('the album with nothing collected yet', () => {
  it('shows the constellation closest to collected; a tie goes by learning order, not by share', async () => {
    // Quantities 1 of 3 (2 to go, 33 %) comes before Triangles 3 of 5 (2 to go, 60 %).
    // Linear equations 1 of 6 is further off.
    openAlbum(sky137({ ...lightFirst('math-triangles-proof', 3), ...lightFirst('math-quantities', 1), ...lightFirst('math-linear-equations', 1) }))
    const section = document.querySelector('[data-album-empty]')!
    expect(section.getAttribute('data-album-empty')).toBe('closest')
    expect(within(section as HTMLElement).getByRole('heading', { name: album.closest }).className).toBe('sr-only')
    const card = section.querySelector('[data-album-first]') as HTMLElement
    expect(card.getAttribute('data-album-first')).toBe('math-quantities')
    expect(card).toHaveTextContent('2 stars to go')
    // The "almost collected" row it replaces is gone: the empty state is the one guide.
    expect(screen.queryByRole('heading', { name: en.collection137.nearly })).toBeNull()

    await userEvent.setup().click(card)
    const next = unitsOf('math-quantities')[1]
    expect(screen.getByTestId('where')).toHaveTextContent(clusterPath('math', 'math-quantities', next))
  })

  it('says one star or several, in each language', async () => {
    openAlbum(sky137(lightFirst('math-quantities', 2)))
    expect(document.querySelector('[data-album-first]')).toHaveTextContent('1 star to go')
    expect(document.querySelector('[data-album-first]')).not.toHaveTextContent('stars to go')
    await act(() => i18n.changeLanguage('de'))
    expect(document.querySelector('[data-album-first]')).toHaveTextContent('Noch 1 Stern')
    expect(de.emptyStates.album.toGo_other).toBe('Noch {{count}} Sterne')
    const toGo = (lang: string, count: number) => i18n.getFixedT(lang, 'starmap')('emptyStates.album.toGo', { count })
    expect([toGo('fr', 1), toGo('fr', 3), toGo('fr', 1000000)]).toEqual(['Encore 1 étoile', 'Encore 3 étoiles', 'Encore 1000000 étoiles'])
    expect([toGo('it', 1), toGo('it', 3)]).toEqual(['Ancora 1 stella', 'Ancora 3 stelle'])
    expect([toGo('en', 1), toGo('en', 3)]).toEqual(['1 star to go', '3 stars to go'])
  })

  it('with nothing started at all, points at the recommended start and its star', async () => {
    const star = unitsOf('math-linear-equations')[0]
    openAlbum(sky137({ [star]: { recommendation: { source: 'system', reason: 'start' } } }))
    const section = document.querySelector('[data-album-empty]')!
    expect(section.getAttribute('data-album-empty')).toBe('start')
    expect(within(section as HTMLElement).getByRole('heading', { name: album.start })).toBeInTheDocument()
    const card = section.querySelector('[data-album-first]') as HTMLElement
    expect(card.getAttribute('data-album-first')).toBe('math-linear-equations')
    expect(card).toHaveTextContent(`Start with Star ${star}`)
    expect(card).toHaveTextContent(`${unitsOf('math-linear-equations').length} stars to go`)
    await userEvent.setup().click(card)
    expect(screen.getByTestId('where')).toHaveTextContent(clusterPath('math', 'math-linear-equations', star))
  })

  it('once one constellation is collected, the album keeps its usual "almost collected" row', () => {
    openAlbum(sky137({ ...lightFirst('math-counting-to-1000', unitsOf('math-counting-to-1000').length), ...lightFirst('math-fractions-decimals', 2) }))
    expect(document.querySelector('[data-album-empty]')).toBeNull()
    expect(screen.getByRole('heading', { name: en.collection137.nearly })).toBeInTheDocument()
  })
})

describe('the search, open and empty', () => {
  const mathMap = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })

  it('offers a constellation and a star of the subject, and a tap searches for it', () => {
    const map = mathMap()
    const onJump = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <ConstellationSearch map={map} subjectId="math" wide onJump={onJump} />
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: en.search138.open }))
    })
    const examples = document.querySelector('[data-starmap-search-examples]') as HTMLElement
    expect(examples).toHaveTextContent(en.emptyStates.search.examples)
    const buttons = within(examples).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('data-search-example'))).toEqual(['region', 'unit'])
    const mathRegions = regionsOf('math').map((r) => r.regionId)
    const regionId = buttons[0].getAttribute('data-search-id')!
    expect(mathRegions).toContain(regionId)
    // The planet's own drawing before its name, a star before a star's (#871).
    expect(buttons[0].querySelector(`[data-region-planet="${regionId}"]`)).not.toBeNull()
    expect(buttons[0].querySelector('.lucide')).toBeNull()
    expect(buttons[1].querySelector('.lucide-star')).not.toBeNull()
    expect(buttons[1].querySelector('[data-region-planet]')).toBeNull()
    const star = map.stars.find((s) => s.unitId === buttons[1].getAttribute('data-search-id'))!
    expect(star).toBeTruthy()
    expect(buttons[1]).toHaveAccessibleName(`Search for ${star.name}`)

    fireEvent.click(buttons[1])
    const input = screen.getByRole('combobox')
    expect(input).toHaveValue(star.name)
    expect(input).toHaveFocus()
    expect(document.querySelector('[data-starmap-search-examples]')).toBeNull()
    expect(screen.getAllByRole('option').some((o) => o.getAttribute('data-search-id') === star.unitId)).toBe(true)

    // Emptied again, the examples come back.
    fireEvent.change(input, { target: { value: '' } })
    expect(document.querySelector('[data-starmap-search-examples]')).not.toBeNull()
  })
})

describe('"Show the tips again"', () => {
  it('clears exactly this account’s one-time tips', () => {
    expect(ONCE_HINTS).toEqual(expect.arrayContaining(['prerequisitesTip', 'reviewTip', 'chapterIntro', 'galaxyReveal', 'galaxyBrighter']))
    // The old cluster and zoom hints are gone (cleanup card): nothing of theirs is reset any more.
    expect((ONCE_HINTS as string[]).filter((hint) => /cluster|zoom/i.test(hint))).toEqual([])
    for (const hint of ONCE_HINTS) {
      markShown(hint, 'u-1')
      markShown(hint, 'u-2')
    }
    const kept = { 'stoa.starmap.languageFirst.u-1': '1', 'stoa.aboutYou.u-1': 'later', 'stoa.reviewReminder.u-1': '2026-12-11' }
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value)

    resetTips('u-1')
    for (const hint of ONCE_HINTS) {
      expect(shownBefore(hint, 'u-1'), hint).toBe(false)
      expect(localStorage.getItem(onceKey(hint, 'u-1'))).toBeNull()
      expect(shownBefore(hint, 'u-2'), hint).toBe(true)
    }
    for (const [key, value] of Object.entries(kept)) expect(localStorage.getItem(key)).toBe(value)
  })

  it('brings a tip on screen back without a reload', () => {
    markShown('prerequisitesTip', 'u-1')
    const { result } = renderHook(() => useContextTip('prerequisitesTip', 'u-1'))
    expect(result.current.pending).toBe(false)
    act(() => resetTips('u-2'))
    expect(result.current.pending).toBe(false)
    act(() => resetTips('u-1'))
    expect(result.current.pending).toBe(true)
  })

  it('is a quiet button in the help star’s dialog that resets and closes it', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800, toJSON: () => ({}),
    } as DOMRect)
    const clock = fakeClock()
    const onReplayTips = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky" className="flex">
            <StarMapView map={skyMap(10)} target={{ layer: 'map' }} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} onReplayTips={onReplayTips} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => clock.advance(20))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: en.help.open }))
    const dialog = screen.getByRole('dialog', { name: en.help.open })
    await user.click(within(dialog).getByRole('button', { name: en.emptyStates.help.replay }))
    expect(onReplayTips).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
