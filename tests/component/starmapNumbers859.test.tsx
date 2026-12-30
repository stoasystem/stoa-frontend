/*
 * One way per subject (stoa-frontend#859; 2026-12-27: no classification into
 * routes): the order its constellations are learnt in, and the tree that shows
 * all of them, numbered.
 */
import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { nextStepOf, regionById, regionsInOrder, regionsOf, SUBJECT_CYCLE } from '@/features/starmap/constellation/regions'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { allBefore, courseOrder, tableNeeds } from '@/features/starmap/routes/routeOrder'
import i18n from '@/i18n'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

const needs = (id: string) => tableNeeds(regionById(id)!)

describe('the order of a subject', () => {
  it.each(SUBJECT_CYCLE)('%s: has every constellation once, and none before one it needs', (subjectId) => {
    const ids = regionsInOrder(subjectId).map((region) => region.regionId)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual(regionsOf(subjectId).map((region) => region.regionId).sort())
    let checked = 0
    ids.forEach((id, i) => {
      for (const need of allBefore(id, needs)) {
        checked += 1
        expect(ids.indexOf(need), `${need} is in the order`).toBeGreaterThanOrEqual(0)
        expect(ids.indexOf(need), `${need} before ${id}`).toBeLessThan(i)
      }
    })
    expect(checked).toBeGreaterThan(3)
  })

  it('knows a subject by its other names, and is empty for one without constellations', () => {
    expect(regionsInOrder('Mathematik')).toEqual(regionsInOrder('math'))
    expect(regionsInOrder('chemistry')).toEqual([])
  })

  const own = (regionId: string, also: string[] = [], level = 1) => ({ regionId, level, parent: null, also })

  it('begins with what builds on little, else keeps the table’s order; what the table gives too early waits', () => {
    expect(courseOrder([own('high', [], 3), own('b'), own('a')])).toEqual(['b', 'a', 'high'])
    expect(courseOrder([own('late', ['between']), own('between', ['early']), own('early')])).toEqual(['early', 'between', 'late'])
  })

  it('goes through a loop in the order given, and ends', () => {
    expect(courseOrder([own('a', ['b']), own('b', ['a']), own('c', ['b'])])).toEqual(['a', 'b', 'c'])
  })
})

const mapOf = (subjectId: string) => projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId, language: 'en' })

type Props = Partial<Parameters<typeof ConstellationTree>[0]> & { subjectId: string; year?: number | null }
function draw({ subjectId, year = null, map = mapOf(subjectId), ...props }: Props) {
  const tree = (
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: year, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
        <ConstellationTree map={map} subjectName={subjectId} wide width={1280} top={0} bottom={600} reducedMotion onOpen={vi.fn()} {...props} subjectId={subjectId} />
      </MapExtrasValue>
    </I18nextProvider>
  )
  render(tree)
  return map
}
const nodes = () => [...document.querySelectorAll('[data-tree-node]')].map((e) => e.getAttribute('data-tree-node')!).filter((id) => !id.startsWith('horizon-'))

describe('the tree of a subject', () => {
  it.each(SUBJECT_CYCLE)('%s: shows all its constellations, numbered from 1 in their order, with nothing to choose between', (subjectId) => {
    const map = draw({ subjectId })
    const ids = regionsInOrder(subjectId).map((region) => region.regionId)
    expect(nodes()).toEqual(ids)
    expect([...document.querySelectorAll('[data-tree-number]')].map((e) => e.textContent)).toEqual(ids.map((_, i) => String(i + 1)))
    ids.forEach((id, i) => expect(document.querySelector(`[data-tree-node="${id}"]`)!.getAttribute('aria-label')).toContain(`number ${i + 1} of ${ids.length}`))
    expect(document.querySelector('[aria-current="step"]')).toHaveAttribute('data-tree-node', nextStepOf(map, subjectId)!.region!.regionId)
    expect(document.querySelectorAll('button:not([data-tree-node])')).toHaveLength(0)
  })

  it('keeps the numbers of what is folded away', () => {
    draw({ subjectId: 'math', year: 9 })
    const ids = regionsInOrder('math').map((region) => region.regionId)
    expect(nodes().length).toBeLessThan(ids.length)
    for (const id of nodes()) expect(document.querySelector(`[data-tree-node="${id}"] [data-tree-number]`)).toHaveTextContent(String(ids.indexOf(id) + 1))
  })

  it('picks the one asked for, in focus there', () => {
    draw({ subjectId: 'math', pick: { id: 'math-probability', at: 1 } })
    expect(document.querySelector('[data-tree-card="math-probability"]')).not.toBeNull()
    expect(document.activeElement).toHaveAttribute('data-tree-node', 'math-probability')
  })

  it('opens the Foundations by itself where nothing else would be on the tree', () => {
    // Everything below the student's year, and learnt.
    const map = mapOf('english')
    const learnt = map.stars.map((star) => ({ ...star, state: 'lit' as const, progress: 1, recommendation: null }))
    draw({ subjectId: 'english', year: 40, map: { ...map, stars: learnt } })
    expect(nodes()).toHaveLength(regionsInOrder('english').length)
    expect(document.querySelector('[data-tree-foundations]')).toHaveAttribute('aria-expanded', 'true')
  })
})
