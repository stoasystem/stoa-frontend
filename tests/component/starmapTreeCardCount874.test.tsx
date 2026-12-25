/*
 * The card of a picked constellation lists every knowledge point it counts
 * (#874): the fraction and the list are the same stars, also one the regroup
 * table does not list and the layout put there.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { regionOfUnit, SUBJECT_CYCLE, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { showRouteOf } from './starmapTreeRoutes'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

type Response = ReturnType<typeof demoKnowledgeMap>

/** Draws a subject's tree from the backend's answer, the way the app does, with nothing folded away. */
function draw(response: Response, subject: string) {
  const map = projectStarMap(response, { subjectId: subject, language: 'en' })
  render(
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: null, lighthouses: [], horizonChapters: [], provided: false }}>
        <ConstellationTree map={map} subjectId={subject} subjectName={subject} wide width={1280} top={0} bottom={800} reducedMotion onOpen={vi.fn()} />
      </MapExtrasValue>
    </I18nextProvider>,
  )
  return map
}

/** Picks a constellation: the two numbers on its card, and the knowledge points under them. */
function cardOf(regionId: string) {
  showRouteOf(regionId)
  fireEvent.click(document.querySelector(`[data-tree-node="${regionId}"]`)!)
  const card = document.querySelector<HTMLElement>(`[data-tree-card="${regionId}"]`)!
  const [lit, total] = card.querySelector('[data-tree-open] > .t-meta')!.textContent!.split('/').map(Number)
  return { lit, total, holds: [...card.querySelectorAll('[data-tree-holds]')].map((e) => e.getAttribute('data-tree-holds')!) }
}

const demo = () => withDemoYears(demoKnowledgeMap(1000), 9)

describe('the card counts what it lists (#874)', () => {
  it.each(SUBJECT_CYCLE.map((subject) => [subject]))('on every constellation of %s', { timeout: 40_000 }, (subject) => {
    const map = draw(demo(), subject)
    const regions = subjectRegionProgress(map, subject).filter((p) => p.total > 0)
    expect(regions.length).toBeGreaterThan(5)
    for (const { region } of regions) {
      const { lit, total, holds } = cardOf(region.regionId)
      expect(holds, region.regionId).toHaveLength(total)
      expect(holds.filter((id) => map.stars.find((star) => star.unitId === id)!.state === 'lit'), region.regionId).toHaveLength(lit)
      // The same ones in the same order as inside the constellation.
      expect(holds, region.regionId).toEqual(regionMembers(map, region.regionId).map((star) => star.unitId))
    }
  })

  it('lists the two of the demo sky the table does not have', () => {
    draw(demo(), 'math')
    expect(cardOf('math-circles-similarity-trig').holds).toContain('demo-sine-cosine')
    cleanup()
    draw(demo(), 'physics')
    expect(cardOf('physics-waves-sound-light').holds).toContain('demo-refraction')
  })

  it('lists one the backend has added before the table knows it', () => {
    const response = demo()
    const before = response.stars.find((star) => regionOfUnit(star.unitId)?.subjectId === 'german')!
    const added = { ...before, unitId: 'deutsch-brand-new', name: 'Brand new', order: 999 }
    const map = draw({ ...response, stars: [...response.stars, added] }, 'german')
    const { total, holds } = cardOf(map.stars.find((star) => star.unitId === added.unitId)!.nebulaId)
    expect(holds).toContain(added.unitId)
    expect(holds).toHaveLength(total)
  })
})
