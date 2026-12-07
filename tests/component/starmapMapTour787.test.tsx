/*
 * The newcomer's hands-on map tour (#787): before the landing's bubble, the
 * student is walked through the map's two modes by doing them once.
 *
 *   A. the steps as a pure machine: the demonstration moves on by itself or
 *      with a zoom, zooming in is free exploration, 5 s there (paused while
 *      back out) brings the overview cue, back at the whole view ends it;
 *      Skip from anywhere;
 *   B. the hook on a clock: the demonstration's timer, the 5 s timer and its
 *      pause, Escape, shown once per account, ended by the landing ending;
 *   C. the drawing: decorative and out of the way of taps, reduced motion
 *      still; Murmi's bubble per step, mouse or touch words, Skip inside it,
 *      one announcement, inside the map and clear of its cue and the zoom
 *      buttons at 375 and 1054 px;
 *   D. on the real route: for a newcomer on a sky of clusters, the landing's
 *      ring on and its bubble held until the tour ends; Skip; the whole walk
 *      by the zoom buttons, after which the zoom hint's lines count as learnt;
 *      for a returning student too, in place of the clusters' hint, which is
 *      remembered however the tour ends; the hint only for an account that
 *      has had the tour; never on a sky without clusters.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { readDemoStarMap } from '@/dev/demo/sky/source'
import { SURFACES } from '@/dev/preview/surfaces'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import type { StarMap } from '@/features/starmap/model/starMap'
import { MapTour, PINCH_REACH, pinchSpot, tourSpot, useMapTour, WHEEL_CUE, wheelSpot, type ShownMapTourStep } from '@/features/starmap/onboarding/MapTour'
import { MAP_TOUR_TIMING, mapTourReducer, startMapTour, type MapTourEvent, type MapTourState } from '@/features/starmap/onboarding/mapTourSteps'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import itLocale from '@/i18n/locales/it/starmap.json'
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

const OWNER = 'u-787'
/** The newcomer's recommended star: the first of Geometry's main line. */
const START = 'geometrie-ebene-figuren-und-vielecke'

