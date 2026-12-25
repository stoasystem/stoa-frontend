/*
 * 有星等着点亮时刻时，画布转盘停在它那座（#908）：点亮时刻等那颗星上了画布才播，树盖着转盘时也一样。
 * 只是镜头：下一步（树上的小飞船）仍是带推荐标记的那座。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { regionById } from '@/features/starmap/constellation/regions'
import { LightingEventsProvider } from '@/features/starmap/lighting/readModelLighting'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import { writeCachedSky } from '@/lib/skyCache'
import { getKnowledgeMap, getKnowledgeMapStars, getReviewSummary } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
  getKnowledgeMapStars: vi.fn(),
  // Never answered: what waits stays waiting on the server.
  acknowledgeLitUnits: vi.fn(() => new Promise(() => {})),
}))

const OWNER = 'student-waiting-star'
const WAITING = 'math-times-divide'
const NEXT = 'math-fractions-decimals'
const THIRD = 'math-conics'
const [LIT, ...BEFORE] = [...regionById(WAITING)!.units].reverse()

/** The server's sky; `waits`: the last star of `WAITING` has just been lit, the recommendation on `NEXT`. Before it, on `THIRD`. */
function skyOf(waits: boolean): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  const stars = map.stars.map((star) => {
    const lit = BEFORE.includes(star.unitId) || (waits && star.unitId === LIT)
    const recommended = star.unitId === regionById(waits ? NEXT : THIRD)!.units[0]
    return {
      ...star,
      state: lit ? 'lit' : 'ready',
      progress: lit ? 1 : 0,
      unlitPrerequisiteIds: [],
      recommendation: recommended ? { source: 'system', reason: 'grade', relatedUnitId: null } : null,
      ...(lit ? { litAt: '2026-12-20T10:00:00Z', litAtSource: 'observed' } : {}),
    }
  })
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars,
    prerequisites: [],
    summary: { ...map.summary, lit: BEFORE.length + (waits ? 1 : 0) },
    ...(waits ? { unacknowledgedLit: [LIT] } : {}),
  } as unknown as KnowledgeMapResponse
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 1280, height: 776, right: 1280, bottom: 776, toJSON: () => ({}) } as DOMRect)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.mocked(getReviewSummary).mockResolvedValue({ dueCount: 0, scheduledCount: 0, nextDueAt: '' })
  vi.mocked(getKnowledgeMapStars).mockResolvedValue({ subjectId: 'math', focus: LIT, stars: [] })
  useAuthStore.setState({ user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never, accessToken: 'token', isAuthenticated: true })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
})

/** The map page. `cached`: this browser's last sky, from before the star was lit, is drawn until `answer()`. */
function open({ cached = false, state }: { cached?: boolean; state?: { carouselTo: string } } = {}) {
  let answer = () => {}
  if (cached) {
    writeCachedSky(OWNER, 'en', skyOf(false))
    vi.mocked(getKnowledgeMap).mockReturnValue(new Promise((resolve) => (answer = () => resolve(skyOf(true)))))
  } else vi.mocked(getKnowledgeMap).mockResolvedValue(skyOf(true))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <LightingEventsProvider>
          <KnowledgeMapSourceProvider>
            <MemoryRouter initialEntries={[{ pathname: '/map/math', state }]}>
              <Routes>
                <Route path="/map/:subjectId" element={<StarMapRoute />} />
              </Routes>
            </MemoryRouter>
          </KnowledgeMapSourceProvider>
        </LightingEventsProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  const ship = () => container.querySelector('[aria-current="step"]')?.getAttribute('data-tree-node')
  /** Where the carousel stands; the tree lets go of it first, which turns nothing. */
  const standsOn = () => {
    const toCarousel = container.querySelector<HTMLElement>('[data-tree-to-carousel]')
    if (toCarousel) fireEvent.click(toCarousel)
    return container.querySelector<HTMLElement>('[data-carousel-card]')?.dataset.carouselRegion
  }
  return { container, ship, standsOn, answer: () => act(async () => answer()) }
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

describe('a star waits for its lighting moment, the recommendation is elsewhere', () => {
  it('known from the start: the carousel behind the tree stands on it, the ship goes to the next step', async () => {
    const map = open()
    await waitFor(() => expect(map.ship()).toBe(NEXT))
    await settle()
    expect(map.standsOn()).toBe(WAITING)
  })

  it('known only after the cached sky was drawn: the carousel goes there then', async () => {
    const map = open({ cached: true })
    await waitFor(() => expect(map.ship()).toBe(THIRD))
    await map.answer()
    await waitFor(() => expect(map.ship()).toBe(NEXT))
    await settle()
    expect(map.standsOn()).toBe(WAITING)
  })

  it('a constellation asked for wins', async () => {
    const map = open({ state: { carouselTo: THIRD } })
    // Its route is shown (#859); the ship is on another one, whose button says so.
    await waitFor(() => expect(map.container.querySelector('[data-route="math-geometry"]')).toHaveAttribute('aria-pressed', 'true'))
    await settle()
    expect(map.ship()).toBeUndefined()
    expect(map.container.querySelector('[data-route="math-numbers"]')).toHaveAccessibleName('Numbers and operations. Your next step is here')
    expect(map.standsOn()).toBe(THIRD)
  })

  it('a carousel the student sees and has turned is left alone', async () => {
    const map = open({ cached: true })
    await waitFor(() => expect(map.ship()).toBe(THIRD))
    const from = map.standsOn()
    fireEvent.click(map.container.querySelector<HTMLElement>('[data-carousel-step="next"]')!)
    await waitFor(() => expect(map.standsOn()).not.toBe(from))
    const turned = map.standsOn()
    await map.answer()
    await settle()
    expect(map.standsOn()).toBe(turned)
  })
})
