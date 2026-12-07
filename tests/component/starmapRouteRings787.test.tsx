/*
 * The gold ring as the star map's rule (#787, part 1): on the whole view a
 * ring round a cluster means "a click opens its learning route", no ring
 * means free exploration.
 *
 *   A. mouse: the cluster under it is ringed (glowing, breathing) and
 *      labelled "Lernroute öffnen", with the route cursor; off a cluster, no
 *      ring; zoomed in, none and no route cursor; zoomed back out, back;
 *   B. the cursor itself (`cursorAt`): the route cursor only where a click
 *      opens a route, the magnifier where it flies in;
 *   C. touch: every cluster keeps a faint ring and "Lernroute", gone once
 *      zoomed in, back at the whole view;
 *   D. reduced motion: no breathing, no fade;
 *   E. a newcomer's first landing (#769) rings its own cluster: the route
 *      rings stand back; the preview's `hoverCluster` holds a ring on;
 *   F. the one-time onboarding says the rule, in all four languages: the
 *      returning student's hint in words, the newcomer's map tour by doing.
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { orderedNebulae } from '@/features/starmap/model/starMap'
import { labelTop, ROUTE_CURSOR, setPreviewHeldCluster } from '@/features/starmap/routeRings/routeRule'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import itLocale from '@/i18n/locales/it/starmap.json'
import { fakeClock, recordingRenderer, skyMap, THEME, type FakeClock, type RecordingRenderer } from './starmapHarness'

const originalMatchMedia = window.matchMedia

/** The media the page reads: a coarse pointer (touch) and reduced motion, each on or off. */
function media({ touch = false, reduced = false }: { touch?: boolean; reduced?: boolean }) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('pointer: coarse') ? touch : query.includes('prefers-reduced-motion') ? reduced : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

function stageRect(width = 1280, height = 776) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
}

const map = skyMap(1000)
const clusterIds = orderedNebulae(map)
  .filter((nebula) => map.stars.some((star) => star.nebulaId === nebula.topicId))
  .map((nebula) => nebula.topicId)

function show({ markCluster = null as string | null } = {}) {
  const clock = fakeClock()
  const renderer = recordingRenderer()
  const opened: string[] = []
  const view = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <StarMapView
            map={map}
            target={{ layer: 'map' }}
            onNavigate={() => {}}
            onOpenCluster={(id) => opened.push(id)}
            markCluster={markCluster}
            scheduler={clock}
            createRendererFor={() => renderer}
          />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => clock.advance(20))
  const stage = view.container.querySelector<HTMLElement>('[data-starmap-stage]')!
  const layer = () => view.container.querySelector<HTMLElement>('[data-route-rings]')!
  const shown = () => [...view.container.querySelectorAll<SVGGElement>('[data-route-ring][data-shown]')].map((g) => g.dataset.routeRing)
  const ring = (id: string) => view.container.querySelector<SVGGElement>(`[data-route-ring="${id}"]`)!
  const label = (id: string) => view.container.querySelector<HTMLElement>(`[data-route-ring-label="${id}"]`)!
  return { clock, renderer, stage, opened, layer, shown, ring, label, ...view }
}

/** A point over a cluster where a click opens its route: the stage shows the route cursor there. */
function overCluster(stage: HTMLElement, renderer: RecordingRenderer, clock: FakeClock) {
  const frame = renderer.last()
  for (let i = 0; i < frame.x.length; i += 7) {
    const x = frame.x[i] + 6
    const y = frame.y[i]
    if (x < 40 || y < 140 || x > 1240 || y > 660) continue
    act(() => {
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: x, clientY: y, buttons: 0, pointerType: 'mouse' })
      clock.advance(20)
    })
    if (stage.style.cursor === ROUTE_CURSOR) return { x, y }
  }
  return null
}

function zoomIn(container: HTMLElement, clock: FakeClock) {
  const button = container.querySelector<HTMLButtonElement>('button[aria-label="Hineinzoomen"]')!
  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
    clock.advance(1500)
  })
}

function zoomOut(container: HTMLElement, clock: FakeClock) {
  const button = container.querySelector<HTMLButtonElement>('button[aria-label="Herauszoomen"]')!
  act(() => {
    for (let i = 0; i < 6; i += 1) fireEvent.click(button)
    clock.advance(3000)
  })
}

beforeEach(async () => {
  await i18n.changeLanguage('de')
  media({})
  stageRect()
})

afterEach(() => {
  setPreviewHeldCluster(null)
  window.matchMedia = originalMatchMedia
  vi.restoreAllMocks()
})

