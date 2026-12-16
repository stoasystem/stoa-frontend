/**
 * The star map's contextual tips (`ContextTips.tsx`): the first time a student
 * reaches a constellation close up, opens a star with stars under "Best learned
 * first", or has something due for review, Murmi says how to read it -- once
 * per account, gone for good on "Got it", and never while another Murmi bubble
 * or first-run screen is up.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { BUBBLE_EXIT_MS } from '@/features/starmap/components/MurmiBubble'
import { starRelations } from '@/features/starmap/components/StarCard'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { placeTip, useContextTip } from '@/features/starmap/onboarding/ContextTips'
import { onceKey } from '@/features/starmap/onboarding/shownOnce'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import { readDemoStarMap } from '@/dev/demo/sky/source'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { updateLocalePreference } from '@/services/auth/authApi'
import { createFakeAskServer } from '../fakes/askServer'
import i18n from '@/i18n'
import { getReviewSummary } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { ReviewSummary } from '@/types/practice'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
}))

vi.mock('@/services/auth/authApi', async (original) => ({
  ...(await original<typeof import('@/services/auth/authApi')>()),
  updateLocalePreference: vi.fn(),
}))

const summaryFn = vi.mocked(getReviewSummary)
const OWNER = 'student-tips'
const sky = () => readDemoStarMap({ subjectId: 'math', size: 1000, t: i18n.getFixedT('en', 'starmap'), language: 'en', relations: false, longNames: false }) as StarMap

const due = (dueCount: number): ReviewSummary => ({ dueCount, scheduledCount: dueCount + 4, nextDueAt: new Date().toISOString() })
const nothing: ReviewSummary = { dueCount: 0, scheduledCount: 0, nextDueAt: '' }

beforeAll(async () => {
  await import('@/dev/demo/sky/source')
}, 30_000)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  useAuthStore.setState({ user: { id: OWNER, role: 'student' } as never })
  summaryFn.mockReset()
  summaryFn.mockResolvedValue(nothing)
})

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  useAuthStore.setState({ user: null })
})

const source: StarMapSource = { read: readDemoStarMap, demo: false }

/**
 * `languageFirst`: the account's profile is read. `null`: it never stored a
 * language, so a first-run card still asks and the map sends the student to
 * the home for it (#812); `'en'`: answered.
 */
function mountRoute(entry: string | { pathname: string; state?: unknown }, { languageFirst }: { languageFirst?: 'en' | null } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const server = createFakeAskServer()
  server.profile = { ...server.profile, preferredAnswerLanguage: languageFirst ?? null }
  const routes = (
    <StarMapSourceContext.Provider value={source}>
          <MemoryRouter initialEntries={[entry]}>
            <Routes>
              <Route path="/map/:subjectId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId/:unitId" element={<StarMapRoute />} />
              <Route path="/review/:unitId" element={<p>review</p>} />
              <Route path="/" element={<p data-home>home</p>} />
            </Routes>
          </MemoryRouter>
    </StarMapSourceContext.Provider>
  )
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>{languageFirst !== undefined ? <AskServerProvider value={server}>{routes}</AskServerProvider> : routes}</QueryClientProvider>
    </I18nextProvider>,
  )
}

/** A first-run card still to answer: the map sends the student home for it, and no tip shows on the way (#812). */
async function sentHomeFirst() {
  await waitFor(() => expect(document.querySelector('[data-home]')).not.toBeNull(), { timeout: 10_000 })
  await act(async () => {})
  expect(anyTip()).toBeNull()
}

const tip = (name: string) => document.querySelector<HTMLElement>(`[data-tip="${name}"]`)
const anyTip = () => document.querySelector('[data-context-tip]')
const shown = (name: string) => tip(name)?.querySelector('[data-shown]') ?? null
const gotIt = (name: string) => tip(name)!.querySelector<HTMLButtonElement>('[data-context-tip-got-it]')!

/** A nebula of mathematics and, in it, a star with stars under "Best learned first" and one without. */
function places() {
  const map = sky()
  const nebula = map.nebulae.find((candidate) => subjectOfNebula(map, candidate.topicId) === 'math' && map.stars.some((star) => star.nebulaId === candidate.topicId))!
  const withFirst = map.stars.find((star) => subjectOfNebula(map, star.nebulaId) === 'math' && starRelations(map, star).before.length > 0)!
  const without = map.stars.find((star) => subjectOfNebula(map, star.nebulaId) === 'math' && starRelations(map, star).before.length === 0)!
  const at = (star: typeof withFirst) => `/map/math/${star.nebulaId}/${star.unitId}`
  return { map, nebula, withFirst, without, at }
}

