/*
 * Murmi's guide on the star map (#787), its first stage, on the real route:
 *
 *   - for a student who has started nothing it starts by itself, once, on the
 *     subject's tree, with every other bubble of the map waiting; a student
 *     with progress gets none, and starts it from the star's menu;
 *   - each step moves on by what the student does and by Next, never by time;
 *     Back; Skip and Escape, then once where to come back;
 *   - Murmi never presses Start; the student pressing it ends the stage;
 *   - a screen slow to come keeps the words of the step it is for; a press that
 *     led nowhere gives them back;
 *   - the run stays through the route changes between the tree and a
 *     constellation, and through the map being taken down and put up again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation, useNavigate, type Location } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { GuideLayer } from '@/features/guide/GuideLayer'
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'
import { regionById } from '@/features/starmap/constellation/regions'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { liveMap } from '@/features/starmap/liveMap'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { getKnowledgeMap, getReviewSummary } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import { resetGuide, useGuideStore } from '@/store/guideStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { studentProfile, withProfileRead } from '../fakes/studentProfile'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
}))

const OWNER = 'student-guide-map'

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

const seen: { path: string; go: (to: string, state?: unknown) => void } = { path: '', go: () => {} }
function Where() {
  const location = useLocation()
  const navigate = useNavigate()
  seen.path = location.pathname
  seen.go = (to, state) => void navigate(to, { state })
  return null
}

function serve(lit: string | null, needs: { from: string; to: string } | null) {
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
const screens = { hold: () => {}, open: () => {} }
function Screens({ own, children }: { own: boolean; children: ReactNode }) {
  const now = useLocation()
  const [held, setHeld] = useState<Location | null>(null)
  screens.hold = () => setHeld(now)
  screens.open = () => setHeld(null)
  return <Routes location={own ? undefined : (held ?? now)}>{children}</Routes>
}

/** The map as the app has it: the tree and a constellation are two routes, the home and a chapter others. `browser`: its address is the window's too. `find`: a star, and one it needs still missing. */
function mount({ newcomer = true, lighthouses = true, simple = false, from = '/map/math', browser = false, find = null as { from: string; to: string } | null } = {}) {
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

const q = (selector: string) => document.querySelector<HTMLElement>(selector)
const step = () => q('[data-guide-bubble]')?.dataset.guideBubble ?? null
const at = (id: string) => waitFor(() => expect(step()).toBe(id), { timeout: 8000 })
const press = (marker: string) => fireEvent.click(q(`[data-guide-bubble] [${marker}]`)!)
const settle = (ms = 80) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
/** Next, step by step, up to one. */
async function walkTo(id: string) {
  for (const each of ['map.tree', 'map.next', 'map.card', 'map.light', 'map.star', 'map.back', 'map.lighthouse']) {
    await at(each)
    if (each === id) return
    await settle()
    press('data-guide-next')
  }
}
/** Every other thing on the map that would talk, point or call. */
const OTHERS = '[data-cluster-landing], [data-context-tip], [data-first-landing], [data-ask-tour], [data-review-reminder="calling"], [data-start-here]'

describe('starting', () => {
  it('for a student who has started nothing: by itself on the tree, nothing else talking', async () => {
    mount()
    await at('map.tree')
    expect(q('[data-constellation-tree]')).not.toBeNull()
    expect(q('[data-carousel-card]')).toBeNull()
    expect(q('[data-tree-to-carousel]')).toBeNull()
    expect(document.querySelectorAll('[data-guide-bubble]')).toHaveLength(1)
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
    expect(q('[data-guide-bubble]')!.textContent).toContain(en.guide.steps.map.tree.title)
    expect(readGuideProgress(OWNER).started).toBe(true)
  }, 20_000)

  it('once: skipped, the landing takes over, and the next visit has no guide', async () => {
    const first = mount()
    await at('map.tree')
    press('data-guide-skip')
    await at('talk.later')
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
    press('data-guide-ok')
    await waitFor(() => expect(step()).toBeNull())
    await waitFor(() => expect(q('[data-cluster-landing]')).not.toBeNull())
    first.unmount()
    resetGuide()
    mount()
    await waitFor(() => expect(q('[data-cluster-landing]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
  }, 20_000)

  it('not for a student with progress; the star’s menu starts it, and again', async () => {
    mount({ newcomer: false })
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
    for (let time = 0; time < 2; time += 1) {
      fireEvent.click(q('[data-starmap-help-button]')!)
      await waitFor(() => expect(q('[data-guide-menu]')).not.toBeNull())
      fireEvent.click(q('[data-guide-start="map"]')!)
      await at('map.tree')
      expect(q('[data-guide-menu]')).toBeNull()
      press('data-guide-skip')
      await at('talk.later')
      press('data-guide-ok')
      await waitFor(() => expect(step()).toBeNull())
    }
    // Left on the first step: the menu continues it.
    fireEvent.click(q('[data-starmap-help-button]')!)
    await waitFor(() => expect(q('[data-guide-continue]')).not.toBeNull())
  }, 20_000)
})

describe('the primary tier (ADR 0009)', () => {
  it('has no guide: not on its path, nor on the whole sky, nor in the star’s menu', async () => {
    const path = mount({ simple: true })
    await waitFor(() => expect(q('[data-junior-map]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
    path.unmount()
    mount({ simple: true, from: '/map/math?whole=1' })
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
    expect(readGuideProgress(OWNER).started).toBe(false)
    fireEvent.click(q('[data-starmap-help-button]')!)
    await waitFor(() => expect(q('[role="dialog"]')).not.toBeNull())
    expect(q('[data-guide-menu]')).toBeNull()
  }, 20_000)
})

describe('the steps', () => {
  it('Next walks all seven, through the constellation and back, to the question; no Start pressed', async () => {
    mount()
    await walkTo('map.light')
    expect(seen.path).toMatch(/^\/map\/math\/cluster\//)
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
    press('data-guide-next')
    await at('map.star')
    expect(q('[data-star-primary]')).not.toBeNull()
    await settle()
    press('data-guide-next')
    await at('map.back')
    await settle()
    press('data-guide-next')
    await at('map.lighthouse')
    expect(seen.path).toBe('/map/math')
    // Only pointed at: the chat stays shut.
    await waitFor(() => expect(q('[data-lighthouse-toggle]')?.hasAttribute('data-guide-target')).toBe(true))
    expect(q('[data-lighthouse-guide]')).toBeNull()
    await settle()
    press('data-guide-next')
    await at('talk.ask')
    expect(readGuideProgress(OWNER).done).toEqual(['map'])
    press('data-guide-no')
    await at('talk.later')
    press('data-guide-ok')
    await waitFor(() => expect(step()).toBeNull())
  }, 40_000)

  it('is one bubble all the way, the button pressed keeping the focus, over the routes and back again', async () => {
    mount()
    await at('map.tree')
    const bubble = q('[data-guide-bubble]')!
    const button = q('[data-guide-next]')!
    button.focus()
    for (const id of ['map.next', 'map.card', 'map.light', 'map.star', 'map.back', 'map.lighthouse']) {
      await settle()
      press('data-guide-next')
      await at(id)
      expect(q('[data-guide-bubble]')).toBe(bubble)
      expect(document.activeElement).toBe(button)
    }
    // Back into the constellation: another route once more.
    press('data-guide-back')
    await at('map.back')
    expect(q('[data-guide-bubble]')).toBe(bubble)
    expect(bubble.contains(document.activeElement)).toBe(true)
  })

  it('answers a press at once; Back from a constellation’s ground is on the tree at once (#859), and Next from there goes in again', async () => {
    mount()
    await walkTo('map.light')
    await settle()
    press('data-guide-back')
    expect(q('[data-guide-bubble]')!.textContent).toContain(en.guide.steps.map.card.title)
    // The words of the card it goes to, and those only: not the ones for a card with nothing on it, while it opens.
    const bare: string[] = []
    const watch = new MutationObserver(() => {
      const text = q('[data-guide-bubble]')?.textContent ?? ''
      if (text.includes(en.guide.steps.map.card.body)) bare.push(text)
    })
    watch.observe(document.body, { subtree: true, childList: true, characterData: true })
    const been: number[] = []
    const stop = useGuideStore.subscribe(({ run }) => run?.phase === 'step' && been[been.length - 1] !== run.index && been.push(run.index))
    press('data-guide-next')
    await waitFor(() => expect(been).toEqual([2, 3]), { timeout: 8000 })
    stop()
    watch.disconnect()
    expect(bare).toEqual([])
    await at('map.light')
    await settle(200)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 3 }, coming: null, after: null })
  })

  it('the student’s own taps move it on: another planet than the next, its card, a star, the way back, the lighthouse', async () => {
    mount()
    await walkTo('map.next')
    const other = [...document.querySelectorAll<HTMLElement>('[data-tree-node]')].find((node) => node.getAttribute('aria-current') !== 'step')!
    const picked = other.dataset.treeNode!
    fireEvent.click(other)
    await at('map.card')
    expect(q('[data-tree-card]')!.dataset.treeCard).toBe(picked)
    fireEvent.click(q('[data-tree-open]')!)
    await at('map.light')
    expect(seen.path).toBe(`/map/math/cluster/${picked}`)
    // A star tapped on the canvas goes to its address, as here (jsdom draws no canvas to tap).
    const star = demoClusterMap('en').stars.find((each) => regionById(picked)!.units.includes(each.unitId))!
    act(() => seen.go(`/map/math/${picked}/${star.unitId}`))
    await at('map.star')
    await settle()
    press('data-guide-next')
    await at('map.back')
    fireEvent.click(q('[data-starmap-map-link]')!)
    await at('map.lighthouse')
    fireEvent.click(q('[data-lighthouse-toggle]')!)
    await waitFor(() => expect(useGuideStore.getState().run).toMatchObject({ phase: 'ask' }))
  }, 40_000)

  it('where there are no lighthouses, their step is passed', async () => {
    mount({ lighthouses: false })
    await walkTo('map.back')
    await settle()
    press('data-guide-next')
    await at('talk.ask')
    expect(q('[data-lighthouse-toggle]')).toBeNull()
  }, 40_000)

  it('waits as long as it takes: nothing moves by itself', async () => {
    mount()
    await at('map.tree')
    await settle(200)
    vi.useFakeTimers()
    act(() => vi.advanceTimersByTime(60_000))
    vi.useRealTimers()
    expect(step()).toBe('map.tree')
  }, 20_000)

  it('Back: each step as it was, from the constellation to the card on the tree, and to the planets', async () => {
    mount()
    await walkTo('map.star')
    await settle()
    press('data-guide-back')
    await at('map.light')
    expect(q('[data-star-card]:not([data-motion-copy])')).toBeNull()
    await settle()
    press('data-guide-back')
    await at('map.card')
    expect(seen.path).toBe('/map/math')
    await waitFor(() => expect(q('[data-tree-card]')).not.toBeNull())
    await settle()
    expect(step()).toBe('map.card')
    press('data-guide-back')
    await at('map.next')
    expect(q('[data-tree-card]')).toBeNull()
    await settle()
    press('data-guide-back')
    await at('map.tree')
    expect(q('[data-guide-bubble] [data-guide-back]')).toBeNull()
  }, 40_000)

  it('Start pressed by the student ends the stage as done, with no question', async () => {
    mount()
    await walkTo('map.star')
    fireEvent.click(q('[data-star-primary]')!)
    await waitFor(() => expect(seen.path).toMatch(/^\/chapter\//))
    expect(useGuideStore.getState().run).toBeNull()
    expect(readGuideProgress(OWNER)).toMatchObject({ done: ['map'], resume: null })
  }, 40_000)

  it('Escape skips; the focus is never taken, and a screen reader is told each step', async () => {
    mount()
    await at('map.tree')
    await settle(200)
    expect(q('[data-guide-bubble]')!.contains(document.activeElement)).toBe(false)
    await waitFor(() => expect([...document.querySelectorAll('[role="status"]')].some((line) => line.textContent?.includes(en.guide.steps.map.tree.title))).toBe(true))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await at('talk.later')
  }, 20_000)
})

describe('a screen slow to come', () => {
  /** The steps the words are of, one after the other, from here on. */
  function said() {
    const steps = [step()]
    const watch = new MutationObserver(() => step() !== steps[steps.length - 1] && steps.push(step()))
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-guide-bubble'] })
    return { steps, stop: () => watch.disconnect() }
  }
  const pass = async (ms: number) => {
    for (let gone = 0; gone < ms; gone += 500) await act(() => vi.advanceTimersByTimeAsync(500))
  }
  /** From here on screens do not come, until `arrive`; the clock is the test's. */
  function hold() {
    act(() => screens.hold())
    vi.useFakeTimers()
  }
  const arrive = () => {
    vi.useRealTimers()
    act(() => screens.open())
  }
  /** The student turns to another tab, or back to this one; `told`: the page hears of it. */
  const turnAway = (away: boolean, told = true) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => away })
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (away ? 'hidden' : 'visible') })
    if (told) act(() => void document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
  }
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    // Back to the document's own.
    Reflect.deleteProperty(document, 'hidden')
    Reflect.deleteProperty(document, 'visibilityState')
  })

  it.each([
    { from: 'map.card', way: 'next', to: 'map.light' },
    { from: 'map.light', way: 'next', to: 'map.star' },
    { from: 'map.light', way: 'back', to: 'map.card' },
    { from: 'map.back', way: 'next', to: 'map.lighthouse' },
    { from: 'map.lighthouse', way: 'back', to: 'map.back' },
  ])('the words answer the press once and stay: $from, $way', async ({ from, way, to }) => {
    mount({ browser: true })
    await walkTo(from)
    await settle()
    const words = said()
    const path = window.location.pathname
    hold()
    press(`data-guide-${way}`)
    // The address is the next screen's, the screen is not.
    expect(window.location.pathname).not.toBe(path)
    await pass(10_000)
    arrive()
    await waitFor(() => expect(useGuideStore.getState().coming).toBeNull(), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual([from, to])
  }, 40_000)

  it.each(['next', 'back'])('%s pressed meanwhile neither goes there again nor moves the run', async (way) => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    const clicks = vi.fn()
    q('[data-starmap-map-link]')!.addEventListener('click', clicks)
    const been: number[] = []
    const stop = useGuideStore.subscribe(({ run }) => run?.phase === 'step' && been[been.length - 1] !== run.index && been.push(run.index))
    const entries = window.history.length
    hold()
    press('data-guide-next')
    await pass(3000)
    press(`data-guide-${way}`)
    // Past where the words used to go back, and the press was done on the step before.
    await pass(6000)
    expect(clicks).toHaveBeenCalledTimes(1)
    expect(window.history.length).toBe(entries + 1)
    arrive()
    await waitFor(() => expect(been).toEqual([5, 6]), { timeout: 8000 })
    await settle(200)
    stop()
    // Too long ago to be done now.
    expect(been).toEqual([5, 6])
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null, after: null })
  }, 40_000)

  it('that never comes gives the words back in the end', async () => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    hold()
    press('data-guide-next')
    await pass(25_000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    arrive()
    await at('map.lighthouse')
  }, 40_000)

  /** Sent to a star by Ask while the guide is up, one it needs missing: the path there is on the whole subject. Zoomed in, the student is in a constellation at the subject's own address. */
  async function closeOnAFoundPath() {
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
  async function holdFrames() {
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

  it('the words answer once and stay where the address does too: the map only flies there, slowly', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run } = await holdFrames()
    press('data-guide-next')
    expect(window.location.pathname).toBe('/map/math')
    await pass(10_000)
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it('Back too, the address the same: the words answer once and stay while the map flies there, slowly', async () => {
    await closeOnAFoundPath()
    press('data-guide-back')
    await at('map.light')
    await settle()
    expect(window.location.pathname).toBe('/map/math')
    const words = said()
    const { run } = await holdFrames()
    press('data-guide-back')
    expect(window.location.pathname).toBe('/map/math')
    await pass(10_000)
    expect(q('[data-constellation-tree]')).toBeNull()
    expect(step()).toBe('map.card')
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 2 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.light', 'map.card'])
  }, 40_000)

  it('the address the same and the map there, the page around it still to come: the words stay', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    // In one act nothing drawn by React comes before its end, as on a device busy with the page.
    await act(async () => {
      draw()
      draw(10_000)
      await vi.advanceTimersByTimeAsync(4500)
      expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: 6 })
      expect(q('[data-constellation-tree]')).toBeNull()
    })
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it('the address the same, the flight stopped by the student’s hand: the words are back soon, and stay', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run } = await holdFrames()
    press('data-guide-next')
    expect(liveMap()!.moving()).toBe(true)
    await pass(1000)
    fireEvent.wheel(q('[data-starmap-stage]')!, { deltaY: -120, ctrlKey: true, clientX: 640, clientY: 388 })
    await pass(2500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(4000)
    expect(step()).toBe('map.back')
    expect(liveMap()!.moving()).toBe(false)
    run()
    await settle(1000)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse', 'map.back'])
    expect(window.location.pathname).toBe('/map/math')
  }, 40_000)

  it('the address the same, a flight that never ends gives the words back in the end', async () => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    expect(window.location.pathname).toBe('/map/math')
    await pass(19_000)
    expect(step()).toBe('map.lighthouse')
    await pass(2000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    run()
  }, 40_000)

  it('the address the same and the map at rest, the press led nowhere: the words are back soon', async () => {
    await closeOnAFoundPath()
    const stay = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', stay, true)
    press('data-guide-next')
    expect(step()).toBe('map.lighthouse')
    await pass(3500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    link.removeEventListener('click', stay, true)
  }, 40_000)

  it('the address the same, the tab left while the map flies there: the words stay, and are answered once', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    expect(liveMap()!.moving()).toBe(true)
    await pass(1000)
    turnAway(true)
    await pass(25_000)
    expect(step()).toBe('map.lighthouse')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: 6 })
    turnAway(false)
    // The flight's clock went on: the first frame back is its last.
    act(() => draw(26_000))
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it('the press led nowhere and the tab left: the words are back soon after the student is, and stay', async () => {
    await closeOnAFoundPath()
    const stay = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    const words = said()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', stay, true)
    press('data-guide-next')
    await pass(1000)
    turnAway(true)
    await pass(30_000)
    expect(step()).toBe('map.lighthouse')
    turnAway(false)
    // The second before counts.
    await pass(2500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse', 'map.back'])
    link.removeEventListener('click', stay, true)
  }, 40_000)

  it('the press led nowhere and the tab left, the page never told the student is back: the words are back all the same, and stay', async () => {
    await closeOnAFoundPath()
    const stay = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    const words = said()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', stay, true)
    press('data-guide-next')
    await pass(1000)
    turnAway(true)
    await pass(30_000)
    expect(step()).toBe('map.lighthouse')
    // As a page thawed or out of the back/forward cache may be: visible, and no event for it.
    turnAway(false, false)
    await pass(8000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse', 'map.back'])
    link.removeEventListener('click', stay, true)
  }, 40_000)

  it('that comes while the tab is left: the words are answered once, and stay when the student is back', async () => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    const words = said()
    hold()
    press('data-guide-next')
    expect(window.location.pathname).toBe('/map/math')
    await pass(1000)
    turnAway(true)
    await pass(10_000)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: 6 })
    arrive()
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    vi.useFakeTimers()
    turnAway(false)
    await pass(10_000)
    vi.useRealTimers()
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null })
  }, 40_000)

  it('a flight that never ends, the tab left on the way: only the time on the page counts, and gives the words back in the end', async () => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    await pass(5000)
    turnAway(true)
    await pass(30_000)
    turnAway(false)
    await pass(14_500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    run()
  }, 40_000)

  /** The press for the lighthouses leads nowhere: the address the same, the map at rest. The clock is the test's. */
  async function ledNowhere() {
    await closeOnAFoundPath()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    q('[data-starmap-map-link]')!.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
    }, true)
    press('data-guide-next')
    expect(step()).toBe('map.lighthouse')
  }

  it.each([3000, 1000])('the press led nowhere, the tab left for a second after every %i ms: the words are back as soon, and stay', async (stay) => {
    await ledNowhere()
    let onPage = 0
    while (step() === 'map.lighthouse' && onPage < 60_000) {
      await pass(500)
      onPage += 500
      if (onPage % stay > 0) continue
      turnAway(true)
      await pass(1000)
      turnAway(false)
    }
    expect(onPage).toBeGreaterThanOrEqual(4000)
    expect(onPage).toBeLessThanOrEqual(6000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    expect(step()).toBe('map.back')
  }, 40_000)

  it('a flight that never ends, the tab left again and again: given up after as long on the page as without', async () => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    for (const stay of [5000, 4500, 3000]) {
      await pass(stay)
      turnAway(true)
      await pass(10_000)
      turnAway(false)
    }
    await pass(6500)
    expect(step()).toBe('map.lighthouse')
    await pass(1500)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    run()
  }, 40_000)

  it.each([3900, 19_900])('the tab left %i ms into the flight, just before a look: back, the map has time for its first frame, and the words are answered once', async (stay) => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    await act(() => vi.advanceTimersByTimeAsync(stay))
    turnAway(true)
    await pass(30_000)
    turnAway(false)
    await pass(1000)
    expect(step()).toBe('map.lighthouse')
    act(() => draw(31_000))
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it.each([2, 4, 6])('the time for the flight all but over and the tab left %i times, the first just before it is, a moment on the page between: the words are answered once', async (times) => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    await act(() => vi.advanceTimersByTimeAsync(19_900))
    for (let left = 1; left <= times; left += 1) {
      turnAway(true)
      await pass(5000)
      turnAway(false)
      // No frame in it yet: the last time it is on its way.
      await act(() => vi.advanceTimersByTimeAsync(600))
    }
    act(() => draw(60_000))
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  /** The time on the page until the words are back, the tab left for a second after every `stay` ms of it. */
  async function onPageUntilBack(stay: number, told: boolean) {
    let onPage = 0
    while (step() === 'map.lighthouse' && onPage < 60_000) {
      await pass(stay)
      onPage += stay
      if (step() !== 'map.lighthouse') break
      turnAway(true, told)
      await pass(1000)
      turnAway(false, told)
    }
    return onPage
  }

  it.each([
    { stay: 500, told: true, frames: true },
    { stay: 500, told: false, frames: true },
    { stay: 500, told: false, frames: false },
    { stay: 1000, told: false, frames: false },
  ])('the press led nowhere, a second away after every $stay ms (told: $told, frames: $frames): back within five on the page, and stay', async ({ stay, told, frames }) => {
    await ledNowhere()
    if (!frames) vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
    const onPage = await onPageUntilBack(stay, told)
    expect(onPage).toBeGreaterThanOrEqual(4000)
    expect(onPage).toBeLessThanOrEqual(5000)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    expect(step()).toBe('map.back')
  }, 40_000)

  it('the press led nowhere, the student back and no frame ever after: the words are back within five seconds on the page', async () => {
    await ledNowhere()
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
    await act(() => vi.advanceTimersByTimeAsync(3900))
    turnAway(true)
    await pass(10_000)
    turnAway(false)
    await act(() => vi.advanceTimersByTimeAsync(1100))
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
  }, 40_000)

  it.each([
    { stay: 500, told: true },
    { stay: 500, told: false },
    { stay: 1000, told: true },
  ])('a flight that never ends, a second away after every $stay ms (told: $told): the words are back within twenty-five on the page, and stay', async ({ stay, told }) => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    const onPage = await onPageUntilBack(stay, told)
    expect(onPage).toBeGreaterThanOrEqual(20_000)
    expect(onPage).toBeLessThanOrEqual(25_000)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    expect(step()).toBe('map.back')
    run()
  }, 40_000)

  it.each([true, false])('the press led nowhere, the tab left for a minute: none of it counts (the page told of the return: %s)', async (told) => {
    await ledNowhere()
    await pass(1000)
    turnAway(true)
    await pass(60_000)
    turnAway(false, told)
    await pass(2500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
  }, 40_000)

  it('a press that led nowhere gives them back soon, drops what was pressed meanwhile, and can be pressed again', async () => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    const clicks = vi.fn((event: Event) => event.preventDefault())
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', clicks, true)
    vi.useFakeTimers()
    press('data-guide-next')
    expect(step()).toBe('map.lighthouse')
    await pass(2000)
    press('data-guide-next')
    await pass(2500)
    expect(step()).toBe('map.back')
    expect(clicks).toHaveBeenCalledTimes(1)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null, after: null })
    vi.useRealTimers()
    link.removeEventListener('click', clicks, true)
    press('data-guide-next')
    await at('map.lighthouse')
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }))
  }, 40_000)
})

describe('the run stays', () => {
  it('through another page and back, on the step it was on', async () => {
    mount()
    await walkTo('map.next')
    act(() => seen.go('/elsewhere'))
    await waitFor(() => expect(q('[data-elsewhere]')).not.toBeNull())
    expect(step()).toBeNull()
    act(() => seen.go('/map/math'))
    await at('map.next')
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
  }, 40_000)

  it('after a reload the menu goes on where the student left off', async () => {
    writeGuideProgress(OWNER, { done: [], started: true, resume: { stage: 'map', index: 1 } })
    mount({ newcomer: false })
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull())
    fireEvent.click(q('[data-starmap-help-button]')!)
    await waitFor(() => expect(q('[data-guide-continue]')).not.toBeNull())
    fireEvent.click(q('[data-guide-continue]')!)
    await at('map.next')
  }, 20_000)
})