const originalMatchMedia = window.matchMedia
function emulate({ touch = false, reduced = false } = {}) {
  window.matchMedia = ((query: string) => ({
    matches: (query.includes('pointer: coarse') && touch) || (query.includes('prefers-reduced-motion') && reduced),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as never
}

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
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.matchMedia = originalMatchMedia
  localStorage.clear()
  sessionStorage.clear()
})

// ---------------------------------------------------------------- A. the machine

describe('A. the steps', () => {
  const run = (events: MapTourEvent[], from: MapTourState = startMapTour()) => events.reduce(mapTourReducer, from)
  const zoomIn: MapTourEvent = { type: 'view', wholeView: false }
  const zoomOut: MapTourEvent = { type: 'view', wholeView: true }
  const tick = (ms: number): MapTourEvent => ({ type: 'tick', ms })

  it('starts on the cluster demonstration, which moves on to the zoom cue once played', () => {
    expect(startMapTour().step).toBe('cluster')
    expect(run([{ type: 'demoPlayed' }]).step).toBe('zoom')
    // The demonstration played again later changes nothing.
    expect(run([{ type: 'demoPlayed' }, { type: 'demoPlayed' }]).step).toBe('zoom')
  })

  it('a zoom in during the demonstration or the zoom cue is free exploration at once', () => {
    expect(run([zoomIn]).step).toBe('explore')
    expect(run([{ type: 'demoPlayed' }, zoomIn]).step).toBe('explore')
    // Started already zoomed in: free exploration.
    expect(startMapTour(false).step).toBe('explore')
  })

  it('5 s zoomed in brings the overview cue; time before that, or on other steps, does not', () => {
    expect(run([tick(MAP_TOUR_TIMING.exploreMs)]).step).toBe('cluster')
    const exploring = run([zoomIn, tick(MAP_TOUR_TIMING.exploreMs - 1)])
    expect(exploring.step).toBe('explore')
    expect(run([tick(1)], exploring).step).toBe('overview')
  })

  it('back at the whole view too early: the zoom cue again, the time kept (the timer pauses)', () => {
    const left = run([zoomIn, tick(3000), zoomOut])
    expect(left).toMatchObject({ step: 'zoom', exploredMs: 3000 })
    // Time at the whole view does not count.
    expect(run([tick(10_000)], left)).toMatchObject({ step: 'zoom', exploredMs: 3000 })
    const back = run([zoomIn], left)
    expect(back.step).toBe('explore')
    expect(run([tick(1999)], back).step).toBe('explore')
    expect(run([tick(2000)], back).step).toBe('overview')
  })

  it('back at the whole view from the overview cue ends it, walked to the end', () => {
    const overview = run([zoomIn, tick(MAP_TOUR_TIMING.exploreMs)])
    // Zooming further in on the overview cue changes nothing.
    expect(run([zoomIn], overview).step).toBe('overview')
    expect(run([zoomOut], overview)).toMatchObject({ step: 'done', ended: 'finished' })
  })

  it('Skip ends it from every step; once over, nothing moves it', () => {
    const steps = [startMapTour(), run([{ type: 'demoPlayed' }]), run([zoomIn]), run([zoomIn, tick(MAP_TOUR_TIMING.exploreMs)])]
    expect(steps.map((state) => state.step)).toEqual(['cluster', 'zoom', 'explore', 'overview'])
    for (const state of steps) expect(run([{ type: 'skip' }], state)).toMatchObject({ step: 'done', ended: 'skipped' })
    const done = run([{ type: 'skip' }])
    expect(run([zoomIn, zoomOut, { type: 'demoPlayed' }, tick(9999)], done)).toBe(done)
  })
})

// ---------------------------------------------------------------- B. the hook

describe('B. the hook on a clock', () => {
  beforeEach(() => vi.useFakeTimers())

  function tour(eligible = true, onFinished = vi.fn()) {
    const hook = renderHook((props: { eligible: boolean }) => useMapTour(OWNER, { eligible: props.eligible, onFinished }), { initialProps: { eligible } })
    return { ...hook, onFinished }
  }

  it('the demonstration moves on by itself after about two rounds', () => {
    const { result } = tour()
    expect(result.current.step).toBe('cluster')
    act(() => vi.advanceTimersByTime(MAP_TOUR_TIMING.demoMs - 100))
    expect(result.current.step).toBe('cluster')
    act(() => vi.advanceTimersByTime(100))
    expect(result.current.step).toBe('zoom')
    // It waits for the student's zoom, however long.
    act(() => vi.advanceTimersByTime(60_000))
    expect(result.current.step).toBe('zoom')
  })

  it('5 s of free exploration, paused while back at the whole view, then the overview cue; back out ends it, remembered and learnt', () => {
    const { result, onFinished } = tour()
    act(() => result.current.view(false))
    expect(result.current.step).toBe('explore')
    act(() => vi.advanceTimersByTime(3000))
    act(() => result.current.view(true))
    expect(result.current.step).toBe('zoom')
    act(() => vi.advanceTimersByTime(20_000))
    act(() => result.current.view(false))
    expect(result.current.step).toBe('explore')
    act(() => vi.advanceTimersByTime(1750))
    expect(result.current.step).toBe('explore')
    act(() => vi.advanceTimersByTime(250))
    expect(result.current.step).toBe('overview')
    expect(shownBefore('mapTour', OWNER)).toBe(false)
    act(() => result.current.view(true))
    expect(result.current.step).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(onFinished).toHaveBeenCalledTimes(1)
  })

  it('Skip, or Escape, ends it: remembered, but not counted as learnt', () => {
    const skipped = tour()
    act(() => skipped.result.current.skip())
    expect(skipped.result.current.step).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(skipped.onFinished).not.toHaveBeenCalled()
    skipped.unmount()

    localStorage.clear()
    const escaped = tour()
    act(() => vi.advanceTimersByTime(MAP_TOUR_TIMING.demoMs))
    expect(escaped.result.current.step).toBe('zoom')
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(escaped.result.current.step).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(escaped.onFinished).not.toHaveBeenCalled()
  })

  it('once per account: not again once shown, another account sees its own', () => {
    markShown('mapTour', OWNER)
    expect(tour().result.current.step).toBeNull()
    expect(renderHook(() => useMapTour('someone-else', { eligible: true })).result.current.step).toBe('cluster')
  })

  it('waits until eligible, and nothing counts before; once it ran, the landing ending another way ends it, remembered', () => {
    const { result, rerender, onFinished } = tour(false)
    expect(result.current.step).toBeNull()
    act(() => vi.advanceTimersByTime(MAP_TOUR_TIMING.demoMs * 3))
    expect(shownBefore('mapTour', OWNER)).toBe(false)
    rerender({ eligible: true })
    expect(result.current.step).toBe('cluster')
    // The student tapped the cluster themselves: its route opens, the landing is over.
    rerender({ eligible: false })
    expect(result.current.step).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(onFinished).not.toHaveBeenCalled()
    rerender({ eligible: true })
    expect(result.current.step).toBeNull()
  })

  it('onEnded comes once however it ends: walked, skipped, or left; and seen says it is remembered', () => {
    const endings: Array<(hook: { result: { current: ReturnType<typeof useMapTour> }; rerender: (props: { eligible: boolean }) => void }) => void> = [
      ({ result }) => {
        act(() => result.current.view(false))
        act(() => vi.advanceTimersByTime(MAP_TOUR_TIMING.exploreMs))
        act(() => result.current.view(true))
      },
      ({ result }) => act(() => result.current.skip()),
      ({ rerender }) => rerender({ eligible: false }),
    ]
    for (const end of endings) {
      localStorage.clear()
      const onEnded = vi.fn()
      const hook = renderHook((props: { eligible: boolean }) => useMapTour(OWNER, { eligible: props.eligible, onEnded }), { initialProps: { eligible: true } })
      expect(hook.result.current.seen).toBe(false)
      end(hook)
      expect(hook.result.current.step).toBeNull()
      expect(hook.result.current.seen).toBe(true)
      expect(onEnded).toHaveBeenCalledTimes(1)
      hook.unmount()
    }
  })

  it('works with storage that throws: it runs, and ends', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { result } = tour()
    expect(result.current.step).toBe('cluster')
    act(() => result.current.skip())
    expect(result.current.step).toBeNull()
  })
})