/** The star's sheet pulled up (a phone: jsdom's stage has no width), where its columns are. */
async function openSheet() {
  const name = await waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('[data-star-sheet] h1 button')
    expect(button).not.toBeNull()
    return button!
  })
  fireEvent.click(name)
  await waitFor(() => expect(document.querySelector('[data-star-sheet="expanded"]')).not.toBeNull())
}

describe('their words, in four languages', () => {
  it.each([
    ['de', de],
    ['en', en],
    ['fr', fr],
    ['it', it_],
  ] as const)('%s has every line, the card’s column names filled in', (_, locale) => {
    const words = locale.contextTips
    for (const key of ['order', 'prerequisites', 'prerequisitesNext', 'review', 'gotIt'] as const) expect(words[key]).toBeTruthy()
    // 卡 140：星座页两侧栏已删，提示只剩一种说法。
    expect(words).not.toHaveProperty('orderSides')
    expect(words.prerequisites).toContain('{{first}}')
    expect(words.prerequisitesNext).toContain('{{first}}')
    expect(words.prerequisitesNext).toContain('{{next}}')
    // Vocabulary: the map is planets, constellations and stars.
    for (const line of Object.values(words)) expect(line).not.toMatch(/cluster|Sternhaufen|amas|ammasso|route/i)
  })
})

describe('where a tip stands', () => {
  const layer = { width: 1280, height: 800 }
  const size = { width: 320, height: 120 }
  const bar = { x0: 240, y0: 700, x1: 1040, y1: 780 }
  const card = { x0: 900, y0: 90, x1: 1256, y1: 780 }
  const covers = (place: { x: number; y: number }, rect: { x0: number; y0: number; x1: number; y1: number }) =>
    place.x < rect.x1 && place.x + size.width > rect.x0 && place.y < rect.y1 && place.y + size.height > rect.y0

  it('above a bar, over its middle, clear of it', () => {
    const place = placeTip(bar, bar, size, layer, ['above'])
    expect(place.side).toBe('above')
    expect(place.x).toBe(480)
    expect(covers(place, bar)).toBe(false)
  })

  it('left of a card, level with the column it points at, slid past a control in the way', () => {
    const column = { x0: 920, y0: 600, x1: 1236, y1: 720 }
    const order = { x0: 24, y0: 640, x1: 880, y1: 720 }
    const place = placeTip(column, card, size, layer, ['left', 'above'], [order])
    expect(place.side).toBe('left')
    expect(covers(place, card)).toBe(false)
    expect(covers(place, order)).toBe(false)
    expect(place.x + size.width).toBeLessThanOrEqual(card.x0)
  })

  it('never over what it points at when a control cannot be kept clear: the control gives way', () => {
    const chip = { x0: 1000, y0: 60, x1: 1200, y1: 104 }
    const everywhere = { x0: 0, y0: 110, x1: 1280, y1: 300 }
    const place = placeTip(chip, chip, size, layer, ['below', 'left'], [everywhere])
    expect(covers(place, chip)).toBe(false)
  })

  it('never over the chosen star: slid past it, still left of the card', () => {
    const column = { x0: 920, y0: 560, x1: 1236, y1: 700 }
    const star = { x0: 560, y0: 520, x1: 720, y1: 600 }
    const order = { x0: 24, y0: 640, x1: 880, y1: 720 }
    const place = placeTip(column, card, size, layer, ['left', 'above'], [order], [star])
    expect(place.clear).toBe(true)
    expect(covers(place, star)).toBe(false)
    expect(covers(place, card)).toBe(false)
    expect(covers(place, order)).toBe(false)
  })

  it('under a chip, further down past a control in the way rather than over it', () => {
    const chip = { x0: 280, y0: 60, x1: 340, y1: 104 }
    const top = { x0: 16, y0: 8, x1: 359, y1: 175 }
    const turn = { x0: 4, y0: 308, x1: 48, y1: 352 }
    const phone = { width: 375, height: 760 }
    const wide = { width: 351, height: 150 }
    const place = placeTip(chip, top, wide, phone, ['below', 'left'], [turn])
    expect(place.side).toBe('below')
    expect(place.y).toBe(352 + 12)
    expect(place.x + wide.width > turn.x0 && place.y < turn.y1).toBe(false)
  })
})

