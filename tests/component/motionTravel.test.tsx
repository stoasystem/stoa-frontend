/**
 * `useTravellingSurface` and `MotionSwap`: one surface that goes from place to
 * place, sent elsewhere at any point, on a page with a layout.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MotionSwap, useTravellingSurface } from '@/motion'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
let travel: ReturnType<typeof useTravellingSurface>['traveller']
let say: (id: string) => void

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}

function Bubble({ id }: { id: string }) {
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion' })
  travel = traveller
  return (
    <>
      <button type="button" data-star style={{ borderTopLeftRadius: 22 }} />
      <div ref={surfaceRef} data-testid="bubble">
        <div data-motion-plate="top" />
        <div data-motion-plate="end" />
        <div data-motion-part="words"><MotionSwap id={id}><p>{id}</p></MotionSwap></div>
        <div data-motion-part="end" data-testid="end" />
      </div>
    </>
  )
}

const bubble = () => screen.getByTestId('bubble')
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const at = () => {
  const [, x, y] = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\)/.exec(bubble().style.transform) ?? []
  return { x: Number(x), y: Number(y) }
}
const star = () => document.querySelector('[data-star]')
/** The px a frame moves it, now. */
async function step() {
  const from = at().x
  await pass(16)
  return at().x - from
}

beforeEach(() => {
  reduce(false)
  layout = fakeLayout({ '[data-testid=bubble]': [0, 0, 360, 120], '[data-star]': [10, 700, 44, 44], '[data-motion-part=words]': [0, 0, 300, 60] })
  const { rerender } = render(<Bubble id="one" />)
  say = (id) => rerender(<Bubble id={id} />)
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

async function standing(left = 100, top = 100) {
  act(() => travel.to({ left, top }))
  await pass(900)
  expect(at()).toEqual({ x: left, y: top })
}

describe('coming and going', () => {
  it('is not seen until it has a place, then grows out of its origin and leaves nothing on itself', async () => {
    expect(bubble().style.visibility).toBe('hidden')
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    expect(at()).toEqual({ x: 10, y: 700 })
    expect(bubble().style.clipPath).toMatch(/^inset\(0px 316px 76px 0px/)
    await pass(120)
    expect(at().x).toBeGreaterThan(20)
    expect(at().x).toBeLessThan(290)
    await pass(900)
    expect(at()).toEqual({ x: 300, y: 200 })
    expect(bubble().style.clipPath).toBe('')
    expect(bubble().style.opacity).toBe('')
    expect(bubble()).not.toHaveAttribute('data-motion-travelling')
  })

  it('goes home into the star, and says so once; called back on the way, it turns round and never says so', async () => {
    await standing(300, 200)
    const done = vi.fn()
    act(() => travel.home(star(), done))
    await pass(100)
    const midway = at()
    act(() => travel.to({ left: 300, top: 200 }))
    expect(at()).toEqual(midway)
    await pass(900)
    expect(at()).toEqual({ x: 300, y: 200 })
    expect(done).not.toHaveBeenCalled()
    act(() => travel.home(star(), done))
    await pass(900)
    expect(done).toHaveBeenCalledTimes(1)
    expect(at()).toEqual({ x: 10, y: 700 })
    expect(bubble().style.visibility).toBe('hidden')
  })

  it('with nothing to go into it fades where it is, a little lower', async () => {
    await standing(300, 200)
    act(() => travel.home(null, () => {}))
    await pass(100)
    expect(Number(bubble().style.opacity)).toBeLessThan(1)
    expect(at().x).toBe(300)
    await pass(900)
    expect(at().y).toBe(224)
  })
})

describe('from place to place', () => {
  it('sent elsewhere midway it goes on from where it is, at the speed it has', async () => {
    await standing(100, 100)
    act(() => travel.to({ left: 900, top: 100 }))
    await pass(96)
    const speed = await step()
    expect(speed).toBeGreaterThan(20)
    const here = at()
    act(() => travel.to({ left: 100, top: 100 }))
    expect(at()).toEqual(here)
    // Still going the old way, a little slower; then it turns, frame by frame.
    let last = await step()
    expect(last).toBeGreaterThan(0)
    expect(last).toBeLessThan(speed)
    for (let i = 0; i < 40; i++) {
      const now = await step()
      expect(Math.abs(now - last)).toBeLessThan(speed)
      last = now
    }
    await pass(400)
    expect(at()).toEqual({ x: 100, y: 100 })
  })

  it('is one move: never back, never past its place', async () => {
    await standing(100, 100)
    act(() => travel.to({ left: 900, top: 500 }))
    let last = 100
    for (let i = 0; i < 60; i++) {
      await pass(16)
      expect(at().x).toBeGreaterThanOrEqual(last)
      expect(at().x).toBeLessThanOrEqual(900)
      last = at().x
    }
    expect(last).toBe(900)
  })

  it('longer words have their room at once, its lower edge staying where it stands over something', async () => {
    act(() => travel.to({ left: 100, top: 500 }, { up: true }))
    await pass(900)
    layout.boxes['[data-testid=bubble]'] = [0, 0, 360, 160]
    act(() => say('two'))
    // Nothing jumps: its foot is still where it was, and rises from there.
    expect(at().y).toBe(500)
    expect(screen.getByTestId('end').style.transform).toBe('translateY(-40px)')
    await pass(900)
    expect(at()).toEqual({ x: 100, y: 460 })
    expect(screen.getByTestId('end').style.transform).toBe('')
  })

  it('shorter words leave its height until it sets out', async () => {
    await standing()
    layout.boxes['[data-testid=bubble]'] = [0, 0, 360, 90]
    act(() => say('two'))
    await pass(300)
    expect(screen.getByTestId('end').style.transform).toBe('translateY(30px)')
    act(() => travel.to({ left: 300, top: 100 }))
    await pass(900)
    expect(screen.getByTestId('end').style.transform).toBe('')
  })
})

describe('with reduced motion', () => {
  it('it is at its new place at once and comes up there in 200 ms; nothing travels, nothing is cut', async () => {
    cleanup()
    reduce(true)
    render(<Bubble id="one" />)
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    for (const place of [{ left: 300, top: 200 }, { left: 700, top: 400 }]) {
      act(() => travel.to(place))
      expect(at()).toEqual({ x: place.left, y: place.top })
      expect(Number(bubble().style.opacity)).toBe(0)
      expect(bubble().style.clipPath).toBe('none')
      await pass(100)
      expect(at()).toEqual({ x: place.left, y: place.top })
      expect(Number(bubble().style.opacity)).toBeCloseTo(0.5, 0)
      await pass(150)
      expect(bubble().style.opacity).toBe('')
    }
    act(() => travel.home(star(), () => {}))
    await pass(100)
    expect(at()).toEqual({ x: 700, y: 400 })
  })
})

describe('what it says', () => {
  it('changes in its place: the old one out of reach at once, and gone; asked for again on its way out, the same one comes back', async () => {
    const one = screen.getByText('one')
    act(() => say('two'))
    expect(one.closest('[inert]')).not.toBeNull()
    expect(screen.getByText('two').closest('[inert]')).toBeNull()
    await pass(50)
    act(() => say('one'))
    expect(screen.getByText('one')).toBe(one)
    expect(one.closest('[inert]')).toBeNull()
    await pass(900)
    expect(screen.queryByText('two')).toBeNull()
    expect(one.parentElement!.style.opacity).toBe('')
  })
})
