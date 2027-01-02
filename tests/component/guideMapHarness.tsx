/*
 * What the tests of Murmi's guide on the star map (#787) share: the app's own
 * routes around a served map, and the slow screens. Three files use it, so
 * that the PR gate can run them in different shards: together they take nine
 * minutes, and a file is never split. Each mocks `practiceApi` itself.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation, useNavigate, type Location } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, expect, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { GuideLayer } from '@/features/guide/GuideLayer'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import { getKnowledgeMap, getReviewSummary } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import { resetGuide } from '@/store/guideStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { studentProfile, withProfileRead } from '../fakes/studentProfile'

export const OWNER = 'student-guide-map'

/** The hooks every file needs. */
export function eachOnAFreshMap() {
  beforeAll(async () => {
    await import('@/dev/demo/sky/source')
  }, 30_000)

  beforeEach(async () => {
    await i18n.changeLanguage('en')
    localStorage.clear()
    sessionStorage.clear()
    resetGuide()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1280, height: 776, right: 1280, bottom: 776, toJSON: () => ({}),
    } as DOMRect)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.mocked(getReviewSummary).mockResolvedValue({ dueCount: 0, scheduledCount: 0, nextDueAt: '' })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    resetGuide()
    localStorage.clear()
    sessionStorage.clear()
    useAuthStore.setState({ user: null })
  })
}

export const seen: { path: string; go: (to: string, state?: unknown) => void } = { path: '', go: () => {} }
export function Where() {
  const location = useLocation()
  const navigate = useNavigate()
  seen.path = location.pathname
  seen.go = (to, state) => void navigate(to, { state })
  return null
}

export function serve(lit: string | null, needs: { from: string; to: string } | null) {
  const map = demoClusterMap('en')
  vi.mocked(getKnowledgeMap).mockResolvedValue({
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: map.stars.map((star) =>
      star.unitId === lit
        ? { ...star, state: 'lit' as const, progress: 1, recommendation: null, unlitPrerequisiteIds: [] }
        : { ...star, state: 'ready' as const, progress: 0, unlitPrerequisiteIds: needs?.to === star.unitId ? [needs.from] : [] },
    ) as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  })
}

/** The routes; `hold` keeps the screen there is, as a slow device does: the address is the new one at once, its screen comes with `open`. `own`: never held, and the app's own way of having come there (given a location, the router says POP for each). */
export const screens = { hold: () => {}, open: () => {} }
export function Screens({ own, children }: { own: boolean; children: ReactNode }) {
  const now = useLocation()
  const [held, setHeld] = useState<Location | null>(null)
  screens.hold = () => setHeld(now)
  screens.open = () => setHeld(null)
  return <Routes location={own ? undefined : (held ?? now)}>{children}</Routes>
}

/** The map as the app has it: the tree and a constellation are two routes, the home and a chapter others. `browser`: its address is the window's too. `find`: a star, and one it needs still missing. */
export function mount({ newcomer = true, lighthouses = true, simple = false, from = '/map/math', browser = false, find = null as { from: string; to: string } | null } = {}) {
  if (browser) window.history.replaceState(null, '', from)
  const Router = browser ? BrowserRouter : ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[from]}>{children}</MemoryRouter>
  serve(newcomer ? null : demoClusterMap('en').stars[0].unitId, find)
  useAuthStore.setState({ user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never, accessToken: 'token', isAuthenticated: true })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  if (simple) withProfileRead(client, studentProfile({ interfaceMode: 'simple' }))
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <KnowledgeMapSourceProvider>
          <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: [], provided: lighthouses }}>
          <Router>
            <Where />
            <Screens own={find !== null}>
              <Route path="/map/:subjectId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId/:unitId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
              <Route path="/chapter/:unitId" element={<p data-chapter-page />} />
              <Route path="/elsewhere" element={<p data-elsewhere />} />
            </Screens>
            <GuideLayer />
          </Router>
          </MapExtrasValue>
        </KnowledgeMapSourceProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

