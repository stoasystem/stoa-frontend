/*
 * 「下一步」只有一个答案（#908，ADR 0008 第五次修订）：同一份星图，逐个问每个画面，答案必须一样。
 * 首页「继续」与学科起点、星座树的小飞船、转盘停的那座与它的按钮、「从这里开始」、画布光晕、读屏的「下一步」、收藏册徽章。
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { badgeTarget } from '@/features/collection/collection'
import { continueTarget, homeStartOf, planetsOf } from '@/features/solarSystem/solarHome'
import { Carousel } from '@/features/starmap/components/CarouselCard'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { carouselHome, layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { regionProgress, regionsOf } from '@/features/starmap/constellation/regions'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { orderedStars, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { startHereOf } from '@/features/starmap/onboarding/StartHere'
import type { SceneData } from '@/features/starmap/render/types'
import i18n from '@/i18n'
import { onEveryRoute } from './starmapTreeRoutes'
import { lightFirst, sky137, unitsOf, type StarPatch } from '../fakes/constellationSky137'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

const YEAR = 9
const recommendation: Star['recommendation'] = { source: 'system' }
const TIMES = 'math-times-divide'
const FRACTIONS = 'math-fractions-decimals'
const CONICS = 'math-conics'
const first = regionsOf('math')[0].regionId

beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800, toJSON: () => ({}) } as DOMRect)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** 布局好的星图，与页面拿到的一样；years：星座 → 它每颗星的年级，其余在学生本年级。 */
function skyOf(patch: Record<string, StarPatch | Star['state']>, { years = {}, extra = [] }: { years?: Record<string, number>; extra?: Star[] } = {}): StarMap {
  const base = sky137(patch, ['math'])
  const stars = [...base.stars, ...extra].map((star) => ({ ...star, schoolYear: years[star.nebulaId] ?? YEAR }))
  const laid = layoutConstellationSky({ ...base, stars }, 'en', { seed: 116 })
  return { ...base, nebulae: laid.nebulae, stars: laid.stars, figures: laid.figures }
}

/** 星座树上小飞船去的那座；没有飞船为 null。 */
function shipOf(map: StarMap): string | null {
  return treeOf(map).next
}

function treeOf(map: StarMap): { next: string | null; bands: Map<string, string> } {
  const { container, unmount } = render(
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: YEAR, lighthouses: [], horizonChapters: [], provided: false }}>
        <ConstellationTree map={map} subjectId="math" subjectName="Mathematics" wide width={1280} top={0} bottom={600} reducedMotion onOpen={vi.fn()} />
      </MapExtrasValue>
    </I18nextProvider>,
  )
  const ships = container.querySelectorAll('[data-tree-ship]').length
  const next = container.querySelector('[aria-current="step"]')?.getAttribute('data-tree-node') ?? null
  const bands = new Map(onEveryRoute(() => [...container.querySelectorAll('li[data-tree-band]')].map((li) => [li.querySelector('[data-tree-node]')!.getAttribute('data-tree-node')!, li.getAttribute('data-tree-band')!] as const), container).flat())
  expect(ships).toBe(next === null ? 0 : 1)
  unmount()
  return { next, bands }
}

/** 转盘停在这座时，主按钮的种类和它打开的那颗。 */
function cardOf(map: StarMap, regionId: string): { kind: string | undefined; unitId: string } {
  const onOpen = vi.fn<(regionId: string, unitId: string) => boolean>(() => true)
  const { container, unmount } = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <Carousel map={map} regionId={regionId} prevId={null} nextId={null} wide slotY={200} titleTop={120} onTurn={vi.fn()} onZoomIn={vi.fn()} onOpen={onOpen} />
      </MemoryRouter>
    </I18nextProvider>,
  )
  const primary = container.querySelector<HTMLElement>('[data-carousel-primary]')!
  fireEvent.click(primary)
  unmount()
  expect(onOpen.mock.calls[0][0]).toBe(regionId)
  return { kind: primary.dataset.carouselPrimary, unitId: onOpen.mock.calls[0][1] }
}

/** 画布上每座发光的那颗（没有的不列）。 */
function glowsOf(map: StarMap): Map<string, string> {
  let scene: SceneData | null = null
  const renderer = Object.assign(recordingRenderer(), { setData: (next: SceneData) => { scene = next } })
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(1280, 800, 1, { top: 76, bottom: 110 })
  engine.setData(map, { layer: 'map' })
  const { nebulae, regionNext } = scene as unknown as SceneData
  const ordered = orderedStars(map)
  const glows = new Map(nebulae.flatMap((nebula, n) => (regionNext![n] >= 0 ? [[nebula.topicId, ordered[regionNext![n]].unitId] as const] : [])))
  engine.destroy()
  return glows
}

/** 对准这座时，读屏念「下一步」（带推荐标记的念「推荐下一步」）的那几颗。 */
function saidNextIn(map: StarMap, regionId: string): string[] {
  const clock = fakeClock()
  const { container, unmount } = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky">
          <StarMapView map={map} target={{ layer: 'nebula', nebulaId: regionId }} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => {
    for (let i = 0; i < 20; i += 1) clock.advance(50)
  })
  const own = new Set(map.stars.filter((star) => star.nebulaId === regionId).map((star) => star.unitId))
  const words = ['next', 'recommended'].map((key) => `, ${i18n.t(`starmap:marker.${key}`)}`)
  const said = [...container.querySelectorAll<HTMLElement>('a[data-unit]')]
    .filter((a) => own.has(a.dataset.unit!) && words.some((word) => a.textContent!.includes(word)))
    .map((a) => a.dataset.unit!)
  unmount()
  return said
}

