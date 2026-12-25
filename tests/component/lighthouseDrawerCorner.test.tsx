/**
 * On a phone Murmi's open lighthouse drawer reaches across the map's bottom right corner: the button column
 * (the zoom pair, and over it the lighthouse's own button and "one at a time") stood on its "Send" and on every
 * "Set as lighthouse". The column stands over the drawer instead, as it does over the star sheet, follows it as
 * it grows, steps aside when there is no room left, and is back in its place the moment the drawer is put aside.
 * jsdom lays nothing out: the boxes are given by hand, the controls' from their own style.
 */
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { GUIDE_SEEN_KEY } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

// As measured at 375 x 812: the stage under the app's header, the tree's box ending over the docked composer.
const PHONE = { left: 0, top: 44, width: 375, height: 768 }
const WIDE = { left: 0, top: 56, width: 1280, height: 744 }
const TREE_BOTTOM = 664
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)

let STAGE = PHONE
let drawerHeight = 220
let resized: Array<{ callback: () => void; element: Element }> = []

/** A corner control, laid out from its style as the browser would: `bottom` from the stage's bottom edge. */
function control(element: HTMLElement, height: number, right: number, bottom: number) {
  const up = element.style.bottom ? parseFloat(element.style.bottom) : bottom
  const aside = element.style.right ? parseFloat(element.style.right) : right
  return new DOMRect(STAGE.width - aside - 46, STAGE.top + STAGE.height - up - height, 46, height)
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  STAGE = PHONE
  drawerHeight = 220
  resized = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe(element: Element) {
        resized.push({ callback: this.callback, element })
      }
      unobserve() {}
      disconnect() {
        resized = resized.filter((one) => one.callback !== this.callback)
      }
    },
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const element = this as HTMLElement
    if (element.matches('[data-starmap-zoom]')) return control(element, 90, 16, 96)
    if (element.matches('[data-starmap-view-toggle]')) return control(element, 86, 16, 0)
    if (element.matches('[data-lighthouse-guide]')) {
      // Folded, the bar ends before the column; then only Murmi is left.
      if (element.hasAttribute('data-tucked')) return new DOMRect(12, TREE_BOTTOM - 56, 52, 52)
      if (element.hasAttribute('data-peek')) return new DOMRect(12, TREE_BOTTOM - 60, 295, 56)
      return new DOMRect(0, TREE_BOTTOM - drawerHeight, STAGE.width, drawerHeight)
    }
    if (element.querySelector('[data-starmap-zoom]')) return new DOMRect(STAGE.left, STAGE.top, STAGE.width, STAGE.height)
    return new DOMRect(0, 0, 0, 0)
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function draw({ offered = false }: { offered?: boolean } = {}) {
  if (offered) window.localStorage.removeItem(GUIDE_SEEN_KEY)
  else window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
  const map = projectStarMap(withDemoYears(demoKnowledgeMap(1000), null), { subjectId: 'math', language: 'en' })
  const clock = fakeClock()
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <MapExtrasValue value={{ studentYear: null, lighthouses: [], horizonChapters: [], provided: true }}>
          <LighthouseServerProvider value={fakeLighthouseServer()}>
            <div data-surface="sky" className="flex">
              <StarMapView map={map} target={{ layer: 'map' }} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} />
            </div>
          </LighthouseServerProvider>
        </MapExtrasValue>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => clock.advance(20))
  await waitFor(() => expect($('[data-starmap-view-toggle] [data-lighthouse-toggle]')).not.toBeNull())
}

const zoom = () => $('[data-starmap-zoom]')!
const column = () => $('[data-starmap-view-toggle]')!
const guide = () => $('[data-lighthouse-guide]:not([data-motion-copy])')
const open = () => fireEvent.click($('[data-lighthouse-toggle]')!)
/** The browser's word that the drawer's height changed. */
const grow = (height: number) => {
  drawerHeight = height
  act(() => resized.filter((one) => one.element === guide()).forEach((one) => one.callback()))
}
const drawerTop = () => TREE_BOTTOM - drawerHeight
const place = () => [zoom(), column()].map((element) => [element.style.bottom, element.style.right, element.style.visibility])

