/**
 * A long conversation opened again draws its latest entries in the frame Ask
 * opens in, enough to fill the thread, and the earlier ones once Ask has
 * stopped moving, one a frame, without moving what is in view
 * (`useLatestFirst`).
 */
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLatestFirst } from '@/features/ask/latestFirst'

const ENTRY = 100
let height = 400

/** The thread as a browser lays it out: each entry 100 high, the thread `height` high. */
function layOut() {
  const scrollHeight = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute('data-thread') ? Math.max(height, this.children.length * ENTRY) : 0
  })
  const clientHeight = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute('data-thread') ? height : 0
  })
  return () => {
    scrollHeight.mockRestore()
    clientHeight.mockRestore()
  }
}

function Thread({ count, moving = false }: { count: number; moving?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  const entries = Array.from({ length: count }, (_, index) => index)
  // As the thread does: at its end when it opens.
  const start = useLatestFirst(scroller, entries.length)
  return (
    <div data-motion-moving={moving ? 'start' : undefined}>
      <div
        ref={(node) => {
          scroller.current = node
          if (node && !node.dataset.opened) {
            node.dataset.opened = 'yes'
            node.scrollTop = Math.max(0, node.scrollHeight - node.clientHeight)
          }
        }}
        data-thread
      >
        {entries.slice(start).map((entry) => (
          <p key={entry} data-entry={entry}>
            {entry}
          </p>
        ))}
      </div>
    </div>
  )
}

const drawn = () => Array.from(document.querySelectorAll('[data-entry]')).map((node) => Number(node.getAttribute('data-entry')))
const thread = () => document.querySelector<HTMLElement>('[data-thread]')!
const fromEnd = () => thread().scrollHeight - thread().scrollTop - thread().clientHeight
const frame = () => act(() => vi.advanceTimersByTimeAsync(20))

let restore: () => void
beforeEach(() => {
  height = 400
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'] })
  restore = layOut()
})
afterEach(() => {
  cleanup()
  restore()
  vi.useRealTimers()
})

describe('a long conversation opened again', () => {
  it('draws only its latest entries at first, half again as many as fill the thread, at its end', () => {
    render(<Thread count={20} />)
    expect(drawn()).toEqual([14, 15, 16, 17, 18, 19])
    expect(fromEnd()).toBe(0)
  })

  it('draws the earlier ones only once Ask has stopped moving, one a frame, staying at the end', async () => {
    const { rerender } = render(<Thread count={20} moving />)
    await frame()
    await frame()
    expect(drawn()).toHaveLength(6)

    rerender(<Thread count={20} />)
    await frame()
    expect(drawn()[0]).toBe(13)
    expect(fromEnd()).toBe(0)
    for (let i = 0; i < 20; i++) await frame()
    expect(drawn()).toEqual(Array.from({ length: 20 }, (_, index) => index))
    expect(fromEnd()).toBe(0)
  })

  it('keeps what is in view where it is for a student who has scrolled up', async () => {
    const { rerender } = render(<Thread count={20} moving />)
    thread().scrollTop = 50
    const before = fromEnd()
    rerender(<Thread count={20} />)
    for (let i = 0; i < 20; i++) await frame()
    expect(drawn()).toHaveLength(20)
    expect(fromEnd()).toBe(before)
  })

  it('draws everything at once where nothing is laid out', () => {
    height = 0
    render(<Thread count={20} />)
    expect(drawn()).toHaveLength(20)
  })

  it('draws a short conversation whole', () => {
    render(<Thread count={2} />)
    expect(drawn()).toEqual([0, 1])
  })
})
