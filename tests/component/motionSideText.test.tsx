/** Words that say where the reader is, changed for others: which way they go, what stands beside them, what makes way (`MotionSwap` with an `order`, `MotionGlide`, `MotionAside`). */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MotionAside, MotionGlide, MotionSwap, settledBox, SWAP_ROLES, takeCopy } from '@/motion'
import { fakeLayout } from '../fakes/layout'

const ORDER = ['one', 'two', 'three']
let layout: ReturnType<typeof fakeLayout>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
const x = (element: HTMLElement | null) => Number(/translate\((-?[\d.e-]+)px/.exec(element?.style.transform ?? '')?.[1] ?? 0)
const live = () => $('[data-motion-swap="in"]')
const leaving = () => $('[data-motion-swap="out"]')

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
beforeEach(() => {
  reduce(false)
  layout = fakeLayout({ '[data-place], [data-motion-swap]': [100, 20, 200, 40], '[data-beside]': [60, 20, 30, 30], '[data-stack], [data-motion-copy]': [100, 0, 300, 120] })
})
afterEach(() => {
  cleanup()
  layout.restore()
})

function Words({ id, order = ORDER }: { id: string; order?: string[] }) {
  return (
    <div data-place>
      <MotionSwap id={id} role="heading" order={order}>
        <h1 id="title">{id}</h1>
        <svg><g id={`art-${id}`} /></svg>
      </MotionSwap>
      <MotionGlide id={id} role="heading" data-beside>
        <button type="button">beside</button>
      </MotionGlide>
    </div>
  )
}

describe('words changed for the next or the one before', () => {
  it('on to a later one: the old go left as the new come from the right, to the exact place', async () => {
    const { rerender } = render(<Words id="one" />)
    expect(x(live())).toBe(0)
    rerender(<Words id="two" />)
    expect(live()).toHaveTextContent('two')
    expect(x(live())).toBe(SWAP_ROLES.heading.shift)
    await pass(48)
    expect(x(leaving())).toBeLessThan(-1)
    expect(x(leaving())).toBeGreaterThanOrEqual(-SWAP_ROLES.heading.shift)
    // Never two to be read at once.
    let both = 0
    for (let i = 0; i < 30; i += 1) {
      const seen = $$('[data-motion-swap]').map((each) => Number(each.style.opacity || 1))
      if (seen.filter((each) => each > 0.4).length > 1) both += 1
      await pass(16)
    }
    expect(both).toBe(0)
    await pass(400)
    expect($$('[data-motion-swap]')).toHaveLength(1)
    expect(live()!.style.transform).toBe('')
    expect(live()!.style.opacity).toBe('')
  })

  it('back to an earlier one: the other way; one that is in no order only fades', async () => {
    const { rerender } = render(<Words id="two" />)
    rerender(<Words id="one" />)
    expect(x(live())).toBe(-SWAP_ROLES.heading.shift)
    await pass(48)
    expect(x(leaving())).toBeGreaterThan(1)
    await pass(700)
    rerender(<Words id="elsewhere" />)
    await pass(32)
    expect(live()!.style.transform).toBe('')
    expect(leaving()!.style.transform).toBe('')
    expect(Number(leaving()!.style.opacity)).toBeLessThan(1)
  })

  it('turned back on the way: from where each is, no jump', async () => {
    const { rerender } = render(<Words id="one" />)
    rerender(<Words id="two" />)
    await pass(32)
    const went = x(leaving())
    const faded = leaving()!.style.opacity
    const same = leaving()
    rerender(<Words id="one" />)
    expect(live()).toBe(same)
    expect(x(live())).toBeCloseTo(went, 5)
    expect(live()!.style.opacity).toBe(faded)
    await pass(700)
    expect($$('[data-motion-swap]')).toHaveLength(1)
    expect(live()!.getAttribute('style')).toBe('position: relative;')
  })

  it('turned many times in a hurry they do not pile up, and one title is left', async () => {
    const { rerender } = render(<Words id="one" />)
    for (let i = 1; i < 14; i += 1) {
      rerender(<Words id={ORDER[i % 3]} />)
      await pass(24)
      expect($$('[data-motion-swap]').length).toBeLessThanOrEqual(3)
      expect($$('#title')).toHaveLength(1)
    }
    await pass(800)
    expect($$('h1')).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('what leaves has no id of its own any more, but its drawings keep theirs; back again, it has it back', async () => {
    const { rerender } = render(<Words id="one" />)
    rerender(<Words id="two" />)
    expect(leaving()!.querySelector('h1')!.id).toBe('')
    expect(leaving()!.querySelector('#art-one')).not.toBeNull()
    rerender(<Words id="one" />)
    expect(live()!.querySelector('h1')!.id).toBe('title')
  })

  it('reduced motion: a short fade, nothing moves', async () => {
    reduce(true)
    const { rerender } = render(<Words id="one" />)
    layout.boxes['[data-beside]'] = [60, 20, 30, 30]
    rerender(<Words id="two" />)
    for (let i = 0; i < 6; i += 1) {
      await pass(16)
      for (const each of [...$$('[data-motion-swap]'), $('[data-beside]')!]) expect(each.style.transform).toBe('')
    }
    expect(Number(leaving()?.style.opacity ?? 0)).toBeLessThan(1)
    await pass(260)
    expect($$('[data-motion-swap]')).toHaveLength(1)
  })
})

describe('what stands beside them', () => {
  /** The layout moves it in the commit: the first measuring after it sees the new place. */
  function turn(rerender: (ui: React.ReactElement) => void, id: string, left: number) {
    const spy = vi.mocked(Element.prototype.getBoundingClientRect)
    const real = spy.getMockImplementation()!
    let before = true
    spy.mockImplementation(function (this: Element) {
      if (!this.matches('[data-beside]')) return real.call(this)
      const at = before ? x(this as HTMLElement) : 0
      const [l, top, w, h] = layout.boxes['[data-beside]']
      if (before) {
        before = false
        layout.boxes['[data-beside]'] = [left, top, w, h]
      }
      return new DOMRect(l + at, top, w, h)
    })
    rerender(<Words id={id} />)
    spy.mockImplementation(real)
  }

  it('glides to its new place, and is laid out there from the first', async () => {
    const { rerender } = render(<Words id="one" />)
    const beside = $('[data-beside]')!
    turn(rerender, 'two', 10)
    expect(x(beside)).toBe(50)
    let last = 50
    for (let i = 0; i < 6; i += 1) {
      await pass(16)
      expect(x(beside)).toBeLessThan(last)
      expect(x(beside)).toBeGreaterThan(0)
      last = x(beside)
    }
    // The layout says 10; drawn on its way, whoever makes room for it is told 10 all the same.
    expect(settledBox(beside)!.left).toBeCloseTo(10 - last, 5)
    await pass(900)
    expect(beside.style.transform).toBe('')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('sent elsewhere on the way: on from where it is drawn', async () => {
    const { rerender } = render(<Words id="one" />)
    const beside = $('[data-beside]')!
    turn(rerender, 'two', 10)
    await pass(80)
    const drawn = 10 + x(beside)
    turn(rerender, 'three', 90)
    expect(90 + x(beside)).toBeCloseTo(drawn, 5)
    await pass(900)
    expect(beside.style.transform).toBe('')
  })

  it('moved with the same words, it is simply there', async () => {
    const { rerender } = render(<Words id="one" />)
    turn(rerender, 'one', 10)
    expect($('[data-beside]')!.style.transform).toBe('')
  })

  it('room is made for neither old words nor a copy', async () => {
    const { rerender } = render(<Words id="one" />)
    rerender(<Words id="two" />)
    expect(settledBox(leaving()!.querySelector('h1')!)).toBeNull()
    expect(settledBox(live()!)!.left).toBeCloseTo(100 - x(live()), 5)
  })
})

describe('what makes way', () => {
  const Stack = ({ away, children = <button type="button">find</button> }: { away: boolean; children?: React.ReactNode }) => (
    <main>
      <MotionAside away={away} role="aside" data-stack>
        {children}
      </MotionAside>
    </main>
  )
  const stack = () => $('[data-stack]:not([data-motion-copy])')!
  const copy = () => $('[data-motion-copy]')

  it('is hidden at once; a copy of it, out of reach, fades and is gone', async () => {
    render(<Stack away={false} />).rerender(<Stack away />)
    expect(stack().hidden).toBe(true)
    expect(copy()).toHaveTextContent('find')
    expect(copy()).toHaveAttribute('aria-hidden', 'true')
    expect(copy()).not.toHaveAttribute('data-stack')
    await pass(32)
    expect(Number(copy()!.style.opacity)).toBeLessThan(1)
    await pass(400)
    expect(copy()).toBeNull()
  })

  it('the copy has what went in the same render', () => {
    render(<Stack away={false} />).rerender(<Stack away>{null}</Stack>)
    expect(stack()).toBeEmptyDOMElement()
    expect(copy()).toHaveTextContent('find')
  })

  it('back: there at once, seen only after what it made way for', async () => {
    render(<Stack away />).rerender(<Stack away={false} />)
    expect(stack().hidden).toBe(false)
    await pass(80)
    expect(stack().style.opacity).toBe('0')
    await pass(100)
    expect(Number(stack().style.opacity)).toBeGreaterThan(0)
    await pass(600)
    expect(stack().style.opacity).toBe('')
  })

  it('turned round on the way: as much of it as there was, never two copies', async () => {
    const { rerender } = render(<Stack away={false} />)
    rerender(<Stack away />)
    await pass(32)
    const seen = Number(copy()!.style.opacity)
    rerender(<Stack away={false} />)
    expect(copy()).toBeNull()
    expect(Number(stack().style.opacity)).toBeCloseTo(seen, 5)
    rerender(<Stack away />)
    expect($$('[data-motion-copy]')).toHaveLength(1)
    expect(Number(copy()!.style.opacity)).toBeCloseTo(seen, 5)
    await pass(500)
    expect(copy()).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('away from the first, there is no copy; gone with the page, nor any left', () => {
    const { rerender, unmount } = render(<Stack away />)
    expect(copy()).toBeNull()
    rerender(<Stack away={false} />)
    rerender(<Stack away />)
    unmount()
    expect(copy()).toBeNull()
  })
})

it('a copy draws with clips of its own', () => {
  render(
    <div data-stack>
      <svg><defs><clipPath id="round" /></defs><g clipPath="url(#round)" /></svg>
      <p id="note">note</p>
    </div>,
  )
  const { surface } = takeCopy($('[data-stack]')!, [])!
  const clip = surface.querySelector('clipPath')!
  expect(clip.id).not.toBe('')
  expect(clip.id).not.toBe('round')
  expect(surface.querySelector('g')!.getAttribute('clip-path')).toBe(`url(#${clip.id})`)
  expect(surface.querySelector('p')!.id).toBe('')
})
