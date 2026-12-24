/**
 * The star map's legend (#141 B7): how to move today -- drag, scroll or
 * pinch, pick a star, press and drag a star (on touch, hold first) -- and
 * the keyboard's two orders (#141 E5), in de / en / fr / it. The words sit
 * behind a "?" button, in a dialog (#146, round three C15) -- on a phone and,
 * since #643, on a wide screen too: no legend stays on the map.
 */
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { controlBands, StarMapView } from '@/features/starmap/components/StarMapView'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { fakeClock, recordingRenderer, skyMap } from './starmapHarness'

/** The map at `width` × `height`, inside the sky's tokens as the route renders it. */
function showAt(width: number, height: number, target: LayerTarget = { layer: 'map' }) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
  const clock = fakeClock()
  const navigate = vi.fn()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <StarMapView map={skyMap(10)} target={target} onNavigate={navigate} scheduler={clock} createRendererFor={() => recordingRenderer()} />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => clock.advance(20))
  return { ...view, navigate }
}

/**
 * How far a button's invisible `::before` reaches past its drawn box, px, read
 * off its Tailwind classes (`before:-inset-1.5`, `before:-top-[11px]`, ...).
 */
/**
 * How far a control reaches past what is drawn, on a touch screen only: an
 * invisible ::before under `pointer-coarse:` (TOUCH_REACH), `--touch-reach`
 * past each edge. A mouse gets no reach: no bare `before:` class.
 */
function touchReach(element: HTMLElement): number {
  const names = element.className.split(/\s+/)
  expect(names.filter((name) => name.includes('before:') && !name.startsWith('pointer-coarse:')), 'no reach for a mouse').toEqual([])
  if (!names.includes("pointer-coarse:before:content-['']")) return 0
  const match = names.map((name) => /^\[--touch-reach:(\d+)px\]$/.exec(name)).find(Boolean)
  return match ? Number(match[1]) : 0
}

/** Every string in a locale bundle, with its key. */
function strings(bundle: unknown, prefix = ''): [string, string][] {
  if (typeof bundle === 'string') return [[prefix, bundle]]
  if (!bundle || typeof bundle !== 'object') return []
  return Object.entries(bundle).flatMap(([key, value]) => strings(value, prefix ? `${prefix}.${key}` : key))
}

describe('the star map in French says tu to the student (#267)', () => {
  // The map is the student's: "vous" and its imperatives (Choisissez, faites...) are the parents' and staff's.
  it.each(strings(fr))('%s', (_key, text) => {
    expect(text).not.toMatch(/\b(vous|votre|vos)\b/i)
    expect(text).not.toMatch(/\b\p{L}+ez\b/iu)
  })
})

describe('the legend (#141 B7)', () => {
  const locales = { en, de, fr, it: it_ }

  it('says how to move and both keyboard orders in all four languages', () => {
    for (const [lang, bundle] of Object.entries(locales)) {
      const legend = bundle.legend as Record<string, string>
      expect(legend.hint, lang).toBeUndefined()
      expect(legend.pointer.length, lang).toBeGreaterThan(40)
      expect(legend.keys, lang).toMatch(/Tab/)
      expect(legend.keys, lang).toMatch(/\+/)
      // Short enough to sit in the legend beside the glyphs.
      expect(legend.pointer.length + legend.keys.length, lang).toBeLessThan(330)
    }
    // Each language's own words, not English left behind.
    for (const lang of ['de', 'fr', 'it'] as const) {
      expect(locales[lang].legend.pointer).not.toBe(en.legend.pointer)
      expect(locales[lang].legend.keys).not.toBe(en.legend.keys)
    }
  })

  it('shows both lines behind the wide screen’s "?", in the reader’s language', async () => {
    for (const lang of ['en', 'de', 'fr', 'it'] as const) {
      await i18n.changeLanguage(lang)
      const view = showAt(1280, 776)
      await userEvent.setup().click(screen.getByRole('button', { name: locales[lang].help.open }))
      const dialog = screen.getByRole('dialog', { name: locales[lang].help.open })
      expect(dialog.querySelector('[data-legend-pointer]')?.textContent).toBe(locales[lang].legend.pointer)
      expect(dialog.querySelector('[data-legend-keys]')?.textContent).toBe(locales[lang].legend.keys)
      view.unmount()
      vi.restoreAllMocks()
    }
    await i18n.changeLanguage('en')
  })
})

