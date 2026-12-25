import { expect, it, vi } from 'vitest'

// tests/setup.ts puts animation frames on the performance.now() clock, as in a
// browser. On jsdom's own clock they come out a second or more too early.

const jsdomWindow = (globalThis as unknown as { jsdom: { window: Window } }).jsdom.window

// The order of the three readings is fixed however slow the machine is, so the
// slack is only for rounding: timeOrigin is good to under a microsecond.
const ROUNDING_MS = 0.01

it.each([['the global', globalThis], ["jsdom's window", jsdomWindow]])('stamps frames of %s on the performance.now() clock', async (_, target) => {
  const requested = performance.now()
  const [timestamp, called] = await new Promise<[number, number]>((resolve) => {
    target.requestAnimationFrame((time) => resolve([time, performance.now()]))
  })
  expect(timestamp).toBeGreaterThanOrEqual(requested - ROUNDING_MS)
  expect(timestamp).toBeLessThanOrEqual(called + ROUNDING_MS)
})

it('gives one frame one timestamp, and leaves out a cancelled callback', async () => {
  const cancelled = vi.fn()
  const first = vi.fn()
  cancelAnimationFrame(requestAnimationFrame(cancelled))
  requestAnimationFrame(first)
  const last = await new Promise<number>((resolve) => { requestAnimationFrame(resolve) })
  expect(first).toHaveBeenCalledExactlyOnceWith(last)
  expect(cancelled).not.toHaveBeenCalled()
})
