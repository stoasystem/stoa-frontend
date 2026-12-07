/*
 * The gold ring tapped during "Open the learning route" (#787, found in the
 * design preview): the tap is what the step asks for, so it must do what
 * Next does -- the route opens on the recommended star and the guide goes on
 * there with "Follow the main route". It did not:
 *
 *   - react-router moves to the route in a transition while the guide hears
 *     the tap at once, so for one render the run was on a route step with the
 *     map still on screen, and the map took it back to its own step; the
 *     route then opened with the star's card over it;
 *   - at `/` the star map is another route's page than at `/map/...`, so the
 *     way into the route mounted the map afresh, and the fresh mount put the
 *     run away as if the student had come back another time. With no guide
 *     on, the newcomer's old landing bubble ("Find my own star") stood there
 *     instead, and its buttons left the student with no guide at all.
 *
 * And one Murmi at a time: while the guide runs, in any phase, no landing
 * bubble; once it has taken the student into the route, the landing is over
 * and does not come back after it as a second first run.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { readGuideProgress } from '@/features/guide/guideProgress'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import { resetGuideStore, useGuideStore } from '@/store/guideStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { createFakeAskServer } from '../fakes/askServer'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))
// The real profile request never answers here (#781).
vi.mock('@/services/student/studentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/studentApi')>()),
  getStudentProfile: () => new Promise<never>(() => {}),
}))

const OWNER = 'u-787-ring-tap'
/** The newcomer's recommended star: the first of Geometry's main line; the guide's cluster is Geometry. */
const START = 'geometrie-ebene-figuren-und-vielecke'
const CLUSTER = 'geometry'

beforeAll(async () => {
  await import('@/dev/demo/sky/source')
}, 30_000)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  sessionStorage.setItem(`stoa.starmap.firstLanding.subject.${OWNER}`, 'math')
  vi.mocked(getKnowledgeMap).mockReset()
  resetGuideStore()
  useAuthStore.setState({
    user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
  // A wide stage, 1280 x 776.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 1280, height: 776, right: 1280, bottom: 776, toJSON: () => ({}),
  } as DOMRect)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(776)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

/** The mathematics knowledge base of a newcomer: nothing started, recommended to start at `START`. */
function newcomerSky(): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  return {
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: map.stars.map((star) => ({
      ...star,
      state: 'ready' as const,
      progress: 0,
      unlitPrerequisiteIds: [],
      recommendation: star.unitId === START ? { source: 'system' as const, reason: 'start' as const, relatedUnitId: null } : null,
    })) as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  }
}

let where = ''
function Where() {
  const location = useLocation()
  where = `${location.pathname}${location.search}`
  return null
}

/** As the app routes it: `/` is one page, every `/map/...` route another, so moving from one to the other mounts the map afresh. */
function HomePage() {
  return <StarMapRoute />
}
function MapPage() {
  return <StarMapRoute />
}

async function openAt(entry: string) {
  vi.mocked(getKnowledgeMap).mockResolvedValue(newcomerSky())
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AskServerProvider value={createFakeAskServer()}>
          <KnowledgeMapSourceProvider>
            <MemoryRouter initialEntries={[entry]}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/map/:subjectId" element={<MapPage />} />
                <Route path="/map/:subjectId/:topicId" element={<MapPage />} />
                <Route path="/map/:subjectId/cluster/:clusterId" element={<MapPage />} />
                <Route path="*" element={null} />
              </Routes>
              <Where />
            </MemoryRouter>
          </KnowledgeMapSourceProvider>
        </AskServerProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await waitFor(() => expect(view.container.querySelector('[data-starmap-stage]')).not.toBeNull())
  return view
}

const step = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble]')?.getAttribute('data-guide-bubble') ?? null
const talk = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-talk]')?.dataset.guideTalk ?? null
const press = (container: HTMLElement, marker: string) => fireEvent.click(container.querySelector<HTMLElement>(`[data-guide-bubble] [${marker}]`)!)
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))
/** Every landing bubble a newcomer has: on the map, on the route, and "Find my own star" in either. */
function noLanding(container: HTMLElement) {
  expect(container.querySelector('[data-cluster-landing]')).toBeNull()
  expect(container.querySelector('[data-first-landing]')).toBeNull()
  expect(container.querySelector('[data-scene-landing]')).toBeNull()
  expect(container.textContent).not.toContain('Find my own star')
}

