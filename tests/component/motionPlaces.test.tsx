import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MotionRoom, useMotionSurface } from '@/motion'
import { fakeLayout } from '../fakes/layout'

const originalMatchMedia = window.matchMedia
let layout: ReturnType<typeof fakeLayout>
let reduced = false
const SMALL = [300, 100, 400, 500] as const
const LARGE = [0, 0, 1000, 700] as const
const SIDE = [600, 0, 400, 700] as const

beforeEach(() => {
  reduced = false
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduced-motion') ? reduced : true, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never
  layout = fakeLayout({
    '[data-at="small"], [data-at="small"] > *': [...SMALL],
    '[data-at="large"], [data-at="large"] > *': [...LARGE],
    '[data-at="side"], [data-at="side"] > *': [...SIDE],
    '[data-at="small"] header': [300, 100, 400, 40],
    '[data-at="large"] header': [200, 0, 800, 40],
    '[data-at="side"] header': [600, 0, 400, 40],
    '[data-window] p': [320, 150, 300, 300],
    '[data-room="whole"]': [0, 0, 1000, 700],
    '[data-room="beside"]': [0, 0, 600, 700],
    '[data-room="whole"] [data-card]': [800, 100, 180, 100],
    '[data-room="beside"] [data-card]': [400, 100, 180, 100],
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
  window.matchMedia = originalMatchMedia
})

type Place = 'small' | 'large' | 'side'
function Window({ place, open = true, onClose = () => {} }: { place: Place; open?: boolean; onClose?: () => void }) {
  const surface = useRef<HTMLDivElement>(null)
  const motion = useMotionSurface({ role: 'surface', open, surface, origin: () => null, entrance: false, place, onClose })
  return (
    <main>
      {motion.beforePlace}
      {open && (
        <div ref={surface} data-window data-at={place}>
          <div data-motion-inner>
            <header data-motion-live="header">Title</header>
            <p data-motion-fade="words">Words</p>
          </div>
        </div>
      )}
    </main>
  )
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const own = () => document.querySelector<HTMLElement>('[data-window]')!
const box = () => ['left', 'top', 'width', 'height'].map((name) => Number.parseFloat(own().style.getPropertyValue(name)))
const nothingLeft = () => {
  expect(document.querySelector('[data-motion-copy]')).toBeNull()
  expect(document.querySelector('[data-motion-placing], [data-motion-moving]')).toBeNull()
  for (const element of [own(), ...own().querySelectorAll<HTMLElement>('*')]) expect(element.getAttribute('style') ?? '').toBe('')
}

it('laid out elsewhere, it is first seen where it was, and then goes there with nothing left on it', async () => {
  const { rerender } = render(<Window place="small" />)
  await pass(20)
  nothingLeft()
  rerender(<Window place="large" />)
  expect(box()).toEqual([...SMALL])
  expect(own().querySelector('header')!.style.translate).toBe('100px 100px')
  expect(own().querySelector('header')!.style.width).toBe('400px')
  let [width] = [400]
  for (let at = 0; at < 200; at += 16) {
    await pass(16)
    if (!own().style.width) break
    expect(box()[2]).toBeGreaterThanOrEqual(width)
    width = box()[2]
  }
  await pass(1000)
  nothingLeft()
})

it('turned round or sent to a third place midway, it goes on from where it is seen', async () => {
  const { rerender } = render(<Window place="small" />)
  await pass(20)
  rerender(<Window place="large" />)
  await pass(90)
  const midway = box()
  expect(midway[2]).toBeGreaterThan(450)
  expect(midway[2]).toBeLessThan(990)
  const words = () => Array.from(own().querySelectorAll<HTMLElement>('p'), ({ style }) => Number(style.opacity)).sort()
  const seen = words()
  rerender(<Window place="small" />)
  expect(box()).toEqual(midway)
  words().forEach((opacity, index) => expect(opacity).toBeCloseTo(seen[index], 5))
  // Still under way: it does not stop dead before it turns.
  await pass(16)
  expect(box()[2]).toBeGreaterThan(midway[2] - 1)
  await pass(40)
  const again = box()
  rerender(<Window place="side" />)
  expect(box()).toEqual(again)
  expect(own().querySelectorAll('p')).toHaveLength(2)
  await pass(1500)
  nothingLeft()
})

it('a window of another size, or the way out, leaves nothing behind', async () => {
  const { rerender, unmount } = render(<Window place="small" />)
  await pass(20)
  rerender(<Window place="large" />)
  await pass(50)
  act(() => void window.dispatchEvent(new Event('resize')))
  nothingLeft()
  rerender(<Window place="small" />)
  await pass(50)
  unmount()
  expect(document.querySelector('[data-motion-copy]')).toBeNull()
})

it('is simply there under reduced motion', async () => {
  reduced = true
  const { rerender } = render(<Window place="small" />)
  await pass(20)
  rerender(<Window place="large" />)
  nothingLeft()
})

const room = () => document.querySelector<HTMLElement>('[data-room]')!
const Room = ({ id }: { id: 'whole' | 'beside' }) => (
  <main>
    <MotionRoom id={id} data-room={id} parts={['[data-card]']}>
      <div data-card>Card</div>
    </MotionRoom>
  </main>
)

it('the page makes room from where its middle was, over a picture of it, and its card goes from its place to its place', async () => {
  const { rerender } = render(<Room id="whole" />)
  await pass(20)
  rerender(<Room id="beside" />)
  const card = () => document.querySelector<HTMLElement>('[data-room]:not([data-motion-copy]) [data-card]')!
  const real = () => document.querySelector<HTMLElement>('[data-room]:not([data-motion-copy])')!
  const shift = () => Number(/(-?[\d.]+)px/.exec(real().style.transform)?.[1] ?? 0)
  expect(shift()).toBe(200)
  // The card is laid out at 400 and was at 800: 200 with the page, 200 of its own.
  expect(card().style.translate).toBe('200px')
  expect(real().style.opacity).toBe('0')
  expect(document.querySelectorAll('[data-motion-copy]').length).toBeGreaterThan(0)
  await pass(80)
  const seen = [shift(), Number(real().style.opacity)]
  expect(seen[0]).toBeGreaterThan(5)
  expect(seen[0]).toBeLessThan(195)
  rerender(<Room id="whole" />)
  // Its middle is 200 further right now.
  expect(shift()).toBeCloseTo(seen[0] - 200, 0)
  expect(Number(real().style.opacity)).toBeCloseTo(1 - seen[1], 5)
  await pass(1200)
  expect(room().getAttribute('style') ?? '').toBe('')
  expect(card().getAttribute('style') ?? '').toBe('')
  expect(document.querySelector('[data-motion-copy]')).toBeNull()
})
