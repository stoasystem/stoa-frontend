/**
 * Murmi's docked bubble comes and goes over the phone's carousel: the title and the arrows go to their new
 * places with the constellation on the canvas (`createSlide`, the engine's own frames), which
 * `clusterLandingMark769.test.ts` has.
 */
import { act, cleanup, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Carousel } from '@/features/starmap/components/CarouselCard'
import { regionsOf } from '@/features/starmap/constellation/regions'
import i18n from '@/i18n'
import { createSlide } from '@/motion'
import { sky137 } from '../fakes/constellationSky137'
import { fakeLayout } from '../fakes/layout'

const [first, second] = regionsOf('math')
const map = sky137({}, ['math'])
let layout: ReturnType<typeof fakeLayout>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
beforeEach(async () => {
  await i18n.changeLanguage('en')
  reduce(false)
  layout = fakeLayout({})
  // Laid out by its `top`, drawn by its transform.
  vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
    const { top, transform } = (this as HTMLElement).style
    const off = Number(/translate\([^,]+, (-?[\d.e-]+)px\)/.exec(transform)?.[1] ?? 0)
    return new DOMRect(0, (Number.parseFloat(top) || 0) + off, 390, 40)
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
})

const page = (roomFor: string, slotY: number, titleTop: number) => (
  <I18nextProvider i18n={i18n}>
    <MemoryRouter>
      <Carousel map={map} regionId={first.regionId} prevId={null} nextId={second.regionId} wide={false} slotY={slotY} titleTop={titleTop} roomFor={roomFor} onTurn={vi.fn()} onZoomIn={vi.fn()} />
    </MemoryRouter>
  </I18nextProvider>
)
/** Where each is drawn: what carries it, laid out and transformed. */
const drawn = (selector: string) => document.querySelector(selector)!.parentElement!.getBoundingClientRect().top
const arrow = () => drawn('[data-carousel-step="next"]')
const title = () => drawn('[data-carousel-title]')

describe('the title and the arrows, as the docked bubble comes and goes', () => {
  it('go with the constellation, frame for frame, and turn round where they are', async () => {
    const { rerender } = render(page('', 400, 100))
    expect([arrow(), title()]).toEqual([400, 100])
    rerender(page('120:260', 480, 266))
    expect([arrow(), title()]).toEqual([400, 100])
    // What the engine does with the slot it draws in.
    const slide = createSlide('room', { arrow: 0.25, title: 0.25 })
    slide.from({ arrow: -80, title: -166 })
    for (let i = 0; i < 6; i += 1) {
      await pass(16)
      slide.step(16)
      expect(arrow(), `frame ${i}`).toBeCloseTo(480 + slide.at.arrow, 3)
      expect(title(), `frame ${i}`).toBeCloseTo(266 + slide.at.title, 3)
    }
    const caught = [arrow(), title()]
    rerender(page('', 400, 100))
    expect(arrow()).toBeCloseTo(caught[0], 3)
    expect(title()).toBeCloseTo(caught[1], 3)
    await pass(900)
    expect([arrow(), title()]).toEqual([400, 100])
  })

  it('moved by anything else they are simply there; so are they with reduced motion', () => {
    const { rerender, unmount } = render(page('', 400, 100))
    rerender(page('', 440, 120))
    expect([arrow(), title()]).toEqual([440, 120])
    unmount()
    reduce(true)
    const again = render(page('', 400, 100))
    again.rerender(page('120:260', 480, 266))
    expect([arrow(), title()]).toEqual([480, 266])
  })
})