/** From the guide's first step to "Open the learning route", by Next. */
async function toEnter(container: HTMLElement) {
  await waitFor(() => expect(step(container)).toBe('map.ring'))
  for (let i = 0; i < 6 && step(container) !== 'map.enter'; i += 1) {
    press(container, 'data-guide-next')
    await settle()
  }
  expect(step(container)).toBe('map.enter')
}

describe('the gold ring tapped at "Open the learning route"', () => {
  for (const entry of ['/', '/map/math']) {
    it(`at ${entry}: the route opens on the recommended star and the guide goes on there, no card over it, no landing bubble`, async () => {
      const { container } = await openAt(entry)
      await toEnter(container)
      // The student's tap on the ringed cluster, as the canvas hands it on.
      fireEvent.click(container.querySelector(`[data-nebula-link="${CLUSTER}"]`)!)
      await waitFor(() => expect(container.querySelector(`[data-cluster-scene="${CLUSTER}"]`)).not.toBeNull())
      expect(where).toBe(`/map/math/cluster/${CLUSTER}?star=${START}`)
      await waitFor(() => expect(step(container)).toBe('map.main'))
      expect(container.querySelector('[data-tour-ring="main"]')).not.toBeNull()
      // The guide opens on the route itself: no star's card over it.
      expect(container.querySelector('[data-route-card]')).toBeNull()
      noLanding(container)
      expect(useGuideStore.getState().run).toMatchObject({ phase: 'step', stage: 'map', index: 5 })
      expect(readGuideProgress(OWNER).resume).toEqual({ stage: 'map', index: 5 })
    }, 30_000)
  }

  it('Next there does the same', async () => {
    const { container } = await openAt('/')
    await toEnter(container)
    press(container, 'data-guide-next')
    await waitFor(() => expect(container.querySelector(`[data-cluster-scene="${CLUSTER}"]`)).not.toBeNull())
    await waitFor(() => expect(step(container)).toBe('map.main'))
    expect(container.querySelector('[data-route-card]')).toBeNull()
    noLanding(container)
  }, 30_000)

  it('skipped on the route: no landing bubble there, nor on the map after Murmi’s last word, nor on a later visit', async () => {
    const { container, unmount } = await openAt('/')
    await toEnter(container)
    fireEvent.click(container.querySelector(`[data-nebula-link="${CLUSTER}"]`)!)
    await waitFor(() => expect(step(container)).toBe('map.main'))
    press(container, 'data-guide-skip')
    // The bubble fades first.
    await waitFor(() => expect(useGuideStore.getState().run).toMatchObject({ phase: 'later', stage: 'map' }))
    noLanding(container)
    fireEvent.click(container.querySelector('[data-cluster-back]')!)
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).toBeNull())
    await waitFor(() => expect(talk(container)).toBe('later'))
    noLanding(container)
    fireEvent.click(container.querySelector('[data-guide-ok]')!)
    await waitFor(() => expect(talk(container)).toBeNull())
    await settle()
    noLanding(container)
    unmount()
    // Another visit, in a new tab: the guide has shown this newcomer the route, so no landing follows it.
    sessionStorage.clear()
    sessionStorage.setItem(`stoa.starmap.firstLanding.subject.${OWNER}`, 'math')
    resetGuideStore()
    const again = await openAt('/map/math')
    await settle()
    await settle()
    noLanding(again.container)
    expect(step(again.container)).toBeNull()
  }, 30_000)
})

describe('the guide store across a page swapped for another mount of the same screen', () => {
  it('keeps the run when the same screen is mounted afresh in the same commit, not on a later visit or another screen', async () => {
    const store = () => useGuideStore.getState()
    const first = { screen: 'map' }
    store().enter('a', first)
    store().dispatch({ type: 'start', stage: 'map' })
    // Swapped in one go (`/` for `/map/math`): the run goes on.
    store().leave(first)
    const swapped = { screen: 'map' }
    store().enter('a', swapped)
    expect(store().run).toMatchObject({ phase: 'step', stage: 'map', index: 0 })
    // Left, and a mount after that: another visit, nothing running.
    store().leave(swapped)
    await Promise.resolve()
    store().enter('a', { screen: 'map' })
    expect(store().run).toBeNull()
    // Another screen mounted in the same go does not take it either.
    store().dispatch({ type: 'start', stage: 'map' })
    const map = store().holder!
    store().leave(map)
    store().enter('a', { screen: 'classroom' })
    expect(store().run).toBeNull()
  })
})
