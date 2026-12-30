/** A card that stays where it is while something else is written on it: `useFollowingHeight` round a `MotionSwap`, on a page with a layout. */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MotionSwap, takeCopy, useFollowingHeight } from '@/motion'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
let show: (id: string, height: number) => void

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
function Card({ id }: { id: string }) {
  const ref = useFollowingHeight<HTMLElement>({ id, role: 'card' })
  return (
    <article ref={ref} data-testid="card">
      <MotionSwap id={id} role="card"><button type="button">{id}</button></MotionSwap>
    </article>
  )
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const card = () => screen.getByTestId('card')
const ground = () => document.querySelector<HTMLElement>('[data-motion-ground]')
const drawn = () => Number.parseFloat(ground()!.style.height)
const layers = () => document.querySelectorAll('[data-motion-swap]').length

function start(reduced = false) {
  reduce(reduced)
  layout = fakeLayout({ '[data-testid=card]': [900, 100, 360, 200] })
  const { rerender } = render(<Card id="one" />)
  show = (id, height) => {
    layout.boxes['[data-testid=card]'] = [900, 100, 360, height]
    rerender(<Card id={id} />)
  }
}
beforeEach(() => start())
afterEach(() => {
  cleanup()
  layout.restore()
})

describe('a card about something else', () => {
  it('has the new content at once, whole; the old is out of reach and soon gone', async () => {
    const same = card()
    show('two', 400)
    expect(card()).toBe(same)
    expect(screen.getByRole('button')).toHaveTextContent('two')
    expect(screen.getByRole('button').closest('[inert]')).toBeNull()
    const old = document.querySelector('[data-motion-swap="out"]')!
    expect(old).toHaveAttribute('inert')
    expect(old).toHaveAttribute('aria-hidden', 'true')
    await pass(600)
    expect(layers()).toBe(1)
  })

  it('its ground goes after the new height, stretching nothing, and leaves nothing behind', async () => {
    show('two', 400)
    expect(drawn()).toBe(200)
    let last = 200
    for (let i = 0; i < 8; i += 1) {
      await pass(16)
      expect(drawn()).toBeGreaterThan(last)
      expect(drawn()).toBeLessThan(400)
      last = drawn()
    }
    expect(card().style.transform).toBe('')
    expect(card().style.clipPath).toContain(`${400 - last}px`)
    await pass(900)
    expect(ground()).toBeNull()
    expect(card().getAttribute('style') ?? '').toBe('')
  })

  it('changed again on the way, the ground goes on from where it is', async () => {
    show('two', 400)
    await pass(100)
    const midway = drawn()
    show('three', 150)
    expect(drawn()).toBeCloseTo(midway, 5)
    await pass(900)
    expect(ground()).toBeNull()
  })

  it('many in a hurry: never more than the one on it, the one leaving, and one ground', async () => {
    for (let i = 0; i < 12; i += 1) {
      show(`star ${i}`, 220 + 20 * i)
      await pass(16)
      expect(screen.getByRole('button')).toHaveTextContent(`star ${i}`)
      expect(layers()).toBeLessThanOrEqual(2)
      expect(document.querySelectorAll('[data-motion-ground]')).toHaveLength(1)
    }
    await pass(900)
    expect(layers()).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('more or less of the same is that high at once', () => {
    show('one', 300)
    expect(ground()).toBeNull()
  })

  it('a copy taken half way is of the settled card', async () => {
    show('two', 400)
    await pass(60)
    const copy = takeCopy(card(), [])!
    expect(ground()).toBeNull()
    expect(copy.surface.querySelector<HTMLElement>('[data-motion-swap="in"]')!.style.opacity).toBe('')
    expect(copy.surface.querySelector<HTMLElement>('[data-motion-swap="out"]')?.style.opacity ?? '0').toBe('0')
  })

  it('reduced motion: that high at once, the words over in 200 ms', async () => {
    cleanup()
    layout.restore()
    start(true)
    show('two', 400)
    expect(ground()).toBeNull()
    expect(layers()).toBe(2)
    await pass(260)
    expect(layers()).toBe(1)
  })
})