describe('the corner buttons and the phone’s lighthouse drawer', () => {
  it('stand 8 px over the drawer as soon as it is open, and go up with it as the chat grows', async () => {
    await draw()
    expect(zoom().getBoundingClientRect().bottom).toBeGreaterThan(drawerTop())
    open()
    expect(drawerTop() - zoom().getBoundingClientRect().bottom).toBe(8)
    expect(column().getBoundingClientRect().bottom).toBeLessThan(zoom().getBoundingClientRect().top)
    grow(300)
    expect(drawerTop() - zoom().getBoundingClientRect().bottom).toBe(8)
    expect(zoom().style.visibility).toBe('')
  })

  it('stand over it too the time it opens by itself', async () => {
    await draw({ offered: true })
    await waitFor(() => expect(guide()).not.toBeNull())
    expect(drawerTop() - zoom().getBoundingClientRect().bottom).toBe(8)
  })

  it('step aside for a drawer that leaves no room, taking no focus with them; the drawer keeps its own way out', async () => {
    await draw()
    open()
    const toggle = $('[data-lighthouse-toggle]')!
    toggle.focus()
    grow(610)
    expect(zoom().style.visibility).toBe('hidden')
    expect(column().style.visibility).toBe('hidden')
    expect($('#starmap-lighthouse-input')).toHaveFocus()
    expect($('[data-lighthouse-later]')).toBeInTheDocument()
  })

  it.each([['with a drawer that fits', 220], ['with one that hid them', 610]])('are back in place when it is put aside, before focus returns to its button (%s)', async (_, height) => {
    await draw()
    const before = place()
    open()
    grow(height)
    expect(place()).not.toEqual(before)
    const toggle = $('[data-lighthouse-toggle]')!
    const seen: string[] = []
    toggle.addEventListener('focus', () => seen.push(column().style.visibility))
    fireEvent.click($('[data-lighthouse-later]')!)
    expect(guide()).toBeNull()
    expect(place()).toEqual(before)
    await waitFor(() => expect(toggle).toHaveFocus())
    // A hidden button takes no focus in a browser (jsdom lets it).
    expect(seen).toEqual([''])
  })

  it.each([['on a phone', PHONE], ['on a wide screen', WIDE]])('do not wait for the still copy that sees itself out across their corner (%s)', async (_, stage) => {
    STAGE = stage
    await draw()
    const before = place()
    const lane = zoom().getBoundingClientRect()
    open()
    // One put aside before it has moved at all leaves no copy.
    await waitFor(() => expect(guide()).not.toHaveAttribute('data-motion-moving'), { timeout: 3000 })
    fireEvent.click($('[data-lighthouse-later]')!)
    // The copy comes a moment after the close, and the corner is measured again with it there.
    await act(async () => {})
    const copy = $('[data-lighthouse-guide][data-motion-copy]')!
    expect(copy).toBeInTheDocument()
    const box = copy.getBoundingClientRect()
    expect(box.right).toBeGreaterThan(lane.left)
    expect(box.top).toBeLessThan(lane.bottom)
    expect(box.bottom).toBeGreaterThan(lane.top)
    expect(place()).toEqual(before)
  })

  it('keep their place beside the folded chat', async () => {
    await draw()
    const before = place()
    open()
    fireEvent.change($('#starmap-lighthouse-input')!, { target: { value: 'music' } })
    fireEvent.submit($('#starmap-lighthouse-input')!.closest('form')!)
    await waitFor(() => expect($('[data-lighthouse-card] button')).not.toBeNull())
    fireEvent.click($('[data-lighthouse-card] button')!)
    await waitFor(() => expect(guide()).toHaveAttribute('data-peek'))
    expect(place()).toEqual(before)
  })

  it('keep their place on a wide screen, where the panel stands beside them and grows out of its button across them', async () => {
    STAGE = WIDE
    await draw()
    const before = place()
    open()
    expect(guide()!.getBoundingClientRect().right).toBeGreaterThan(zoom().getBoundingClientRect().left)
    expect(place()).toEqual(before)
    fireEvent.click($('[data-lighthouse-later]')!)
    expect(place()).toEqual(before)
  })
})