describe('A. with a mouse: the ring under it, nothing once zoomed in', () => {
  it('rings the cluster under the mouse, labelled, glowing and breathing, where its route opens', () => {
    const { clock, renderer, stage, layer, shown, ring, label, opened } = show()
    expect(layer().dataset.routeRings).toBe('hover')
    // Not over a cluster: no ring at all.
    expect(shown()).toEqual([])

    const spot = overCluster(stage, renderer, clock)
    expect(spot, 'nowhere on the whole view a click opens a route').not.toBeNull()
    expect(shown()).toHaveLength(1)
    const id = shown()[0]!
    expect(ring(id).hasAttribute('data-hot')).toBe(true)
    // Placed on its cluster by the engine's frame, with a glow and a breathing stroke.
    const circles = ring(id).querySelectorAll('circle')
    expect(Number(circles[1].getAttribute('r'))).toBeGreaterThan(0)
    expect(circles[0].getAttribute('filter')).toBe('url(#stoa-route-ring-glow)')
    expect(circles[1].hasAttribute('data-route-ring-breathe')).toBe(true)
    expect(label(id).textContent).toBe('Lernroute öffnen')
    expect(label(id).hasAttribute('data-shown')).toBe(true)

    // A click there opens that cluster's route scene, as before.
    act(() => {
      fireEvent.pointerDown(stage, { pointerId: 1, clientX: spot!.x, clientY: spot!.y, button: 0, pointerType: 'mouse' })
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: spot!.x, clientY: spot!.y, button: 0, pointerType: 'mouse' })
      clock.advance(50)
    })
    expect(opened).toEqual([id])
  })

  it('has no ring off the clusters, none once zoomed in, and brings them back at the whole view', () => {
    const { clock, renderer, stage, layer, shown, container } = show()
    const spot = overCluster(stage, renderer, clock)!
    expect(shown()).toHaveLength(1)

    // Off every cluster: gone.
    act(() => {
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: 4, clientY: 300, buttons: 0, pointerType: 'mouse' })
      clock.advance(20)
    })
    expect(shown()).toEqual([])
    expect(stage.style.cursor).not.toBe(ROUTE_CURSOR)

    // Zoomed in past the whole view: free exploration, no rings, no route cursor.
    zoomIn(container, clock)
    expect(layer().dataset.routeRings).toBe('none')
    act(() => {
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: spot.x, clientY: spot.y, buttons: 0, pointerType: 'mouse' })
      clock.advance(20)
    })
    expect(shown()).toEqual([])
    expect(stage.style.cursor).not.toBe(ROUTE_CURSOR)

    // Back at the whole view: the rule again.
    zoomOut(container, clock)
    expect(layer().dataset.routeRings).toBe('hover')
    expect(overCluster(stage, renderer, clock)).not.toBeNull()
    expect(shown()).toHaveLength(1)
  })
})

describe('B. the cursor', () => {
  function engineOn(withClusters: boolean, opens = true) {
    const clock = fakeClock()
    const renderer = recordingRenderer()
    const engine = new StarMapEngine({
      renderer,
      theme: THEME,
      reducedMotion: true,
      scheduler: clock,
      now: clock.now,
      galaxy: true,
      onRequestTarget: () => {},
      ...(withClusters ? { onOpenCluster: () => true, opensClusters: () => opens } : {}),
    })
    engine.setViewport(1280, 776, 1, { top: 120, bottom: 90 })
    engine.setData(map, { layer: 'map' })
    clock.advance(20)
    return { clock, renderer, engine }
  }
  function cursorsOn(engine: StarMapEngine, renderer: RecordingRenderer) {
    const frame = renderer.last()
    const seen = new Set<string>()
    for (let i = 0; i < frame.x.length; i += 5) seen.add(engine.cursorAt(frame.x[i] + 6, frame.y[i]))
    return seen
  }

  it('is a custom route sign with a fallback', () => {
    expect(ROUTE_CURSOR).toMatch(/^url\("data:image\/svg\+xml,.+"\) 16 16, pointer$/)
  })

  it('says "learning route" on the whole view where a click opens one, the magnifier where it flies in', () => {
    const routes = engineOn(true)
    expect(routes.engine.zoom.wholeView).toBe(true)
    const withRoutes = cursorsOn(routes.engine, routes.renderer)
    expect(withRoutes.has(ROUTE_CURSOR)).toBe(true)
    expect(withRoutes.has('zoom-in')).toBe(false)
    routes.engine.destroy()

    // No route scene to open (a map without clusters, or the page has none): the magnifier, as before (#756).
    for (const plain of [engineOn(false), engineOn(true, false)]) {
      const seen = cursorsOn(plain.engine, plain.renderer)
      expect(seen.has(ROUTE_CURSOR)).toBe(false)
      expect(seen.has('zoom-in')).toBe(true)
      plain.engine.destroy()
    }
  })

  it('never says "learning route" once zoomed in past the whole view', () => {
    const { clock, renderer, engine } = engineOn(true)
    for (let i = 0; i < 2; i += 1) {
      engine.step('in')
      clock.advance(1000)
    }
    expect(engine.zoom.wholeView).toBe(false)
    expect(cursorsOn(engine, renderer).has(ROUTE_CURSOR)).toBe(false)
    engine.destroy()
  })
})

