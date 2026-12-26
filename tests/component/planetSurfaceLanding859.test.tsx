/* Coming down to a planet (stoa-frontend#859): when it says it has landed, what skips it, and that nothing of it stays. */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canvasOf } from '@/dev/surfaceData'
import { PlanetSurface, type PlanetSurfaceProps } from '@/features/starmap/surface/PlanetSurface'
import i18n from '@/i18n'
import { takeCopy } from '@/motion'

const PLACES = [
  { id: 'a', name: 'Adjectives', needs: [] },
  { id: 'b', name: 'Nouns', needs: ['a'] },
  { id: 'c', name: 'Pronouns', needs: [] },
]

/** The browser's animations, which jsdom has none of: on one clock that the test turns. */
class Played {
  static all: Played[] = []
  onfinish: (() => void) | null = null
  currentTime = 0
  state = 'running'
  constructor(
    readonly element: Element,
    readonly options: KeyframeAnimationOptions,
  ) {
    Played.all.push(this)
  }
  get end() {
    return Number(this.options.delay ?? 0) + Number(this.options.duration)
  }
  cancel() {
    this.state = 'cancelled'
  }
  /** As the browser does it: what is drawn now is written into the element's style. */
  commitStyles() {
    ;(this.element as HTMLElement).style.setProperty('opacity', '0.5')
  }
  pause() {
    this.state = 'paused'
  }
  play() {
    this.state = 'running'
  }
}
const live = (id: string) => Played.all.filter((one) => one.options.id === id && one.state !== 'cancelled')
function turnTo(ms: number) {
  act(() => {
    for (const one of live('landing')) {
      const before = one.currentTime
      one.currentTime = ms
      if (before < one.end && ms >= one.end && one.state === 'running') one.onfinish?.()
    }
  })
}

let reduced = false
let hidden = false

