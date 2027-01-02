/**
 * Pressing a planet on the home (`landing/useLanding.ts`, `landing/landing.ts`):
 * when it lands, how long it takes, and when the link is only a link. jsdom
 * lays nothing out and plays nothing: the boxes and the browser's player are
 * stood in for. What it looks like is checked in a browser
 * (`tests/e2e-dist/subjectLanding.spec.ts`).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useRef } from 'react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { HOME_PAGE, LANDING, SUBJECT_MAP, SUBJECT_OTHER } from '@/features/solarSystem/landing/names'
import { useLanding, useTakeOff } from '@/features/solarSystem/landing/useLanding'
import { PassageHost, usePassage, usePassagePage, usePassageTo } from '@/motion'

const BOX = { x: 0, y: 64, left: 0, top: 64, width: 1440, height: 836, right: 1440, bottom: 900, toJSON: () => ({}) } as DOMRect
type Given = { duration: number; cancelled: boolean }
let given: Given[]
let reduced = false
/** What the page at the other end has to show: its map, nothing yet, or something else. */
let arrives: typeof SUBJECT_MAP | typeof SUBJECT_OTHER | null

function Home() {
  const landing = useLanding()
  const root = useRef<HTMLElement>(null)
  usePassagePage(HOME_PAGE, root)
  return (
    <div data-ask-host>
      <div data-ask-page>
        <section ref={root} data-solar-home="wide" data-landing-ready={landing.ready || undefined}>
          <h1>Home</h1>
          <div data-solar-box>
            <div>
              {([['math', 'saturn'], ['german', 'mars'], ['chemistry', 'moon']] as const).map(([subjectId, body]) => (
                <div key={subjectId} className="solar-body">
                  <Link to={`/map/${subjectId}`} data-solar-planet={subjectId} onClick={(event) => landing.press(event, { subjectId, body }, `/map/${subjectId}`)}>
                    <PlanetGlyph body={body} size="90px" /> {subjectId}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
function Subject() {
  const takeOff = useTakeOff()
  const passage = usePassage()
  const arriving = usePassageTo(1, LANDING)
  useEffect(() => {
    if (arrives) passage?.page(arrives, document.body)
    return () => passage?.leaving(SUBJECT_MAP, document.body)
  }, [passage])
  return (
    <div data-ask-host>
      <div data-ask-page data-arriving={arriving || undefined}>
        <h1>Map</h1>
        <div data-starmap-stage data-layer="map" />
        <Link to="/" onClick={(event) => takeOff(event, '/')}>Galaxy</Link>
      </div>
    </div>
  )
}

/** In two: what the router draws is there only once the first is over. */
const pass = async (ms: number) => {
  await act(() => vi.advanceTimersByTimeAsync(Math.min(50, ms)))
  await act(() => vi.advanceTimersByTimeAsync(Math.max(0, ms - 50)))
}
async function open() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <PassageHost>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/map/:subjectId" element={<Subject />} />
        </Routes>
      </PassageHost>
    </MemoryRouter>,
  )
  await pass(5000)
  // The module itself is read for real.
  await vi.waitFor(() => expect(document.querySelector('[data-solar-home]')).toHaveAttribute('data-landing-ready'), { timeout: 10_000 })
}
const planet = (subjectId = 'math') => document.querySelector(`[data-solar-planet="${subjectId}"]`)!
const heading = () => screen.getByRole('heading').textContent
const over = () => document.querySelector('[data-landing]')
const longest = () => Math.max(0, ...given.filter((one) => !one.cancelled).map(({ duration }) => duration))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] })
  given = []
  reduced = false
  arrives = SUBJECT_MAP
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(BOX)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  window.matchMedia = (() => ({ matches: reduced, addEventListener() {}, removeEventListener() {} })) as never
  Element.prototype.animate = function (_: Keyframe[], { duration }: { duration: number }) {
    const one = { duration, cancelled: false }
    given.push(one)
    return { cancel: () => (one.cancelled = true), pause() {} }
  } as never
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete (Element.prototype as Partial<Element>).animate
})

describe('pressing a planet', () => {
  // First: what was opened is kept for as long as the page is.
  it('takes long the first time a subject is opened, and is short from then on; the way back is played too', async () => {
    await open()
    const press = async (subjectId: string) => {
      given = []
      fireEvent.click(planet(subjectId))
      const length = longest()
      await pass(6000)
      expect(over()).toBeNull()
      return length
    }
    const back = async () => {
      given = []
      fireEvent.click(screen.getByRole('link', { name: 'Galaxy' }))
      expect(over()).not.toBeNull()
      await pass(6000)
      expect(heading()).toBe('Home')
      expect(over()).toBeNull()
    }
    const full = await press('math')
    await back()
    const again = await press('math')
    expect(again).toBeLessThan(full * 0.8)
    await back()
    // Another subject has its own first time.
    expect(await press('german')).toBe(full)
  })

  it('sets off before the address changes, and leaves nothing behind when it has landed', async () => {
    await open()
    fireEvent.click(planet())
    expect(over()).not.toBeNull()
    expect(over()!.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(longest()).toBeGreaterThan(0)
    expect(heading()).toBe('Home')
    await pass(50)
    expect(heading()).toBe('Map')
    expect(document.querySelector('[data-arriving]')).not.toBeNull()
    await pass(5000)
    expect(over()).toBeNull()
    expect(document.querySelector('[data-arriving]')).toBeNull()
    expect(given.every(({ cancelled }) => cancelled)).toBe(true)
  })

  it.each([
    ['ctrl', { ctrlKey: true }], ['cmd', { metaKey: true }], ['shift', { shiftKey: true }], ['the middle button', { button: 1 }],
  ])('with %s is the browser\'s own', async (_, how) => {
    await open()
    fireEvent.click(planet(), how)
    await pass(200)
    expect(over()).toBeNull()
    expect(given).toEqual([])
  })

  it('on a planet with no ground to land on, the link is a link', async () => {
    await open()
    fireEvent.click(planet('chemistry'))
    expect(heading()).toBe('Map')
    expect(over()).toBeNull()
  })

  it('under reduced motion nothing travels: the home fades out', async () => {
    reduced = true
    await open()
    fireEvent.click(planet())
    expect(over()).not.toBeNull()
    await pass(1000)
    expect(given).toEqual([])
    expect(heading()).toBe('Map')
    expect(over()).toBeNull()
  })
})

describe('a page that is not there', () => {
  it('is waited for, but not for ever', async () => {
    arrives = null
    await open()
    fireEvent.click(planet())
    await pass(4000)
    expect(over()).not.toBeNull()
    await pass(5000)
    expect(over()).toBeNull()
    expect(heading()).toBe('Map')
  })

  it('has something else to say, an error: the landing ends at once', async () => {
    arrives = SUBJECT_OTHER
    await open()
    fireEvent.click(planet())
    await pass(500)
    expect(over()).toBeNull()
    expect(heading()).toBe('Map')
  })
})

describe('on the way', () => {
  it('a key finishes it at once; Escape takes it back to the home', async () => {
    arrives = null
    await open()
    fireEvent.click(planet())
    await pass(100)
    given = []
    fireEvent.keyDown(document.body, { key: 'a' })
    expect(longest()).toBeLessThan(200)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await pass(3000)
    expect(heading()).toBe('Home')
    expect(over()).toBeNull()
  })

  it('a click under it does nothing', async () => {
    arrives = null
    await open()
    fireEvent.click(planet())
    fireEvent.click(planet('chemistry'))
    await pass(100)
    expect(over()?.getAttribute('data-landing')).toBe('math')
  })
})