describe('once per account', () => {
  it('pending until done, remembered for that account only, and with storage refused for this visit', () => {
    const first = renderHook(({ owner }) => useContextTip('orderTip', owner), { initialProps: { owner: OWNER } })
    expect(first.result.current.pending).toBe(true)
    act(() => first.result.current.done())
    expect(first.result.current.pending).toBe(false)
    expect(localStorage.getItem(onceKey('orderTip', OWNER))).toBe('1')
    first.rerender({ owner: 'someone-else' })
    expect(first.result.current.pending).toBe(true)
    expect(renderHook(() => useContextTip('orderTip', OWNER)).result.current.pending).toBe(false)
    // The other tips are their own.
    expect(renderHook(() => useContextTip('reviewTip', OWNER)).result.current.pending).toBe(true)

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused')
    })
    const refused = renderHook(() => useContextTip('prerequisitesTip', OWNER))
    act(() => refused.result.current.done())
    expect(refused.result.current.pending).toBe(false)
  })

  it('reread once its key is cleared ("show the tips again"): pending again without a remount', () => {
    const hook = renderHook(() => useContextTip('reviewTip', OWNER))
    act(() => hook.result.current.done())
    expect(hook.result.current.pending).toBe(false)
    localStorage.removeItem(onceKey('reviewTip', OWNER))
    act(() => hook.result.current.reread())
    expect(hook.result.current.pending).toBe(true)
  })
})

