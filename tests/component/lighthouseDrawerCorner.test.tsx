/**
 * On a phone Murmi's open lighthouse drawer reaches across the map's bottom right corner: the button column
 * (the zoom pair, and over it the lighthouse's own button and "one at a time") stood on its "Send" and on every
 * "Set as lighthouse". The column stands over the drawer instead, as it does over the star sheet, follows it as
 * it grows, and is back in its place the moment the drawer is put aside. The drawer grows only as far as leaves the
 * column room under the page's header; on a stage too low for both, the column steps aside.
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
import { GUIDE_SEEN_KEY, LighthousePanel } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

// As measured at 375 x 812: the stage under the app's header, the tree's box ending over the docked composer.
const PHONE = { left: 0, top: 44, width: 375, height: 768 }
const WIDE = { left: 0, top: 56, width: 1280, height: 744 }
const TREE_BOTTOM = 664
const TREE_TOP = 196
/** 375 x 560: the same header and composer, and too little between them for the column and a chat. */
const LOW = { left: 0, top: 44, width: 375, height: 516 }
const LOW_BOTTOM = 412
/** The header's bottom, from the stage's top. */
const TOP_LINE = 76
/** The drawer but for its chat, and the chat's least height (`min-h-24`). */
const CHROME = 114
const CHAT_LEAST = 96
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)

let STAGE = PHONE
/** As high as the chat would have the drawer. */
let drawerHeight = 220
let treeBottom = TREE_BOTTOM
/** The lighthouse's button and "one at a time" over each other. */
let columnHeight = 86
/** Everything said so far, and how far down it is scrolled. */
const CHAT_LENGTH = 900
let scrolled = new WeakMap<Element, number>()
let resized: Array<{ callback: () => void; element: Element }> = []

/** A corner control, laid out from its style as the browser would: `bottom` from the stage's bottom edge. */
function control(element: HTMLElement, height: number, right: number, bottom: number) {
  const up = element.style.bottom ? parseFloat(element.style.bottom) : bottom
  const aside = element.style.right ? parseFloat(element.style.right) : right
  return new DOMRect(STAGE.width - aside - 46, STAGE.top + STAGE.height - up - height, 46, height)
}

/** The open drawer's height: what the chat asks for, up to the cap it is given, or else its room. */
const drawn = (element: HTMLElement) => Math.min(drawerHeight, parseFloat(element.style.maxHeight) || treeBottom - TREE_TOP)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  STAGE = PHONE
  drawerHeight = 220
  treeBottom = TREE_BOTTOM
  columnHeight = 86
  scrolled = new WeakMap()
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
    if (element.matches('[data-starmap-view-toggle]')) return control(element, columnHeight, 16, 0)
    if (element.matches('[data-lighthouse-guide]')) {
      // Folded, the bar ends before the column; then only Murmi is left.
      if (element.hasAttribute('data-tucked')) return new DOMRect(12, treeBottom - 56, 52, 52)
      if (element.hasAttribute('data-peek')) return new DOMRect(12, treeBottom - 60, 295, 56)
      return new DOMRect(0, treeBottom - drawn(element), STAGE.width, drawn(element))
    }
    if (element.matches('[data-constellation-tree]')) return new DOMRect(0, TREE_TOP, STAGE.width, treeBottom - TREE_TOP)
    if (element.matches('[data-starmap-phone-top]')) return new DOMRect(0, STAGE.top, STAGE.width, TOP_LINE)
    if (element.querySelector('[data-starmap-zoom]')) return new DOMRect(STAGE.left, STAGE.top, STAGE.width, STAGE.height)
    return new DOMRect(0, 0, 0, 0)
  })
  const chat = (element: HTMLElement) => drawn(element.closest<HTMLElement>('[data-lighthouse-guide]')!) - CHROME
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.matches('[data-starmap-phone-top]')) return TOP_LINE
    if (this.matches('[data-lighthouse-log]')) return Math.max(CHAT_LEAST, chat(this))
    if (this.matches('[data-lighthouse-guide] form')) return 40
    return 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return this.matches('[data-lighthouse-guide] form') ? CHROME - 40 + Math.max(CHAT_LEAST, chat(this)) : 0
  })
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    if (this.matches('[data-lighthouse-log]')) return Math.max(CHAT_LEAST, chat(this as HTMLElement))
    return this.matches('[data-constellation-tree]') ? treeBottom - TREE_TOP : 0
  })
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return this.matches('[data-lighthouse-log]') ? CHAT_LENGTH : 0
  })
  // Held between the first line and the last, as the browser holds it.
  const held = (element: Element, top: number) => Math.max(0, Math.min(top, element.scrollHeight - element.clientHeight))
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) {
    return held(this, scrolled.get(this) ?? 0)
  })
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, top: number) {
    scrolled.set(this, held(this, top))
  })
  // jsdom has no stylesheet: the class's own height.
  const look = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = look(element, pseudo)
    if (element.matches('[data-lighthouse-log].min-h-24')) Object.defineProperty(style, 'minHeight', { value: `${CHAT_LEAST}px`, configurable: true })
    return style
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
/** The browser's word that the drawer's room changed. */
const turn = (stage: typeof PHONE, bottom: number) => {
  STAGE = stage
  treeBottom = bottom
  act(() => resized.filter((one) => one.element.matches('[data-constellation-tree]')).forEach((one) => one.callback()))
}
const chatLog = () => $('[data-lighthouse-log]')!
/** How much of the chat is still under what is shown: 0 at its newest line. */
const below = () => chatLog().scrollHeight - chatLog().clientHeight - chatLog().scrollTop
const scrollTo = (top: number) => {
  chatLog().scrollTop = top
  fireEvent.scroll(chatLog())
}
const drawerTop = () => guide()!.getBoundingClientRect().top
const place = () => [zoom(), column()].map((element) => [element.style.bottom, element.style.right, element.style.visibility])