function surface(props: Partial<PlanetSurfaceProps> = {}) {
  const onLanded = vi.fn()
  const onSelect = vi.fn()
  const page = (more: Partial<PlanetSurfaceProps> = {}) => (
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <PlanetSurface subjectId="german" name="Word classes" places={PLACES} progress={{}} selectedId="b" currentId="b" onSelect={onSelect} landing onLanded={onLanded} {...canvasOf(390, 844)} {...props} {...more} />
      </I18nextProvider>
    </StrictMode>
  )
  const view = render(page())
  const places = within(screen.getByRole('list', { name: 'Word classes' })).getAllByRole('button')
  const flying = () => view.container.querySelector('[data-landing]') !== null
  return { ...view, onLanded, onSelect, places, flying, again: (more: Partial<PlanetSurfaceProps>) => view.rerender(page(more)) }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  Played.all = []
  reduced = hidden = false
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, _frames: Keyframe[], options: KeyframeAnimationOptions) {
      return new Played(this, options)
    },
  })
  vi.stubGlobal('matchMedia', () => ({ matches: reduced, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
})

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('on to another constellation after a landing', () => {
  it('nothing is landed on again, and the vehicles of the new ground bob', () => {
    const { container, again, onLanded, flying } = surface({ id: 'here' })
    turnTo(9999)
    const [vehicle] = live('bob')
    again({ id: 'there', places: PLACES.map((place) => ({ ...place, id: `${place.id}2` })), currentId: 'b2', selectedId: null })
    expect(flying()).toBe(false)
    expect(onLanded).toHaveBeenCalledOnce()
    expect(container.querySelectorAll('[data-motion-swap="in"] [data-landing-part="craft"]')).toHaveLength(1)
    expect(live('bob')).toHaveLength(1)
    expect(live('bob')[0]).not.toBe(vehicle)
  })
})

describe('without a landing', () => {
  it('nothing plays, nothing is added and nothing is said', () => {
    const { container, onLanded } = surface({ landing: undefined })
    expect(Played.all).toHaveLength(0)
    expect(container.querySelector('.planet-landing')).toBeNull()
    expect(onLanded).not.toHaveBeenCalled()
  })
})

describe('the landing', () => {
  it('takes about three seconds, and says so once, when the last of it is over', () => {
    const { onLanded, flying } = surface()
    const end = Math.max(...live('landing').map((one) => one.end))
    expect(end).toBeGreaterThan(2700)
    expect(end).toBeLessThan(3400)
    turnTo(end - 1)
    expect(flying()).toBe(true)
    expect(onLanded).not.toHaveBeenCalled()
    turnTo(end)
    expect(flying()).toBe(false)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(onLanded).toHaveBeenCalledOnce()
  })

  it.each([2, 5, 8])('is no longer with %i places', (count) => {
    const places = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Place ${i}`, needs: [] }))
    surface({ places, currentId: 'p1' })
    expect(Math.max(...live('landing').map((one) => one.end))).toBeLessThan(3400)
  })

  it('brings the places up in learning order', () => {
    const { places } = surface()
    const begins = places.map((place) => Number(live('landing').find((one) => one.element === place)?.options.delay))
    expect(begins).toEqual([...begins].sort((a, b) => a - b))
    expect(new Set(begins).size).toBe(places.length)
  })

  it('shows the finished ground at the end, and the vehicle bobbing on it', () => {
    const { container } = surface()
    turnTo(9999)
    expect(live('landing')).toHaveLength(0)
    expect(container.querySelectorAll('[data-landing-part]:not([data-landing-part="craft"])')).toHaveLength(0)
    expect(container.querySelectorAll('[data-part="vehicle"]')).toHaveLength(1)
    expect(live('bob')).toHaveLength(1)
  })

  it('does not start again when the page draws it anew', () => {
    const { again, onLanded, flying } = surface()
    turnTo(9999)
    again({ selectedId: 'c' })
    expect(flying()).toBe(false)
    expect(onLanded).toHaveBeenCalledOnce()
  })
})

describe('a skip', () => {
  it.each([
    ['a press', () => fireEvent.pointerDown(document.body)],
    ['a key', () => fireEvent.keyDown(document.body, { key: 'Tab' })],
    ['the wheel', () => fireEvent.wheel(document.body)],
  ])('by %s shows the finished picture and says so once', (_, skip) => {
    const start = performance.now()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(start)
    const { onLanded, flying } = surface()
    turnTo(700)
    clock.mockReturnValue(start + 700)
    skip()
    expect(flying()).toBe(false)
    expect(live('landing')).toHaveLength(0)
    skip()
    expect(onLanded).toHaveBeenCalledOnce()
  })

  it('is not made by the rest of the turn of the wheel that opened the page', () => {
    const start = performance.now()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(start)
    const { flying } = surface()
    for (const at of [40, 160, 320, 500]) {
      clock.mockReturnValue(start + at)
      fireEvent.wheel(document.body)
      expect(flying()).toBe(true)
    }
    clock.mockReturnValue(start + 900)
    fireEvent.wheel(document.body)
    expect(flying()).toBe(false)
  })

  it('is all that Escape does then: it closes the page only once landed', () => {
    const closes = vi.fn()
    document.addEventListener('keydown', closes)
    const { flying } = surface()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(flying()).toBe(false)
    expect(closes).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(closes).toHaveBeenCalledOnce()
    document.removeEventListener('keydown', closes)
  })

  it('is not made by a key still held down from the page before', () => {
    const { flying } = surface()
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true })
    expect(flying()).toBe(true)
  })

  it('is made by leaving for another tab', () => {
    const { onLanded, flying } = surface()
    hidden = true
    fireEvent(document, new Event('visibilitychange'))
    expect(flying()).toBe(false)
    expect(onLanded).toHaveBeenCalledOnce()
    expect(live('bob').map((one) => one.state)).toEqual(['paused'])
  })
})

describe('the places while landing', () => {
  it('keep the focus and work from a key or a screen reader', () => {
    const { places, onSelect } = surface()
    places[2].focus()
    fireEvent.click(places[2], { detail: 0 })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('c')
    turnTo(9999)
    expect(document.activeElement).toBe(places[2])
    expect(places[2].isConnected).toBe(true)
  })

  it('are not picked by a press on one that is not up yet; the next press picks', () => {
    const { places, onSelect } = surface()
    turnTo(700)
    const press = () => {
      fireEvent.pointerDown(places[2])
      fireEvent.click(places[2], { detail: 1 })
    }
    press()
    expect(onSelect).not.toHaveBeenCalled()
    press()
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('c')
  })

  it('are not picked by a finger that was down before they came up', () => {
    const { places, onSelect } = surface()
    turnTo(700)
    // A place still at no size at all: the press goes through it to the list.
    fireEvent.pointerDown(places[2].closest('ol')!)
    fireEvent.click(places[2], { detail: 1 })
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('leave the page’s own links alone', () => {
    const go = vi.fn()
    surface({ children: <button type="button" onClick={go}>Galaxy</button> })
    turnTo(700)
    fireEvent.pointerDown(screen.getByText('Galaxy'))
    fireEvent.click(screen.getByText('Galaxy'), { detail: 1 })
    expect(go).toHaveBeenCalledOnce()
  })

  it('are picked by a press on one that is up', () => {
    const { places, onSelect } = surface()
    turnTo(2300)
    fireEvent.pointerDown(places[0])
    fireEvent.click(places[0], { detail: 1 })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('a')
  })
})

describe('where there is nothing to see', () => {
  it.each([
    ['under reduced motion', () => (reduced = true)],
    ['in a tab in the background', () => (hidden = true)],
    ['without the browser’s animations', () => Reflect.deleteProperty(Element.prototype, 'animate')],
  ])('%s it has landed at once', (_, given) => {
    given()
    const { onLanded, flying } = surface()
    expect(flying()).toBe(false)
    expect(onLanded).toHaveBeenCalledOnce()
    expect(live('landing')).toHaveLength(0)
    if (reduced) expect(live('bob')).toHaveLength(0)
  })
})

describe('gone halfway', () => {
  it('a copy of the page taken on the way down is of the landing as far as it had come; once landed nothing of that is left', () => {
    const { container } = surface()
    turnTo(1000)
    const ground = container.querySelector('.planet-surface__ground')!
    const before = ground.getAttribute('style')
    takeCopy(container.querySelector<HTMLElement>('[data-landing]')!, [])
    expect(ground).toHaveStyle({ opacity: '0.5' })
    turnTo(9000)
    expect(ground.getAttribute('style')).toBe(before)
  })

  it('it stops, takes its listeners along and never says it has landed', () => {
    const { unmount, onLanded } = surface()
    turnTo(1200)
    unmount()
    expect(live('landing')).toHaveLength(0)
    turnTo(9999)
    fireEvent.pointerDown(document.body)
    fireEvent.keyDown(document.body, { key: 'a' })
    expect(onLanded).not.toHaveBeenCalled()
  })
})
