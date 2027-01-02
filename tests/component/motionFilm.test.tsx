/**
 * What the browser plays by itself (`src/motion/film.ts`), and a passage whose
 * scene is one: planned whole, planned anew from where it is, and the address
 * changing once its first frame has been painted.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFilm, PassageHost, usePassage, type PassageControls, type PassageEnd, type PassageScene } from '@/motion'

const last = <T,>(all: readonly T[]) => all[all.length - 1]

type Given = { element: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn> }
let given: Given[]
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] })
  given = []
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const one = { element: this, frames, options, cancel: vi.fn(), pause: vi.fn() }
    given.push(one)
    return one as never
  } as never
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  delete (Element.prototype as Partial<Element>).animate
})

describe('a film', () => {
  const part = () => ({ element: document.createElement('div'), at: (t: number) => ({ x: t, opacity: t / 100 }) })
  const plan = { clocks: (ms: number) => ms / 2, length: 200 }

  it('hands each part over whole, moving nothing but transform and opacity', () => {
    createFilm<number>('test').play([part()], plan)
    const [{ frames, options }] = given
    expect(options).toMatchObject({ duration: 200, fill: 'both', id: 'test' })
    expect(frames.length).toBeGreaterThan(10)
    expect(new Set(frames.flatMap((frame) => Object.keys(frame)))).toEqual(new Set(['transform', 'opacity', 'offset']))
    expect(frames[0].transform).toContain('translate(0px')
    expect(last(frames).transform).toContain('translate(100px')
  })

  it('says it is over once, and not if planned anew before; the clocks go on from where they are', async () => {
    const film = createFilm<number>('test')
    const [first, second] = [vi.fn(), vi.fn()]
    film.play([part()], plan, first)
    await vi.advanceTimersByTimeAsync(100)
    expect(film.clocks).toBeCloseTo(50, 0)
    film.play([part()], plan, second)
    expect(given[0].cancel).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('leaves nothing running when it is cleared', async () => {
    const film = createFilm<number>('test')
    const over = vi.fn()
    film.play([part()], plan, over)
    film.clear()
    await vi.advanceTimersByTimeAsync(1000)
    expect(over).not.toHaveBeenCalled()
    expect(given[0].cancel).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('a passage the browser plays', () => {
  let events: string[]
  let arrive: () => void
  let controls: PassageControls
  const scene = (own: PassageControls): PassageScene => {
    controls = own
    return {
      name: 'test',
      film: { play: (goal: PassageEnd, arrived) => { events.push(`play ${goal}`); arrive = arrived }, pause: () => {} },
      endAt: (path) => (path === '/a' ? 0 : path === '/b' ? 1 : null),
      reach: (goal) => goal,
      there: () => true,
      patience: () => 1000,
      frame: () => void events.push('frame'),
      fade: () => {},
      wake: () => true,
      rest: (end) => void events.push(`rest ${end}`),
      aside: () => {},
      drop: () => void events.push('drop'),
      page: () => {},
      leaving: () => {},
    }
  }
  function Start() {
    const passage = usePassage()
    const navigate = useNavigate()
    return (
      <>
        <h1>a</h1>
        <button type="button" onClick={() => passage!.start(scene) && passage!.thenGo(() => void navigate('/b'))}>go</button>
      </>
    )
  }
  const open = () =>
    render(
      <MemoryRouter initialEntries={['/a']}>
        <PassageHost>
          <Routes>
            <Route path="/a" element={<Start />} />
            <Route path="/b" element={<><h1>b</h1><Link to="/a">back</Link></>} />
          </Routes>
        </PassageHost>
      </MemoryRouter>,
    )
  const heading = () => screen.getByRole('heading').textContent
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const press = () => fireEvent.click(screen.getByRole('button'))
  beforeEach(() => {
    events = []
  })

  it('has begun before the address changes, two frames on, and ends when the film says so', async () => {
    open()
    press()
    expect(events).toEqual(['play 1'])
    expect(heading()).toBe('a')
    await pass(40)
    expect(heading()).toBe('b')
    await pass(3000)
    expect(events).toEqual(['play 1'])
    act(() => arrive())
    expect(last(events)).toBe('rest 1')
  })

  it('turned back before the address changed, stays where it is', async () => {
    open()
    press()
    act(() => controls.goBack())
    expect(last(events)).toBe('play 0')
    await pass(500)
    expect(heading()).toBe('a')
    act(() => arrive())
    expect(last(events)).toBe('drop')
  })

  it('cut short before the address changed, goes there at once', () => {
    open()
    press()
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(heading()).toBe('b')
    expect(last(events)).toBe('rest 1')
  })

  it('goes back by the router, and turns round', async () => {
    open()
    press()
    await pass(40)
    act(() => controls.goBack())
    await pass(0)
    expect(heading()).toBe('a')
    expect(last(events)).toBe('play 0')
  })
})