/** 问遍每个画面：都指向 regionId 里的 unitId。untouched：数学一颗都没动，起点提示也在。 */
function allPointTo(map: StarMap, regionId: string, unitId: string, { untouched = false } = {}) {
  const next = continueTarget(map, planetsOf(map.subjects), 'math')
  expect([next?.star.nebulaId, next?.star.unitId], 'home: Continue').toEqual([regionId, unitId])
  const start = homeStartOf(map, 'math')
  const here = startHereOf(map, 'math')
  if (untouched) {
    expect([start?.regionId, start?.star.unitId], 'home: the planet’s start').toEqual([regionId, unitId])
    expect([here?.region.regionId, here?.star.unitId], 'Start here').toEqual([regionId, unitId])
  } else expect([start, here]).toEqual([null, null])
  expect(shipOf(map), 'the tree’s ship').toBe(regionId)
  expect(carouselHome(map, 'math'), 'where the carousel stops').toBe(regionId)
  const progress = regionProgress(map, regionId)
  expect(cardOf(map, regionId), 'the carousel’s button').toEqual({ kind: progress.state === 'untouched' ? 'start' : 'continue', unitId })
  expect(glowsOf(map).get(regionId), 'the glow').toBe(unitId)
  expect(saidNextIn(map, regionId), 'said as next').toEqual([unitId])
  expect(badgeTarget(progress), 'the badge').toBe(`/map/math/cluster/${regionId}?star=${unitId}`)
}

describe('「下一步」：每个画面同一个答案（#908）', () => {
  it('两座都在学，推荐标记在区表里靠后的那座', () => {
    const [times, fractions] = [unitsOf(TIMES), unitsOf(FRACTIONS)]
    allPointTo(skyOf({ [times[0]]: 'in_progress', [fractions[1]]: { state: 'in_progress', recommendation } }), FRACTIONS, fractions[1])
  })

  it('没动过的星座里，推荐的不是第一颗', () => {
    const units = unitsOf(FRACTIONS)
    allPointTo(skyOf({ [units[2]]: { recommendation } }), FRACTIONS, units[2], { untouched: true })
  })

  it('同一座里推荐的在先，进行中的在后', () => {
    const units = unitsOf(FRACTIONS)
    allPointTo(skyOf({ [units[0]]: 'in_progress', [units[2]]: { recommendation } }), FRACTIONS, units[2])
  })

  it('推荐标记落在本该折进根基的星座', () => {
    const units = unitsOf(TIMES)
    const years = { [TIMES]: 4, [first]: 3 }
    expect(treeOf(skyOf({}, { years })).bands.has(TIMES)).toBe(false)
    allPointTo(skyOf({ [units[1]]: { recommendation } }, { years }), TIMES, units[1], { untouched: true })
  })

  it('推荐标记落在本该入雾的星座', () => {
    const units = unitsOf(CONICS)
    const years = { [CONICS]: 12 }
    expect(treeOf(skyOf({}, { years })).bands.get(CONICS)).toBe('fog')
    allPointTo(skyOf({ [units[1]]: { recommendation } }, { years }), CONICS, units[1], { untouched: true })
  })

  it('推荐星不在区表里：算它布局到的那座', () => {
    const base = sky137().stars.find((star) => star.nebulaId === FRACTIONS)!
    const extra: Star = { ...base, unitId: 'not-in-the-table', name: 'Not in the table', order: 99, recommendation }
    allPointTo(skyOf({ [unitsOf(TIMES)[0]]: 'in_progress' }, { extra: [extra] }), FRACTIONS, 'not-in-the-table')
  })

  it('没有推荐标记：第一座没学完的星座；进行中的取路线上最靠前的', () => {
    const units = unitsOf(TIMES)
    allPointTo(skyOf({ ...lightFirst(first, unitsOf(first).length), [units[1]]: 'in_progress', [units[2]]: 'in_progress', [unitsOf(FRACTIONS)[0]]: 'in_progress' }), TIMES, units[1])
  })

  it('没有推荐标记、没有进行中的：第一颗没点亮的，前置未点亮也不跳过', () => {
    const units = unitsOf(first)
    allPointTo(skyOf({ [units[0]]: { unlitPrerequisiteIds: ['elsewhere'] } }), first, units[0], { untouched: true })
  })

  it('全部点亮：没有下一步，树上没有飞船', () => {
    const map = skyOf(Object.fromEntries(regionsOf('math').flatMap((region) => region.units.map((unitId) => [unitId, 'lit' as const]))))
    expect(continueTarget(map, planetsOf(map.subjects), 'math')).toBeNull()
    expect([homeStartOf(map, 'math'), startHereOf(map, 'math')]).toEqual([null, null])
    expect(shipOf(map)).toBeNull()
    // 转盘总得停在一座：第一座，按钮是再练一遍。
    expect(carouselHome(map, 'math')).toBe(first)
    expect(cardOf(map, first).kind).toBe('again')
    expect([...glowsOf(map).keys()].filter((id) => id.startsWith('math-'))).toEqual([])
    expect(saidNextIn(map, first)).toEqual([])
    expect(badgeTarget(regionProgress(map, first))).toBe(`/map/math/cluster/${first}`)
  })

  it('每一座的光晕、徽章、转盘按钮是同一颗', () => {
    const map = skyOf({ ...lightFirst(TIMES, 2), [unitsOf(FRACTIONS)[1]]: 'in_progress', [unitsOf(CONICS)[1]]: { recommendation } })
    const glows = glowsOf(map)
    for (const { regionId } of regionsOf('math')) {
      const progress = regionProgress(map, regionId)
      expect(glows.get(regionId), regionId).toBe(progress.nextUnitId)
      expect(cardOf(map, regionId).unitId, regionId).toBe(progress.nextUnitId)
      expect(badgeTarget(progress), regionId).toContain(`?star=${progress.nextUnitId}`)
    }
  })
})