describe('the corner buttons and the phone’s lighthouse drawer', () => {
  it('stand 8 px over the drawer as soon as it is open, and go up with it as the chat grows', async () => {
    await draw()
    expect(zoom().getBoundingClientRect().bottom).toBeGreaterThan(TREE_BOTTOM - drawerHeight)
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

  it('are still there however long the chat grows: the drawer stops under them and the header, and the chat scrolls', async () => {
    await draw()
    open()
    const toggle = $('[data-lighthouse-toggle]')!
    toggle.focus()
    grow(610)
    expect(zoom().style.visibility).toBe('')
    expect(column().style.visibility).toBe('')
    expect(toggle).toHaveFocus()
    const pair = zoom().getBoundingClientRect()
    const beside = column().getBoundingClientRect()
    // Right under the header, no pixel of the drawer's given away.
    expect(pair.top).toBe(STAGE.top + TOP_LINE)
    expect(drawerTop() - pair.bottom).toBe(8)
    // The column stands beside the pair, tops level, and clears the drawer too.
    expect(beside.top).toBe(pair.top)
    expect(beside.right).toBeLessThan(pair.left)
    expect(beside.bottom).toBeLessThan(drawerTop())
    expect($('[data-lighthouse-log]')).toHaveClass('min-h-24', 'overflow-y-auto')
  })

  it('have room for the taller of the two: a column higher than the pair stops the drawer sooner, and stays out of it', async () => {
    await draw()
    open()
    grow(610)
    const most = parseFloat(guide()!.style.maxHeight)
    columnHeight = 130
    grow(611)
    expect(parseFloat(guide()!.style.maxHeight)).toBe(most - 40)
    const beside = column().getBoundingClientRect()
    expect(beside.right).toBeLessThan(zoom().getBoundingClientRect().left)
    expect(beside.top).toBe(STAGE.top + TOP_LINE)
    expect(drawerTop() - beside.bottom).toBe(8)
    expect(column().style.visibility).toBe('')
  })

  it('are there from the first frame when a long chat is opened again', async () => {
    await draw()
    open()
    grow(610)
    const most = guide()!.style.maxHeight
    fireEvent.click($('[data-lighthouse-later]')!)
    open()
    // Set in the same breath as it opened, with no word from the browser.
    expect(most).not.toBe('')
    expect(guide()!.style.maxHeight).toBe(most)
    expect(zoom().style.visibility).toBe('')
    expect(column().style.visibility).toBe('')
  })

  it('leave the folded chat its own height', async () => {
    await draw()
    open()
    expect(guide()!.style.maxHeight).not.toBe('')
    fireEvent.change($('#starmap-lighthouse-input')!, { target: { value: 'music' } })
    fireEvent.submit($('#starmap-lighthouse-input')!.closest('form')!)
    await waitFor(() => expect($('[data-lighthouse-card] button')).not.toBeNull())
    fireEvent.click($('[data-lighthouse-card] button')!)
    await waitFor(() => expect(guide()).toHaveAttribute('data-peek'))
    expect(guide()!.style.maxHeight).toBe('')
  })

  it('step aside on a stage too low for them and a chat, taking no focus with them; the drawer has all its room and keeps its own way out', async () => {
    STAGE = LOW
    treeBottom = LOW_BOTTOM
    await draw()
    open()
    const toggle = $('[data-lighthouse-toggle]')!
    toggle.focus()
    grow(610)
    expect(guide()!.style.maxHeight).toBe('')
    expect(drawerTop()).toBe(TREE_TOP)
    expect(zoom().style.visibility).toBe('hidden')
    expect(column().style.visibility).toBe('hidden')
    expect($('#starmap-lighthouse-input')).toHaveFocus()
    expect($('[data-lighthouse-later]')).toBeInTheDocument()
  })

  it('follow the room when the phone is turned with the drawer open', async () => {
    await draw()
    open()
    grow(610)
    turn(LOW, LOW_BOTTOM)
    expect(guide()!.style.maxHeight).toBe('')
    expect(zoom().style.visibility).toBe('hidden')
    turn(PHONE, TREE_BOTTOM)
    expect(guide()!.style.maxHeight).not.toBe('')
    expect(zoom().style.visibility).toBe('')
  })

  it.each([['with a drawer that fits', 220, PHONE, TREE_BOTTOM], ['with one at its highest', 610, PHONE, TREE_BOTTOM], ['with one that hid them', 610, LOW, LOW_BOTTOM]])('are back in place when it is put aside, before focus returns to its button (%s)', async (_, height, stage, bottom) => {
    STAGE = stage
    treeBottom = bottom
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
    expect(guide()!.style.maxHeight).toBe('')
    expect(place()).toEqual(before)
    fireEvent.click($('[data-lighthouse-later]')!)
    expect(place()).toEqual(before)
  })
})

describe('the chat in the phone’s lighthouse drawer', () => {
  /** 375 x 667: the drawer stops sooner. */
  const SHORT = { left: 0, top: 44, width: 375, height: 623 }
  const SHORT_BOTTOM = 519

  it('is at its newest line when a long one is opened again', async () => {
    await draw()
    open()
    grow(610)
    scrollTo(0)
    fireEvent.click($('[data-lighthouse-later]')!)
    open()
    expect(below()).toBe(0)
  })

  it('is at its newest line when it is unfolded', async () => {
    await draw()
    open()
    grow(610)
    fireEvent.change($('#starmap-lighthouse-input')!, { target: { value: 'music' } })
    fireEvent.submit($('#starmap-lighthouse-input')!.closest('form')!)
    await waitFor(() => expect($('[data-lighthouse-card] button')).not.toBeNull())
    fireEvent.click($('[data-lighthouse-card] button')!)
    await waitFor(() => expect(guide()).toHaveAttribute('data-peek'))
    fireEvent.click([...guide()!.querySelectorAll('button')].find((one) => !one.matches('[data-lighthouse-later]'))!)
    expect(guide()).not.toHaveAttribute('data-peek')
    expect(below()).toBe(0)
  })

  it('stays at its newest line as its room gets lower, step by step', async () => {
    await draw()
    open()
    grow(610)
    expect(below()).toBe(0)
    turn({ ...PHONE, height: 700 }, 596)
    expect(below()).toBe(0)
    // The word of that scroll comes only once the next step has taken more of the chat: nobody scrolled up.
    STAGE = SHORT
    treeBottom = SHORT_BOTTOM
    guide()!.style.maxHeight = '230px'
    expect(below()).toBeGreaterThan(0)
    fireEvent.scroll(chatLog())
    turn(SHORT, SHORT_BOTTOM)
    expect(below()).toBe(0)
  })

  it('leaves the student at the older line they scrolled up to, until they are back at the end', async () => {
    await draw()
    open()
    grow(610)
    scrollTo(120)
    turn(SHORT, SHORT_BOTTOM)
    expect(chatLog().scrollTop).toBe(120)
    fireEvent.change($('#starmap-lighthouse-input')!, { target: { value: 'mu' } })
    expect(chatLog().scrollTop).toBe(120)
    turn(PHONE, TREE_BOTTOM)
    scrollTo(CHAT_LENGTH)
    turn(SHORT, SHORT_BOTTOM)
    expect(below()).toBe(0)
  })
})

describe('how high the panel may reach', () => {
  it.each([['is not measured on a wide screen', true], ['is measured for the phone’s drawer', false]])('%s', async (_, wide) => {
    const ceiling = vi.fn(() => null)
    const corner = { host: null, buttonClass: '', place: vi.fn(), ceiling }
    render(
      <I18nextProvider i18n={i18n}>
        <LighthouseServerProvider value={fakeLighthouseServer()}>
          <LighthousePanel targets={new Map()} lighthouses={[]} onSaved={vi.fn()} open onOpenChange={vi.fn()} wide={wide} reducedMotion corner={corner} />
        </LighthouseServerProvider>
      </I18nextProvider>,
    )
    fireEvent.change($('#starmap-lighthouse-input')!, { target: { value: 'music' } })
    expect(ceiling.mock.calls.length > 0).toBe(!wide)
  })
})
