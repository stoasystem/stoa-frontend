/*
 * 星座列表按分区分组：卡 140 把重组表改成按层级排序后，同一分区的星座不再相邻。
 * 列表每个分区只出一个标题，分区按第一次出现的顺序排，区内保持重组表顺序。
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConstellationIndex, indexSectors } from '@/features/starmap/components/ConstellationIndex'
import { subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'

const mathMap = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })

const MATH_SECTORS = [
  ['math-numbers', ['math-integers', 'math-fractions', 'math-number-systems', 'math-sequences']],
  ['math-data', ['math-counting', 'math-statistics', 'math-probability']],
  ['math-geometry', ['math-measures', 'math-shapes', 'math-plane-geometry', 'math-lines-circles', 'math-solids', 'math-conics', 'math-vectors']],
  ['math-algebra', ['math-equations', 'math-functions']],
] as const

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('星座列表的分区', () => {
  it('数学按第一次出现的顺序分 4 个区，区内保持层级顺序', () => {
    const sectors = indexSectors(mathMap(), 'math')
    expect(sectors.map((s) => [s.sector, s.rows.map((r) => r.region.regionId)])).toEqual(MATH_SECTORS.map(([sector, ids]) => [sector, [...ids]]))
  })

  it('每个分区只渲染一个 section，每座有星的星座只出现一次，没有重复 key 的报错', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const map = mathMap()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky">
            <ConstellationIndex map={map} subjectId="math" subjectName="Mathematics" wide name="Ophiuchus" title={<h2>Ophiuchus</h2>} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    const button = screen.getByRole('button', { name: en.index138.trigger.replace('{{name}}', 'Ophiuchus') })
    fireEvent.click(button)
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!

    const names = [...panel.querySelectorAll('section')].map((s) => s.getAttribute('aria-label'))
    const sectorNames = en.regions137.sectors as Record<string, string>
    expect(names).toEqual(MATH_SECTORS.map(([sector]) => sectorNames[sector]))

    const listed = [...panel.querySelectorAll<HTMLElement>('[data-index-region]')].map((b) => b.dataset.indexRegion)
    const withStars = subjectRegionProgress(map, 'math').filter((r) => r.total > 0).map((r) => r.region.regionId)
    expect(withStars.length).toBe(16)
    expect([...listed].sort()).toEqual([...withStars].sort())

    const keyErrors = errors.mock.calls.filter((call) => call.some((arg) => typeof arg === 'string' && arg.includes('same key')))
    expect(keyErrors).toEqual([])
  })
})
