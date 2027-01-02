/*
 * Murmi's guide on the star map (#787), its first stage, on the real route:
 *
 *   - for a student who has started nothing it starts by itself, once, on the
 *     subject's tree, with every other bubble of the map waiting; a student
 *     with progress gets none, and starts it from the star's menu;
 *   - each step moves on by what the student does and by Next, never by time;
 *     Back; Skip and Escape, then once where to come back;
 *   - Murmi never presses Start; the student pressing it ends the stage;
 *   - a screen slow to come keeps the words of the step it is for; a press that
 *     led nowhere gives them back (guideMapSlow787, guideMapAway787);
 *   - the run stays through the route changes between the tree and a
 *     constellation, and through the map being taken down and put up again.
 */
import { act, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'
import { regionById } from '@/features/starmap/constellation/regions'
import en from '@/i18n/locales/en/starmap.json'
import { resetGuide, useGuideStore } from '@/store/guideStore'
import { OTHERS, OWNER, at, eachOnAFreshMap, mount, press, q, seen, settle, step, walkTo } from './guideMapHarness'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
}))

eachOnAFreshMap()

describe('starting', () => {
  it('for a student who has started nothing: by itself on the tree, nothing else talking', async () => {
    mount()
    await at('map.tree')
    expect(q('[data-constellation-tree]')).not.toBeNull()
    expect(q('[data-carousel-card]')).toBeNull()
    expect(q('[data-tree-to-carousel]')).toBeNull()
    expect(document.querySelectorAll('[data-guide-bubble]')).toHaveLength(1)
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
    expect(q('[data-guide-bubble]')!.textContent).toContain(en.guide.steps.map.tree.title)
    expect(readGuideProgress(OWNER).started).toBe(true)
  }, 20_000)

  it('once: skipped, the landing takes over, and the next visit has no guide', async () => {
    const first = mount()
    await at('map.tree')
    press('data-guide-skip')
    await at('talk.later')
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
    press('data-guide-ok')
    await waitFor(() => expect(step()).toBeNull())
    await waitFor(() => expect(q('[data-cluster-landing]')).not.toBeNull())
    first.unmount()
    resetGuide()
    mount()
    await waitFor(() => expect(q('[data-cluster-landing]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
  }, 20_000)

  it('not for a student with progress; the star’s menu starts it, and again', async () => {
    mount({ newcomer: false })
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
    for (let time = 0; time < 2; time += 1) {
      fireEvent.click(q('[data-starmap-help-button]')!)
      await waitFor(() => expect(q('[data-guide-menu]')).not.toBeNull())
      fireEvent.click(q('[data-guide-start="map"]')!)
      await at('map.tree')
      expect(q('[data-guide-menu]')).toBeNull()
      press('data-guide-skip')
      await at('talk.later')
      press('data-guide-ok')
      await waitFor(() => expect(step()).toBeNull())
    }
    // Left on the first step: the menu continues it.
    fireEvent.click(q('[data-starmap-help-button]')!)
    await waitFor(() => expect(q('[data-guide-continue]')).not.toBeNull())
  }, 20_000)
})

describe('the primary tier (ADR 0009)', () => {
  it('has no guide: not on its path, nor on the whole sky, nor in the star’s menu', async () => {
    const path = mount({ simple: true })
    await waitFor(() => expect(q('[data-junior-map]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
    path.unmount()
    mount({ simple: true, from: '/map/math?whole=1' })
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull())
    await settle(400)
    expect(step()).toBeNull()
    expect(readGuideProgress(OWNER).started).toBe(false)
    fireEvent.click(q('[data-starmap-help-button]')!)
    await waitFor(() => expect(q('[role="dialog"]')).not.toBeNull())
    expect(q('[data-guide-menu]')).toBeNull()
  }, 20_000)
})

describe('the steps', () => {
  it('Next walks all seven, through the constellation and back, to the question; no Start pressed', async () => {
    mount()
    await walkTo('map.light')
    expect(seen.path).toMatch(/^\/map\/math\/cluster\//)
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
    press('data-guide-next')
    await at('map.star')
    expect(q('[data-star-primary]')).not.toBeNull()
    await settle()
    press('data-guide-next')
    await at('map.back')
    await settle()
    press('data-guide-next')
    await at('map.lighthouse')
    expect(seen.path).toBe('/map/math')
    // Only pointed at: the chat stays shut.
    await waitFor(() => expect(q('[data-lighthouse-toggle]')?.hasAttribute('data-guide-target')).toBe(true))
    expect(q('[data-lighthouse-guide]')).toBeNull()
    await settle()
    press('data-guide-next')
    await at('talk.ask')
    expect(readGuideProgress(OWNER).done).toEqual(['map'])
    press('data-guide-no')
    await at('talk.later')
    press('data-guide-ok')
    await waitFor(() => expect(step()).toBeNull())
  }, 40_000)

  it('is one bubble all the way, the button pressed keeping the focus, over the routes and back again', async () => {
    mount()
    await at('map.tree')
    const bubble = q('[data-guide-bubble]')!
    const button = q('[data-guide-next]')!
    button.focus()
    for (const id of ['map.next', 'map.card', 'map.light', 'map.star', 'map.back', 'map.lighthouse']) {
      await settle()
      press('data-guide-next')
      await at(id)
      expect(q('[data-guide-bubble]')).toBe(bubble)
      expect(document.activeElement).toBe(button)
    }
    // Back into the constellation: another route once more.
    press('data-guide-back')
    await at('map.back')
    expect(q('[data-guide-bubble]')).toBe(bubble)
    expect(bubble.contains(document.activeElement)).toBe(true)
  })

  it('answers a press at once; Back from a constellation’s ground is on the tree at once (#859), and Next from there goes in again', async () => {
    mount()
    await walkTo('map.light')
    await settle()
    press('data-guide-back')
    expect(q('[data-guide-bubble]')!.textContent).toContain(en.guide.steps.map.card.title)
    // The words of the card it goes to, and those only: not the ones for a card with nothing on it, while it opens.
    const bare: string[] = []
    const watch = new MutationObserver(() => {
      const text = q('[data-guide-bubble]')?.textContent ?? ''
      if (text.includes(en.guide.steps.map.card.body)) bare.push(text)
    })
    watch.observe(document.body, { subtree: true, childList: true, characterData: true })
    const been: number[] = []
    const stop = useGuideStore.subscribe(({ run }) => run?.phase === 'step' && been[been.length - 1] !== run.index && been.push(run.index))
    press('data-guide-next')
    await waitFor(() => expect(been).toEqual([2, 3]), { timeout: 8000 })
    stop()
    watch.disconnect()
    expect(bare).toEqual([])
    await at('map.light')
    await settle(200)
    expect(useGuideStore.getState()).toMatchObject({ run: { index: 3 }, coming: null, after: null })
  })

  it('the student’s own taps move it on: another planet than the next, its card, a star, the way back, the lighthouse', async () => {
    mount()
    await walkTo('map.next')
    const other = [...document.querySelectorAll<HTMLElement>('[data-tree-node]')].find((node) => node.getAttribute('aria-current') !== 'step')!
    const picked = other.dataset.treeNode!
    fireEvent.click(other)
    await at('map.card')
    expect(q('[data-tree-card]')!.dataset.treeCard).toBe(picked)
    fireEvent.click(q('[data-tree-open]')!)
    await at('map.light')
    expect(seen.path).toBe(`/map/math/cluster/${picked}`)
    // A star tapped on the canvas goes to its address, as here (jsdom draws no canvas to tap).
    const star = demoClusterMap('en').stars.find((each) => regionById(picked)!.units.includes(each.unitId))!
    act(() => seen.go(`/map/math/${picked}/${star.unitId}`))
    await at('map.star')
    await settle()
    press('data-guide-next')
    await at('map.back')
    fireEvent.click(q('[data-starmap-map-link]')!)
    await at('map.lighthouse')
    fireEvent.click(q('[data-lighthouse-toggle]')!)
    await waitFor(() => expect(useGuideStore.getState().run).toMatchObject({ phase: 'ask' }))
  }, 40_000)

  it('where there are no lighthouses, their step is passed', async () => {
    mount({ lighthouses: false })
    await walkTo('map.back')
    await settle()
    press('data-guide-next')
    await at('talk.ask')
    expect(q('[data-lighthouse-toggle]')).toBeNull()
  }, 40_000)

  it('waits as long as it takes: nothing moves by itself', async () => {
    mount()
    await at('map.tree')
    await settle(200)
    vi.useFakeTimers()
    act(() => vi.advanceTimersByTime(60_000))
    vi.useRealTimers()
    expect(step()).toBe('map.tree')
  }, 20_000)

  it('Back: each step as it was, from the constellation to the card on the tree, and to the planets', async () => {
    mount()
    await walkTo('map.star')
    await settle()
    press('data-guide-back')
    await at('map.light')
    expect(q('[data-star-card]:not([data-motion-copy])')).toBeNull()
    await settle()
    press('data-guide-back')
    await at('map.card')
    expect(seen.path).toBe('/map/math')
    await waitFor(() => expect(q('[data-tree-card]')).not.toBeNull())
    await settle()
    expect(step()).toBe('map.card')
    press('data-guide-back')
    await at('map.next')
    expect(q('[data-tree-card]')).toBeNull()
    await settle()
    press('data-guide-back')
    await at('map.tree')
    expect(q('[data-guide-bubble] [data-guide-back]')).toBeNull()
  }, 40_000)

  it('Start pressed by the student ends the stage as done, with no question', async () => {
    mount()
    await walkTo('map.star')
    fireEvent.click(q('[data-star-primary]')!)
    await waitFor(() => expect(seen.path).toMatch(/^\/chapter\//))
    expect(useGuideStore.getState().run).toBeNull()
    expect(readGuideProgress(OWNER)).toMatchObject({ done: ['map'], resume: null })
  }, 40_000)

  it('Escape skips; the focus is never taken, and a screen reader is told each step', async () => {
    mount()
    await at('map.tree')
    await settle(200)
    expect(q('[data-guide-bubble]')!.contains(document.activeElement)).toBe(false)
    await waitFor(() => expect([...document.querySelectorAll('[role="status"]')].some((line) => line.textContent?.includes(en.guide.steps.map.tree.title))).toBe(true))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await at('talk.later')
  }, 20_000)
})

describe('the run stays', () => {
  it('through another page and back, on the step it was on', async () => {
    mount()
    await walkTo('map.next')
    act(() => seen.go('/elsewhere'))
    await waitFor(() => expect(q('[data-elsewhere]')).not.toBeNull())
    expect(step()).toBeNull()
    act(() => seen.go('/map/math'))
    await at('map.next')
    expect(document.querySelectorAll(OTHERS)).toHaveLength(0)
  }, 40_000)

  it('after a reload the menu goes on where the student left off', async () => {
    writeGuideProgress(OWNER, { done: [], started: true, resume: { stage: 'map', index: 1 } })
    mount({ newcomer: false })
    await waitFor(() => expect(q('[data-constellation-tree]')).not.toBeNull())
    fireEvent.click(q('[data-starmap-help-button]')!)
    await waitFor(() => expect(q('[data-guide-continue]')).not.toBeNull())
    fireEvent.click(q('[data-guide-continue]')!)
    await at('map.next')
  }, 20_000)
})
