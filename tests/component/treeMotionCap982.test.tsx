/*
 * What keeps moving on the subject's constellation tree stays within the
 * screen's budget (#982, `ATTN_MAX_LIVE` in src/lib/attention.ts; the guiding
 * light takes a place too, docs/agents/motion.md). With lighthouses: the ship
 * and the light along the routes, the next one's ring still. Without: the ship
 * and the ring. A newcomer: "start here" pulses, the ship flies, the ring is
 * still. A route has one light walking it, not one on every step.
 */
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { GUIDE_SEEN_KEY } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import type { StarMap } from '@/features/starmap/model/starMap'
import { StartHere, startHereOf } from '@/features/starmap/onboarding/StartHere'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { ATTN_MAX_LIVE, ATTN_PRIORITY, useLiveAttention } from '@/lib/attention'

beforeAll(async () => {
  await i18n.changeLanguage('en')
  window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
})

afterEach(() => cleanup())

const yearNine = () => projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId: 'math', language: 'en' })
/** Nothing of mathematics started: the subject's first visit. */
const newcomer = (): StarMap => {
  const map = yearNine()
  return { ...map, stars: map.stars.map((star) => ({ ...star, state: 'ready' as const, progress: 0 })) }
}

function draw({ map = yearNine(), lighthouses = [] as string[], reducedMotion = false, around }: { map?: StarMap; lighthouses?: string[]; reducedMotion?: boolean; around?: ReactNode } = {}) {
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <MapExtrasValue value={{ studentYear: 9, lighthouses, horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true }}>
          <LighthouseServerProvider value={fakeLighthouseServer(lighthouses)}>
            {around}
            <ConstellationTree map={map} subjectId="math" subjectName="Mathematics" wide width={1280} top={0} bottom={600} reducedMotion={reducedMotion} onOpen={vi.fn()} />
          </LighthouseServerProvider>
        </MapExtrasValue>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

/** The kinds of thing that keep moving on screen now. */
function live() {
  const kinds = {
    ship: document.querySelector('[data-tree-ship] animateMotion') !== null,
    flow: document.querySelector('[data-tree-route-light] animateMotion') !== null,
    turn: document.querySelector('.starmap-tree-next-live:not([data-tree-turn-held])') !== null,
    beacon: document.querySelector('.attn-beacon') !== null,
  }
  return { ...kinds, count: Object.values(kinds).filter(Boolean).length }
}

describe('the screen’s places for what keeps moving', () => {
  it('go to the first ATTN_MAX_LIVE by priority, and the next in line moves up when one lets go', () => {
    expect(ATTN_MAX_LIVE).toBe(2)
    const turn = renderHook(() => useLiveAttention(ATTN_PRIORITY.turn, true))
    const ship = renderHook(() => useLiveAttention(ATTN_PRIORITY.ship, true))
    expect([turn.result.current, ship.result.current]).toEqual([true, true])
    const beacon = renderHook(() => useLiveAttention(ATTN_PRIORITY.beacon, true))
    expect([beacon.result.current, ship.result.current, turn.result.current]).toEqual([true, true, false])
    act(() => beacon.unmount())
    expect(turn.result.current).toBe(true)
    // Not wanted (less motion): no place taken, and never moving.
    const still = renderHook(() => useLiveAttention(ATTN_PRIORITY.beacon, false))
    expect(still.result.current).toBe(false)
    expect([ship.result.current, turn.result.current]).toEqual([true, true])
    for (const hook of [turn, ship, still]) hook.unmount()
  })
})

describe('on the constellation tree', () => {
  it('with lighthouses: the ship and the light along the routes; the next one’s ring is still', () => {
    draw({ lighthouses: ['math-calculus', 'math-vectors'] })
    expect(document.querySelectorAll('[data-lighthouse-step="ahead"]').length).toBeGreaterThan(2)
    expect(live()).toMatchObject({ ship: true, flow: true, turn: false, count: 2 })
    expect(document.querySelector('.starmap-tree-next')).not.toBeNull()
  })

  it('walks each route with one light, not one on every step, as fast a step as before', () => {
    draw({ lighthouses: ['math-calculus', 'math-vectors'] })
    const lights = [...document.querySelectorAll('[data-tree-route-light]')]
    expect(lights.map((light) => light.getAttribute('data-tree-route-light')).sort()).toEqual(['math-calculus', 'math-vectors'])
    expect(document.querySelectorAll('[data-lighthouse-step] circle')).toHaveLength(0)
    // Each step takes the light as long as before, so a longer route takes longer.
    const perStep = lights.map((light) => {
      const motion = light.querySelector('animateMotion')!
      const legs = (motion.getAttribute('path')!.match(/M/g) ?? []).length
      expect(legs).toBeGreaterThan(1)
      return parseFloat(motion.getAttribute('dur')!) / legs
    })
    expect(perStep[0]).toBeGreaterThan(0)
    expect(new Set(perStep).size).toBe(1)
  })

  it('without a lighthouse: the ship and the next one’s ring', () => {
    draw()
    expect(live()).toMatchObject({ ship: true, flow: false, turn: true, count: 2 })
  })

  it('for a newcomer: "start here" pulses and the ship flies; the ring is still', () => {
    const map = newcomer()
    const pick = startHereOf(map)!
    expect(pick).not.toBeNull()
    draw({ map, around: <StartHere pick={pick} subjectId="math" onDismiss={vi.fn()} /> })
    expect(live()).toMatchObject({ beacon: true, ship: true, turn: false, count: 2 })
  })

  it('a constellation picked: its way there has its light, and still no more than two kinds move', () => {
    draw({ lighthouses: ['math-calculus'] })
    act(() => {
      document.querySelector<HTMLElement>('[data-tree-node="math-exponentials"]')!.click()
    })
    expect(live().count).toBeLessThanOrEqual(ATTN_MAX_LIVE)
  })

  it('a ring with no place stands where it is, turned as far as it got, not back at its start', () => {
    draw({ lighthouses: ['math-calculus', 'math-vectors'] })
    // Paused, not taken off: taking the turning off would put it back to where it began.
    const ring = document.querySelector('.starmap-tree-next')!
    expect(ring).toHaveClass('starmap-tree-next-live')
    expect(ring).toHaveAttribute('data-tree-turn-held')
  })

  it('a planet on a route pointed at: the light walking the routes goes on where it was', () => {
    draw({ lighthouses: ['math-calculus', 'math-vectors'] })
    const walks = () => [...document.querySelectorAll('[data-tree-route-light] animateMotion')].map((motion) => `${motion.getAttribute('path')} ${motion.getAttribute('dur')}`)
    const before = walks()
    expect(before.length).toBeGreaterThan(0)
    const onRoute = [...document.querySelectorAll('[data-lighthouse-step="ahead"]')].map((step) => step.closest('[data-tree-branch]')!.getAttribute('data-tree-branch')!)
    for (const id of new Set(onRoute)) {
      const node = document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)
      if (!node) continue
      act(() => {
        fireEvent.pointerMove(node, { pointerType: 'mouse' })
      })
      expect(walks(), `pointing at ${id}`).toEqual(before)
      act(() => {
        fireEvent.pointerLeave(node)
      })
    }
    expect(live().count).toBeLessThanOrEqual(ATTN_MAX_LIVE)
  })

  it('with less motion nothing keeps moving', () => {
    draw({ lighthouses: ['math-calculus'], reducedMotion: true })
    expect(live()).toMatchObject({ ship: false, flow: false, turn: false, count: 0 })
  })
})
