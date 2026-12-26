/*
 * One route of the subject map at a time (stoa-frontend#859): which one is
 * shown first, going from one to another, and what is said about those not shown.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { inRegion, nextStepOf, regionById, SUBJECT_CYCLE } from '@/features/starmap/constellation/regions'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { routesOf } from '@/features/starmap/routes/subjectRoutes'
import i18n from '@/i18n'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

const mapFor = (subjectId: string) => projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId, language: 'en' })
/** The next step moved into this constellation; `lit`: these are learnt. */
function withNext(map: StarMap, id: string, lit: string[] = []): StarMap {
  const isLit = (unit: StarMap['stars'][number]) => lit.some((one) => inRegion(unit, regionById(one)!))
  const first = map.stars.find((star) => inRegion(star, regionById(id)!))!.unitId
  return { ...map, stars: map.stars.map((star) => ({ ...star, ...(isLit(star) ? { state: 'lit' as const, progress: 1 } : star.unitId === first ? { state: 'ready' as const, progress: 0 } : {}), recommendation: star.unitId === first ? { source: 'system' as const } : null })) }
}

const untouched = (map: StarMap): StarMap => ({ ...map, stars: map.stars.map((star) => ({ ...star, state: 'ready' as const, progress: 0, recommendation: null })) })