export const q = (selector: string) => document.querySelector<HTMLElement>(selector)
export const step = () => q('[data-guide-bubble]')?.dataset.guideBubble ?? null
export const at = (id: string) => waitFor(() => expect(step()).toBe(id), { timeout: 8000 })
export const press = (marker: string) => fireEvent.click(q(`[data-guide-bubble] [${marker}]`)!)
export const settle = (ms = 80) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
/** Next, step by step, up to one. */
export async function walkTo(id: string) {
  for (const each of ['map.tree', 'map.next', 'map.card', 'map.light', 'map.star', 'map.back', 'map.lighthouse']) {
    await at(each)
    if (each === id) return
    await settle()
    press('data-guide-next')
  }
}
/** Every other thing on the map that would talk, point or call. */
export const OTHERS = '[data-cluster-landing], [data-context-tip], [data-first-landing], [data-ask-tour], [data-review-reminder="calling"], [data-start-here]'

/** After a test that held a screen or left the tab. */
export function eachBackOnThePage() {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    // Back to the document's own.
    Reflect.deleteProperty(document, 'hidden')
    Reflect.deleteProperty(document, 'visibilityState')
  })
}

/** The steps the words are of, one after the other, from here on. */
export function said() {
  const steps = [step()]
  const watch = new MutationObserver(() => step() !== steps[steps.length - 1] && steps.push(step()))
  watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-guide-bubble'] })
  return { steps, stop: () => watch.disconnect() }
}
export const pass = async (ms: number) => {
  for (let gone = 0; gone < ms; gone += 500) await act(() => vi.advanceTimersByTimeAsync(500))
}
/** From here on screens do not come, until `arrive`; the clock is the test's. */
export function hold() {
  act(() => screens.hold())
  vi.useFakeTimers()
}
export const arrive = () => {
  vi.useRealTimers()
  act(() => screens.open())
}
/** The student turns to another tab, or back to this one; `told`: the page hears of it. */
export const turnAway = (away: boolean, told = true) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => away })
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (away ? 'hidden' : 'visible') })
  if (told) act(() => void document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
}

/** Sent to a star by Ask while the guide is up, one it needs missing: the path there is on the whole subject. Zoomed in, the student is in a constellation at the subject's own address. */
export async function closeOnAFoundPath() {
  const { from, to } = demoClusterMap('en').prerequisites[0]
  mount({ browser: true, find: { from, to } })
  await at('map.tree')
  await settle()
  act(() => seen.go(`/map/math/${demoClusterMap('en').stars.find((star) => star.unitId === to)!.nebulaId}/${to}`, { findStar: { unitId: to } }))
  await at('map.lighthouse')
  await settle(1500)
  for (let i = 0; i < 12 && step() !== 'map.back'; i += 1) {
    // The way in from the tree: the wheel does not zoom there.
    fireEvent.keyDown(q('[data-starmap-stage]')!, { key: '+' })
    await settle(150)
  }
  await at('map.back')
  await settle(1500)
  expect(window.location.pathname).toBe('/map/math')
  expect(q('[data-constellation-tree]')).toBeNull()
}
/** From here on the canvas gets no frame, as on a device too busy for one, until `run`; `draw` gives it one, `late` ms after its time. */
export async function holdFrames() {
  const held: FrameRequestCallback[] = []
  const frames = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => held.push(callback))
  // One asked for before still comes: let it pass first, or the map flies on with it.
  await settle()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  const now = performance.now.bind(performance)
  let ahead = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now() + ahead)
  const draw = (late = 0) => {
    ahead += late
    held.splice(0).forEach((callback) => callback(performance.now()))
  }
  const run = () => {
    vi.useRealTimers()
    frames.mockRestore()
    act(() => draw())
    clock.mockRestore()
  }
  return { run, draw }
}
