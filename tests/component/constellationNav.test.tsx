/*
 * 2026-12-22：星座近景里先学哪颗由光晕说，不写字；底部的导航换到本学科别的星座。
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationNav } from '@/features/starmap/components/ConstellationNav'
import { dotLook } from '@/features/starmap/components/constellationDots'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { glowingNext, regionProgress, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

const skyMap = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
const inOrder = (map: StarMap) => subjectRegionProgress(map, 'math').filter((p) => p.total > 0)

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => vi.restoreAllMocks())

function nav(at: number, { wide = true, stageWidth = 1280 } = {}) {
  const map = skyMap()
  const all = inOrder(map)
  const onGo = vi.fn()
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <ConstellationNav map={map} regionId={all[at < 0 ? all.length + at : at].region.regionId} wide={wide} stageWidth={stageWidth} onGo={onGo} />
    </I18nextProvider>,
  )
  const step = (side: 'prev' | 'next') => container.querySelector<HTMLButtonElement>(`[data-constellation-step="${side}"]`)
  return { container, all, onGo, step }
}

describe('the bar to other constellations', () => {
  it('goes to the constellation before and the one after, in learning order', () => {
    const { all, onGo, step } = nav(2)
    expect(step('prev')).toHaveAccessibleName(i18n.t('starmap:carousel138.prevRegion', { name: i18n.t(all[1].region.nameKey) }))
    expect(step('next')).toHaveAccessibleName(i18n.t('starmap:carousel138.nextRegion', { name: i18n.t(all[3].region.nameKey) }))
    fireEvent.click(step('prev')!)
    fireEvent.click(step('next')!)
    expect(onGo.mock.calls).toEqual([[all[1].region.regionId], [all[3].region.regionId]])
  })

  it('has nothing before the first nor after the last', () => {
    const first = nav(0)
    expect(first.step('prev')).toBeNull()
    expect(first.step('next')).not.toBeNull()
    const last = nav(-1)
    expect(last.step('prev')).not.toBeNull()
    expect(last.step('next')).toBeNull()
  })

  it('a dot per constellation of the subject: a tap goes there, the one here is marked and stays', () => {
    const { container, all, onGo } = nav(2)
    const dots = [...container.querySelectorAll<HTMLButtonElement>('[data-constellation-dot]')]
    expect(dots.map((d) => d.dataset.constellationDot)).toEqual(all.map((p) => p.region.regionId))
    expect(dots.filter((d) => d.getAttribute('aria-current') === 'true')).toEqual([dots[2]])
    expect(dots[5]).toHaveAccessibleName(i18n.t(all[5].region.nameKey))
    fireEvent.click(dots[2])
    expect(onGo).not.toHaveBeenCalled()
    fireEvent.click(dots[5])
    expect(onGo).toHaveBeenCalledWith(all[5].region.regionId)
  })

  it('on a phone the dots only show where you are: too small to tap, silent for a screen reader', () => {
    const { container, all, step } = nav(2, { wide: false, stageWidth: 390 })
    const dots = container.querySelector('[data-constellation-dots]')!
    expect(dots).toHaveAttribute('aria-hidden', 'true')
    expect(dots.querySelectorAll('button')).toHaveLength(0)
    expect(dots.querySelectorAll('.rounded-full')).toHaveLength(all.length)
    expect(dots.querySelectorAll('[data-here]')).toHaveLength(1)
    expect(step('prev')).not.toBeNull()
  })

  it('here, collected, begun and untouched dots look different', () => {
    const p = inOrder(skyMap())[0]
    const looks = [dotLook(p, true), ...(['done', 'started', 'untouched'] as const).map((state) => dotLook({ ...p, state }, false))]
    expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBe(4)
  })
})

describe('the star that glows', () => {
  const fresh = (map: StarMap): StarMap => ({ ...map, stars: map.stars.map((s) => ({ ...s, state: 'ready' as const, progress: 0, recommendation: null, unlitPrerequisiteIds: [] })) })

  it('is the starting star of a constellation not begun, none of one begun or collected', () => {
    const map = fresh(skyMap())
    const id = inOrder(map)[0].region.regionId
    const members = regionMembers(map, id)
    const progress = regionProgress(map, id)!
    // Nothing rests on lit stars, so only the start can say where to begin.
    const waiting = members.map((s) => ({ ...s, unlitPrerequisiteIds: ['another-star'] }))
    expect(glowingNext(waiting, { ...progress, state: 'untouched' })?.unitId).toBe(progress.startUnitId)
    expect(glowingNext(waiting, { ...progress, state: 'started' })).toBeNull()
    expect(glowingNext(members.map((s) => ({ ...s, state: 'lit' as const })), { ...progress, state: 'done' })).toBeNull()
  })

  it('is said as "Next" to a screen reader, once, with the stars listed in learning order', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800, toJSON: () => ({}) } as DOMRect)
    const map = fresh(skyMap())
    const id = 'math-linear-equations'
    const clock = fakeClock()
    const onNavigate = vi.fn()
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky">
            <StarMapView map={map} target={{ layer: 'nebula', nebulaId: id }} onNavigate={onNavigate} scheduler={clock} createRendererFor={() => recordingRenderer()} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => {
      for (let i = 0; i < 20; i += 1) clock.advance(50)
    })
    const members = regionMembers(map, id)
    const ids = members.map((s) => s.unitId)
    const links = [...container.querySelectorAll<HTMLElement>('a[data-unit]')].filter((a) => ids.includes(a.dataset.unit!))
    expect(links.map((a) => a.dataset.unit)).toEqual(ids)
    const said = links.filter((a) => a.textContent!.includes(`, ${i18n.t('starmap:marker.next')}`))
    expect(said.map((a) => a.dataset.unit)).toEqual([glowingNext(members, regionProgress(map, id))!.unitId])
    fireEvent.click(links[2])
    act(() => clock.advance(50))
    expect(onNavigate.mock.calls[0]?.[0]).toEqual({ layer: 'star', nebulaId: id, unitId: ids[2] })
  })
})