// ---------------------------------------------------------------- C. the drawing

describe('C. the drawing, and Murmi saying it', () => {
  const spots: Record<string, { x: number; y: number; size: number }> = {
    geometry: { x: 400, y: 300, size: 120 },
    a: { x: 640, y: 390, size: 6 },
    b: { x: 720, y: 420, size: 6 },
  }
  const locate = (id: string) => spots[id] ?? null
  const bubble = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-map-tour-bubble]')
  /** Placed and shown: MurmiBubble shows itself once its spot is on screen and still. */
  const shown = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-map-tour-bubble] aside[style*="visible"]')
  /** What is said to a screen reader now: every status line with words in it. */
  const said = () => screen.queryAllByRole('status').map((line) => line.textContent ?? '').filter((text) => text.length > 0)

  function draw(step: ShownMapTourStep, { wholeView = step === 'cluster' || step === 'zoom', onView = vi.fn(), onSkip = vi.fn() } = {}) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(776)
    const view = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-starmap-stage>
            <MapTour step={step} clusterId="geometry" stars={['a', 'b']} locate={locate} wholeView={wholeView} onView={onView} onSkip={onSkip} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    return { ...view, onView, onSkip }
  }

  it('the cluster step: a ghost pointer and a tap ripple at the landing cluster, decorative, taking no tap', () => {
    emulate()
    const { container } = draw('cluster')
    const cue = container.querySelector<HTMLElement>('[data-map-tour-cue="cluster"]')!
    expect(cue.getAttribute('aria-hidden')).toBe('true')
    expect(cue.closest('[data-map-tour]')!.className).toContain('pointer-events-none')
    // Not an overlay control: a tap there still reaches the map.
    expect(cue.closest('[data-starmap-overlay]')).toBeNull()
    expect((cue.querySelector('[data-map-tour-ghost]')!.parentElement as HTMLElement).style.transform).toBe('translate(400px, 300px)')
    expect(cue.querySelector('[data-map-tour-ripple]')).not.toBeNull()
    expect(cue.hasAttribute('data-map-tour-motion')).toBe(true)
    // No words in the drawing: Murmi's bubble has them.
    expect(cue.textContent).toBe('')
  })

  it('one Murmi bubble per step, its title and the mouse’s or the finger’s line, said once to a screen reader', async () => {
    for (const touch of [false, true]) {
      for (const step of ['cluster', 'zoom', 'explore', 'overview'] as const) {
        emulate({ touch })
        const { container, unmount } = draw(step)
        expect(container.querySelectorAll('[data-map-tour-bubble]').length, step).toBe(1)
        await waitFor(() => expect(shown(container), `${step} ${touch}`).not.toBeNull())
        const box = bubble(container)!
        expect(box.querySelector('h2')!.textContent).toBe(en.mapTour.bubble[step].title)
        expect(box.textContent).toContain(en.mapTour.bubble[step][touch ? 'bodyTouch' : 'body'])
        // Murmi, as on the landing.
        expect(box.querySelector('aside')!.getAttribute('aria-labelledby')).toBe(box.querySelector('h2')!.id)
        // One announcement: the bubble's, the step's longer sentence; nothing else speaks.
        expect(said(), `${step} ${touch}`).toEqual([en.mapTour.say[touch ? (`${step}Touch` as const) : step]])
        // Never stepped aside: the tour runs zoomed in too.
        expect(box.hasAttribute('data-away')).toBe(false)
        unmount()
      }
    }
  })

  it('Skip is a real button inside the bubble, with the step dots; it ends the tour, and so does Escape', async () => {
    emulate()
    const skipped = draw('zoom')
    await waitFor(() => expect(shown(skipped.container)).not.toBeNull())
    const skip = screen.getByRole('button', { name: en.mapTour.skip })
    expect(bubble(skipped.container)!.contains(skip)).toBe(true)
    skip.focus()
    expect(skip).toHaveFocus()
    // Four dots say how far along it is, without words; the second is lit.
    const dots = bubble(skipped.container)!.querySelectorAll<HTMLElement>('[data-map-tour-dot]')
    expect(dots.length).toBe(4)
    expect(dots[0].closest('[aria-hidden="true"]')).not.toBeNull()
    expect(dots[1].className).toContain('--lit')
    // No separate pill any more.
    expect(skipped.container.querySelector('[data-map-tour-pill]')).toBeNull()
    fireEvent.click(skip)
    await waitFor(() => expect(skipped.onSkip).toHaveBeenCalledTimes(1))
    skipped.unmount()

    const escaped = draw('explore')
    await waitFor(() => expect(shown(escaped.container)).not.toBeNull())
    // Murmi listens for Escape once it has arrived (its effect after the frame that placed it).
    await act(async () => {})
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(escaped.onSkip).toHaveBeenCalledTimes(1))
  })

  it('the zoom and overview steps: a mouse wheel with a mouse, a pinch on touch; the data the zoom button pulse reads', () => {
    emulate()
    const mouse = draw('zoom')
    expect(mouse.container.querySelector('[data-map-tour-wheel="up"]')).not.toBeNull()
    expect(mouse.container.querySelector('[data-map-tour="zoom"]')).not.toBeNull()
    mouse.unmount()
    emulate({ touch: true })
    const finger = draw('overview', { wholeView: false })
    expect(finger.container.querySelector('[data-map-tour-pinch="in"]')).not.toBeNull()
    expect(finger.container.querySelector('[data-map-tour="overview"]')).not.toBeNull()
  })

  type Rect = [number, number, number, number]
  /** `cluster`: where the landing cluster is drawn, in place of the tests' own. */
  type Layout = { stage: [number, number]; zoomIn: Rect; zoomOut: Rect; bubble: [number, number]; cluster?: { x: number; y: number; size: number } }

  /** The tour laid out on a stage with the map's zoom pair: each rectangle by what the element is. */
  function drawOnStage(step: ShownMapTourStep, layout: Layout) {
    const [width, height] = layout.stage
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
    // Murmi's bubble as tall and wide as drawn; it measures itself to place itself.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'ASIDE' ? layout.bubble[0] : 0
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'ASIDE' ? layout.bubble[1] : 0
    })
    const group: Rect = [layout.zoomIn[0], layout.zoomIn[1], layout.zoomOut[2], layout.zoomOut[3]]
    // Murmi's bubble where it put itself.
    const asideBox = (aside: HTMLElement): Rect => {
      const at = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(aside.style.transform)
      if (!at) return [0, 0, 0, 0]
      const [x, y] = [Number(at[1]), Number(at[2])]
      const wide = aside.style.width ? parseFloat(aside.style.width) : layout.bubble[0]
      return [x, y, x + wide, y + layout.bubble[1]]
    }
    const where = layout.cluster ? (id: string) => (id === 'geometry' ? layout.cluster! : locate(id)) : locate
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const zoom = this.getAttribute('data-zoom-button')
      const box: Rect =
        zoom === 'in'
          ? layout.zoomIn
          : zoom === 'out'
            ? layout.zoomOut
            : this.hasAttribute('data-zoom-group')
              ? group
              : this.tagName === 'ASIDE'
                ? asideBox(this)
              : this.hasAttribute('data-map-tour') || this.hasAttribute('data-map-tour-bubble') || this.hasAttribute('data-starmap-stage')
                ? [0, 0, width, height]
                : [0, 0, 0, 0]
      const [left, top, right, bottom] = box
      return { left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) } as DOMRect
    })
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-starmap-stage>
            <MapTour step={step} clusterId="geometry" stars={['a', 'b']} locate={where} wholeView={step === 'zoom'} onView={vi.fn()} onSkip={vi.fn()} />
            {/* The map's zoom pair: one of its controls, which Murmi's bubble keeps clear of. */}
            <div data-starmap-overlay data-zoom-group>
              <button type="button" data-zoom-button="in" aria-label="Zoom in" />
              <button type="button" data-zoom-button="out" aria-label="Zoom out" />
            </div>
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
  }
  /** Wide, 1054 px: the zoom pair bottom right. */
  const WIDE: Layout = { stage: [1054, 776], zoomIn: [998, 698, 1030, 730], zoomOut: [998, 732, 1030, 764], bubble: [320, 130] }
  /** A 375 x 812 phone, the landing cluster in its upper half (as the preview's Geometry). */
  const PHONE: Layout = { stage: [375, 700], zoomIn: [319, 610, 359, 646], zoomOut: [319, 648, 359, 684], bubble: [343, 130], cluster: { x: 190, y: 250, size: 140 } }
  const cueAt = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-map-tour-anchor]')!
  /** Where Murmi's bubble was put: its box, from its transform and measured size. */
  async function bubbleBox(container: HTMLElement, layout: Layout) {
    const aside = await waitFor(() => {
      const found = shown(container)
      expect(found).not.toBeNull()
      return found!
    })
    const [, x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(aside.style.transform)!.map(Number)
    const width = aside.style.width ? parseFloat(aside.style.width) : layout.bubble[0]
    return { x0: x, y0: y, x1: x + width, y1: y + layout.bubble[1], side: aside.dataset.side }
  }
  const overlaps = (a: { x0: number; y0: number; x1: number; y1: number }, [left, top, right, bottom]: Rect) => a.x0 < right && a.x1 > left && a.y0 < bottom && a.y1 > top

  it('with a mouse, the wheel stands just left of the zoom button it means, level with it, never at the centre', () => {
    emulate()
    const zoom = drawOnStage('zoom', WIDE)
    expect(cueAt(zoom.container).dataset.mapTourAnchor).toBe('zoom-button')
    expect(cueAt(zoom.container).style.transform).toBe(`translate(${998 - WHEEL_CUE.gap}px, 714px)`)
    expect(zoom.container.querySelector('[data-map-tour-wheel="up"]')!.className).toContain('map-tour-wheel-beside')
    // Large enough to read: a 46 px mouse.
    expect(zoom.container.querySelector('.lucide-mouse')!.getAttribute('width')).toBe('46')
    zoom.unmount()
    const overview = drawOnStage('overview', WIDE)
    expect(cueAt(overview.container).style.transform).toBe(`translate(${998 - WHEEL_CUE.gap}px, 748px)`)
    expect(overview.container.querySelector('[data-map-tour-wheel="down"]')).not.toBeNull()
  })

  it('on touch the pinch stays over the map’s middle', () => {
    emulate({ touch: true })
    const { container } = drawOnStage('zoom', WIDE)
    expect(cueAt(container).dataset.mapTourAnchor).toBe('centre')
    expect(cueAt(container).style.transform).toBe('translate(527px, 388px)')
    expect(container.querySelector('[data-map-tour-pinch="out"]')).not.toBeNull()
  })

  it('at 1054 px, Murmi stands inside the map, clear of the zoom buttons and of the cue it names', async () => {
    for (const [step, touch] of [['zoom', false], ['overview', false], ['zoom', true], ['explore', false], ['cluster', false]] as const) {
      emulate({ touch })
      const { container, unmount } = drawOnStage(step, WIDE)
      const at = await bubbleBox(container, WIDE)
      const label = `${step} ${touch ? 'touch' : 'mouse'}`
      expect(at.x0, label).toBeGreaterThanOrEqual(0)
      expect(at.y0, label).toBeGreaterThanOrEqual(0)
      expect(at.x1, label).toBeLessThanOrEqual(1054)
      expect(at.y1, label).toBeLessThanOrEqual(776)
      expect(overlaps(at, WIDE.zoomIn), label).toBe(false)
      expect(overlaps(at, WIDE.zoomOut), label).toBe(false)
      // The cue: the spot Murmi stands by, which the bubble keeps clear of.
      if (step !== 'cluster') {
        const cue = tourSpot(step, touch, { width: 1054, height: 776, wheel: touch ? null : wheelSpot({ left: 998, top: step === 'zoom' ? 698 : 732, right: 1030, bottom: step === 'zoom' ? 730 : 764 }), hover: null })!
        const half = cue.size / 2
        expect(overlaps(at, [cue.x - half, cue.y - half, cue.x + half, cue.y + half]), label).toBe(false)
      } else {
        expect(overlaps(at, [400 - 43, 300 - 43, 400 + 43, 300 + 43]), label).toBe(false)
      }
      unmount()
    }
  })

  it('at 375 px, Murmi docks across the map, inside it and clear of the zoom buttons', async () => {
    // (The landing cluster of these tests lies off a phone's screen: the steps whose cue is on it.)
    for (const [step, touch] of [['zoom', true], ['overview', false], ['explore', true]] as const) {
      emulate({ touch })
      const { container, unmount } = drawOnStage(step, PHONE)
      const at = await bubbleBox(container, PHONE)
      const label = `${step} ${touch ? 'touch' : 'mouse'}`
      expect(at.side, label).toMatch(/^docked/)
      expect(at.x0, label).toBeGreaterThanOrEqual(0)
      expect(at.x1, label).toBeLessThanOrEqual(375)
      expect(at.y0, label).toBeGreaterThanOrEqual(0)
      expect(at.y1, label).toBeLessThanOrEqual(700)
      expect(overlaps(at, PHONE.zoomIn), label).toBe(false)
      expect(overlaps(at, PHONE.zoomOut), label).toBe(false)
      unmount()
    }
  })

  it('at 375 px, every step keeps Murmi in the same bottom slot; the landing ring stays clear, and the pinch moves up out of its way', async () => {
    const ring: Rect = [190 - 70, 250 - 70, 190 + 70, 250 + 70]
    const slots: number[] = []
    for (const [step, touch] of [['cluster', true], ['zoom', true], ['explore', true], ['overview', true]] as const) {
      emulate({ touch })
      const { container, unmount } = drawOnStage(step, PHONE)
      const at = await bubbleBox(container, PHONE)
      const label = `${step} ${touch ? 'touch' : 'mouse'}`
      expect(at.side, label).toBe('docked-bottom')
      slots.push(at.y0)
      // Never over the landing cluster's gold ring.
      expect(overlaps(at, ring), label).toBe(false)
      if (touch && (step === 'zoom' || step === 'overview')) {
        // The pinch, wholly between the switcher row and the bubble.
        await waitFor(() => {
          const [, , y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(cueAt(container).style.transform)!.map(Number)
          expect(y + PINCH_REACH.half, label).toBeLessThanOrEqual(at.y0)
          expect(y - PINCH_REACH.half, label).toBeGreaterThanOrEqual(PINCH_REACH.top)
        })
      }
      unmount()
    }
    // The same slot on every step.
    expect(new Set(slots).size).toBe(1)
  })

  it('where the pinch goes on a phone, as a rule: the middle when there is room, above the bubble when not, squeezed halfway', () => {
    expect(pinchSpot({ width: 1054, height: 776, bubbleTop: 300 })).toEqual({ x: 527, y: 388 })
    expect(pinchSpot({ width: 375, height: 700, bubbleTop: null })).toEqual({ x: 187.5, y: 350 })
    expect(pinchSpot({ width: 375, height: 700, bubbleTop: 520 })).toEqual({ x: 187.5, y: 350 })
    expect(pinchSpot({ width: 375, height: 700, bubbleTop: 400 })).toEqual({ x: 187.5, y: 400 - PINCH_REACH.gap - PINCH_REACH.half })
    expect(pinchSpot({ width: 375, height: 700, bubbleTop: 200 })).toEqual({ x: 187.5, y: (PINCH_REACH.top + 200) / 2 })
    // Docked, a touch zoom cue lets Murmi keep the bottom: its spot is a point at the top.
    expect(tourSpot('zoom', true, { width: 375, height: 700, wheel: null, hover: null })).toEqual({ x: 187.5, y: 0, size: 0 })
  })

  it('what Murmi stands by, as a rule: the wheel cue’s box, the pinch with its arrows, the hovered stars', () => {
    expect(wheelSpot({ left: 998, top: 732, right: 1030, bottom: 764 })).toEqual({ x: 984, y: 748 })
    const wheel = { x: 984, y: 714 }
    const base = { width: 1054, height: 776, wheel, hover: null }
    expect(tourSpot('zoom', false, base)).toEqual({ x: 984 - WHEEL_CUE.width / 2, y: 714 - 12.5, size: WHEEL_CUE.width + 24 })
    expect(tourSpot('overview', false, base)!.y).toBe(714 + 12.5)
    expect(tourSpot('zoom', true, base)).toEqual({ x: 527, y: 388, size: 150 })
    expect(tourSpot('explore', false, { ...base, hover: [{ x: 500, y: 400 }, { x: 560, y: 480 }] })).toEqual({ x: 530, y: 440, size: 160 })
    expect(tourSpot('explore', false, base)).toEqual({ x: 527, y: 388, size: 120 })
    expect(tourSpot('zoom', false, { ...base, width: 0 })).toBeNull()
  })

  it('the explore step: ripples from the centre and a ghost hovering the two stars nearest it, a ring at each', () => {
    emulate()
    const { container } = draw('explore')
    expect(container.querySelectorAll('[data-map-tour-wave]').length).toBe(3)
    const hovers = container.querySelector<HTMLElement>('[data-map-tour-hover="a"]')!.parentElement!
    expect(hovers.style.getPropertyValue('--tour-ax')).toBe('640px')
    expect(hovers.style.getPropertyValue('--tour-by')).toBe('420px')
    expect(container.querySelector('[data-map-tour-ghost]')).not.toBeNull()
  })

  it('tells the page the zoom', () => {
    emulate()
    const { onView } = draw('cluster', { wholeView: true })
    expect(onView).toHaveBeenLastCalledWith(true)
  })

  it('every icon keeps its size: the drawings hang off zero-size points, where preflight would squash them to nothing', () => {
    // jsdom lays nothing out, so the guard is the rule itself and that every icon falls under it.
    const css = readFileSync(path.join(process.cwd(), 'src/features/starmap/starmap.css'), 'utf8')
    expect(css).toMatch(/\[data-map-tour\] svg \{[^}]*max-width: none;/)
    for (const [step, touch] of [['cluster', false], ['cluster', true], ['zoom', false], ['zoom', true], ['explore', false], ['overview', false], ['overview', true]] as const) {
      emulate({ touch })
      const { container, unmount } = draw(step)
      const icons = [...container.querySelectorAll('[data-map-tour-cue] svg')]
      expect(icons.length, `${step}${touch ? ' touch' : ''}`).toBeGreaterThan(0)
      for (const icon of icons) {
        expect(icon.closest('[data-map-tour]'), step).not.toBeNull()
        // A size of its own, never one taken from the wrapper.
        expect(Number(icon.getAttribute('width')), step).toBeGreaterThan(0)
      }
      unmount()
    }
  })

  it('held still (reduced motion), each zoom cue still says which way: arrows beyond the fingers, a chevron by the wheel', () => {
    emulate({ touch: true, reduced: true })
    const pinchOut = draw('zoom')
    expect(pinchOut.container.querySelectorAll('[data-map-tour-arrow]').length).toBe(2)
    expect(pinchOut.container.querySelector('[data-map-tour-cue]')!.hasAttribute('data-map-tour-motion')).toBe(false)
    pinchOut.unmount()
    emulate({ reduced: true })
    const wheel = draw('overview', { wholeView: false })
    expect(wheel.container.querySelector('[data-map-tour-arrow="down"]')).not.toBeNull()
  })

  it('reduced motion: the same drawings, held still, and Murmi still comes', async () => {
    emulate({ reduced: true })
    const { container } = draw('cluster')
    const cue = container.querySelector<HTMLElement>('[data-map-tour-cue="cluster"]')!
    expect(cue.hasAttribute('data-map-tour-motion')).toBe(false)
    expect(cue.querySelector('[data-map-tour-ghost]')).not.toBeNull()
    expect(cue.className).toContain('duration-200')
    await waitFor(() => expect(shown(container)).not.toBeNull())
  })

  it('says each step in all four languages, briefly, German with "du" and no ß', () => {
    const words = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\d+−=]/u.test(word)).length
    for (const locale of [de, en, fr, itLocale]) {
      expect(locale.mapTour.skip.length).toBeGreaterThan(0)
      for (const step of ['cluster', 'zoom', 'explore', 'overview'] as const) {
        expect(locale.mapTour.say[step].length).toBeGreaterThan(10)
        expect(locale.mapTour.say[`${step}Touch`].length).toBeGreaterThan(10)
        // A bold title of a few words, and one short line.
        const { title, body, bodyTouch } = locale.mapTour.bubble[step]
        expect(words(title), title).toBeGreaterThan(0)
        expect(words(title), title).toBeLessThanOrEqual(5)
        for (const line of [body, bodyTouch]) {
          expect(words(line), line).toBeGreaterThan(1)
          expect(words(line), line).toBeLessThanOrEqual(10)
        }
      }
    }
    const german = [de.mapTour.skip, ...Object.values(de.mapTour.say), ...Object.values(de.mapTour.bubble).flatMap((step) => Object.values(step))]
    for (const text of german) {
      expect(text).not.toMatch(/ß/)
      expect(text).not.toMatch(/\bSie\b|\bIhre?\b/)
    }
  })
})

