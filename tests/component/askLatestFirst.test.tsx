/**
 * A long conversation opened again draws its latest entries in the frame Ask
 * opens in, enough to fill the thread, and the earlier ones once Ask has
 * stopped moving and the student is not busy -- straight away when the
 * student reads up -- without moving what is in view (`useLatestFirst`).
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LATEST_FIRST_IDLE_MS, LATEST_FIRST_LONGEST_WAIT_MS, useLatestFirst } from '@/features/ask/latestFirst'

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
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const all = Array.from({ length: 20 }, (_, index) => index)
/** Typing, a key every 120 ms, for `ms`. */
async function type(ms: number) {
  for (let typed = 0; typed < ms; typed += 120) {
    fireEvent.keyDown(document.body, { key: 'a' })
    await wait(120)
  }
}
/** Ask opened on it, and stopped moving. */
async function opened() {
  const view = render(<Thread count={20} moving />)
  await frame()
  view.rerender(<Thread count={20} />)
  return view
}

let restore: () => void
beforeEach(() => {
  height = 400
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'performance'] })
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

  it('draws nothing more while Ask is still moving, however quiet the student', async () => {
    render(<Thread count={20} moving />)
    await wait(LATEST_FIRST_LONGEST_WAIT_MS * 2)
    expect(drawn()).toHaveLength(6)
  })

  it('once it has stopped and the student is quiet, draws the earlier ones one a frame, staying at the end', async () => {
    await opened()
    await wait(LATEST_FIRST_IDLE_MS - 40)
    expect(drawn()).toHaveLength(6)
    await wait(60)
    expect(drawn()[0]).toBeLessThan(14)
    expect(fromEnd()).toBe(0)
    for (let i = 0; i < 20; i++) await frame()
    expect(drawn()).toEqual(all)
    expect(fromEnd()).toBe(0)
  })

  it('makes way for typing: after each one it waits for a quiet moment again', async () => {
    await opened()
    await type(1000)
    expect(drawn()).toHaveLength(6)
    await wait(LATEST_FIRST_IDLE_MS)
    const quiet = drawn().length
    expect(quiet).toBeGreaterThan(6)
    // A touch or a click is the student busy too.
    fireEvent.pointerDown(document.body)
    await type(1500)
    expect(drawn().length).toBeLessThanOrEqual(quiet + 1)
  })

  it('draws them all in the end, however busy the student stays', async () => {
    await opened()
    await type(LATEST_FIRST_LONGEST_WAIT_MS - 200)
    expect(drawn()).toHaveLength(6)
    await type(400)
    expect(drawn()).toHaveLength(7)
    await type(LATEST_FIRST_LONGEST_WAIT_MS * 14)
    expect(drawn()).toEqual(all)
    expect(fromEnd()).toBe(0)
  })

  it('reading up near the top does not wait for a quiet moment, and what is in view stays put', async () => {
    await opened()
    fireEvent.keyDown(document.body, { key: 'a' })
    thread().scrollTop = 100
    const before = fromEnd()
    fireEvent.scroll(thread())
    await frame()
    expect(drawn()[0]).toBe(13)
    expect(fromEnd()).toBe(before)
    // Each step up again brings one more.
    thread().scrollTop -= 50
    const again = fromEnd()
    fireEvent.scroll(thread())
    await frame()
    expect(drawn()[0]).toBe(12)
    expect(fromEnd()).toBe(again)
  })

  it('Home or Page Up in the thread brings them all at once, before the key moves it', async () => {
    for (const key of ['Home', 'PageUp']) {
      const view = await opened()
      fireEvent.keyDown(document.body, { key: 'a' })
      thread().scrollTop = 150
      const before = fromEnd()
      fireEvent.keyDown(thread(), { key })
      expect(drawn()).toEqual(all)
      expect(fromEnd()).toBe(before)
      view.unmount()
    }
  })

  it('keeps what is in view where it is for a student who has scrolled up', async () => {
    const { rerender } = render(<Thread count={20} moving />)
    thread().scrollTop = 150
    const before = fromEnd()
    rerender(<Thread count={20} />)
    await wait(LATEST_FIRST_IDLE_MS)
    for (let i = 0; i < 20; i++) await frame()
    expect(drawn()).toEqual(all)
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