describe('the "?" (#146 C15, wide screens too since #643)', () => {
  const locales = { en, de, fr, it: it_ }
  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('has its own words in all four languages', () => {
    for (const [lang, bundle] of Object.entries(locales)) {
      expect(bundle.help.open.length, lang).toBeGreaterThan(8)
      expect(bundle.help.close.length, lang).toBeGreaterThan(3)
    }
    for (const lang of ['de', 'fr', 'it'] as const) {
      expect(locales[lang].help.open).not.toBe(en.help.open)
      expect(locales[lang].help.close).not.toBe(en.help.close)
    }
  })

  it('stands in for the legend on a phone and opens the legend’s own words, in the reader’s language', async () => {
    for (const lang of ['en', 'de', 'fr', 'it'] as const) {
      await i18n.changeLanguage(lang)
      const bundle = locales[lang]
      const view = showAt(390, 844)
      // No legend on the map; a help star named for what it opens.
      expect(view.container.querySelector('[data-legend-pointer]')).toBeNull()
      const button = screen.getByRole('button', { name: bundle.help.open })
      expect(button.textContent).toBe('')
      expect(button.querySelector('svg[data-starmap-help-star]')).not.toBeNull()
      expect(button.getAttribute('aria-expanded')).toBe('false')
      const user = userEvent.setup()
      await user.click(button)
      const dialog = screen.getByRole('dialog', { name: bundle.help.open })
      // The legend's words: states, markers, pointer, keys.
      for (const state of ['lit', 'in_progress', 'ready'] as const) expect(within(dialog).getByText(bundle.state[state])).toBeTruthy()
      // 卡 140：先修只是推荐，图例不再有「先修未点亮」。
      expect(within(dialog).queryByText(bundle.legend.waiting)).toBeNull()
      expect(within(dialog).getByText(bundle.marker.recommended)).toBeTruthy()
      expect(within(dialog).getByText(bundle.legend.reviewDue)).toBeTruthy()
      expect(within(dialog).getByText(bundle.legend.label)).toBeTruthy()
      expect(dialog.querySelector('[data-legend-pointer]')?.textContent).toBe(bundle.legend.pointer)
      expect(dialog.querySelector('[data-legend-keys]')?.textContent).toBe(bundle.legend.keys)
      // The close button closes it, and focus goes back to the "?".
      await user.click(within(dialog).getByRole('button', { name: bundle.help.close }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(button)
      view.unmount()
      vi.restoreAllMocks()
    }
  })

  it('opens and closes from the keyboard: Enter or Space opens, focus goes in, Escape closes and focus comes back', async () => {
    const view = showAt(375, 812)
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: en.help.open })
    act(() => button.focus())
    await user.keyboard('{Enter}')
    const dialog = screen.getByRole('dialog', { name: en.help.open })
    expect(dialog.contains(document.activeElement)).toBe(true)
    // Tab stays inside while it is open.
    await user.tab()
    expect(dialog.contains(document.activeElement)).toBe(true)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await user.keyboard(' ')
    expect(screen.getByRole('dialog', { name: en.help.open })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
    view.unmount()
  })

  it('on a nebula, Escape closes only the dialog: the nebula stays chosen', async () => {
    const nebulaId = skyMap(10).nebulae[0].topicId
    const view = showAt(390, 844, { layer: 'nebula', nebulaId })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: en.help.open }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(view.navigate).not.toHaveBeenCalled()
    view.unmount()
  })

  it('is not there with a star chosen, wide or phone (the card or the sheet has the stage)', () => {
    const star = skyMap(10).stars[0]
    for (const [width, height] of [[1280, 776], [390, 844]] as const) {
      const view = showAt(width, height, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
      expect(screen.queryByRole('button', { name: en.help.open }), `${width}`).toBeNull()
      view.unmount()
      vi.restoreAllMocks()
    }
  })
})

describe('the wide screen’s "?" (#643)', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('stands bottom left (card 136 follow-up), a pale-gold star drawn 40 with a 44 px touch target, the zoom pair’s mirror', async () => {
    const view = showAt(1280, 800)
    expect(view.container.querySelector('[data-starmap-legend]'), 'no always-on legend').toBeNull()
    expect(view.container.querySelector('[data-legend-pointer]'), 'nothing of the legend on the map').toBeNull()
    const button = screen.getByRole('button', { name: en.help.open })
    // A star, not a "?" in a glass box: drawn smaller than its target, in the paler lit gold.
    const star = button.querySelector('svg[data-starmap-help-star]')!
    expect(star).not.toBeNull()
    expect(star.getAttribute('aria-hidden')).toBe('true')
    expect(star.getAttribute('class')).toContain('size-[21px]')
    expect(button.className).toContain('text-[color:var(--lit-soft)]')
    // Drawn 40 (the regular button's height); a finger reaches 2 past each edge, to 44.
    expect(button.className).toContain('size-10')
    expect(touchReach(button)).toBe(2)
    // Bottom left over the docked composer, out of the status strip: the zoom pair's mirror, the same pill.
    expect(button.closest('[data-starmap-status]')).toBeNull()
    const corner = button.closest<HTMLElement>('[data-starmap-help-corner]')!
    expect(corner).toHaveAttribute('data-starmap-overlay')
    expect(corner).toHaveAttribute('data-canvas-keepout')
    expect(corner.className).toContain('starmap-flat')
    expect(corner.className).not.toContain('backdrop-blur')
    expect(corner.className).toContain('left-6')
    expect(corner.className).toContain('bottom-[calc(1.5rem+var(--page-bottom-inset,0px))]')
    expect(corner.className).toContain('w-[var(--starmap-zoom-width)]')
    // The zoom pair is always there, bottom right (card 136, follow-up), 44 px too.
    const pair = screen.getByRole('group', { name: en.zoom.group })
    expect(pair.contains(button)).toBe(false)
    expect(pair.className).toContain('right-6')
    expect(pair.className).toContain('bottom-[calc(1.5rem+var(--page-bottom-inset,0px))]')
    expect(pair.className).toContain('flex-col')
    expect(pair).toHaveAttribute('data-starmap-overlay')
    expect(pair).toHaveAttribute('data-canvas-keepout')
    expect(pair.querySelector('[aria-expanded]')).toBeNull()
    for (const zoomButton of within(pair).getAllByRole('button')) {
      expect(zoomButton.className).toContain('size-10')
      expect(touchReach(zoomButton)).toBe(2)
    }
    // 4 apart: each 2 px reach meets the other's in the middle, neither over the other.
    expect(pair.className).toContain('gap-1')
    view.unmount()
  })

  it('is drawn on a phone as on a wide stage, each control 40 drawn and 44 for a finger', async () => {
    const view = showAt(390, 844)
    const button = screen.getByRole('button', { name: en.help.open })
    const pair = screen.getByRole('group', { name: en.zoom.group })
    const [zoomIn, zoomOut] = within(pair).getAllByRole('button')
    // + above -, bottom right over the docked composer.
    expect([zoomIn, zoomOut].map((control) => control.getAttribute('aria-label'))).toEqual([en.zoom.in, en.zoom.out])
    expect(pair.className).toContain('right-4')
    expect(pair.className).toContain('bottom-[calc(1rem+var(--page-bottom-inset,0px))]')
    for (const control of [button, zoomIn, zoomOut]) {
      expect(control.className, control.getAttribute('aria-label')!).toContain('size-10')
      expect(40 + 2 * touchReach(control), control.getAttribute('aria-label')!).toBe(44)
    }
    // Bottom left, the pair's mirror: the same offset over the composer.
    const corner = button.closest<HTMLElement>('[data-starmap-help-corner]')!
    expect(corner.className).toContain('left-4')
    expect(corner.className).toContain('bottom-[calc(1rem+var(--page-bottom-inset,0px))]')
    expect(button.closest('[data-starmap-status]')).toBeNull()
    expect(pair.closest('[data-starmap-status]')).toBeNull()
    expect(button.querySelector('svg[data-starmap-help-star]')?.getAttribute('class')).toContain('size-[21px]')
    view.unmount()
  })

  it('is there on a nebula too', () => {
    const nebulaId = skyMap(10).nebulae[0].topicId
    const view = showAt(1280, 800, { layer: 'nebula', nebulaId })
    expect(screen.getByRole('button', { name: en.help.open })).toBeTruthy()
    view.unmount()
  })

  it('opens the key and how to move, in a panel over the star bottom left, not across the stage', async () => {
    const view = showAt(1280, 800)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: en.help.open }))
    const dialog = screen.getByRole('dialog', { name: en.help.open })
    for (const state of ['lit', 'in_progress', 'ready'] as const) expect(within(dialog).getByText(en.state[state])).toBeTruthy()
    expect(within(dialog).queryByText(en.legend.waiting)).toBeNull()
    expect(within(dialog).getByText(en.legend.reviewDue)).toBeTruthy()
    expect(within(dialog).getByRole('heading', { name: en.legend.label })).toBeTruthy()
    expect(within(dialog).getByRole('heading', { name: en.legend.howLabel })).toBeTruthy()
    expect(dialog.querySelector('[data-legend-pointer]')).not.toBeNull()
    // Over the star bottom left, as high as the room under the top line (card 136 follow-up).
    expect(dialog.className).toContain('left-6')
    expect(dialog.className).toContain('var(--starmap-help-top')
    expect(dialog.className).toContain('max-h-[calc(100%-var(--starmap-top-line,76px)')
    expect(dialog.className).toContain('starmap-flat')
    expect(dialog.className).toMatch(/w-\[min\(460px/)
    expect(dialog.className).not.toContain('inset-x-3')
    expect(dialog.className).toContain('overflow-y-auto')
    view.unmount()
  })

  it('closes on Escape, on its close button and on a click outside, and gives the focus back to the "?"', async () => {
    const view = showAt(1280, 800)
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: en.help.open })

    await user.click(button)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)

    await user.click(button)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en.help.close }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)

    await user.click(button)
    const overlay = view.container.querySelector('[data-starmap-help] .bg-black\\/40')!
    expect(overlay).not.toBeNull()
    await user.click(overlay)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
    view.unmount()
  })

  it('leaves the map a band below that clears the help star, not the old legend’s', () => {
    // The help star 24 px up and 48 tall on its pill. The zoom pair (92) keeps to its 48 px lane at the edge.
    const { bottom } = controlBands(true)
    expect(bottom).toBeGreaterThanOrEqual(24 + 48 + 8)
    expect(bottom).toBeLessThan(164)
  })
})