describe('C. on touch: a faint ring on every cluster', () => {
  it('rings and labels every cluster at the whole view, none zoomed in, all again zoomed out', () => {
    media({ touch: true })
    const { clock, layer, shown, ring, label, container } = show()
    expect(layer().dataset.routeRings).toBe('all')
    expect(shown()).toEqual(clusterIds)
    for (const id of clusterIds) {
      // Faint, not the mouse's hot ring.
      expect(ring(id).hasAttribute('data-hot')).toBe(false)
      expect(ring(id).querySelectorAll('circle')[1].getAttribute('opacity')).toBe('0.45')
      expect(label(id).textContent).toBe('Lernroute')
    }

    zoomIn(container, clock)
    expect(layer().dataset.routeRings).toBe('none')
    expect(shown()).toEqual([])

    zoomOut(container, clock)
    expect(shown()).toEqual(clusterIds)
  })
})

describe('D. reduced motion', () => {
  it('holds the ring still and lets rings come and go without a fade', () => {
    media({ reduced: true })
    const { clock, renderer, stage, shown, ring, label } = show()
    expect(overCluster(stage, renderer, clock)).not.toBeNull()
    const id = shown()[0]!
    expect(ring(id).querySelectorAll('circle')[1].hasAttribute('data-route-ring-breathe')).toBe(false)
    expect(ring(id).getAttribute('class')).toContain('transition-none')
    expect(label(id).className).toContain('transition-none')
  })

  it('and with motion, the rings fade', () => {
    const { ring } = show()
    expect(ring(clusterIds[0]!).getAttribute('class')).toContain('transition-opacity')
  })
})

describe("E. a newcomer's first landing, and the preview's held ring", () => {
  it('stands back while the first landing rings its cluster (#769)', () => {
    media({ touch: true })
    const { layer, shown } = show({ markCluster: clusterIds[0]! })
    expect(layer().dataset.routeRings).toBe('none')
    expect(shown()).toEqual([])
  })

  it('holds the cluster the preview names ringed, as if hovered', () => {
    setPreviewHeldCluster(clusterIds[1]!)
    const { shown, ring, label } = show()
    expect(shown()).toEqual([clusterIds[1]])
    expect(ring(clusterIds[1]!).hasAttribute('data-hot')).toBe(true)
    expect(label(clusterIds[1]!).textContent).toBe('Lernroute öffnen')
  })

  it("puts the label on the ring's side away from the cluster's name", () => {
    const ringAt = { y: 300, r: 50 }
    // Name below the centre: the label goes above the ring.
    expect(labelTop(ringAt, 340, 28)).toBe(300 - 50 - 6 - 28)
    // Name above, or not drawn: below.
    expect(labelTop(ringAt, 260, 28)).toBe(356)
    expect(labelTop(ringAt, null, 28)).toBe(356)
  })
})

describe('G. no gold ring round a cluster once zoomed in, of any kind', () => {
  it("fades the first landing's ring (#769) out as the zoom leaves the whole view, and brings it back", () => {
    const { clock, renderer, container } = show({ markCluster: clusterIds[0]! })
    expect(renderer.last().markCluster).toBe(0)
    zoomIn(container, clock)
    act(() => clock.advance(1000))
    expect(renderer.last().markCluster).toBe(-1)
    zoomOut(container, clock)
    act(() => clock.advance(1000))
    expect(renderer.last().markCluster).toBe(0)
    expect(renderer.last().markAlpha).toBeGreaterThan(0)
  })

  it('under reduced motion the landing ring goes and comes at once', () => {
    media({ reduced: true })
    const { clock, renderer, container } = show({ markCluster: clusterIds[0]! })
    zoomIn(container, clock)
    expect(renderer.last().markCluster).toBe(-1)
    zoomOut(container, clock)
    expect(renderer.last().markCluster).toBe(0)
    expect(renderer.last().markAlpha).toBe(1)
  })

  it("draws the canvas's own hover ring only on the whole view of a sky of clusters", () => {
    const { clock, renderer, stage, container } = show()
    const spot = overCluster(stage, renderer, clock)!
    expect(renderer.last().hoverRing).toBeGreaterThanOrEqual(0)
    // One step in: past the whole view, stars not pickable yet. A click there still flies in, but no ring says "route".
    act(() => {
      fireEvent.click(container.querySelector<HTMLButtonElement>('button[aria-label="Hineinzoomen"]')!)
      clock.advance(1500)
    })
    expect(container.querySelector<HTMLElement>('[data-route-rings]')!.dataset.routeRings).toBe('none')
    for (const [dx, dy] of [[0, 0], [4, 0], [0, 4], [-4, 0]]) {
      act(() => {
        fireEvent.pointerMove(stage, { pointerId: 1, clientX: spot.x + dx, clientY: spot.y + dy, buttons: 0, pointerType: 'mouse' })
        clock.advance(20)
      })
      expect(renderer.last().hoverRing).toBe(-1)
      expect(stage.style.cursor).not.toBe(ROUTE_CURSOR)
    }
    expect(container.querySelectorAll('[data-route-ring][data-shown]')).toHaveLength(0)
  })
})

