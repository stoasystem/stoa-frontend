/**
 * A star lighting up while the subject's constellation tree lies over the
 * canvas: the moment is on the tree, on that star's planet. It used to play on
 * the canvas behind the tree, and count as seen.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { regionById, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { MapExtrasProvider } from '@/features/starmap/fold/mapExtras'
import { FLARE_END_MS } from '@/features/starmap/lighting/flare'
import { SETTLE_MS } from '@/features/starmap/lighting/LightingOverlay'
import { LightingEventsProvider } from '@/features/starmap/lighting/readModelLighting'
import { onceKey } from '@/features/starmap/onboarding/shownOnce'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import { acknowledgeLitUnits, getKnowledgeMap, getKnowledgeMapStars, getReviewSummary } from '@/services/practice/practiceApi'
import { getStudentProfile } from '@/services/student/studentApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { sky137 } from '../fakes/constellationSky137'
import { studentProfile, withProfileRead } from '../fakes/studentProfile'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/student/studentApi', async (original) => ({
  ...(await original<typeof import('@/services/student/studentApi')>()),
  getStudentProfile: vi.fn(),
}))
vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
  getKnowledgeMapStars: vi.fn(),
  acknowledgeLitUnits: vi.fn(),
}))

const OWNER = 'student-tree-lighting'
const PLACES = subjectRegionProgress({ stars: [] }, 'math').map(({ region }) => region.regionId)
const NEXT = PLACES[0]
const unitsOf = (regionId: string) => regionById(regionId)!.units

function skyWith(waiting: string): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: map.stars.map((star) => ({
      ...star,
      state: star.unitId === waiting ? 'lit' : 'ready',
      progress: star.unitId === waiting ? 1 : 0,
      unlitPrerequisiteIds: [],
      reviewDue: 0,
      recommendation: star.unitId === unitsOf(NEXT)[0] ? { source: 'system', reason: 'grade', relatedUnitId: null } : null,
      ...(star.unitId === waiting ? { litAt: '2026-12-20T10:00:00Z', litAtSource: 'observed' } : {}),
    })),
    prerequisites: [],
    summary: { ...map.summary, lit: 1 },
    unacknowledgedLit: [waiting],
  } as unknown as KnowledgeMapResponse
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  for (const hint of ['clusterHint', 'firstLanding', 'firstReveal'] as const) localStorage.setItem(onceKey(hint as never, OWNER), '1')
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 1440, height: 836, right: 1440, bottom: 836, toJSON: () => ({}) } as DOMRect)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1440)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(836)
  vi.mocked(acknowledgeLitUnits).mockReset().mockReturnValue(new Promise(() => {}))
  vi.mocked(getReviewSummary).mockResolvedValue({ dueCount: 0, scheduledCount: 0, nextDueAt: '' })
  vi.mocked(getKnowledgeMapStars).mockResolvedValue({ subjectId: 'math', focus: unitsOf(NEXT)[0], stars: [] })
  vi.mocked(getStudentProfile).mockReset()
  useAuthStore.setState({ user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never, accessToken: 'token', isAuthenticated: true })
})

afterEach(() => {
  cleanup()
  delete (document as { elementFromPoint?: unknown }).elementFromPoint
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
})

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)
const phase = () => $('[data-lighting]')?.dataset.lighting
const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))))
const playing = () => waitFor(() => expect(phase()).toBe('playing'), { timeout: 4000 })

async function open(regionId: string) {
  vi.mocked(getKnowledgeMap).mockResolvedValue(skyWith(unitsOf(regionId)[0]))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  withProfileRead(client, studentProfile({ grade: 'grade_9_secondary', interfaceMode: 'full' }))
  const router = createMemoryRouter([{ path: '/map/:subjectId', element: <StarMapRoute /> }], { initialEntries: ['/map/math'] })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <LightingEventsProvider>
          <KnowledgeMapSourceProvider>
            <MapExtrasProvider>
              <RouterProvider router={router} />
            </MapExtrasProvider>
          </KnowledgeMapSourceProvider>
        </LightingEventsProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await waitFor(() => expect($('[data-constellation-tree]')).not.toBeNull(), { timeout: 4000 })
}

const scroller = () => $('[data-tree-scroll]')!
const scrollTo = (top: number) =>
  act(async () => {
    scroller().scrollTop = top
    fireEvent.scroll(scroller())
  })
/** The planet drawn highest: out of sight from the ground, where the next step is. */
const highest = () =>
  [...document.querySelectorAll<HTMLElement>('[data-tree-node]')].reduce((best, node) =>
    parseFloat(node.closest('li')!.style.top) < parseFloat(best.closest('li')!.style.top) ? node : best,
  ).dataset.treeNode!

