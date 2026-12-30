/*
 * The star's short name (stoa-backend: `stars[].shortName` on /practice/knowledge-map and
 * /practice/knowledge-map/stars, localised like `name`, null or absent where the knowledge base
 * has none): the label drawn on the canvas only. The card, the search, a screen reader's links
 * and the relation rows keep the full `name`.
 *
 * Card 143: the four-language table (constellation/shortNames.data.ts) is the short name where it has
 * one; the backend's is the fallback.
 */
import { act, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { starLabel, type StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { SHORT_NAMES } from '@/features/starmap/constellation/shortNames.data'
import type { SceneData } from '@/features/starmap/render/types'
import { pathForTarget, type LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import type { KnowledgeMapResponse } from '@/types/practice'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

afterEach(() => {
  vi.restoreAllMocks()
})

/** The demo knowledge base as the backend sends it, one star with no short name and one whose short name is null. */
function sky(): { response: KnowledgeMapResponse; absent: string; none: string; short: string } {
  const map = demoClusterMap('en')
  const stars = map.stars.map((star) => ({ ...star })) as KnowledgeMapResponse['stars']
  const [absent, none, short] = stars.filter((star) => star.shortName)
  delete absent.shortName
  none.shortName = null
  expect(short.shortName).toBeTruthy()
  expect(short.shortName).not.toBe(short.name)
  return {
    response: { subjectId: 'math', galaxies: map.subjects, nebulae: map.nebulae.map((n) => ({ ...n, subjectId: 'math' })), stars, prerequisites: map.prerequisites, summary: map.summary },
    absent: absent.unitId,
    none: none.unitId,
    short: short.unitId,
  }
}

describe('a star’s short name', () => {
  it('is the label: the short name where there is one, else the name', () => {
    expect(starLabel({ name: 'Addition and subtraction up to 1000', shortName: '+ and − to 1000' })).toBe('+ and − to 1000')
    expect(starLabel({ name: 'Addition and subtraction up to 1000', shortName: null })).toBe('Addition and subtraction up to 1000')
    expect(starLabel({ name: 'Addition and subtraction up to 1000' })).toBe('Addition and subtraction up to 1000')
    expect(starLabel({ name: 'Addition and subtraction up to 1000', shortName: '  ' })).toBe('Addition and subtraction up to 1000')
  })

  it('comes through the read model to the star, the four-language table first (card 143)', () => {
    const { response, absent, none, short } = sky()
    const map = projectStarMap(response, { subjectId: 'math', language: 'en' })
    const byId = new Map(map.stars.map((star) => [star.unitId, star]))
    // The table has every star of the demo sky: it wins over the backend's, and fills in where the backend has none.
    for (const id of [short, none, absent]) expect(byId.get(id)!.shortName).toBe(SHORT_NAMES[id]!.en)
  })

  it('is what the canvas is handed to draw (and measure) beside each star', () => {
    const { response, absent, none, short } = sky()
    const map = projectStarMap(response, { subjectId: 'math', language: 'en' })
    const scenes: SceneData[] = []
    const renderer = recordingRenderer()
    renderer.setData = (scene) => scenes.push(scene)
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, galaxy: true })
    engine.setViewport(1440, 900, 1, { top: 120, bottom: 90 })
    engine.setData(map, { layer: 'map' })
    clock.advance(20)
    const scene = scenes[scenes.length - 1]
    const of = (unitId: string) => map.stars.find((s) => s.unitId === unitId)!
    // One label per star, each the star's short name where it has one.
    expect([...scene.names].sort()).toEqual(map.stars.map(starLabel).sort())
    for (const id of [short, none, absent]) {
      expect(scene.names).toContain(of(id).shortName)
      expect(scene.names).not.toContain(of(id).name)
    }
  })
})

describe('everything but the canvas keeps the full name', () => {
  function show(map: StarMap, target: LayerTarget) {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800, toJSON: () => ({}),
    } as DOMRect)
    const clock = fakeClock()
    const view = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[pathForTarget('math', target)]}>
          <div data-surface="sky" className="flex">
            <StarMapView map={map} target={target} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => clock.advance(20))
    return view
  }

  // #859: a place on the planet's ground is said as it is written there, by its short name; its whole name heads the card.
  it('a place on the ground says the short name it is drawn with', () => {
    const { response, short } = sky()
    const map = projectStarMap(response, { subjectId: 'math', language: 'en' })
    const star = map.stars.find((s) => s.unitId === short)!
    const { container } = show(map, { layer: 'nebula', nebulaId: star.nebulaId })
    const link = container.querySelector<HTMLElement>(`[data-unit="${short}"]`)!
    expect(link).not.toBeNull()
    expect(link.getAttribute('aria-label')).toContain(star.shortName!)
  })

  it('the star card says the name, never the short one', () => {
    const { response, short } = sky()
    const map = projectStarMap(response, { subjectId: 'math', language: 'en' })
    const star = map.stars.find((s) => s.unitId === short)!
    show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
    const card = document.querySelector<HTMLElement>('[data-star-card]')!
    expect(card).not.toBeNull()
    expect(card.textContent).toContain(star.name)
    expect(card.textContent).not.toContain(star.shortName!)
    // Card 143: the card never does; only its place on the ground does (#859).
    expect(screen.queryAllByText(star.shortName!).filter((el) => !el.closest(`.planet-surface__place[data-unit="${short}"]`))).toHaveLength(0)
  })
})
