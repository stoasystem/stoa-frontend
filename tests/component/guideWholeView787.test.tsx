/*
 * Murmi's guide keeps its gold ring in sight (#787, found in the design
 * preview): a step about the ring ("open the learning route", the first one)
 * is shown on the whole view of the galaxy holding the guide's cluster, the
 * only view that draws the ring.
 *
 *   - Come up away from it (zoomed in, another galaxy switched to), the step
 *     brings the map back: the cluster's galaxy, its whole view, the ring
 *     drawn and the ghost tapping it.
 *   - "Back to the whole map": Next zooms out for the student, and the step
 *     is done only once the map is really at its whole view.
 *   - Moved away during the step, the map is not pulled back from under the
 *     student: Murmi waits and says how to get back, and Next brings it back
 *     instead of opening the route. No timer moves anything on.
 *
 * On the real route, over a sky of two galaxies (mathematics and physics).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { writeGuideProgress } from '@/features/guide/guideProgress'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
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

const OWNER = 'u-787-whole'
/** The newcomer's recommended star: the first of Geometry's main line; the guide's cluster is Geometry. */
const START = 'geometrie-ebene-figuren-und-vielecke'
const CLUSTER = 'geometry'
const PHYSICS = demoClusterMap('en', 'physics').subject.name

beforeAll(async () => {
  await import('@/dev/demo/sky/source')
}, 30_000)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  sessionStorage.setItem(`stoa.starmap.firstLanding.subject.${OWNER}`, 'math')
  vi.mocked(getKnowledgeMap).mockReset()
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

/** Mathematics and physics; `newcomer`: nothing started, mathematics recommended to start at `START`. */
function twoGalaxySky(newcomer: boolean): KnowledgeMapResponse {
  const math = demoClusterMap('en')
  const physics = demoClusterMap('en', 'physics')
  const fresh = <T extends { unitId: string }>(star: T) =>
    newcomer
      ? {
          ...star,
          state: 'ready' as const,
          progress: 0,
          unlitPrerequisiteIds: [],
          recommendation: star.unitId === START ? { source: 'system' as const, reason: 'start' as const, relatedUnitId: null } : null,
        }
      : star
  return {
    subjectId: 'math',
    galaxies: [...math.subjects, ...physics.subjects],
    nebulae: [...math.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })), ...physics.nebulae.map((nebula) => ({ ...nebula, subjectId: 'physics' }))],
    stars: [...math.stars.map(fresh), ...physics.stars.map(fresh)] as KnowledgeMapResponse['stars'],
    prerequisites: [...math.prerequisites, ...physics.prerequisites],
    summary: math.summary,
  }
}

let where = ''
function Where() {
  where = useLocation().pathname
  return null
}

async function openAt(sky: KnowledgeMapResponse) {
  vi.mocked(getKnowledgeMap).mockResolvedValue(sky)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AskServerProvider value={createFakeAskServer()}>
          <KnowledgeMapSourceProvider>
            <MemoryRouter initialEntries={['/map/math']}>
              <Routes>
                <Route path="/map/:subjectId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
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

const stage = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-starmap-stage]')!
const step = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble]')?.getAttribute('data-guide-bubble') ?? null
const tour = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-step]')
const press = (container: HTMLElement, marker: string) => fireEvent.click(container.querySelector<HTMLElement>(`[data-guide-bubble] [${marker}]`)!)
const ghost = (container: HTMLElement) => container.querySelector('[data-map-tour-cue="cluster"] [data-map-tour-ghost]')
const scene = (container: HTMLElement) => container.querySelector('[data-cluster-scene]')
const pause = (ms = 150) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

/** The guide's ring as the student sees it: the whole view of mathematics, Geometry's gold ring drawn, the ghost on it. */
async function ringInSight(container: HTMLElement) {
  await waitFor(
    () => {
      expect(where).toBe('/map/math')
      expect(stage(container).dataset.wholeView).toBe('true')
      expect(stage(container).dataset.markedCluster).toBe(CLUSTER)
      expect(ghost(container)).not.toBeNull()
      expect(tour(container)!.hasAttribute('data-guide-away')).toBe(false)
    },
    { timeout: 5000 },
  )
}

/** Zoomed in by the buttons, as a student presses them, until the map has left its whole view. */
async function zoomIn(container: HTMLElement) {
  for (let i = 0; i < 4 && stage(container).dataset.wholeView === 'true'; i += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    await pause()
  }
  await waitFor(() => expect(stage(container).dataset.wholeView).toBe('false'), { timeout: 4000 })
}

/** Stage 1 walked to "Back to the whole map", zoomed in. */
async function toOverview(container: HTMLElement) {
  await waitFor(() => expect(step(container)).toBe('map.ring'))
  await ringInSight(container)
  press(container, 'data-guide-next')
  expect(step(container)).toBe('map.zoom')
  await zoomIn(container)
  await waitFor(() => expect(step(container)).toBe('map.explore'))
  press(container, 'data-guide-next')
  expect(step(container)).toBe('map.overview')
}

