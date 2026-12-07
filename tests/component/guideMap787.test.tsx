/*
 * Murmi's guide on the star map (#787): its first stage, hands-on.
 *
 *   C. the drawing: decorative and out of the way of taps, reduced motion
 *      still; Murmi's bubble per step, mouse or touch words, the dots, Back,
 *      Skip and Next inside it, one announcement, inside the map and clear of
 *      its cue and the zoom buttons at 375 and 1054 px;
 *   D. on the real route: for a newcomer on a sky of clusters the first stage
 *      starts by itself after the first-run screens, the landing's ring on and
 *      its bubble held; each step moves on by the student's action or Next,
 *      never by time (30 s on fake timers); Back; Skip and where to come back;
 *      into the route and back to the end question, Yes and No; the star's
 *      menu: replay, continue, every stage startable; progress remembered; for a
 *      returning student in place of the clusters' hint; reduced motion.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { readDemoStarMap } from '@/dev/demo/sky/source'
import { SURFACES } from '@/dev/preview/surfaces'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'
import { MapGuideStep, PINCH_REACH, pinchSpot, tourSpot, WHEEL_CUE, wheelSpot, type MapCue } from '@/features/guide/MapGuideStep'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import type { StarMap } from '@/features/starmap/model/starMap'
import { shownBefore } from '@/features/starmap/onboarding/shownOnce'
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

describe('C. the drawing, and Murmi saying it', () => {
  const spots: Record<string, { x: number; y: number; size: number }> = {
    geometry: { x: 400, y: 300, size: 120 },
    a: { x: 640, y: 390, size: 6 },
    b: { x: 720, y: 420, size: 6 },
  }
  const locate = (id: string) => spots[id] ?? null
  const bubble = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble]')
  /** Placed and shown: MurmiBubble shows itself once its spot is on screen and still. */
  const shown = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble] aside[style*="visible"]')
  /** The guide's step each cue is drawn for. */
  const STEP: Record<MapCue, string> = { cluster: 'ring', zoom: 'zoom', explore: 'explore', overview: 'overview' }
  const steps = en.guide.steps.map
  /** What is said to a screen reader now: every status line with words in it. */
  const said = () => screen.queryAllByRole('status').map((line) => line.textContent ?? '').filter((text) => text.length > 0)

  function stepOf(cue: MapCue, wholeView: boolean, handlers: { onZoom: () => void; onSkip: () => void; onNext: () => void; onBack: () => void }, where = locate) {
    const index = ['ring', 'zoom', 'explore', 'overview'].indexOf(STEP[cue])
    return (
      <MapGuideStep
        stageId="map"
        stepId={STEP[cue]}
        index={index}
        count={10}
        canBack={index > 0}
        clusterId="geometry"
        stars={['a', 'b']}
        locate={where}
        wholeView={wholeView}
        {...handlers}
      />
    )
  }

  function draw(step: MapCue, { wholeView = step === 'cluster' || step === 'zoom', onZoom = vi.fn(), onSkip = vi.fn(), onNext = vi.fn(), onBack = vi.fn() } = {}) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(776)
    const handlers = { onZoom, onSkip, onNext, onBack }
    const tree = (whole: boolean) => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-starmap-stage>{stepOf(step, whole, handlers)}</div>
        </MemoryRouter>
      </I18nextProvider>
    )
    const view = render(tree(wholeView))
    return { ...view, ...handlers, zoomTo: (whole: boolean) => view.rerender(tree(whole)) }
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
        expect(container.querySelectorAll('[data-guide-bubble]').length, step).toBe(1)
        await waitFor(() => expect(shown(container), `${step} ${touch}`).not.toBeNull())
        const box = bubble(container)!
        const words = steps[STEP[step] as 'ring' | 'zoom' | 'explore' | 'overview']
        expect(box.querySelector('h2')!.textContent).toBe(words.title)
        const body = touch ? words.bodyTouch : words.body
        expect(box.textContent).toContain(body)
        // Murmi, as on the landing.
        expect(box.querySelector('aside')!.getAttribute('aria-labelledby')).toBe(box.querySelector('h2')!.id)
        // One announcement: the bubble's, the step with where it is; nothing else speaks.
        const index = ['ring', 'zoom', 'explore', 'overview'].indexOf(STEP[step]) + 1
        expect(said(), `${step} ${touch}`).toEqual([`Step ${index} of 10: ${words.title}. ${body}`])
        // Never stepped aside: the tour runs zoomed in too.
        expect(box.hasAttribute('data-away')).toBe(false)
        unmount()
      }
    }
  })

  it('Back, Skip and Next are real buttons inside the bubble, with the step dots; Skip ends the stage, and so does Escape', async () => {
    emulate()
    const skipped = draw('zoom')
    await waitFor(() => expect(shown(skipped.container)).not.toBeNull())
    const skip = screen.getByRole('button', { name: en.guide.skip })
    expect(bubble(skipped.container)!.contains(skip)).toBe(true)
    skip.focus()
    expect(skip).toHaveFocus()
    // The dots say how far along the stage it is (the second of ten), as an image with words for a screen reader.
    const dots = bubble(skipped.container)!.querySelector<HTMLElement>('[data-guide-dots]')!
    expect(dots.getAttribute('aria-label')).toBe('2 of 10')
    expect(dots.children.length).toBe(10)
    expect(dots.children[1].hasAttribute('data-current')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: en.guide.next }))
    expect(skipped.onNext).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: en.guide.back }))
    expect(skipped.onBack).toHaveBeenCalledTimes(1)
    fireEvent.click(skip)
    await waitFor(() => expect(skipped.onSkip).toHaveBeenCalledTimes(1))
    skipped.unmount()

    // No Back on the first step.
    const first = draw('cluster')
    await waitFor(() => expect(shown(first.container)).not.toBeNull())
    expect(screen.queryByRole('button', { name: en.guide.back })).toBeNull()
    first.unmount()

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
  function drawOnStage(step: MapCue, layout: Layout) {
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
              : this.hasAttribute('data-map-tour') || this.hasAttribute('data-guide-bubble') || this.hasAttribute('data-starmap-stage')
                ? [0, 0, width, height]
                : [0, 0, 0, 0]
      const [left, top, right, bottom] = box
      return { left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) } as DOMRect
    })
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-starmap-stage>
            {stepOf(step, step === 'zoom', { onZoom: vi.fn(), onSkip: vi.fn(), onNext: vi.fn(), onBack: vi.fn() }, where)}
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

  it('tells the page when the student zooms, not where the map was when the step began', () => {
    emulate()
    const { onZoom, zoomTo } = draw('cluster', { wholeView: true })
    expect(onZoom).not.toHaveBeenCalled()
    zoomTo(false)
    expect(onZoom).toHaveBeenLastCalledWith(false)
    zoomTo(true)
    expect(onZoom).toHaveBeenLastCalledWith(true)
    expect(onZoom).toHaveBeenCalledTimes(2)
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
    const flat = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as Record<string, unknown>).flatMap(flat))
    for (const locale of [de, en, fr, itLocale]) {
      for (const stage of ['map', 'practise', 'ask', 'classroom', 'advanced'] as const) {
        for (const [id, step] of Object.entries(locale.guide.steps[stage]) as [string, { title: string; body: string; bodyTouch?: string }][]) {
          // A bold title of a few words, and one short line.
          expect(words(step.title), `${stage}.${id}`).toBeGreaterThan(0)
          expect(words(step.title), step.title).toBeLessThanOrEqual(6)
          for (const line of [step.body, step.bodyTouch].filter((text): text is string => text !== undefined)) {
            expect(words(line), line).toBeGreaterThan(1)
            expect(words(line), line).toBeLessThanOrEqual(18)
          }
        }
      }
      // The same keys in every language.
      expect(Object.keys(locale.guide.steps.map)).toEqual(Object.keys(en.guide.steps.map))
      expect(Object.keys(locale.guide.steps.practise)).toEqual(Object.keys(en.guide.steps.practise))
      expect(Object.keys(locale.guide.steps.ask)).toEqual(Object.keys(en.guide.steps.ask))
      expect(Object.keys(locale.guide.steps.classroom)).toEqual(Object.keys(en.guide.steps.classroom))
      expect(Object.keys(locale.guide.steps.advanced)).toEqual(Object.keys(en.guide.steps.advanced))
      expect(Object.keys(locale.guide.later)).toEqual(Object.keys(en.guide.later))
      expect(Object.keys(locale.guide.stages)).toEqual(Object.keys(en.guide.stages))
    }
    for (const text of flat(de.guide)) {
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

let where = ''
function Where() {
  const location = useLocation()
  where = location.pathname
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

describe('D. on the real route', () => {
  const stepEl = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble]')
  const step = (container: HTMLElement) => stepEl(container)?.getAttribute('data-guide-bubble') ?? null
  const landing = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-cluster-landing]')
  const talk = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-talk]')?.dataset.guideTalk ?? null
  const hintEl = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-cluster-hint]')
  const press = (container: HTMLElement, marker: string) => fireEvent.click(container.querySelector<HTMLElement>(`[data-guide-bubble] [${marker}]`)!)
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

  function layOut() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1280, height: 776, right: 1280, bottom: 776, toJSON: () => ({}),
    } as DOMRect)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(776)
  }

  async function zoomOutFully(container: HTMLElement, until: () => boolean) {
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' })
    // Step by step, as a student presses it (presses in one tick fold into one step).
    for (let i = 0; i < 12 && !until(); i += 1) {
      fireEvent.click(zoomOut)
      await act(() => new Promise((resolve) => setTimeout(resolve, 150)))
    }
    await waitFor(() => expect(until()).toBe(true), { timeout: 4000 })
    void container
  }

  it('a newcomer on a sky of clusters: stage 1 starts by itself, the landing ring on, its bubble held, nothing else guiding', async () => {
    const mark = vi.spyOn(StarMapEngine.prototype, 'setMarkedCluster')
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    expect(container.querySelector('[data-map-tour="cluster"]')).not.toBeNull()
    expect(mark.mock.lastCall?.[0]).toBe('geometry')
    expect(landing(container)).toBeNull()
    // One guide at a time: neither the clusters' hint nor the zoom hint's line nor the reminder.
    expect(hintEl(container)).toBeNull()
    expect(container.querySelector('[data-zoom-hint]')).toBeNull()
    expect(container.querySelector('[data-review-reminder]')).toBeNull()
    // The demonstration opened nothing.
    expect(container.querySelector('[data-cluster-scene]')).toBeNull()
    expect(readGuideProgress(OWNER)).toMatchObject({ started: true, resume: { stage: 'map', index: 0 } })
  })

  it('no step moves on by itself: 30 s on a clock, and the step is still there; Next moves it, Back moves it back', async () => {
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    vi.useFakeTimers()
    act(() => vi.advanceTimersByTime(30_000))
    expect(step(container)).toBe('map.ring')
    press(container, 'data-guide-next')
    expect(step(container)).toBe('map.zoom')
    act(() => vi.advanceTimersByTime(30_000))
    expect(step(container)).toBe('map.zoom')
    press(container, 'data-guide-next')
    expect(step(container)).toBe('map.explore')
    act(() => vi.advanceTimersByTime(30_000))
    expect(step(container)).toBe('map.explore')
    vi.useRealTimers()
    press(container, 'data-guide-back')
    expect(step(container)).toBe('map.zoom')
  })

  it('the student’s own gestures move it on: zoom in, a star, zoom out; then into the route, along it, and back to the question', async () => {
    layOut()
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    press(container, 'data-guide-next')
    expect(step(container)).toBe('map.zoom')
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    await waitFor(() => expect(step(container)).toBe('map.explore'), { timeout: 4000 })
    // Zoomed in, the landing's bubble still waits.
    expect(landing(container)).toBeNull()
    press(container, 'data-guide-next')
    expect(step(container)).toBe('map.overview')
    await zoomOutFully(container, () => step(container) === 'map.enter')
    // The way in: the student's tap on the ringed cluster (Next does the same).
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).not.toBeNull())
    await waitFor(() => expect(step(container)).toBe('map.main'))
    // One Murmi at a time: the landing's bubble in the scene waits while the guide is on.
    expect(container.querySelector('[data-scene-landing]')).toBeNull()
    expect(container.querySelector('[data-tour-ring="main"]')).not.toBeNull()
    // Along the route: Next through what this route has, to the way back.
    for (let i = 0; i < 6 && step(container) !== 'map.leave'; i += 1) {
      press(container, 'data-guide-next')
      await settle()
    }
    expect(step(container)).toBe('map.leave')
    expect(container.querySelector('[data-tour-ring="leave"]')).not.toBeNull()
    // The way back, tapped: the stage is done, and Murmi asks by the star.
    fireEvent.click(container.querySelector('[data-cluster-back]')!)
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).toBeNull())
    await waitFor(() => expect(talk(container)).toBe('ask'))
    expect(container.querySelector('[data-guide-talk-bubble]')!.textContent).toContain(en.guide.ask.title)
    expect(readGuideProgress(OWNER)).toMatchObject({ done: ['map'], resume: null })
    expect(shownBefore('zoomHintFar', OWNER)).toBe(true)
    expect(shownBefore('zoomHintNear', OWNER)).toBe(true)
    // Yes: the next stage, on the map.
    fireEvent.click(container.querySelector('[data-guide-yes]')!)
    await waitFor(() => expect(step(container)).toBe('practise.open'))
  }, 30_000)

  it('stage 2 through a route: a star, its card, "Practise" shown but never pressed, the lit stars, the way back; then the question about asking', async () => {
    writeGuideProgress(OWNER, { done: ['map'], started: true, resume: null })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(container.querySelector('[data-starmap-help-button]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-starmap-help-button]')!)
    const menu = await screen.findByRole('dialog')
    fireEvent.click(within(menu).getByRole('button', { name: `${en.guide.menu.start}: ${en.guide.stages.practise}` }))
    await waitFor(() => expect(step(container)).toBe('practise.open'))
    // Next opens the ringed cluster for the student.
    press(container, 'data-guide-next')
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).not.toBeNull())
    await waitFor(() => expect(step(container)).toBe('practise.star'))
    // The route opens with no card over it; a star tapped opens its card and moves on.
    expect(container.querySelector('[data-route-card]')).toBeNull()
    fireEvent.click(container.querySelector('[data-unit][data-main]')!)
    await waitFor(() => expect(step(container)).toBe('practise.card'))
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('practise.practise'))
    await settle()
    // Murmi points at the button and waits: nothing is pressed for the student.
    expect(where).toMatch(/^\/map\/math\/cluster\//)
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('practise.progress'))
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('practise.leave'))
    // Next on the way back's step goes back.
    press(container, 'data-guide-next')
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).toBeNull())
    await waitFor(() => expect(talk(container)).toBe('ask'))
    expect(container.querySelector('[data-guide-talk-bubble]')!.textContent).toContain(en.guide.stages.ask)
    expect(readGuideProgress(OWNER).done).toEqual(['map', 'practise'])
    fireEvent.click(container.querySelector('[data-guide-no]')!)
    await waitFor(() => expect(talk(container)).toBe('later'))
    fireEvent.click(container.querySelector('[data-guide-ok]')!)
    await waitFor(() => expect(talk(container)).toBeNull())
  }, 30_000)

  it('"Practise" pressed during stage 2: the exercise opens, the stage counts as done', async () => {
    writeGuideProgress(OWNER, { done: ['map'], started: true, resume: null })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(container.querySelector('[data-starmap-help-button]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-starmap-help-button]')!)
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: `${en.guide.menu.start}: ${en.guide.stages.practise}` }))
    await waitFor(() => expect(step(container)).toBe('practise.open'))
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('practise.star'))
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('practise.card'))
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('practise.practise'))
    fireEvent.click(container.querySelector('[data-route-practise]')!)
    await waitFor(() => expect(where).toMatch(/^\/chapter\//))
    expect(readGuideProgress(OWNER).done).toEqual(['map', 'practise'])
  }, 20_000)

  it('Skip ends the stage: Murmi says once where to come back, by the star; then the landing; not again by itself', async () => {
    const { container, unmount } = await openAt(clusterSky(true))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    press(container, 'data-guide-next')
    press(container, 'data-guide-skip')
    await waitFor(() => expect(talk(container)).toBe('later'))
    expect(stepEl(container)).toBeNull()
    expect(container.querySelector('[data-guide-talk-bubble]')!.textContent).toContain(en.guide.later.body)
    // Still one Murmi: the landing waits for Murmi's last word.
    expect(landing(container)).toBeNull()
    fireEvent.click(container.querySelector('[data-guide-ok]')!)
    await waitFor(() => expect(landing(container)).not.toBeNull())
    expect(talk(container)).toBeNull()
    // Skipped, not walked: the zoom hint's lines are still to come; where it stopped is kept.
    expect(shownBefore('zoomHintFar', OWNER)).toBe(false)
    expect(readGuideProgress(OWNER)).toEqual({ done: [], started: true, resume: { stage: 'map', index: 1 } })
    unmount()
    const again = await openAt(clusterSky(true))
    await waitFor(() => expect(landing(again.container)).not.toBeNull())
    expect(stepEl(again.container)).toBeNull()
  })

  it('Escape skips too', async () => {
    layOut()
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    // Murmi listens for Escape once it has arrived.
    await waitFor(() => expect(container.querySelector('[data-guide-bubble] [data-shown]')).not.toBeNull(), { timeout: 4000 })
    await act(async () => {})
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(talk(container)).toBe('later'))
  })

  it('the end question answered No: Murmi says where to come back, and goes on OK', async () => {
    writeGuideProgress(OWNER, { done: [], started: true, resume: null })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(container.querySelector('[data-starmap-help-button]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-starmap-help-button]')!)
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: `${en.guide.menu.start}: ${en.guide.stages.map}` }))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    // Into the route by Next on the way-in step, then the way back's Next.
    for (let i = 0; i < 4; i += 1) press(container, 'data-guide-next')
    expect(step(container)).toBe('map.enter')
    press(container, 'data-guide-next')
    await waitFor(() => expect(step(container)).toBe('map.main'))
    for (let i = 0; i < 6 && step(container) !== 'map.leave'; i += 1) {
      press(container, 'data-guide-next')
      await settle()
    }
    press(container, 'data-guide-next')
    await waitFor(() => expect(talk(container)).toBe('ask'))
    fireEvent.click(container.querySelector('[data-guide-no]')!)
    await waitFor(() => expect(talk(container)).toBe('later'))
    fireEvent.click(container.querySelector('[data-guide-ok]')!)
    await waitFor(() => expect(talk(container)).toBeNull())
    expect(stepEl(container)).toBeNull()
  }, 20_000)

  it('the star’s menu: every stage with done or not, each startable, a done stage replays; the symbols still there', async () => {
    writeGuideProgress(OWNER, { done: ['map'], started: true, resume: null })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(container.querySelector('[data-starmap-help-button]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-starmap-help-button]')!)
    const menu = await screen.findByRole('dialog')
    const stages = [...menu.querySelectorAll<HTMLElement>('[data-guide-stage]')]
    expect(stages.map((stage) => stage.dataset.guideStage)).toEqual(['map', 'practise', 'ask', 'classroom', 'advanced'])
    expect(stages.map((stage) => stage.hasAttribute('data-done'))).toEqual([true, false, false, false, false])
    for (const [i, stage] of stages.entries()) {
      expect(within(stage).getByRole('button', { name: `${i === 0 ? en.guide.menu.replay : en.guide.menu.start}: ${en.guide.stages[stage.dataset.guideStage as keyof typeof en.guide.stages]}` })).toBeTruthy()
      expect(stage.textContent).not.toContain(en.guide.menu.coming)
    }
    // The help that was there before: what the symbols mean.
    expect(menu.textContent).toContain(en.legend.label)
    fireEvent.click(within(menu).getByRole('button', { name: `${en.guide.menu.replay}: ${en.guide.stages.map}` }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(step(container)).toBe('map.ring'))
  })

  it('progress is remembered: a stage left half way continues where it was', async () => {
    const { container, unmount } = await openAt(clusterSky(false))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    press(container, 'data-guide-next')
    press(container, 'data-guide-next')
    expect(step(container)).toBe('map.explore')
    unmount()
    // A later visit: never in the same go as the map leaving, which would be the map swapped for itself (`guideStore`).
    await settle()
    const again = await openAt(clusterSky(false))
    await settle()
    // Not again by itself.
    expect(stepEl(again.container)).toBeNull()
    fireEvent.click(again.container.querySelector('[data-starmap-help-button]')!)
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: en.guide.menu.continue }))
    await waitFor(() => expect(step(again.container)).toBe('map.explore'))
  })

  it('a returning student (stars lit) gets stage 1 on the hint’s cluster, ringed gold, not the clusters’ hint; however it ends, no hint after it', async () => {
    const mark = vi.spyOn(StarMapEngine.prototype, 'setMarkedCluster')
    const { container, unmount } = await openAt(clusterSky(false))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    expect(hintEl(container)).toBeNull()
    expect(typeof mark.mock.lastCall?.[0]).toBe('string')
    expect(container.querySelector('[data-review-reminder]')).toBeNull()
    expect(container.querySelector('[data-review-reminder-bubble]')).toBeNull()
    press(container, 'data-guide-skip')
    await waitFor(() => expect(talk(container)).toBe('later'))
    // The ring was the step's only.
    await waitFor(() => expect(mark.mock.lastCall?.[0]).toBeNull())
    fireEvent.click(container.querySelector('[data-guide-ok]')!)
    await settle()
    expect(hintEl(container)).toBeNull()
    expect(shownBefore('clusterHint', OWNER)).toBe(true)
    unmount()
    const again = await openAt(clusterSky(false))
    await settle()
    expect(stepEl(again.container)).toBeNull()
    expect(hintEl(again.container)).toBeNull()
  })

  it('a returning student who opens a cluster during stage 1: its route opens, and the guide goes on there', async () => {
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).not.toBeNull())
    await waitFor(() => expect(step(container)).toBe('map.main'))
    expect(shownBefore('clusterHint', OWNER)).toBe(true)
  })

  it('with storage that throws, a returning student gets stage 1, and no hint after it this visit', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    expect(hintEl(container)).toBeNull()
    press(container, 'data-guide-skip')
    await waitFor(() => expect(talk(container)).toBe('later'))
    fireEvent.click(container.querySelector('[data-guide-ok]')!)
    await settle()
    expect(hintEl(container)).toBeNull()
  })

  it('an account whose guide started but that has not had the hint gets the plain hint', async () => {
    writeGuideProgress(OWNER, { done: [], started: true, resume: null })
    const { container } = await openAt(clusterSky(false))
    await waitFor(() => expect(hintEl(container)).not.toBeNull())
    expect(stepEl(container)).toBeNull()
  })

  it('reduced motion: the cues held still, and Murmi still comes', async () => {
    emulate({ reduced: true })
    layOut()
    const { container } = await openAt(clusterSky(true))
    await waitFor(() => expect(step(container)).toBe('map.ring'))
    expect(container.querySelector('[data-map-tour-cue]')!.hasAttribute('data-map-tour-motion')).toBe(false)
    await waitFor(() => expect(container.querySelector('[data-guide-bubble] [data-shown]')).not.toBeNull(), { timeout: 4000 })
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
    expect(document.querySelector('[data-guide-bubble]')).toBeNull()
  })

  it("the preview's surfaces show each stage fresh", () => {
    const byId = (id: string) => SURFACES.find((candidate) => candidate.id === id)
    expect(byId('map-newcomer')).toMatchObject({ demo: 'newcomer', guide: 'fresh', readyWhen: '[data-guide-bubble] [data-shown]' })
    expect(byId('guide-map')).toMatchObject({ guide: 'fresh' })
    expect(byId('guide-route')).toMatchObject({ guideStage: 'map.main' })
    expect(byId('guide-practise')).toMatchObject({ guideStage: 'practise' })
    expect(byId('guide-practise-route')).toMatchObject({ guideStage: 'practise.star' })
    expect(byId('guide-ask')).toMatchObject({ guideTalk: 'ask' })
    expect(byId('guide-later')).toMatchObject({ guideTalk: 'later' })
  })
})
