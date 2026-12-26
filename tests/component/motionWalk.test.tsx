/** From one part of a ground to the next (`MotionSwap` with a `sweep`): both on one way, round a pivot, and what is measured meanwhile. */
import { act, cleanup, render } from '@testing-library/react'
import { createRef, type RefObject } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { atRest, MotionSwap, settledBox, SWAP_ROLES, type SwapRole } from '@/motion'
import { fakeLayout } from '../fakes/layout'

const ORDER = ['one', 'two', 'three', 'four', 'five']
const WIDTH = 1000
const PIVOT = { x: 500, y: 2100, r: 2000 }
let layout: ReturnType<typeof fakeLayout>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const all = (state: 'in' | 'out') => [...document.querySelectorAll<HTMLElement>(`[data-motion-swap="${state}"]`)]
/** How far along the curve it is drawn from its place, in px. */
const along = (element: HTMLElement) => Number(/rotate\((-?[\d.e-]+)rad/.exec(element.style.transform)?.[1] ?? 0) * PIVOT.r
const opacity = (element: HTMLElement) => Number(element.style.opacity || 1)

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
beforeEach(() => {
  reduce(false)
  layout = fakeLayout({ '[data-place], [data-motion-swap], button': [0, 0, WIDTH, 600] })
})
afterEach(() => {
  cleanup()
  layout.restore()
})

function Ground({ id, role = 'signs', scroller }: { id: string; role?: SwapRole; scroller?: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={scroller} data-place>
      <MotionSwap id={id} role={role} order={ORDER} pivot={PIVOT} scroller={scroller}>
        <button type="button">{id}</button>
      </MotionSwap>
    </div>
  )
}

describe('a walk to the next part', () => {
  it.each([
    ['on', 'two', 'three', 1],
    ['back', 'two', 'one', -1],
  ])('%s: both go the same way at the same pace, a fixed distance apart, to the exact place', async (_, from, to, way) => {
    const { rerender } = render(<Ground id={from} />)
    expect(all('in')[0].style.transform).toBe('')
    rerender(<Ground id={to} />)
    const far = SWAP_ROLES.signs.sweep * WIDTH
    expect(along(all('in')[0])).toBeCloseTo(way * far, 3)
    expect(all('in')[0].style.transformOrigin).toBe(`${PIVOT.x}px ${PIVOT.y}px`)
    for (let i = 0; i < 8 && all('out').length > 0; i += 1) {
      await pass(16)
      if (all('out').length === 0) break
      expect(along(all('in')[0]) - along(all('out')[0])).toBeCloseTo(way * far, 3)
      expect(Math.min(opacity(all('in')[0]), opacity(all('out')[0]))).toBeLessThan(0.1)
    }
    await pass(900)
    expect(all('out')).toHaveLength(0)
    for (const each of ['transform', 'transform-origin', 'opacity', 'will-change']) expect(all('in')[0].style.getPropertyValue(each)).toBe('')
  })

  it('there to be read by a quarter of a second', async () => {
    render(<Ground id="one" />).rerender(<Ground id="two" />)
    await pass(250)
    expect(opacity(all('in')[0])).toBeGreaterThan(0.8)
  })

  it('what stays the same is underneath at once, and the old fades off it, neither moving', async () => {
    render(<Ground id="one" role="ground" />).rerender(<Ground id="two" role="ground" />)
    await pass(48)
    expect(opacity(all('in')[0])).toBe(1)
    expect(opacity(all('out')[0])).toBeLessThan(1)
    for (const each of [...all('in'), ...all('out')]) expect(each.style.transform).toBe('')
  })

  it('back again on its way out, what is underneath at once keeps no layer of its own', async () => {
    const { rerender } = render(<Ground id="two" role="ground" />)
    rerender(<Ground id="three" role="ground" />)
    await pass(48)
    rerender(<Ground id="two" role="ground" />)
    await pass(900)
    expect(all('in')).toHaveLength(1)
    expect(all('in')[0].style.willChange).toBe('')
  })

  it('changed again and again: at the most one that leaves, and from the second on one that is seen', async () => {
    const { rerender } = render(<Ground id="one" />)
    for (const [i, id] of [...ORDER.slice(1), ...ORDER].entries()) {
      rerender(<Ground id={id} />)
      for (let t = 0; t < 120; t += 40) {
        await pass(40)
        expect(all('in')).toHaveLength(1)
        expect(all('out').length).toBeLessThanOrEqual(1)
        if (i > 1) expect(opacity(all('in')[0])).toBeGreaterThan(0.6)
      }
    }
  })

  it('reduced motion: a fade, and nothing moves', async () => {
    reduce(true)
    render(<Ground id="one" />).rerender(<Ground id="two" />)
    for (let i = 0; i < 20; i += 1) {
      for (const each of [...all('in'), ...all('out')]) expect(each.style.transform).toBe('')
      await pass(16)
    }
    expect(all('out')).toHaveLength(0)
  })
})

describe('meanwhile', () => {
  it('what is measured is measured in its place, and drawn as before afterwards', async () => {
    render(<Ground id="one" />).rerender(<Ground id="two" />)
    await pass(48)
    const drawn = all('in')[0].style.transform
    expect(drawn).toContain('rotate')
    expect(atRest(all('in')[0].firstElementChild!, () => all('in')[0].style.transform)).toBe('none')
    expect(all('in')[0].style.transform).toBe(drawn)
    expect(settledBox(all('in')[0].firstElementChild!)!.left).toBe(0)
    expect(settledBox(all('out')[0].firstElementChild!)).toBeNull()
  })

  it('scrolled back to the top for the new one, the old one stays where it was seen', () => {
    const scroller = createRef<HTMLDivElement>()
    const { rerender } = render(<Ground id="one" scroller={scroller} />)
    scroller.current!.scrollTop = 180
    rerender(<Ground id="two" scroller={scroller} />)
    const before = Number.parseFloat(all('out')[0].style.top) || 0
    scroller.current!.scrollTop = 0
    scroller.current!.dispatchEvent(new Event('scroll'))
    expect(Number.parseFloat(all('out')[0].style.top)).toBe(before - 180)
  })
})
