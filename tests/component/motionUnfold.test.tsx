/** Something more in the middle of a page, a word changed for another, a control that is there or not: on a page with a layout. */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { asItOpens, MotionFade, MotionLabel, MotionPlace, MotionUnfold } from '@/motion'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const copies = () => document.querySelectorAll('[data-motion-copy]')
const styleOf = (element: Element | null | undefined) => element?.getAttribute('style') ?? ''

function start(reduced = false) {
  reduce(reduced)
  layout = fakeLayout({
    '[data-motion-unfold]': [100, 300, 400, 0],
    '[data-motion-unfold] > div': [100, 300, 400, 120],
    '[data-motion-copy]': [100, 300, 400, 120],
  })
}
beforeEach(() => start())
afterEach(() => {
  cleanup()
  layout.restore()
})

describe('MotionUnfold', () => {
  function Page({ open }: { open: boolean }) {
    return (
      <div style={{ rowGap: '24px' }}>
        <button type="button">answer</button>
        <MotionUnfold open={open} role="reply" gone>
          <div role="status">{open && 'Right'}</div>
        </MotionUnfold>
      </div>
    )
  }
  const room = () => document.querySelector<HTMLElement>('[data-motion-unfold]')!
  const face = () => room().firstElementChild as HTMLElement

  it('there at once for everyone, its room opens step by step from nothing, and nothing of it is left', async () => {
    const { rerender } = render(<Page open={false} />)
    expect(room().style.position).toBe('absolute')
    expect(screen.getByRole('status')).toBeInTheDocument()
    rerender(<Page open />)
    expect(screen.getByRole('status')).toHaveTextContent('Right')
    expect(Number.parseFloat(room().style.height)).toBe(0)
    expect(room().style.marginTop).toBe('-24px')
    let last = 0
    for (let i = 0; i < 8; i += 1) {
      await pass(16)
      const now = Number.parseFloat(room().style.height)
      expect(now).toBeGreaterThan(last)
      expect(now - last).toBeLessThan(120 * 0.2)
      last = now
    }
    await pass(900)
    expect(styleOf(room())).toBe('')
    expect(styleOf(face())).toBe('')
  })

  it('comes down from behind its own top edge, cut there all the way, and goes back as a copy nobody can reach', async () => {
    const { rerender } = render(<Page open={false} />)
    // How far it is drawn above its place, and how much of its top is cut.
    const drawn = (element: HTMLElement) => ({ up: -Number.parseFloat(element.style.transform.slice('translateY('.length)), cut: Number.parseFloat(element.style.clipPath.slice('inset('.length)) })
    rerender(<Page open />)
    expect(drawn(face())).toEqual({ up: 20, cut: 20 })
    for (let i = 0; i < 8; i += 1) {
      await pass(16)
      const { up, cut } = drawn(face())
      expect(up).toBeGreaterThan(0)
      expect(cut).toBe(up)
    }
    await pass(900)
    rerender(<Page open={false} />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(copies()).toHaveLength(1)
    const copy = copies()[0] as HTMLElement
    expect(copy).toHaveAttribute('aria-hidden', 'true')
    expect(copy.inert).toBe(true)
    // Not in the region that is read out.
    expect(copy.closest('[role="status"]')).toBeNull()
    await pass(60)
    expect(drawn(copy).cut).toBe(drawn(copy).up)
    await pass(900)
    expect(copies()).toHaveLength(0)
    expect(styleOf(room())).toBe('position: absolute;')
  })

  it('turned round on the way, goes on from as high as it is', async () => {
    const { rerender } = render(<Page open={false} />)
    rerender(<Page open />)
    await pass(90)
    const half = Number.parseFloat(room().style.height)
    expect(half).toBeGreaterThan(20)
    expect(half).toBeLessThan(110)
    rerender(<Page open={false} />)
    expect(Number.parseFloat(room().style.height)).toBeCloseTo(half, 1)
    await pass(32)
    const less = Number.parseFloat(room().style.height)
    rerender(<Page open />)
    expect(copies()).toHaveLength(0)
    expect(Number.parseFloat(room().style.height)).toBeCloseTo(less, 1)
    await pass(900)
    expect(styleOf(room())).toBe('')
  })

  it('pressed many times and taken off half way, leaves no copy and no style', async () => {
    const { rerender, unmount } = render(<Page open={false} />)
    for (let i = 0; i < 9; i += 1) {
      rerender(<Page open={i % 2 === 0} />)
      await pass(16)
      expect(copies().length).toBeLessThanOrEqual(1)
    }
    unmount()
    expect(copies()).toHaveLength(0)
    await pass(100)
  })

  it('tells who scrolls it into view how much of the rest each step took, all of it by its end; a hand on the page ends it', async () => {
    const { rerender } = render(<Page open={false} />)
    expect(asItOpens(room(), () => {})).toBe(false)
    rerender(<Page open />)
    let left = 100
    const shares: number[] = []
    expect(asItOpens(screen.getByRole('status'), (share) => {
      shares.push(share)
      left *= 1 - share
    })).toBe(true)
    await pass(900)
    expect(left).toBe(0)
    expect(shares.length).toBeGreaterThan(8)
    expect(asItOpens(room(), () => {})).toBe(false)

    rerender(<Page open={false} />)
    await pass(900)
    rerender(<Page open />)
    const told = vi.fn()
    asItOpens(room(), told)
    window.dispatchEvent(new Event('wheel'))
    await pass(900)
    expect(told).not.toHaveBeenCalled()
  })

  it('reduced motion: its room is there at once, it fades in, and it is gone in one step', async () => {
    layout.restore()
    start(true)
    const { rerender } = render(<Page open={false} />)
    rerender(<Page open />)
    expect(room().style.height).toBe('')
    expect(face().style.transform).toBe('')
    expect(face().style.opacity).toBe('0')
    await pass(400)
    expect(styleOf(face())).toBe('')
    rerender(<Page open={false} />)
    expect(copies()).toHaveLength(0)
    expect(styleOf(room())).toBe('position: absolute;')
  })
})

describe('MotionLabel', () => {
  const Named = ({ label }: { label: string }) => (
    <button type="button">
      <MotionLabel id={label}>{label}</MotionLabel>
    </button>
  )
  const box = () => document.querySelector<HTMLElement>('[data-motion-label]')!
  beforeEach(() => {
    Object.assign(layout.boxes, { '[data-motion-label], [data-motion-words]': [0, 0, 80, 20] })
    layout.boxes['[data-motion-copy]'] = [0, 0, 60, 20]
  })

  it('names the button by the new word at once, and leaves a plain span', async () => {
    const { rerender } = render(<Named label="Check" />)
    rerender(<Named label="Next question" />)
    expect(screen.getByRole('button', { name: 'Next question' })).toBeInTheDocument()
    expect(copies()).toHaveLength(1)
    expect(box().style.width).toBe('80px')
    await pass(600)
    expect(copies()).toHaveLength(0)
    expect(styleOf(box())).toBe('')
    expect(styleOf(box().firstElementChild)).toBe('')
  })

  it('changed again at once, the last word takes over: never two copies, never nothing for long', async () => {
    const { rerender } = render(<Named label="Check" />)
    let seen = 0
    for (let i = 0; i < 12; i += 1) {
      rerender(<Named label={`Word ${i}`} />)
      await pass(32)
      expect(copies().length).toBeLessThanOrEqual(1)
      seen = Math.max(seen, Number((box().firstElementChild as HTMLElement).style.opacity || 1))
    }
    expect(seen).toBeGreaterThan(0.9)
    await pass(600)
    expect(copies()).toHaveLength(0)
  })
})

describe('MotionPlace', () => {
  const Place = ({ id }: { id: string }) => (
    <MotionPlace id={id} role="step" data-place={id}>
      {id}
    </MotionPlace>
  )
  const place = () => document.querySelector<HTMLElement>('[data-place]')!
  /** A page in a window 500 high, with 200 more above the place, that cannot be scrolled past its end. */
  function page(at: number) {
    const high = () => 200 + Math.max(Number.parseFloat(place()?.style.minHeight) || 0, place()?.dataset.place === 'long' ? 600 : 200)
    let top = at
    const fake = {
      get scrollHeight() {
        return Math.max(500, high())
      },
      clientHeight: 500,
      get scrollTop() {
        return (top = Math.min(top, this.scrollHeight - 500))
      },
      scrollTo: (to: { top: number }) => (top = to.top),
    }
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: fake })
    return fake
  }
  afterEach(() => {
    delete (document as { scrollingElement?: unknown }).scrollingElement
  })
  beforeEach(() => {
    layout.boxes['[data-place="long"]'] = [0, 0, 400, 600]
    layout.boxes['[data-place="short"]'] = [0, 0, 400, 200]
  })

  it('a page that would be too short for where it is scrolled goes back little by little', async () => {
    const { rerender } = render(<Place id="long" />)
    const scrolled = page(250)
    rerender(<Place id="short" />)
    expect(scrolled.scrollTop).toBe(250)
    expect(place().style.minHeight).toBe('550px')
    await pass(60)
    expect(scrolled.scrollTop).toBeGreaterThan(0)
    expect(scrolled.scrollTop).toBeLessThan(250)
    await pass(900)
    expect(scrolled.scrollTop).toBe(0)
    expect(styleOf(place())).toBe('')
    rerender(<Place id="long" />)
    expect(styleOf(place())).toBe('')
  })

  it('a page that stays where it is needs none of it', () => {
    const { rerender } = render(<Place id="long" />)
    page(0)
    rerender(<Place id="short" />)
    expect(styleOf(place())).toBe('')
  })
})

describe('MotionFade', () => {
  const Row = ({ hint }: { hint: boolean }) => (
    <div>
      {hint && (
        <MotionFade name="hint">
          <button type="button">Hint</button>
        </MotionFade>
      )}
    </div>
  )
  beforeEach(() => {
    layout.boxes['div'] = [0, 0, 60, 20]
  })

  it('no longer drawn, it is gone at once and a copy fades; back again, that makes way for it; the row gone, nothing is left', async () => {
    const { rerender, unmount } = render(<Row hint />)
    await pass(600)
    expect(styleOf(screen.getByText('Hint').parentElement)).toBe('')
    rerender(<Row hint={false} />)
    await pass(16)
    expect(screen.queryByRole('button')).toBeNull()
    expect(copies()).toHaveLength(1)
    rerender(<Row hint />)
    expect(copies()).toHaveLength(0)
    await pass(600)
    rerender(<Row hint={false} />)
    await pass(600)
    expect(copies()).toHaveLength(0)
    rerender(<Row hint />)
    unmount()
    await pass(16)
    expect(copies()).toHaveLength(0)
  })
})
