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
 *   C. the drawing: decorative and out of the way of taps, one spoken
 *      sentence per step, the zoom button it asks for named, reduced motion
 *      still;
 *   D. on the real route: only for a newcomer on a sky of clusters, the
 *      landing's ring on and its bubble held until the tour ends; Skip; the
 *      whole walk by the zoom buttons, after which the zoom hint's lines count
 *      as learnt; never for a returning student or on a sky without clusters.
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
import { CAPTION_ROOM, captionSpot, MapTour, useMapTour, WHEEL_CUE, wheelSpot, type CaptionPlace, type ShownMapTourStep } from '@/features/starmap/onboarding/MapTour'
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

describe('C. the drawing', () => {
  const spots: Record<string, { x: number; y: number; size: number }> = {
    geometry: { x: 400, y: 300, size: 120 },
    a: { x: 640, y: 390, size: 6 },
    b: { x: 720, y: 420, size: 6 },
  }
  const locate = (id: string) => spots[id] ?? null

  function draw(step: ShownMapTourStep, { wholeView = step === 'cluster' || step === 'zoom', onView = vi.fn(), onSkip = vi.fn() } = {}) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(776)
    const view = render(
      <I18nextProvider i18n={i18n}>
        <MapTour step={step} clusterId="geometry" stars={['a', 'b']} locate={locate} wholeView={wholeView} onView={onView} onSkip={onSkip} />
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
    // A few words name it beside the drawing; seen only, so a screen reader hears the spoken sentence once.
    const caption = cue.querySelector<HTMLElement>('[data-map-tour-caption="cluster"]')!
    expect(caption.textContent).toBe(en.mapTour.caption.cluster)
    expect(caption.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(cue.textContent).toBe(en.mapTour.caption.cluster)
    expect(screen.getByRole('status').textContent).toBe(en.mapTour.say.cluster)
    expect(screen.getByRole('status').className).toContain('sr-only')
  })

  it('the zoom and overview steps: a mouse wheel with a mouse, a pinch on touch, at the centre; the data the zoom button pulse reads', () => {
    emulate()
    const mouse = draw('zoom')
    expect(mouse.container.querySelector('[data-map-tour-wheel="up"]')).not.toBeNull()
    expect(mouse.container.querySelector('[data-map-tour="zoom"]')).not.toBeNull()
    expect(screen.getByRole('status').textContent).toBe(en.mapTour.say.zoom)
    mouse.unmount()
    emulate({ touch: true })
    const finger = draw('overview', { wholeView: false })
    expect(finger.container.querySelector('[data-map-tour-pinch="in"]')).not.toBeNull()
    expect(finger.container.querySelector('[data-map-tour="overview"]')).not.toBeNull()
    expect(screen.getByRole('status').textContent).toBe(en.mapTour.say.overviewTouch)
  })

  /** The tour laid out on a stage with the map's zoom pair: each rectangle by what the element is. */
  function drawOnStage(step: ShownMapTourStep, layout: { stage: [number, number]; zoomIn: Rect; zoomOut: Rect; pill: Rect }) {
    const [width, height] = layout.stage
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const zoom = this.getAttribute('data-zoom-button')
      const box: Rect =
        zoom === 'in' ? layout.zoomIn : zoom === 'out' ? layout.zoomOut : this.hasAttribute('data-map-tour-pill') ? layout.pill : this.hasAttribute('data-map-tour') ? [0, 0, width, height] : [0, 0, 0, 0]
      const [left, top, right, bottom] = box
      return { left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) } as DOMRect
    })
    return render(
      <I18nextProvider i18n={i18n}>
        <div data-starmap-stage>
          <MapTour step={step} clusterId="geometry" stars={[]} locate={locate} wholeView={step === 'zoom'} onView={vi.fn()} onSkip={vi.fn()} />
          <button type="button" data-zoom-button="in" aria-label="Zoom in" />
          <button type="button" data-zoom-button="out" aria-label="Zoom out" />
        </div>
      </I18nextProvider>,
    )
  }
  type Rect = [number, number, number, number]
  /** Wide, 1054 px: the zoom pair bottom right, Skip in the middle of the bottom. */
  const WIDE = { stage: [1054, 776] as [number, number], zoomIn: [998, 698, 1030, 730] as Rect, zoomOut: [998, 732, 1030, 764] as Rect, pill: [467, 728, 587, 760] as Rect }
  const cueAt = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-map-tour-anchor]')!

  it('with a mouse, the wheel stands just left of the zoom button it means, level with it, never at the centre', () => {
    emulate()
    const zoom = drawOnStage('zoom', WIDE)
    expect(cueAt(zoom.container).dataset.mapTourAnchor).toBe('zoom-button')
    expect(cueAt(zoom.container).style.transform).toBe(`translate(${998 - WHEEL_CUE.gap}px, 714px)`)
    expect(zoom.container.querySelector('[data-map-tour-wheel="up"]')!.className).toContain('map-tour-wheel-beside')
    // Large enough to read: a 46 px mouse, the chevron and the sign at 22 px.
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

  it('wide, Skip sits in the middle of the bottom; on a narrow stage the cue rises above it rather than cover it', () => {
    emulate()
    const wide = drawOnStage('overview', WIDE)
    expect(wide.container.querySelector('[data-map-tour-pill]')!.parentElement!.className).toContain('justify-center')
    expect(wide.container.querySelector('[data-map-tour-pill]')!.parentElement!.className).toContain('inset-x-0')
    wide.unmount()
    // A 375 phone with a mouse: the pill runs between the help star and the zoom pair.
    const phone = drawOnStage('overview', { stage: [375, 812], zoomIn: [319, 642, 359, 678], zoomOut: [319, 680, 359, 716], pill: [56, 680, 309, 712] })
    expect(cueAt(phone.container).style.transform).toBe(`translate(305px, ${680 - WHEEL_CUE.clear - WHEEL_CUE.reach}px)`)
  })

  it('where the cue goes, as a rule: beside the button, or above the pill it would cover', () => {
    const button = { left: 998, top: 732, right: 1030, bottom: 764 }
    expect(wheelSpot(button, null, false)).toEqual({ x: 984, y: 748 })
    // A pill well to the left: no change.
    expect(wheelSpot(button, { left: 467, top: 728, right: 587, bottom: 760 }, false)).toEqual({ x: 984, y: 748 })
    // A pill reaching under the cue: just above it, the chevron included.
    expect(wheelSpot(button, { left: 700, top: 736, right: 960, bottom: 768 }, false)).toEqual({ x: 984, y: 736 - WHEEL_CUE.clear - WHEEL_CUE.reach })
    expect(wheelSpot(button, { left: 700, top: 736, right: 960, bottom: 768 }, true)).toEqual({ x: 984, y: 736 - WHEEL_CUE.clear - WHEEL_CUE.half })
  })

  it('the explore step: ripples from the centre and a ghost hovering the two stars nearest it, a ring at each', () => {
    emulate()
    const { container } = draw('explore')
    expect(container.querySelectorAll('[data-map-tour-wave]').length).toBe(3)
    const hovers = container.querySelector<HTMLElement>('[data-map-tour-hover="a"]')!.parentElement!
    expect(hovers.style.getPropertyValue('--tour-ax')).toBe('640px')
    expect(hovers.style.getPropertyValue('--tour-by')).toBe('420px')
    expect(container.querySelector('[data-map-tour-ghost]')).not.toBeNull()
    expect(screen.getByRole('status').textContent).toBe(en.mapTour.say.explore)
  })

  it('tells the page the zoom, and Skip is a real button, always on screen, that takes its tap', () => {
    emulate()
    const { container, onView, onSkip } = draw('cluster', { wholeView: true })
    expect(onView).toHaveBeenLastCalledWith(true)
    const skip = screen.getByRole('button', { name: en.mapTour.skip })
    expect(skip.closest('[data-starmap-overlay]')).not.toBeNull()
    fireEvent.click(skip)
    expect(onSkip).toHaveBeenCalledTimes(1)
    // Four dots say how far along it is, without words.
    expect(container.querySelectorAll('[data-map-tour-dot]').length).toBe(4)
    expect(container.querySelector('[data-map-tour-dot]')!.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('every icon keeps its size: the drawings hang off zero-size points, where preflight would squash them to nothing', () => {
    // jsdom lays nothing out, so the guard is the rule itself and that every icon falls under it.
    const css = readFileSync(path.join(process.cwd(), 'src/features/starmap/starmap.css'), 'utf8')
    expect(css).toMatch(/\[data-map-tour\] svg \{[^}]*max-width: none;/)
    for (const [step, touch] of [['cluster', false], ['cluster', true], ['zoom', false], ['zoom', true], ['explore', false], ['overview', false], ['overview', true]] as const) {
      emulate({ touch })
      const { container, unmount } = draw(step)
      const icons = [...container.querySelectorAll('svg')]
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

  it('reduced motion: the same drawings, held still', () => {
    emulate({ reduced: true })
    const { container } = draw('cluster')
    const cue = container.querySelector<HTMLElement>('[data-map-tour-cue="cluster"]')!
    expect(cue.hasAttribute('data-map-tour-motion')).toBe(false)
    expect(cue.querySelector('[data-map-tour-ghost]')).not.toBeNull()
    expect(cue.className).toContain('duration-200')
  })

  it('one caption per step, the mouse’s or the finger’s words, faded in with the step', () => {
    for (const touch of [false, true]) {
      for (const step of ['cluster', 'zoom', 'explore', 'overview'] as const) {
        emulate({ touch })
        const { container, unmount } = draw(step)
        const captions = container.querySelectorAll<HTMLElement>('[data-map-tour-caption]')
        expect(captions.length, step).toBe(1)
        expect(captions[0].textContent, `${step} ${touch}`).toBe(en.mapTour.caption[touch ? (`${step}Touch` as const) : step])
        // In the step's own layer, which fades in with it; never a control.
        expect(captions[0].closest('[data-map-tour-cue]')!.className).toContain('starting:opacity-0')
        expect(captions[0].closest('[data-starmap-overlay]')).toBeNull()
        unmount()
      }
    }
    emulate({ touch: true })
    expect(en.mapTour.caption.zoomTouch).toMatch(/fingers/)
    expect(en.mapTour.caption.zoom).toMatch(/Scroll up|\+/)
  })

  describe('where a caption goes', () => {
    const base: CaptionPlace = { step: 'cluster', touch: false, width: 1054, height: 776, bottomInset: 0, size: { w: 260, h: 30 }, cluster: null, wheel: null, hover: null }
    const lowest = (place: CaptionPlace) => place.height - place.bottomInset - CAPTION_ROOM.band - place.size.h

    it('step 1: under the landing cluster’s ring, under its name if that is drawn below; above it near the bottom', () => {
      const cluster = { x: 400, y: 300, r: 60 }
      expect(captionSpot({ ...base, cluster })).toEqual({ x: 270, y: 300 + 60 + CAPTION_ROOM.gap })
      expect(captionSpot({ ...base, cluster: { ...cluster, name: { y0: 370, y1: 388 } } }).y).toBe(394)
      const low = { x: 400, y: 640, r: 60 }
      expect(captionSpot({ ...base, cluster: low }).y).toBe(640 - 60 - CAPTION_ROOM.gap - 30)
      // Kept inside the stage at its sides.
      expect(captionSpot({ ...base, cluster: { x: 30, y: 300, r: 20 } }).x).toBe(CAPTION_ROOM.side)
      expect(captionSpot({ ...base, cluster: { x: 1040, y: 300, r: 20 } }).x).toBe(1054 - CAPTION_ROOM.side - 260)
    })

    it('steps 2 and 4 with a mouse: just above the cue by the zoom buttons, its right edge on the cue’s', () => {
      const wheel = { x: 984, y: 714 }
      const zoom = captionSpot({ ...base, step: 'zoom', wheel })
      expect(zoom).toEqual({ x: 984 - 260, y: 714 - WHEEL_CUE.reach - CAPTION_ROOM.gap - 30 })
      const overview = captionSpot({ ...base, step: 'overview', wheel: { x: 984, y: 748 } })
      expect(overview.y).toBe(748 - WHEEL_CUE.half - CAPTION_ROOM.gap - 30)
      // Clear of the zoom pair: it ends left of the cue, which ends left of the buttons.
      expect(overview.x + 260).toBeLessThanOrEqual(984)
    })

    it('steps 2 and 4 on touch, and free exploration with no stars to hover: under the middle, above the bottom band and the Ask bar', () => {
      const phone: CaptionPlace = { ...base, step: 'zoom', touch: true, width: 375, height: 640, bottomInset: 120, size: { w: 220, h: 30 } }
      const spot = captionSpot(phone)
      expect(spot.x).toBe((375 - 220) / 2)
      expect(spot.y).toBe(Math.min(320 + 76, lowest(phone)))
      expect(spot.y + 30).toBeLessThanOrEqual(640 - 120 - CAPTION_ROOM.band)
      expect(captionSpot({ ...base, step: 'explore' })).toEqual({ x: (1054 - 260) / 2, y: 388 + 76 })
    })

    it('step 3: above the two hovered stars, or under them near the top', () => {
      const hover: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 500, y: 400 }, { x: 580, y: 420 }]
      expect(captionSpot({ ...base, step: 'explore', hover })).toEqual({ x: 540 - 130, y: 400 - 24 - 30 })
      expect(captionSpot({ ...base, step: 'explore', hover: [{ x: 500, y: 90 }, { x: 580, y: 100 }] }).y).toBe(124)
    })
  })

  it('says each step in all four languages, German with "du" and no ß', () => {
    for (const locale of [de, en, fr, itLocale]) {
      expect(locale.mapTour.skip.length).toBeGreaterThan(0)
      for (const step of ['cluster', 'zoom', 'explore', 'overview'] as const) {
        expect(locale.mapTour.say[step].length).toBeGreaterThan(10)
        expect(locale.mapTour.say[`${step}Touch`].length).toBeGreaterThan(10)
        // A caption of a few words: at most nine.
        for (const caption of [locale.mapTour.caption[step], locale.mapTour.caption[`${step}Touch`]]) {
          expect(caption.length, caption).toBeGreaterThan(5)
          // Words, not a French colon standing on its own.
          expect(caption.split(/\s+/).filter((word) => /[\p{L}\d+−]/u.test(word)).length, caption).toBeLessThanOrEqual(9)
        }
      }
    }
    for (const text of [de.mapTour.skip, ...Object.values(de.mapTour.say), ...Object.values(de.mapTour.caption)]) {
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
    fireEvent.click(screen.getByRole('button', { name: en.mapTour.skip }))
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

  it('never for a returning student', async () => {
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(container.querySelector('[data-cluster-hint]')).not.toBeNull())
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
