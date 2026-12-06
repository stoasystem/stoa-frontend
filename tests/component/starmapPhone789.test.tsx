/**
 * #789 (item 2): the star map on a phone.
 *
 * - A star chosen: its sheet has the bottom, so the zoom pair goes up -- under
 *   the band the subject switcher and the where-you-are line keep, the demo
 *   notice included, not over the switcher (it stood at `top-2`).
 * - The streak (and the score, when there is one) on the whole map, as on a
 *   wide stage; the phone had none.
 * - Murmi's landing bubble on the route is never wider than the screen, and
 *   opens inside the part of the route on screen.
 */
import { act, render } from '@testing-library/react'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { StarMapView, controlBands } from '@/features/starmap/components/StarMapView'
import { orderedStars, type StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { ClusterRouteView } from '@/features/starmap/route/ClusterRouteView'
import { clustersOf } from '@/features/starmap/route/clusters'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import type { KnowledgeMapResponse } from '@/types/practice'
import { fakeClock, recordingRenderer, skyMap } from './starmapHarness'

function phoneStage(width = 390, height = 844) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => vi.restoreAllMocks())

function show(map: StarMap, start: LayerTarget, demo = false) {
  const clock = fakeClock()
  function Page() {
    const [target, setTarget] = useState<LayerTarget>(start)
    return <StarMapView map={map} target={target} onNavigate={setTarget} scheduler={clock} createRendererFor={() => recordingRenderer()} demo={demo} />
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <Page />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => clock.advance(800))
  return view.container
}

function starTarget(map: StarMap): LayerTarget {
  const star = orderedStars(map)[0]
  return { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }
}

describe('the zoom pair with a star chosen on a phone', () => {
  beforeEach(() => phoneStage())

  it('stands under the top band, not over the subject switcher', () => {
    const map = skyMap(1000, 'math')
    const page = show(map, starTarget(map))
    expect(page.querySelector('[data-star-sheet]'), 'the phone sheet is up').not.toBeNull()
    const zoom = page.querySelector<HTMLElement>('[data-starmap-zoom]')!
    expect(zoom).not.toBeNull()
    expect(zoom.className).not.toMatch(/(^|\s)top-2(\s|$)/)
    expect(zoom.style.top).toBe(`${controlBands(false).top}px`)
  })

  it('keeps under the demo notice too', () => {
    const map = skyMap(1000, 'math')
    const page = show(map, starTarget(map), true)
    const zoom = page.querySelector<HTMLElement>('[data-starmap-zoom]')!
    expect(zoom.style.top).toBe(`${controlBands(false, 0, true).top}px`)
    expect(controlBands(false, 0, true).top).toBeGreaterThan(controlBands(false).top)
  })

  it('stays at the bottom with no star chosen', () => {
    const map = skyMap(1000, 'math')
    const page = show(map, { layer: 'map' })
    const zoom = page.querySelector<HTMLElement>('[data-starmap-zoom]')!
    expect(zoom.style.top).toBe('')
    expect(zoom.className).toMatch(/bottom-/)
  })
})

describe('the tally on a phone', () => {
  beforeEach(() => phoneStage())

  it('shows the streak on the whole map, and the score when there is one', () => {
    const base = skyMap(1000, 'math')
    const map = { ...base, summary: { ...base.summary, streakDays: 4, score: 1240 } }
    const page = show(map, { layer: 'map' })
    const tally = page.querySelector<HTMLElement>('[data-starmap-tally]')
    expect(tally, 'the phone has a tally').not.toBeNull()
    expect(tally!.textContent).toContain(i18n.t('starmap:summary.streak', { count: 4 }))
    expect(tally!.textContent).toMatch(/1\D?240 points/)
  })

  it('leaves it out in a nebula, where the line is the way back', () => {
    const map = skyMap(1000, 'math')
    const page = show(map, { layer: 'nebula', nebulaId: orderedStars(map)[0].nebulaId })
    expect(page.querySelector('[data-starmap-tally]')).toBeNull()
  })
})

describe("Murmi's landing bubble on the route", () => {
  let clientWidth: PropertyDescriptor | undefined
  const SCREEN = 320

  beforeEach(() => {
    clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return (this as HTMLElement).classList.contains('route-scroller') ? SCREEN : 0
      },
    })
  })
  afterEach(() => {
    if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth)
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
  })

  it('is no wider than the screen less a margin, and opens on screen', () => {
    const sky = demoClusterMap('en')
    const response: KnowledgeMapResponse = {
      subjectId: 'math',
      galaxies: sky.subjects,
      nebulae: sky.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
      stars: sky.stars as KnowledgeMapResponse['stars'],
      prerequisites: sky.prerequisites,
      summary: sky.summary,
    }
    const map = projectStarMap(response, { subjectId: 'math', language: 'en' })
    const clusters = clustersOf(map, 'en')
    const cluster = clusters.find((c) => c.clusterId === 'geometry')!
    // A star well along the route, so the bubble's natural place runs off the screen's right edge.
    const starNodes = cluster.route.nodes.filter((n) => n.kind === 'star')
    const focus = starNodes[starNodes.length - 3].id
    const view = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <ClusterRouteView map={map} clusters={clusters} cluster={cluster} focusUnitId={focus} landing onBack={vi.fn()} onGo={vi.fn()} onPractise={vi.fn()} />
        </MemoryRouter>
      </I18nextProvider>,
    )
    const bubble = view.container.querySelector<HTMLElement>('[data-scene-landing]')!.parentElement!
    const width = parseFloat(bubble.style.width)
    const left = parseFloat(bubble.style.left)
    expect(width).toBe(SCREEN - 16)

    const starX = parseFloat(view.container.querySelector<HTMLElement>(`[data-unit="${focus}"]`)!.style.left)
    const routeWidth = parseFloat(view.container.querySelector<HTMLElement>('.route-scroller > div')!.style.width)
    // Where the scroller opens: the star in the middle of the screen, within the route.
    const viewLeft = Math.max(0, Math.min(starX - SCREEN / 2, routeWidth - SCREEN))
    expect(left).toBeGreaterThanOrEqual(viewLeft + 8)
    expect(left + width).toBeLessThanOrEqual(viewLeft + SCREEN - 8)
  })
})
