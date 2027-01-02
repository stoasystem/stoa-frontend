/*
 * Murmi's guide on the star map (#787) while a screen is slow to come and the
 * tab is left, again and again or for long: only the time on the page counts.
 * The rest of the slow screens is in guideMapSlow787.
 */
import { act, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useGuideStore } from '@/store/guideStore'
import { at, closeOnAFoundPath, eachBackOnThePage, eachOnAFreshMap, holdFrames, mount, pass, press, q, said, settle, step, turnAway, walkTo } from './guideMapHarness'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
}))

eachOnAFreshMap()

describe('a screen slow to come', () => {
  eachBackOnThePage()

  /** The press for the lighthouses leads nowhere: the address the same, the map at rest. The clock is the test's. */
  async function ledNowhere() {
    await closeOnAFoundPath()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    q('[data-starmap-map-link]')!.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
    }, true)
    press('data-guide-next')
    expect(step()).toBe('map.lighthouse')
  }

  it.each([3000, 1000])('the press led nowhere, the tab left for a second after every %i ms: the words are back as soon, and stay', async (stay) => {
    await ledNowhere()
    let onPage = 0
    while (step() === 'map.lighthouse' && onPage < 60_000) {
      await pass(500)
      onPage += 500
      if (onPage % stay > 0) continue
      turnAway(true)
      await pass(1000)
      turnAway(false)
    }
    expect(onPage).toBeGreaterThanOrEqual(4000)
    expect(onPage).toBeLessThanOrEqual(6000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    expect(step()).toBe('map.back')
  }, 40_000)

  it('a flight that never ends, the tab left again and again: given up after as long on the page as without', async () => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    for (const stay of [5000, 4500, 3000]) {
      await pass(stay)
      turnAway(true)
      await pass(10_000)
      turnAway(false)
    }
    await pass(6500)
    expect(step()).toBe('map.lighthouse')
    await pass(1500)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    run()
  }, 40_000)

  it.each([3900, 19_900])('the tab left %i ms into the flight, just before a look: back, the map has time for its first frame, and the words are answered once', async (stay) => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    await act(() => vi.advanceTimersByTimeAsync(stay))
    turnAway(true)
    await pass(30_000)
    turnAway(false)
    await pass(1000)
    expect(step()).toBe('map.lighthouse')
    act(() => draw(31_000))
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it.each([2, 4, 6])('the time for the flight all but over and the tab left %i times, the first just before it is, a moment on the page between: the words are answered once', async (times) => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    await act(() => vi.advanceTimersByTimeAsync(19_900))
    for (let left = 1; left <= times; left += 1) {
      turnAway(true)
      await pass(5000)
      turnAway(false)
      // No frame in it yet: the last time it is on its way.
      await act(() => vi.advanceTimersByTimeAsync(600))
    }
    act(() => draw(60_000))
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  /** The time on the page until the words are back, the tab left for a second after every `stay` ms of it. */
  async function onPageUntilBack(stay: number, told: boolean) {
    let onPage = 0
    while (step() === 'map.lighthouse' && onPage < 60_000) {
      await pass(stay)
      onPage += stay
      if (step() !== 'map.lighthouse') break
      turnAway(true, told)
      await pass(1000)
      turnAway(false, told)
    }
    return onPage
  }

  it.each([
    { stay: 500, told: true, frames: true },
    { stay: 500, told: false, frames: true },
    { stay: 500, told: false, frames: false },
    { stay: 1000, told: false, frames: false },
  ])('the press led nowhere, a second away after every $stay ms (told: $told, frames: $frames): back within five on the page, and stay', async ({ stay, told, frames }) => {
    await ledNowhere()
    if (!frames) vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
    const onPage = await onPageUntilBack(stay, told)
    expect(onPage).toBeGreaterThanOrEqual(4000)
    expect(onPage).toBeLessThanOrEqual(5000)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    expect(step()).toBe('map.back')
  }, 40_000)

  it('the press led nowhere, the student back and no frame ever after: the words are back within five seconds on the page', async () => {
    await ledNowhere()
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
    await act(() => vi.advanceTimersByTimeAsync(3900))
    turnAway(true)
    await pass(10_000)
    turnAway(false)
    await act(() => vi.advanceTimersByTimeAsync(1100))
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
  }, 40_000)

  it.each([
    { stay: 500, told: true },
    { stay: 500, told: false },
    { stay: 1000, told: true },
  ])('a flight that never ends, a second away after every $stay ms (told: $told): the words are back within twenty-five on the page, and stay', async ({ stay, told }) => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    const onPage = await onPageUntilBack(stay, told)
    expect(onPage).toBeGreaterThanOrEqual(20_000)
    expect(onPage).toBeLessThanOrEqual(25_000)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    expect(step()).toBe('map.back')
    run()
  }, 40_000)

  it.each([true, false])('the press led nowhere, the tab left for a minute: none of it counts (the page told of the return: %s)', async (told) => {
    await ledNowhere()
    await pass(1000)
    turnAway(true)
    await pass(60_000)
    turnAway(false, told)
    await pass(2500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
  }, 40_000)

  it('a press that led nowhere gives them back soon, drops what was pressed meanwhile, and can be pressed again', async () => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    const clicks = vi.fn((event: Event) => event.preventDefault())
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', clicks, true)
    vi.useFakeTimers()
    press('data-guide-next')
    expect(step()).toBe('map.lighthouse')
    await pass(2000)
    press('data-guide-next')
    await pass(2500)
    expect(step()).toBe('map.back')
    expect(clicks).toHaveBeenCalledTimes(1)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null, after: null })
    vi.useRealTimers()
    link.removeEventListener('click', clicks, true)
    press('data-guide-next')
    await at('map.lighthouse')
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }))
  }, 40_000)
})
