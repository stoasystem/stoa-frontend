/*
 * A planet picked on the tree draws the tree once (main's commit "点下去只画一遍树").
 * What keeps moving asks for its place on the screen (#982, `useLiveAttention`) in
 * its own small part (ship, lights, ring), so a place changing hands on a pick
 * draws that part again, not the whole tree.
 */
import { act, cleanup, render } from '@testing-library/react'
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
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'

/** The tree reads the map's extras once each time it is drawn, and nothing else on it does. */
const drawn = vi.hoisted(() => ({ count: 0 }))
vi.mock('@/features/starmap/fold/mapExtras', async (original) => {
  const real = await original<typeof import('@/features/starmap/fold/mapExtras')>()
  return {
    ...real,
    useMapExtras: () => {
      drawn.count += 1
      return real.useMapExtras()
    },
  }
})

beforeAll(async () => {
  await i18n.changeLanguage('en')
  window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
})
afterEach(() => cleanup())

const MAP = projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId: 'math', language: 'en' })

describe('a planet picked', () => {
  it('draws the tree once, though its light takes the ring’s place', () => {
    const lighthouses: string[] = []
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <MapExtrasValue value={{ studentYear: 9, lighthouses, horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true }}>
            <LighthouseServerProvider value={fakeLighthouseServer(lighthouses)}>
              <ConstellationTree map={MAP} subjectId="math" subjectName="Mathematics" wide width={1280} top={0} bottom={600} reducedMotion={false} onOpen={vi.fn()} />
            </LighthouseServerProvider>
          </MapExtrasValue>
        </MemoryRouter>
      </I18nextProvider>,
    )
    expect(document.querySelectorAll('[data-tree-route-light]')).toHaveLength(0)
    expect(document.querySelector('.starmap-tree-next-live:not([data-tree-turn-held])')).not.toBeNull()
    drawn.count = 0
    act(() => {
      document.querySelector<HTMLElement>('[data-tree-node="math-exponentials"]')!.click()
    })
    // Its way there has a light now, and the light has the ring's place.
    expect(document.querySelectorAll('[data-tree-route-light]').length).toBe(1)
    expect(document.querySelector('[data-tree-turn-held]')).not.toBeNull()
    expect(drawn.count).toBe(1)
  })
})