describe('a star just lit, on the constellation tree', () => {
  it('lights up behind its planet, its words over the tree, and is then acknowledged', async () => {
    await open(NEXT)
    await playing()
    await waitFor(() => expect(Number($('[data-tree-glow]')!.style.opacity)).toBeGreaterThan(0.3), { timeout: 4000 })
    const planet = $(`[data-tree-node="${NEXT}"]`)!.closest('li')!
    const [x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec($('[data-tree-glow]')!.style.transform)!.slice(1).map(Number)
    const r = parseFloat($('[data-tree-glow]')!.style.width) / 2
    const half = parseFloat(planet.style.width) / 2
    expect(x + r).toBeCloseTo(parseFloat(planet.style.left) + half, 0)
    expect(y + r).toBeCloseTo(parseFloat(planet.style.top) + half, 0)
    expect($('[data-lighting]')).toHaveClass('z-1')
    expect(acknowledgeLitUnits).not.toHaveBeenCalled()
    await waitFor(() => expect(acknowledgeLitUnits).toHaveBeenCalledTimes(1), { timeout: 5000 })
    expect($(`[data-tree-node="${NEXT}"]`)).toHaveAccessibleName(/1 of/)
  }, 15000)

  it('waits, unacknowledged, while its planet is scrolled out of sight', async () => {
    await open(NEXT)
    const far = highest()
    cleanup()
    vi.mocked(acknowledgeLitUnits).mockClear()
    await open(far)
    expect(highest()).toBe(far)
    await scrollTo(10000)
    await wait(3800)
    expect(phase()).toBe('idle')
    expect(acknowledgeLitUnits).not.toHaveBeenCalled()

    await scrollTo(0)
    await playing()
  }, 15000)

  it('waits while something lies over its planet, and plays once that is gone', async () => {
    let over = true
    document.elementFromPoint = () => (over ? $('[data-starmap-zoom]') : $(`[data-tree-node="${NEXT}"]`))
    await open(NEXT)
    await wait(1200)
    expect(phase()).toBe('idle')
    over = false
    await playing()
  }, 15000)

  it('left for the carousel before its brightest moment, comes back there and is acknowledged once', async () => {
    await open(NEXT)
    await playing()
    await wait(200)
    let seenAt = 0
    vi.mocked(acknowledgeLitUnits).mockImplementation(() => {
      seenAt = performance.now()
      return new Promise(() => {})
    })
    const leftAt = performance.now()
    await act(async () => void fireEvent.click($('[data-tree-to-carousel]')!))
    expect($('[data-constellation-tree]:not([data-motion-copy] *)')).toBeNull()
    expect($('[data-lighting]')).not.toHaveClass('z-1')
    await waitFor(() => expect(acknowledgeLitUnits).toHaveBeenCalledTimes(1), { timeout: 8000 })
    // From its start again, not from where the tree left it: the whole of it since then. A slow machine only makes it longer.
    expect(seenAt - leftAt).toBeGreaterThanOrEqual(SETTLE_MS + FLARE_END_MS - 20)
    await wait(1000)
    expect(phase()).toBe('done')
    expect(acknowledgeLitUnits).toHaveBeenCalledTimes(1)
  }, 15000)
})

it('says where a star is only once new data has been drawn, never the corner', () => {
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: false, scheduler: clock, now: clock.now, galaxy: true })
  engine.setViewport(1280, 800, 1, { top: 80, bottom: 80 })
  const unitId = unitsOf(NEXT)[0]
  engine.setData(sky137({}, ['math']), { layer: 'map' })
  clock.advance(20)
  expect(engine.starOnScreen(unitId)).not.toBeNull()
  engine.setData(sky137({ [unitId]: 'lit' }, ['math']), { layer: 'map' })
  expect(engine.starOnScreen(unitId)).toBeNull()
  clock.advance(20)
  expect(engine.starOnScreen(unitId)).not.toBeNull()
  engine.destroy()
})