// ---------------------------------------------------------------- D. on the route

/** The real mathematics knowledge base as the backend sends it; `newcomer`: nothing started, recommended to start at `START`. */
function clusterSky(newcomer: boolean): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  return {
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: (newcomer
      ? map.stars.map((star) => ({
          ...star,
          state: 'ready' as const,
          progress: 0,
          unlitPrerequisiteIds: [],
          recommendation: star.unitId === START ? { source: 'system' as const, reason: 'start' as const, relatedUnitId: null } : null,
        }))
      : map.stars) as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  }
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
              </Routes>
            </MemoryRouter>
          </KnowledgeMapSourceProvider>
        </AskServerProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await waitFor(() => expect(view.container.querySelector('[data-starmap-stage]')).not.toBeNull())
  return view
}

describe('D. on the real route', () => {
  const tourEl = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-map-tour]')
  const landing = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-cluster-landing]')

  function layOut() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1280, height: 776, right: 1280, bottom: 776, toJSON: () => ({}),
    } as DOMRect)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(776)
  }

  it('a newcomer on a sky of clusters: the tour first, the landing ring on, its bubble held; Skip brings the bubble, for good', async () => {
    const mark = vi.spyOn(StarMapEngine.prototype, 'setMarkedCluster')
    const { container, unmount } = await openAt(clusterSky(true))
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('cluster'))
    expect(mark.mock.lastCall?.[0]).toBe('geometry')
    expect(landing(container)).toBeNull()
    // One guide at a time: neither the clusters' hint nor the zoom hint's line.
    expect(container.querySelector('[data-cluster-hint]')).toBeNull()
    expect(container.querySelector('[data-zoom-hint]')).toBeNull()
    // The demonstration opened nothing.
    expect(container.querySelector('[data-cluster-scene]')).toBeNull()
    // Skip, in Murmi's bubble (jsdom lays nothing out, so the bubble is never placed in view here).
    fireEvent.click(container.querySelector('[data-map-tour-bubble] [data-map-tour-skip]')!)
    await waitFor(() => expect(landing(container)).not.toBeNull())
    expect(tourEl(container)).toBeNull()
    expect(landing(container)!.getAttribute('data-cluster-landing')).toBe('geometry')
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    // Skipped, not walked: the zoom hint's lines are still to come.
    expect(shownBefore('zoomHintFar', OWNER)).toBe(false)
    unmount()
    const again = await openAt(clusterSky(true))
    await waitFor(() => expect(landing(again.container)).not.toBeNull())
    expect(tourEl(again.container)).toBeNull()
  })

  it('Escape skips it too', async () => {
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(tourEl(container)).not.toBeNull())
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(landing(container)).not.toBeNull())
    expect(tourEl(container)).toBeNull()
  })

  it('the whole walk by the zoom buttons: zoom in, explore 5 s, zoom out; then the landing bubble, and the zoom hint counts as learnt', async () => {
    layOut()
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('cluster'))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('explore'), { timeout: 4000 })
    // No ring round a cluster zoomed in, and still no bubble.
    expect(landing(container)).toBeNull()
    expect(container.querySelector('[data-route-rings]')?.getAttribute('data-route-rings')).toBe('none')
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('overview'), { timeout: MAP_TOUR_TIMING.exploreMs + 2000 })
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' })
    for (let i = 0; i < 12 && tourEl(container); i += 1) {
      fireEvent.click(zoomOut)
      await act(() => new Promise((resolve) => setTimeout(resolve, 150)))
    }
    await waitFor(() => expect(tourEl(container)).toBeNull(), { timeout: 4000 })
    await waitFor(() => expect(landing(container)).not.toBeNull())
    expect(landing(container)!.textContent).toContain('Start in this cluster')
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(shownBefore('zoomHintFar', OWNER)).toBe(true)
    expect(shownBefore('zoomHintNear', OWNER)).toBe(true)
  }, 20_000)

  it('a tap on the landing cluster during the tour opens its route, and ends the tour', async () => {
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(tourEl(container)).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(container.querySelector('[data-scene-landing]')).not.toBeNull())
    expect(tourEl(container)).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
  })

  const hintEl = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-cluster-hint]')

  it('a returning student (stars lit) gets the tour on the hint’s cluster, ringed gold, not the clusters’ hint', async () => {
    const mark = vi.spyOn(StarMapEngine.prototype, 'setMarkedCluster')
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('cluster'))
    expect(hintEl(container)).toBeNull()
    // The cluster the demonstration taps is ringed gold while the tour runs, as a newcomer's landing cluster is.
    expect(typeof mark.mock.lastCall?.[0]).toBe('string')
    // One Murmi at a time: no zoom hint line, no review reminder.
    expect(container.querySelector('[data-zoom-hint]')).toBeNull()
    expect(container.querySelector('[data-review-reminder]')).toBeNull()
    expect(container.querySelector('[data-review-reminder-bubble]')).toBeNull()
    fireEvent.click(container.querySelector('[data-map-tour-bubble] [data-map-tour-skip]')!)
    await waitFor(() => expect(tourEl(container)).toBeNull())
    // The ring was the tour's only.
    await waitFor(() => expect(mark.mock.lastCall?.[0]).toBeNull())
  })

  it('a returning student’s tour skipped: no hint after it, both remembered; not again next time', async () => {
    const { container, unmount } = await openAt(clusterSky(false))
    await waitFor(() => expect(tourEl(container)).not.toBeNull())
    fireEvent.click(container.querySelector('[data-map-tour-bubble] [data-map-tour-skip]')!)
    await waitFor(() => expect(tourEl(container)).toBeNull())
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(shownBefore('clusterHint', OWNER)).toBe(true)
    // Give the hint every chance to come: it does not.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(hintEl(container)).toBeNull()
    unmount()
    const again = await openAt(clusterSky(false))
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(tourEl(again.container)).toBeNull()
    expect(hintEl(again.container)).toBeNull()
  })

  it('a returning student’s tour escaped: no hint after it', async () => {
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(tourEl(container)).not.toBeNull())
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(tourEl(container)).toBeNull())
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(hintEl(container)).toBeNull()
    expect(shownBefore('clusterHint', OWNER)).toBe(true)
  })

  it('a returning student’s whole walk by the zoom buttons: no hint after it, the zoom hint counts as learnt', async () => {
    layOut()
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('cluster'))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('explore'), { timeout: 4000 })
    await waitFor(() => expect(tourEl(container)?.dataset.mapTour).toBe('overview'), { timeout: MAP_TOUR_TIMING.exploreMs + 2000 })
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' })
    for (let i = 0; i < 12 && tourEl(container); i += 1) {
      fireEvent.click(zoomOut)
      await act(() => new Promise((resolve) => setTimeout(resolve, 150)))
    }
    await waitFor(() => expect(tourEl(container)).toBeNull(), { timeout: 4000 })
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(hintEl(container)).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(shownBefore('clusterHint', OWNER)).toBe(true)
    expect(shownBefore('zoomHintFar', OWNER)).toBe(true)
    expect(shownBefore('zoomHintNear', OWNER)).toBe(true)
  }, 20_000)

  it('a returning student who opens a cluster during the tour: its route opens, tour and hint both over', async () => {
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(tourEl(container)).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).not.toBeNull())
    expect(tourEl(container)).toBeNull()
    expect(shownBefore('mapTour', OWNER)).toBe(true)
    expect(shownBefore('clusterHint', OWNER)).toBe(true)
  })

  it('with storage that throws, a returning student gets the tour, and no hint after it this visit', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(tourEl(container)).not.toBeNull())
    expect(hintEl(container)).toBeNull()
    fireEvent.click(container.querySelector('[data-map-tour-bubble] [data-map-tour-skip]')!)
    await waitFor(() => expect(tourEl(container)).toBeNull())
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(hintEl(container)).toBeNull()
  })

  it('a student who has had the tour but not the hint gets the plain hint', async () => {
    markShown('mapTour', OWNER)
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(hintEl(container)).not.toBeNull())
    expect(tourEl(container)).toBeNull()
  })

  it('never on a sky without clusters: a newcomer there gets the landing as before', async () => {
    const source: StarMapSource = { read: (options) => asNewcomer(readDemoStarMap(options) as StarMap), demo: false }
    layOut()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <AskServerProvider value={createFakeAskServer()}>
            <StarMapSourceContext.Provider value={source}>
              <MemoryRouter initialEntries={['/map/math']}>
                <Routes>
                  <Route path="/map/:subjectId" element={<StarMapRoute />} />
                  <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
                </Routes>
              </MemoryRouter>
            </StarMapSourceContext.Provider>
          </AskServerProvider>
        </QueryClientProvider>
      </I18nextProvider>,
    )
    await waitFor(() => expect(document.querySelector('[data-first-landing]')).not.toBeNull())
    expect(document.querySelector('[data-map-tour]')).toBeNull()
  })

  it("the preview's newcomer surface runs it, from nothing seen", () => {
    const surface = SURFACES.find((candidate) => candidate.id === 'map-newcomer')!
    expect(surface).toMatchObject({ demo: 'newcomer', guide: 'fresh', readyWhen: '[data-map-tour]' })
  })
})