type Props = Partial<Parameters<typeof ConstellationTree>[0]> & { lighthouses?: string[]; year?: number | null }
function draw(first: Props = {}) {
  const tree = ({ lighthouses = [], year = 9, ...props }: Props) => {
    const subjectId = props.subjectId ?? 'math'
    return (
      <I18nextProvider i18n={i18n}>
        <MapExtrasValue value={{ studentYear: year, lighthouses, horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
          <ConstellationTree map={mapFor(subjectId)} subjectName="Mathematics" wide width={1280} top={0} bottom={600} reducedMotion onOpen={vi.fn()} {...props} subjectId={subjectId} />
        </MapExtrasValue>
      </I18nextProvider>
    )
  }
  const { rerender } = render(tree(first))
  return { again: (more: Props) => rerender(tree({ ...first, ...more })) }
}

const shown = () => document.querySelector('[data-route][aria-pressed="true"]')?.getAttribute('data-route')
const button = (id: string) => document.querySelector<HTMLElement>(`[data-route="${id}"]`)!
const nodes = () => [...document.querySelectorAll('[data-tree-node]')].map((e) => e.getAttribute('data-tree-node')!)
const said = () => document.querySelector('[data-route-announce]')!.textContent

describe('which route is shown', () => {
  it.each(SUBJECT_CYCLE)('%s: the one with the next step, with its constellations alone, numbered in their order', (subjectId) => {
    const map = mapFor(subjectId)
    draw({ subjectId, map, year: null })
    const next = nextStepOf(map, subjectId)!.region!.regionId
    const route = routesOf(subjectId).find((one) => one.regionIds.includes(next))!
    expect(nodes().filter((id) => !id.startsWith('horizon-'))).toEqual(route.regionIds)
    expect([...document.querySelectorAll('[data-tree-number]')].map((e) => e.textContent)).toEqual(route.regionIds.map((_, i) => String(i + 1)))
    expect(document.querySelector('[aria-current="step"]')).toHaveAttribute('data-tree-node', next)
    if (routesOf(subjectId).length === 1) expect(document.querySelector('[data-route-bar]')).toBeNull()
    else {
      expect(shown()).toBe(route.id)
      expect(button(route.id)).toHaveAccessibleName(/Your next step is here$/)
    }
  })

  it('stays when the next step moves on to another route, whose button then says so', () => {
    const map = mapFor('math')
    const { again } = draw({ map: withNext(map, 'math-circles-similarity-trig') })
    expect(shown()).toBe('math-geometry')
    again({ map: withNext(map, 'math-statistics') })
    expect(shown()).toBe('math-geometry')
    expect(document.querySelector('[data-tree-ship]')).toBeNull()
    expect(button('math-data')).toHaveAccessibleName('Data and probability. Your next step is here')
  })

  it('is that of a constellation come with, or gone to since; a tap of the student’s holds until then', () => {
    const { again } = draw({ standing: 'math-statistics' })
    expect(shown()).toBe('math-data')
    fireEvent.click(button('math-algebra'))
    again({ standing: 'math-statistics' })
    expect(shown()).toBe('math-algebra')
    again({ standing: 'math-times-divide' })
    expect(shown()).toBe('math-numbers')
  })

  it('is that of one asked to be picked, picked and in focus there', () => {
    draw({ pick: { id: 'math-probability', at: 1 } })
    expect(shown()).toBe('math-data')
    expect(document.querySelector('[data-tree-card="math-probability"]')).not.toBeNull()
    expect(document.activeElement).toHaveAttribute('data-tree-node', 'math-probability')
  })

  it('opens the Foundations by itself where nothing else would be on the route', () => {
    draw({ subjectId: 'english', year: 13, standing: 'english-food' })
    expect(nodes().length).toBeGreaterThan(0)
    expect(document.querySelector('[data-tree-foundations]')).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('going to another route', () => {
  it('is said, lets go of what was picked, and works at the keyboard', async () => {
    draw()
    expect(said()).toBe('')
    fireEvent.click(document.querySelector('[data-tree-node="math-circles-similarity-trig"]')!)
    button('math-algebra').focus()
    await userEvent.keyboard('{Enter}')
    expect(shown()).toBe('math-algebra')
    expect(button('math-algebra')).toHaveFocus()
    expect(document.querySelector('[data-tree-card]')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Route: Algebra, 8 constellations')
    expect(screen.getByRole('group', { name: 'Routes in Mathematics' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: /Mathematics, Algebra/ })).toBeInTheDocument()
  })

  it('says the number of a constellation, and how many there are', () => {
    draw()
    expect(document.querySelector('[data-tree-node="math-circles-similarity-trig"]')).toHaveAccessibleName(/number 6 of 10 on this route$/)
  })

  it.each([true, false])('a prerequisite there is one sentence in the card, no line, and goes there (wide: %s)', async (wide) => {
    draw({ wide, width: wide ? 1280 : 375, year: null })
    fireEvent.click(document.querySelector('[data-tree-node="math-circles-similarity-trig"]')!)
    const card = within(document.querySelector<HTMLElement>('[data-tree-card]')!)
    expect(card.getByRole('button', { name: 'Leads to “Sine & cosine” in Algebra' })).toBeInTheDocument()
    const need = card.getByRole('button', { name: 'Needs “Ratios & percent” from Numbers and operations' })
    const drawnTo = [...document.querySelectorAll('[data-tree-from]')].flatMap((e) => [e.getAttribute('data-tree-from'), e.getAttribute('data-tree-branch') ?? e.getAttribute('data-tree-out')])
    const own = routesOf('math').find((route) => route.id === 'math-geometry')!.regionIds
    for (const end of drawnTo) if (!end!.startsWith('@') && !end!.startsWith('horizon-')) expect(own).toContain(end)
    await userEvent.click(need)
    expect(shown()).toBe('math-numbers')
    expect(document.querySelector('[data-tree-card="math-ratio-percent"]')).not.toBeNull()
    expect(document.activeElement).toHaveAttribute('data-tree-node', 'math-ratio-percent')
  })
})

describe('a lighthouse’s path over several routes', () => {
  const steps = () => [...document.querySelectorAll('[data-lighthouse-step]')].map((g) => g.closest('[data-tree-branch]')!.getAttribute('data-tree-branch'))
  // From Circles & trig on Geometry on to Sine & cosine on Algebra.
  const LIGHTHOUSE = 'math-trig-functions'

  it('is drawn as far as this route goes, and says where it goes on', () => {
    draw({ lighthouses: [LIGHTHOUSE] })
    expect(shown()).toBe('math-geometry')
    expect(steps()).toEqual(['math-triangles-proof', 'math-circles-similarity-trig'])
    for (const id of ['math-geometry', 'math-algebra']) expect(button(id)).toHaveAccessibleName(/On the way to your lighthouse$/)
    expect(button('math-data')).toHaveAccessibleName('Data and probability')
    const on = document.querySelector<HTMLElement>('[data-route-goes-on="math-algebra"]')!
    expect(on).toHaveAccessibleName('The way to your lighthouse Sine & cosine goes on in Algebra')
    fireEvent.click(on)
    expect(shown()).toBe('math-algebra')
    // The one pressed goes with the route it was said on.
    expect(button('math-algebra')).toHaveFocus()
  })

  it('on the route it goes on in, says which comes first, until that part is learnt', () => {
    const { again } = draw({ lighthouses: [LIGHTHOUSE], standing: LIGHTHOUSE })
    expect(shown()).toBe('math-algebra')
    expect(steps()).toEqual([])
    const first = document.querySelector<HTMLElement>('[data-route-comes-from="math-geometry"]')!
    expect(first).toHaveTextContent('First: Geometry')
    expect(first).toHaveAccessibleName('The way to your lighthouse Sine & cosine goes through Geometry first')

    again({ map: withNext(mapFor('math'), 'math-functions-basics', ['math-triangles-proof', 'math-circles-similarity-trig']) })
    expect(document.querySelector('[data-route-comes-from]')).toBeNull()
    expect(steps()).toEqual([LIGHTHOUSE])
    fireEvent.click(button('math-geometry'))
    fireEvent.click(document.querySelector('[data-route-goes-on]')!)
    expect(shown()).toBe('math-algebra')
  })

  it('that leaves a route and comes back to it begins there', () => {
    draw({ lighthouses: ['math-ratio-percent'], standing: 'math-ratio-percent', year: null, map: untouched(mapFor('math')) })
    expect(shown()).toBe('math-numbers')
    expect(document.querySelector('[data-route-comes-from]')).toBeNull()
    fireEvent.click(document.querySelector('[data-route-goes-on="math-algebra"]')!)
    expect(document.querySelector('[data-route-comes-from="math-numbers"]')).not.toBeNull()
  })

  it('is said once for two lighthouses that go on the same way', () => {
    draw({ lighthouses: [LIGHTHOUSE, 'horizon-math-fourier-analysis'] })
    const pills = document.querySelectorAll('[data-route-goes-on], [data-route-comes-from]')
    expect(new Set([...pills].map((one) => one.textContent)).size).toBe(pills.length)
    expect(pills.length).toBeGreaterThan(0)
  })
})