describe('the gold ring stays in sight (#787)', () => {
  it('zoomed in and switched to physics, the enter step brings the map back to mathematics’ whole view, its ring drawn and tapped', async () => {
    const { container } = await openAt(twoGalaxySky(true))
    await toOverview(container)
    // The student switches galaxy while zoomed in: physics' whole view, which counts as zooming out.
    fireEvent.click(screen.getByRole('link', { name: PHYSICS }))
    await waitFor(() => expect(step(container)).toBe('map.enter'), { timeout: 5000 })
    // The step is about Geometry's ring: the guide takes the map back there, and the ring is drawn.
    await ringInSight(container)
    expect(step(container)).toBe('map.enter')
    expect(container.querySelector('[data-guide-bubble]')!.textContent).toContain(en.guide.steps.map.enter.title)
    // The ghost stands on Geometry as drawn now.
    const at = (ghost(container)!.parentElement as HTMLElement).style.transform
    expect(at).toMatch(/^translate\(\d+px, \d+px\)$/)
    // Nothing was opened for the student.
    expect(scene(container)).toBeNull()
  }, 40_000)

  it('"Back to the whole map": Next zooms out for the student, and the step is done only at the whole view', async () => {
    const { container } = await openAt(twoGalaxySky(true))
    await toOverview(container)
    expect(stage(container).dataset.wholeView).toBe('false')
    press(container, 'data-guide-next')
    // Next started the zoom out; it did not step past it.
    expect(step(container)).toBe('map.overview')
    // Done by the map getting there: the engine's own whole view (the stage's attribute follows a frame or so later).
    await waitFor(() => expect(step(container)).toBe('map.enter'), { timeout: 5000 })
    await ringInSight(container)
  }, 40_000)

  it('moved away during the step, Murmi waits and says how back; Next brings the ring back, then opens the route; no timer does anything', async () => {
    const { container } = await openAt(twoGalaxySky(true))
    await toOverview(container)
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('map.enter'), { timeout: 5000 })
    await ringInSight(container)

    // Zoomed in on the enter step: the ring is gone, so is the ghost; Murmi says to zoom out, by the zoom-out button.
    await zoomIn(container)
    await waitFor(() => expect(tour(container)!.dataset.guideAway).toBe('zoomed'))
    expect(ghost(container)).toBeNull()
    expect(stage(container).dataset.markedCluster).toBeUndefined()
    expect(tour(container)!.dataset.mapTour).toBe('overview')
    expect(container.querySelector('[data-guide-bubble]')!.textContent).toContain(en.guide.away.zoomed.title)
    // Not pulled back, and nothing moves on by time.
    vi.useFakeTimers()
    act(() => vi.advanceTimersByTime(30_000))
    expect(step(container)).toBe('map.enter')
    expect(tour(container)!.dataset.guideAway).toBe('zoomed')
    expect(scene(container)).toBeNull()
    vi.useRealTimers()

    // Next brings the ring back rather than open the route.
    press(container, 'data-guide-next')
    await ringInSight(container)
    expect(step(container)).toBe('map.enter')
    expect(scene(container)).toBeNull()

    // Switched to physics on the step: Murmi says the ring is elsewhere; Next brings mathematics back.
    fireEvent.click(screen.getByRole('link', { name: PHYSICS }))
    await waitFor(() => expect(tour(container)!.dataset.guideAway).toBe('elsewhere'), { timeout: 5000 })
    expect(where).toBe('/map/physics')
    expect(ghost(container)).toBeNull()
    expect(container.querySelector('[data-guide-bubble]')!.textContent).toContain(en.guide.away.elsewhere.title)
    press(container, 'data-guide-next')
    await ringInSight(container)
    expect(scene(container)).toBeNull()

    // With the ring in sight, Next opens Geometry's route, as before.
    press(container, 'data-guide-next')
    await waitFor(() => expect(scene(container)).not.toBeNull())
    expect(where).toBe(`/map/math/cluster/${CLUSTER}`)
  }, 60_000)

  it('stage 2 started from the menu while zoomed in: its first step brings the map out to the ring', async () => {
    writeGuideProgress(OWNER, { done: ['map'], started: true, resume: null })
    const { container } = await openAt(twoGalaxySky(false))
    await waitFor(() => expect(container.querySelector('[data-starmap-help-button]')).not.toBeNull())
    await zoomIn(container)
    fireEvent.click(container.querySelector('[data-starmap-help-button]')!)
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: `${en.guide.menu.start}: ${en.guide.stages.practise}` }))
    await waitFor(() => expect(step(container)).toBe('practise.open'))
    await waitFor(
      () => {
        expect(stage(container).dataset.wholeView).toBe('true')
        expect(stage(container).dataset.markedCluster).toBeTruthy()
        expect(ghost(container)).not.toBeNull()
      },
      { timeout: 5000 },
    )
    expect(where).toBe('/map/math')
  }, 40_000)
})
