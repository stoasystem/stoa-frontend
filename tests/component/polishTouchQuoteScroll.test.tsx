import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '@/i18n'
import { QuoteSelection } from '@/features/chapter/QuoteSelection'

/*
 * The "ask about this" chip is fixed to the window and the passage is not:
 * it moves with the passage as a box inside the page scrolls, goes when the
 * passage is scrolled out of that box, and comes back with it.
 */

const box = (top: number, height: number) => new DOMRect(100, top, 200, height)
const originalRangeRect = Range.prototype.getBoundingClientRect
let selectionTop = 0

function Page({ onQuote }: { onQuote: () => void }) {
  const scope = useRef<HTMLDivElement>(null)
  return (
    <div ref={scope}>
      <div data-testid="thread" style={{ overflowY: 'auto' }}>
        <p data-testid="passage" data-quote-source="answer" data-quote-id="m1">
          A passage to ask about
        </p>
      </div>
      <QuoteSelection scope={scope} onQuote={onQuote} />
    </div>
  )
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0)
    return 0
  })
  selectionTop = 300
  Range.prototype.getBoundingClientRect = () => box(selectionTop, 20)
})
afterEach(() => {
  window.getSelection()?.removeAllRanges()
  Range.prototype.getBoundingClientRect = originalRangeRect
  vi.unstubAllGlobals()
})

function open(onQuote = vi.fn()) {
  render(<Page onQuote={onQuote} />)
  const thread = screen.getByTestId('thread')
  const passage = screen.getByTestId('passage')
  thread.getBoundingClientRect = () => box(100, 400)
  passage.getBoundingClientRect = () => box(selectionTop - 100, 220)
  act(() => {
    window.getSelection()?.selectAllChildren(passage)
    fireEvent(document, new Event('selectionchange'))
  })
  return thread
}
const chip = () => document.querySelector<HTMLElement>('[data-quote-chip]')
const scrollTo = (thread: HTMLElement, top: number) => {
  selectionTop = top
  // A scroll does not bubble: only a capturing listener hears it from the document.
  fireEvent(thread, new Event('scroll', { bubbles: false }))
}

it('keeps the chip beside its passage while the thread scrolls', () => {
  const thread = open()
  const before = parseFloat(chip()!.style.top)
  scrollTo(thread, 220)
  expect(parseFloat(chip()!.style.top)).toBe(before - 80)
})

it('puts the chip away with a passage scrolled out of the thread, and brings it back', () => {
  const thread = open()
  // Still inside the window, but above the thread's own top edge.
  scrollTo(thread, 60)
  expect(chip()).toBeNull()
  scrollTo(thread, 300)
  expect(chip()).not.toBeNull()
})

it('asks about the passage when the chip is pressed', () => {
  const onQuote = vi.fn()
  open(onQuote)
  fireEvent.click(chip()!.querySelector('button')!)
  expect(onQuote).toHaveBeenCalledWith(expect.objectContaining({ text: 'A passage to ask about' }))
  expect(chip()).toBeNull()
})