describe('F. the onboarding says the rule once, in four languages', () => {
  const locales = { de, en, fr, it: itLocale }
  const ring = { de: /goldener? Ring/, en: /gold ring/, fr: /anneau doré/, it: /anello dorato/ }
  const zoom = { de: /Zoom hinein.*heraus/, en: /Zoom in.*zoom out/, fr: /Zoome.*dézoome/, it: /Ingrandisci.*rimpicciolisci/ }
  const ringNamed = { de: /goldenen Ring/, en: /gold ring/, fr: /anneau doré/, it: /anello dorato/ }
  const zoomIn = { de: /Zoom jetzt hinein/, en: /zoom in/, fr: /zoome/, it: /ingrandisci/ }
  const zoomOut = { de: /Zoom jetzt wieder heraus/, en: /zoom back out/, fr: /dézoome/, it: /rimpicciolisci/ }

  for (const [lang, locale] of Object.entries(locales) as [keyof typeof locales, typeof en][]) {
    it(`${lang}: the returning student's hint says ring = route, zoom = explore; a newcomer is shown it by the map tour`, () => {
      for (const key of ['hintBody', 'hintBodyChanged'] as const) {
        const text = locale.clusterGuide[key]
        expect(text, `${lang}.${key}`).toMatch(ring[lang])
        expect(text, `${lang}.${key}`).toMatch(zoom[lang])
        // Short: the old line plus at most two short sentences.
        expect(text.split(/[.!?](\s|$)/).filter((part) => part.trim().length > 1).length, `${lang}.${key}`).toBeLessThanOrEqual(4)
      }
      // A newcomer walks the map tour first (#787), which shows the rule by doing and Murmi names it, step
      // by step: the landing's bubble says where to begin and names the ring once more, briefly -- two
      // sentences, no zoom -- and the tour's spoken sentences carry the rule for a screen reader.
      const startBody = locale.clusterGuide.startBody
      expect(startBody, `${lang}.startBody`).toMatch(ringNamed[lang])
      expect(startBody, `${lang}.startBody`).not.toMatch(zoom[lang])
      expect(startBody.split(/[.!?](\s|$)/).filter((part) => part.trim().length > 1).length, `${lang}.startBody`).toBeLessThanOrEqual(2)
      expect(locale.mapTour.bubble.cluster.title, `${lang}.mapTour.bubble.cluster.title`).toMatch(new RegExp(ring[lang].source, 'i'))
      for (const key of ['cluster', 'clusterTouch'] as const) expect(locale.mapTour.say[key], `${lang}.mapTour.say.${key}`).toMatch(ring[lang])
      for (const key of ['zoom', 'zoomTouch'] as const) expect(locale.mapTour.say[key], `${lang}.mapTour.say.${key}`).toMatch(zoomIn[lang])
      for (const key of ['overview', 'overviewTouch'] as const) expect(locale.mapTour.say[key], `${lang}.mapTour.say.${key}`).toMatch(zoomOut[lang])
      expect(locale.routeRings.open.length).toBeGreaterThan(0)
      expect(locale.routeRings.label.length).toBeGreaterThan(0)
    })
  }

  it('German says "du" and writes no ß', () => {
    expect(de.routeRings.open).toBe('Lernroute öffnen')
    expect(de.routeRings.label).toBe('Lernroute')
    for (const text of [de.clusterGuide.hintBody, de.clusterGuide.hintBodyChanged, de.clusterGuide.startBody, de.routeRings.open, de.routeRings.label, de.mapTour.skip, ...Object.values(de.mapTour.say), ...Object.values(de.mapTour.bubble).flatMap((step) => Object.values(step))]) {
      expect(text).not.toMatch(/ß/)
      expect(text).not.toMatch(/\bSie\b|\bIhre?\b/)
    }
    expect(de.clusterGuide.startBody).toContain('{{name}}')
  })
})
