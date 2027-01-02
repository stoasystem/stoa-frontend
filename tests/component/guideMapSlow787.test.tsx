/*
 * Murmi's guide on the star map (#787) while a screen is slow to come: the
 * words stay those of the step it is for, and come back after a press that led
 * nowhere or a flight that never ends. guideMapAway787 has the tab left again
 * and again. Two files, as each takes minutes.
 */
import { act, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { liveMap } from '@/features/starmap/liveMap'
import { useGuideStore } from '@/store/guideStore'
import { arrive, at, closeOnAFoundPath, eachBackOnThePage, eachOnAFreshMap, hold, holdFrames, mount, pass, press, q, said, settle, step, turnAway, walkTo } from './guideMapHarness'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
}))

eachOnAFreshMap()

describe('a screen slow to come', () => {
  eachBackOnThePage()

  it.each([
    { from: 'map.card', way: 'next', to: 'map.light' },
    { from: 'map.light', way: 'next', to: 'map.star' },
    { from: 'map.light', way: 'back', to: 'map.card' },
    { from: 'map.back', way: 'next', to: 'map.lighthouse' },
    { from: 'map.lighthouse', way: 'back', to: 'map.back' },
  ])('the words answer the press once and stay: $from, $way', async ({ from, way, to }) => {
    mount({ browser: true })
    await walkTo(from)
    await settle()
    const words = said()
    const path = window.location.pathname
    hold()
    press(`data-guide-${way}`)
    // The address is the next screen's, the screen is not.
    expect(window.location.pathname).not.toBe(path)
    await pass(10_000)
    arrive()
    await waitFor(() => expect(useGuideStore.getState().coming).toBeNull(), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual([from, to])
  }, 40_000)

  it.each(['next', 'back'])('%s pressed meanwhile neither goes there again nor moves the run', async (way) => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    const clicks = vi.fn()
    q('[data-starmap-map-link]')!.addEventListener('click', clicks)
    const been: number[] = []
    const stop = useGuideStore.subscribe(({ run }) => run?.phase === 'step' && been[been.length - 1] !== run.index && been.push(run.index))
    const entries = window.history.length
    hold()
    press('data-guide-next')
    await pass(3000)
    press(`data-guide-${way}`)
    // Past where the words used to go back, and the press was done on the step before.
    await pass(6000)
    expect(clicks).toHaveBeenCalledTimes(1)
    expect(window.history.length).toBe(entries + 1)
    arrive()
    await waitFor(() => expect(been).toEqual([5, 6]), { timeout: 8000 })
    await settle(200)
    stop()
    // Too long ago to be done now.
    expect(been).toEqual([5, 6])
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null, after: null })
  }, 40_000)

  it('that never comes gives the words back in the end', async () => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    hold()
    press('data-guide-next')
    await pass(25_000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    arrive()
    await at('map.lighthouse')
  }, 40_000)

  it('the words answer once and stay where the address does too: the map only flies there, slowly', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run } = await holdFrames()
    press('data-guide-next')
    expect(window.location.pathname).toBe('/map/math')
    await pass(10_000)
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it('Back too, the address the same: the words answer once and stay while the map flies there, slowly', async () => {
    await closeOnAFoundPath()
    press('data-guide-back')
    await at('map.light')
    await settle()
    expect(window.location.pathname).toBe('/map/math')
    const words = said()
    const { run } = await holdFrames()
    press('data-guide-back')
    expect(window.location.pathname).toBe('/map/math')
    await pass(10_000)
    expect(q('[data-constellation-tree]')).toBeNull()
    expect(step()).toBe('map.card')
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 2 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.light', 'map.card'])
  }, 40_000)

  it('the address the same and the map there, the page around it still to come: the words stay', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    // In one act nothing drawn by React comes before its end, as on a device busy with the page.
    await act(async () => {
      draw()
      draw(10_000)
      await vi.advanceTimersByTimeAsync(4500)
      expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: 6 })
      expect(q('[data-constellation-tree]')).toBeNull()
    })
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it('the address the same, the flight stopped by the student’s hand: the words are back soon, and stay', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run } = await holdFrames()
    press('data-guide-next')
    expect(liveMap()!.moving()).toBe(true)
    await pass(1000)
    fireEvent.wheel(q('[data-starmap-stage]')!, { deltaY: -120, ctrlKey: true, clientX: 640, clientY: 388 })
    await pass(2500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(4000)
    expect(step()).toBe('map.back')
    expect(liveMap()!.moving()).toBe(false)
    run()
    await settle(1000)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse', 'map.back'])
    expect(window.location.pathname).toBe('/map/math')
  }, 40_000)

  it('the address the same, a flight that never ends gives the words back in the end', async () => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    expect(window.location.pathname).toBe('/map/math')
    await pass(19_000)
    expect(step()).toBe('map.lighthouse')
    await pass(2000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    run()
  }, 40_000)

  it('the address the same and the map at rest, the press led nowhere: the words are back soon', async () => {
    await closeOnAFoundPath()
    const stay = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', stay, true)
    press('data-guide-next')
    expect(step()).toBe('map.lighthouse')
    await pass(3500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    link.removeEventListener('click', stay, true)
  }, 40_000)

  it('the address the same, the tab left while the map flies there: the words stay, and are answered once', async () => {
    await closeOnAFoundPath()
    const words = said()
    const { run, draw } = await holdFrames()
    press('data-guide-next')
    expect(liveMap()!.moving()).toBe(true)
    await pass(1000)
    turnAway(true)
    await pass(25_000)
    expect(step()).toBe('map.lighthouse')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: 6 })
    turnAway(false)
    // The flight's clock went on: the first frame back is its last.
    act(() => draw(26_000))
    run()
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    await settle(200)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
  }, 40_000)

  it('the press led nowhere and the tab left: the words are back soon after the student is, and stay', async () => {
    await closeOnAFoundPath()
    const stay = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    const words = said()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', stay, true)
    press('data-guide-next')
    await pass(1000)
    turnAway(true)
    await pass(30_000)
    expect(step()).toBe('map.lighthouse')
    turnAway(false)
    // The second before counts.
    await pass(2500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse', 'map.back'])
    link.removeEventListener('click', stay, true)
  }, 40_000)

  it('the press led nowhere and the tab left, the page never told the student is back: the words are back all the same, and stay', async () => {
    await closeOnAFoundPath()
    const stay = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    const words = said()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const link = q('[data-starmap-map-link]')!
    link.addEventListener('click', stay, true)
    press('data-guide-next')
    await pass(1000)
    turnAway(true)
    await pass(30_000)
    expect(step()).toBe('map.lighthouse')
    // As a page thawed or out of the back/forward cache may be: visible, and no event for it.
    turnAway(false, false)
    await pass(8000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    await pass(8000)
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse', 'map.back'])
    link.removeEventListener('click', stay, true)
  }, 40_000)

  it('that comes while the tab is left: the words are answered once, and stay when the student is back', async () => {
    mount({ browser: true })
    await walkTo('map.back')
    await settle()
    const words = said()
    hold()
    press('data-guide-next')
    expect(window.location.pathname).toBe('/map/math')
    await pass(1000)
    turnAway(true)
    await pass(10_000)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: 6 })
    arrive()
    await waitFor(() => expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null }), { timeout: 8000 })
    vi.useFakeTimers()
    turnAway(false)
    await pass(10_000)
    vi.useRealTimers()
    words.stop()
    expect(words.steps).toEqual(['map.back', 'map.lighthouse'])
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 6 }, coming: null })
  }, 40_000)

  it('a flight that never ends, the tab left on the way: only the time on the page counts, and gives the words back in the end', async () => {
    await closeOnAFoundPath()
    const { run } = await holdFrames()
    press('data-guide-next')
    await pass(5000)
    turnAway(true)
    await pass(30_000)
    turnAway(false)
    await pass(14_500)
    expect(step()).toBe('map.lighthouse')
    await pass(1000)
    expect(step()).toBe('map.back')
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 5 }, coming: null })
    run()
  }, 40_000)
})
