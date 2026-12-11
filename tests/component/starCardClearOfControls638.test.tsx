/**
 * The wide star card keeps clear of the map's floating controls (#638).
 *
 * In the production walk-through (1280 x 800) the card stood centred on the
 * stage, as tall as its details: its "Weiter" went under the docked Ask
 * composer (a press on its left half sent the draft) and the zoom pair sat
 * over its lower right corner. The card now keeps to the band between the
 * page's controls -- under the top line, over the docked composer, left of
 * the zoom pair. Since card 136 the zoom folds into the status strip at the
 * top; its follow-up put a zoom pair, always shown, back at the bottom right,
 * so the card again stands left of the pair's lane. A later follow-up has the
 * card fill that whole band (the top right's stack folds away while it is
 * open) and, taller than it, scroll as one: no scroll region inside it.
 *
 * jsdom lays nothing out, so the band is read off the card's own style and
 * the zoom pair's classes; the preview check in the PR is the layout itself.
 */
import { act, render, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STAR_CARD_PLACE, ZOOM_LANE } from '@/features/starmap/components/StarCard'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { fakeClock, recordingRenderer, skyMap } from './starmapHarness'

const map = skyMap(10)
// A star with a chapter to go on with, so the card has its action.
const star = map.stars.find((candidate) => candidate.chapter.lessonCount > 0) ?? map.stars[0]
const TARGET: LayerTarget = { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }

function showAt(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
  const clock = fakeClock()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <StarMapView map={map} target={TARGET} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => clock.advance(20))
  return view
}

describe('the wide star card keeps clear of the floating controls (#638)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('ends over the docked Ask composer, never under it, and starts under the top line', () => {
    const view = showAt(1280, 800)
    const card = view.container.querySelector<HTMLElement>('[data-star-card]')!
    expect(card).not.toBeNull()
    // No longer centred on the whole stage, whatever its height.
    expect(card.className).not.toContain('top-1/2')
    expect(card.className).not.toContain('-translate-y-1/2')
    // Hangs from the band's top, as tall as its content, capped at the band (card 136 follow-up:
    // a short star's card no longer stands half empty).
    expect(card.className).toContain('absolute')
    expect(card.className).not.toContain('my-auto')
    expect(card.className).toContain('h-fit')
    expect(card.style.bottom).toBe('')
    expect(card.style.maxHeight).toContain('100%')
    expect(STAR_CARD_PLACE.bottom).toBe('calc(var(--page-bottom-inset, 0px) + 12px)')
    expect(STAR_CARD_PLACE.top).toContain('var(--starmap-top-line, 0px) + 12px')
    expect(STAR_CARD_PLACE.top).toContain('76px + var(--starmap-notice-height, 0px)')
    // The style carries the band (jsdom may drop a max() it cannot parse; the constant above is what is set).
    expect(card.getAttribute('style')).toContain('--page-bottom-inset')
    view.unmount()
  })

  it('stands left of the zoom pair at the bottom right (card 136, follow-up)', () => {
    const view = showAt(1280, 800)
    const card = view.container.querySelector<HTMLElement>('[data-star-card]')!
    // The stage's 24 px margin and the pair's lane: 48 wide, 12 to spare.
    expect(ZOOM_LANE).toBe(60)
    expect(STAR_CARD_PLACE.right).toBe(24 + ZOOM_LANE)
    expect(card.style.right).toBe('84px')
    // By its attribute: the mocked boxes put every panel over the whole stage, so the pair steps aside here.
    const pair = view.container.querySelector<HTMLElement>('[data-starmap-zoom]')!
    expect(pair).toHaveAttribute('aria-label', en.zoom.group)
    expect(pair.className).toContain('right-6')
    expect(pair.className).toContain('w-[var(--starmap-zoom-width)]')
    expect(pair.closest('[data-starmap-status]')).toBeNull()
    view.unmount()
  })

  it('scrolls as one when taller than the band, its name and gold button first', () => {
    const view = showAt(1280, 800)
    const card = view.container.querySelector<HTMLElement>('[data-star-card]')!
    // The card itself is the one scroll region (card 136 follow-up): nothing inside scrolls on its own.
    expect(card.className).toContain('overflow-y-auto')
    expect(card.querySelector('[data-star-card-scroll]')).toBeNull()
    expect(card.querySelector('[class*="overflow-y-auto"]')).toBeNull()
    const action = card.querySelector<HTMLElement>('[data-star-card-action]')
    expect(action, 'the test star has a chapter to go on with').not.toBeNull()
    expect(within(action!).getByRole('link')).toBeTruthy()
    // The name comes first, then the gold button; no way back of its own (the trail's crumb is that).
    const head = card.querySelector<HTMLElement>('[data-star-card-head]')!
    expect(head.querySelector('h1')).not.toBeNull()
    expect(card.querySelector('a[data-star-back]')).toBeNull()
    expect(head.compareDocumentPosition(action!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    view.unmount()
  })
})
