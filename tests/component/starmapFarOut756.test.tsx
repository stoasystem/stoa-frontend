/*
 * What the map says and does from far out, left over from the zoom hint
 * (#756), whose line along the map's bottom went with the new onboarding:
 *
 *   E. from far out the mouse lights the cluster a click goes into, whole,
 *      under a magnifier; once stars can be picked, only a star answers;
 *   F. the help dialog and the first reveal say a star may be chosen freely,
 *      in all four languages.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { clusterAsDrawn } from '@/features/starmap/render/canvas2d'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer, skyMap, THEME } from './starmapHarness'

function stageRect(width = 1280, height = 776) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('E. the mouse from far out', () => {
  it('rings the cluster as drawn: round its stars, not round the cloud', () => {
    // Three stars of nebula 1 in a 40 x 30 box, one of nebula 0 far away, one of nebula 1 not drawn.
    const of = [1, 1, 1, 0, 1]
    const x = [100, 140, 120, 900, 500]
    const y = [200, 200, 230, 900, 500]
    const alpha = [1, 1, 1, 1, 0]
    const around = clusterAsDrawn(1, of, x, y, alpha, 5)!
    expect(around.x).toBe(120)
    expect(around.y).toBe(215)
    expect(around.r).toBeCloseTo(Math.hypot(20, 15), 5)
    expect(clusterAsDrawn(2, of, x, y, alpha, 5)).toBeNull()
  })

  function engineOn() {
    const clock = fakeClock()
    const renderer = recordingRenderer()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, galaxy: true, onRequestTarget: () => {} })
    engine.setViewport(1280, 776, 1, { top: 120, bottom: 90 })
    engine.setData(skyMap(1000), { layer: 'map' })
    clock.advance(20)
    return { clock, renderer, engine }
  }

  it('lights the whole cluster a click goes into, under a magnifier, and only a star once stars can be picked', () => {
    const { clock, renderer, engine } = engineOn()
    expect(engine.zoom.pickable).toBe(false)
    const frame = renderer.last()
    let spot: { x: number; y: number } | null = null
    for (let i = 0; i < frame.x.length && !spot; i += 5) {
      const x = frame.x[i] + 10
      const y = frame.y[i]
      if (engine.cursorAt(x, y) === 'zoom-in') spot = { x, y }
    }
    expect(spot, 'nowhere on the panorama a click goes into a cluster').not.toBeNull()
    engine.hoverAt(spot!.x, spot!.y)
    clock.advance(20)
    expect(renderer.last().hoverRing).toBeGreaterThanOrEqual(0)

    // Zoomed in until stars can be picked: no cluster ring, no magnifier.
    for (let i = 0; i < 6; i += 1) {
      engine.step('in')
      clock.advance(1000)
    }
    expect(engine.zoom.pickable).toBe(true)
    engine.hoverAt(spot!.x, spot!.y)
    clock.advance(20)
    expect(renderer.last().hoverRing).toBe(-1)
    expect(engine.cursorAt(spot!.x, spot!.y)).not.toBe('zoom-in')
    engine.hoverAt(null)
    clock.advance(20)
    expect(renderer.last().hoverRing).toBe(-1)
    engine.destroy()
  })
})

describe('F. the words, in four languages', () => {
  const locales = { de, en, fr, it: it_ } as const

  it.each(Object.entries(locales))('%s: the help dialog says a star may be chosen freely; the first reveal names the next star last', (_, locale) => {
    expect(locale.legend.choose.length).toBeGreaterThan(40)
    // The first reveal says what a constellation lit whole becomes, then names the next star (2026-12 copy).
    expect(locale.firstReveal.body).toMatch(/\{\{name\}\}$/)
  })

  it('every language says it in its own words', () => {
    for (const lang of ['de', 'fr', 'it'] as const) expect(locales[lang].legend.choose).not.toBe(en.legend.choose)
  })

  it('the help dialog says it after how to move', async () => {
    stageRect()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky" className="flex">
            <StarMapView map={skyMap(1000)} target={{ layer: 'map' }} onNavigate={() => {}} scheduler={fakeClock()} createRendererFor={() => recordingRenderer()} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: en.help.open }))
    const dialog = await screen.findByRole('dialog')
    const pointer = dialog.querySelector('[data-legend-pointer]')!
    const choose = dialog.querySelector('[data-legend-choose]')!
    expect(choose.textContent).toBe(en.legend.choose)
    expect(pointer.compareDocumentPosition(choose) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