describe('1. a constellation close up: the learning order', () => {
  it('shows the first time, beside the order bar, and not again once waved away', async () => {
    const { nebula } = places()
    const view = mountRoute(`/map/math/${nebula.topicId}`)
    await waitFor(() => expect(shown('orderTip')).not.toBeNull())
    expect(document.querySelector('[data-learning-order]')).not.toBeNull()
    // No sides on this stage (a phone): the line says only what the bar is.
    expect(tip('orderTip')).toHaveTextContent('Stars on the left come first. This bar is the learning order.')
    expect(tip('orderTip')).not.toHaveTextContent('where it leads')
    expect(document.querySelector('[data-context-tip="orderTip"] [role="status"]')).toHaveTextContent('Stars on the left come first.')
    fireEvent.click(gotIt('orderTip'))
    await waitFor(() => expect(tip('orderTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    expect(localStorage.getItem(onceKey('orderTip', OWNER))).toBe('1')
    view.unmount()

    mountRoute(`/map/math/${nebula.topicId}`)
    await waitFor(() => expect(document.querySelector('[data-learning-order]')).not.toBeNull())
    await act(async () => {})
    expect(tip('orderTip')).toBeNull()
  })

  it('comes back at once with "Show the tips again" in the help', async () => {
    const { nebula } = places()
    mountRoute(`/map/math/${nebula.topicId}`)
    await waitFor(() => expect(shown('orderTip')).not.toBeNull())
    fireEvent.click(gotIt('orderTip'))
    await waitFor(() => expect(tip('orderTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    fireEvent.click(document.querySelector('[data-starmap-help-button]')!)
    fireEvent.click(await waitFor(() => document.querySelector<HTMLButtonElement>('[data-starmap-replay-tips]')!))
    expect(localStorage.getItem(onceKey('orderTip', OWNER))).toBeNull()
    await waitFor(() => expect(document.querySelector('[data-starmap-help-dialog]')).toBeNull())
    await waitFor(() => expect(shown('orderTip')).not.toBeNull())
  })

  it('rings the bar it points at once, as it arrives', async () => {
    const { nebula } = places()
    mountRoute(`/map/math/${nebula.topicId}`)
    await waitFor(() => expect(shown('orderTip')).not.toBeNull())
    expect(document.querySelector('[data-learning-order]')!.hasAttribute('data-tip-ring')).toBe(true)
    fireEvent.click(gotIt('orderTip'))
    await waitFor(() => expect(tip('orderTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    expect(document.querySelector('[data-learning-order]')!.hasAttribute('data-tip-ring')).toBe(false)
  })

  it('goes on Escape too', async () => {
    const { nebula } = places()
    mountRoute(`/map/math/${nebula.topicId}`)
    await waitFor(() => expect(shown('orderTip')).not.toBeNull())
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(tip('orderTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    expect(localStorage.getItem(onceKey('orderTip', OWNER))).toBe('1')
  })

  it('not on the whole view, nor for anyone but a student', async () => {
    mountRoute('/map/math')
    await act(async () => {})
    expect(anyTip()).toBeNull()
    const { nebula } = places()
    useAuthStore.setState({ user: { id: 'tutor-a', role: 'tutor' } as never })
    mountRoute(`/map/math/${nebula.topicId}`)
    await waitFor(() => expect(document.querySelector('[data-learning-order]')).not.toBeNull())
    await act(async () => {})
    expect(anyTip()).toBeNull()
  })

  it('waits while a first-run card is still to answer (the map sends the student home), and comes once it is', async () => {
    vi.mocked(updateLocalePreference).mockResolvedValue({ preferredLocale: 'en', effectiveLocale: 'en', supportedLocales: ['de', 'en', 'fr', 'it'], updatedAt: '2026-12-01T10:00:00Z' } as never)
    const { nebula } = places()
    const first = mountRoute(`/map/math/${nebula.topicId}`, { languageFirst: null })
    await sentHomeFirst()
    first.unmount()
    mountRoute(`/map/math/${nebula.topicId}`, { languageFirst: 'en' })
    await waitFor(() => expect(shown('orderTip')).not.toBeNull())
  })
})

describe('2. a star with stars to learn first', () => {
  it('shows by its columns once the sheet is pulled up, naming them as the card does; not again once waved away', async () => {
    const { withFirst, at } = places()
    const view = mountRoute(at(withFirst))
    await act(async () => {})
    // Collapsed, the columns are out of sight: the tip waits for them.
    expect(shown('prerequisitesTip')).toBeNull()
    await openSheet()
    await waitFor(() => expect(shown('prerequisitesTip')).not.toBeNull())
    // A phone: in the opened sheet, right above the columns, not over the map (and the chosen star).
    expect(document.querySelector('[data-star-sheet] [data-star-relations] [data-context-tip-bubble="inline"]')).not.toBeNull()
    const { map } = places()
    const next = starRelations(map, withFirst).after.length > 0
    expect(tip('prerequisitesTip')).toHaveTextContent(
      next ? 'The stars under ‘Best learned first’ prepare you for this one. ‘Unlocks next’ shows where it leads.' : 'The stars under ‘Best learned first’ prepare you for this one.',
    )
    // The columns it names are the card's.
    expect(document.querySelector('[data-star-relations]')).toHaveTextContent('Best learned first')
    if (next) expect(document.querySelector('[data-star-relations]')).toHaveTextContent('Unlocks next')
    else expect(tip('prerequisitesTip')).not.toHaveTextContent('Unlocks next')
    fireEvent.click(gotIt('prerequisitesTip'))
    await waitFor(() => expect(tip('prerequisitesTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    expect(localStorage.getItem(onceKey('prerequisitesTip', OWNER))).toBe('1')
    view.unmount()

    mountRoute(at(withFirst))
    await openSheet()
    await act(async () => {})
    expect(tip('prerequisitesTip')).toBeNull()
  })

  it('not for a star with nothing to learn first', async () => {
    const { without, at } = places()
    mountRoute(at(without))
    await openSheet()
    await act(async () => {})
    expect(anyTip()).toBeNull()
  })

  it('waits while a first-run card is still to answer (the map sends the student home), and comes once it is', async () => {
    vi.mocked(updateLocalePreference).mockResolvedValue({ preferredLocale: 'en', effectiveLocale: 'en', supportedLocales: ['de', 'en', 'fr', 'it'], updatedAt: '2026-12-01T10:00:00Z' } as never)
    const { withFirst, at } = places()
    const first = mountRoute(at(withFirst), { languageFirst: null })
    await sentHomeFirst()
    first.unmount()
    mountRoute(at(withFirst), { languageFirst: 'en' })
    await openSheet()
    await waitFor(() => expect(shown('prerequisitesTip')).not.toBeNull())
  })

  it('goes on Escape too', async () => {
    const { withFirst, at } = places()
    mountRoute(at(withFirst))
    await openSheet()
    await waitFor(() => expect(shown('prerequisitesTip')).not.toBeNull())
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(tip('prerequisitesTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    expect(localStorage.getItem(onceKey('prerequisitesTip', OWNER))).toBe('1')
  })
})

describe('3. the first review due', () => {
  it('shows under the review chip the first time, and not again once waved away', async () => {
    summaryFn.mockResolvedValue(due(3))
    const view = mountRoute('/map/math')
    await waitFor(() => expect(shown('reviewTip')).not.toBeNull())
    expect(tip('reviewTip')).toHaveTextContent('Stars you’ve learned need a short review now and then. Tap here for a few questions and they stay lit.')
    // The chip is still there to tap, and still says what is due.
    expect(screen.getByRole('button', { name: '3 cards due for review' })).toBeInTheDocument()
    // Ringed once, so "here" is plain.
    expect(document.querySelector('[data-review-reminder-open]')!.hasAttribute('data-tip-ring')).toBe(true)
    fireEvent.click(gotIt('reviewTip'))
    await waitFor(() => expect(tip('reviewTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    expect(document.querySelector('[data-review-reminder-open]')!.hasAttribute('data-tip-ring')).toBe(false)
    expect(localStorage.getItem(onceKey('reviewTip', OWNER))).toBe('1')
    view.unmount()

    mountRoute('/map/math')
    await screen.findByRole('button', { name: '3 cards due for review' })
    await act(async () => {})
    expect(tip('reviewTip')).toBeNull()
  })

  it('comes back at once with "Show the tips again" in the help', async () => {
    summaryFn.mockResolvedValue(due(3))
    mountRoute('/map/math')
    await waitFor(() => expect(shown('reviewTip')).not.toBeNull())
    fireEvent.click(gotIt('reviewTip'))
    await waitFor(() => expect(tip('reviewTip')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    fireEvent.click(document.querySelector('[data-starmap-help-button]')!)
    fireEvent.click(await waitFor(() => document.querySelector<HTMLButtonElement>('[data-starmap-replay-tips]')!))
    expect(localStorage.getItem(onceKey('reviewTip', OWNER))).toBeNull()
    await waitFor(() => expect(document.querySelector('[data-starmap-help-dialog]')).toBeNull())
    await waitFor(() => expect(shown('reviewTip')).not.toBeNull())
  })

  it('a tap on the chip it points at counts as read: the reminder goes on as before, one bubble at a time', async () => {
    summaryFn.mockResolvedValue(due(3))
    mountRoute('/map/math')
    await waitFor(() => expect(shown('reviewTip')).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: '3 cards due for review' }))
    await waitFor(() => expect(document.querySelector('[data-review-reminder-bubble]')).not.toBeNull())
    expect(anyTip()).toBeNull()
    expect(localStorage.getItem(onceKey('reviewTip', OWNER))).toBe('1')
  })

  it('not with nothing due', async () => {
    summaryFn.mockResolvedValue({ dueCount: 0, scheduledCount: 5, nextDueAt: new Date(Date.now() + 86_400_000).toISOString() })
    mountRoute('/map/math')
    await waitFor(() => expect(document.querySelector('[data-review-reminder="sleeping"]')).not.toBeNull())
    await act(async () => {})
    expect(anyTip()).toBeNull()
  })

  it('waits while finding a star has Murmi up, and comes once that bubble goes', async () => {
    summaryFn.mockResolvedValue(due(3))
    mountRoute({ pathname: '/map/math', state: { findStar: { unitId: 'demo-refraction' } } })
    await waitFor(() => expect(document.querySelector('[data-find-star]')).not.toBeNull())
    await waitFor(() => expect(summaryFn).toHaveBeenCalled())
    await act(async () => {})
    expect(anyTip()).toBeNull()
    fireEvent.click(document.querySelector('[data-find-star] button[aria-label="Close"]')!)
    await waitFor(() => expect(document.querySelector('[data-find-star]')).toBeNull(), { timeout: BUBBLE_EXIT_MS + 1000 })
    await waitFor(() => expect(shown('reviewTip')).not.toBeNull())
  })
})
