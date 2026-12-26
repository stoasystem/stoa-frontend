/*
 * 星座页换成星球地面（#859）：从星图读出地方、先后、进度和下一步；页面上的选择、键盘、焦点、返回，
 * 群岛那句话，和点亮时哪一刻变金。地面怎么画由 planetSurface859 看着。
 */
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { nextStarOf } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { groundLayout, groundReserve } from '@/features/starmap/regionSurface/groundReserve'
import { currentPlace, hasGround, placeProgress, regionPlaces, startsAnywhere } from '@/features/starmap/regionSurface/regionPlaces'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { SHEET } from '@/features/starmap/view/semanticZoom'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { fakeClock, recordingRenderer } from './starmapHarness'

const math = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
const EQUATIONS = 'math-linear-equations'
const german = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'german', language: 'en' })
const GERMAN = 'german-reading'
const learned = (map: StarMap, id: string): StarMap => ({ ...map, stars: map.stars.map((star) => (star.nebulaId === id ? { ...star, state: 'lit' as const } : star)) })

describe('地面读到的星座', () => {
  it('地方按学习顺序，下一步与别处同一个来源；学完了就没有下一步', () => {
    const members = regionMembers(math, EQUATIONS)
    expect(regionPlaces(math, EQUATIONS).map((place) => place.id)).toEqual(members.map((star) => star.unitId))
    expect(currentPlace(math, EQUATIONS)).toBe(nextStarOf(members)!.unitId)
    expect(currentPlace(learned(math, EQUATIONS), EQUATIONS)).toBeNull()
  })

  it('每处要先学的，照星图的先后关系', () => {
    const places = regionPlaces(math, EQUATIONS)
    const drawn = places.flatMap((place) => place.needs.map((from) => `${from}>${place.id}`)).sort()
    const ids = new Set(places.map((place) => place.id))
    expect(drawn).toEqual(math.prerequisites.filter(({ to }) => ids.has(to)).map(({ from, to }) => `${from}>${to}`).sort())
    expect(drawn.length).toBeGreaterThan(0)
  })

  it('只有真星座有地面：没有星座图形的星图、不在表里的星云照旧用画布', () => {
    expect(hasGround(math, EQUATIONS)).toBe(true)
    expect(hasGround({ ...math, figures: undefined }, EQUATIONS)).toBe(false)
    expect(hasGround(math, 'nowhere')).toBe(false)
  })

  it('等着点亮的星：最后一层先不变金，点亮了才满', () => {
    const chapter = { lessonCount: 3, lessonsDone: 3 } as StarMap['stars'][number]['chapter']
    expect(placeProgress({ state: 'in_progress', progress: 0.67, chapter })).toEqual({ state: 'in_progress', done: 2, total: 3 })
    expect(placeProgress({ state: 'lit', progress: 1, chapter })).toEqual({ state: 'lit', done: 3, total: 3 })
  })

  it('互不依赖才说从哪里开始都行，学完就不说', () => {
    expect(startsAnywhere(math, EQUATIONS)).toBe(false)
    const ids = new Set(regionPlaces(math, EQUATIONS).map((place) => place.id))
    const apart = { ...math, prerequisites: math.prerequisites.filter(({ from, to }) => !(ids.has(from) && ids.has(to))) }
    expect(startsAnywhere(apart, EQUATIONS)).toBe(true)
    expect(startsAnywhere(learned(apart, EQUATIONS), EQUATIONS)).toBe(false)
  })
})

describe('地面让出的边', () => {
  const parts = { header: 150, card: 384, nav: 128, bottomInset: 80, guide: null }
  it('宽屏让出星卡一列；手机不让右边，底下让出收着的面板', () => {
    expect(groundReserve({ ...parts, wide: true })).toEqual({ top: 162, right: 396, bottom: 140 })
    const phone = groundReserve({ ...parts, wide: false, card: 0, nav: 0 })
    expect(phone.right).toBe(0)
    expect(phone.bottom).toBeGreaterThanOrEqual(80 + SHEET.clearancePx)
  })
  it('星卡旁剩得太窄，就排成手机的两个一行', () => {
    const reserved = { top: 0, right: 396, bottom: 0 }
    expect(groundLayout(true, 1440, reserved)).toBe('wide')
    expect(groundLayout(true, 1024, reserved)).toBe('wide')
    expect(groundLayout(true, 800, reserved)).toBe('phone')
    expect(groundLayout(false, 390, { ...reserved, right: 0 })).toBe('phone')
  })
})

describe('星座页上的地面', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900, toJSON: () => ({}),
    } as DOMRect)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function mount(first: LayerTarget, map: StarMap = math, marked: string | null = null) {
    const asked: LayerTarget[] = []
    const scheduler = fakeClock()
    let location: ReturnType<typeof useLocation> | null = null
    function Where() {
      location = useLocation()
      return null
    }
    function Page() {
      const [target, setTarget] = useState(first)
      return (
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <Where />
            <div data-surface="sky" className="flex">
              <StarMapView
                map={map}
                target={target}
                marked={target.layer === 'nebula' ? marked : null}
                onNavigate={(next) => {
                  asked.push(next)
                  setTarget(next)
                }}
                scheduler={scheduler}
                createRendererFor={() => recordingRenderer()}
              />
            </div>
          </MemoryRouter>
        </I18nextProvider>
      )
    }
    const { container } = render(<Page />)
    act(() => scheduler.advance(100))
    return { root: container, asked, state: () => location, places: () => [...container.querySelectorAll<HTMLElement>('.planet-surface__place:not([data-motion-copy] *)')] }
  }
  const region: LayerTarget = { layer: 'nebula', nebulaId: EQUATIONS }

  it('每个地方是一枚按钮，按学习顺序；画布的星、缩放按钮都够不着', () => {
    const { root, places } = mount(region)
    expect(places().map((place) => place.dataset.unit)).toEqual(regionMembers(math, EQUATIONS).map((star) => star.unitId))
    expect(root.querySelectorAll('[data-star-link]')).toHaveLength(0)
    expect(root.querySelector('[data-starmap-zoom]')).toBeNull()
    expect(root.querySelector('[data-constellation-nav]')).toBeNull()
  })

  it.each([['宽屏', 1440, 900], ['手机', 390, 844]] as const)('数学的地面是这颗小星球自己的地图：只有标题，没有星座名、列表按钮和换星座的导航；德语都有（%s）', (_, width, height) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
    } as DOMRect)
    const parts = ['[data-region-constellation]', '[data-starmap-index-button]', '[data-constellation-nav]']
    for (const [map, nebulaId, there] of [[math, EQUATIONS, false], [german, GERMAN, true]] as const) {
      const { root } = mount({ layer: 'nebula', nebulaId }, map)
      expect(root.querySelector(`[data-region-heading="${nebulaId}"] h1`)).not.toBeNull()
      expect(parts.map((part) => root.querySelector(part) !== null)).toEqual(parts.map(() => there))
      cleanup()
    }
  })

  it('土星上每座岛是进章节的链接：说清名字、状态、几节课、先学什么；星卡不再先开', () => {
    const { root, asked, places } = mount(region)
    const members = regionMembers(math, EQUATIONS)
    const next = currentPlace(math, EQUATIONS)
    places().forEach((place, i) => {
      expect(place.tagName).toBe('A')
      expect(place).toHaveAttribute('href', `/chapter/${members[i].unitId}`)
      expect(place.getAttribute('aria-label')).toContain(en.state[members[i].state])
      expect(place.getAttribute('aria-current')).toBe(members[i].unitId === next ? 'step' : null)
    })
    // 只有真要先学前一处的才说「builds on」。
    const buildsOn = regionPlaces(math, EQUATIONS).map((place, i, all) => i > 0 && place.needs.includes(all[i - 1].id))
    expect(places().map((place) => place.getAttribute('aria-label')!.includes('builds on'))).toEqual(buildsOn)
    fireEvent.click(places()[2], { detail: 1 })
    expect(asked).toEqual([])
    expect(root.querySelector('[data-star-card]')).toBeNull()
  })

  it('进章节时带着这张地图的地址，回来时回到地图，不开星卡', () => {
    const { places, state } = mount(region)
    fireEvent.click(places()[2], { detail: 1 })
    const at = `/map/math/${EQUATIONS}`
    expect(state()).toMatchObject({ pathname: `/chapter/${places()[2].dataset.unit}`, state: { chapterFrom: { star: at, constellation: at } } })
  })

  it('双击一处只打开，不又收起', () => {
    const { root, places } = mount({ layer: 'nebula', nebulaId: GERMAN }, german)
    fireEvent.click(places()[2], { detail: 1 })
    fireEvent.click(places()[2], { detail: 2 })
    expect(root.querySelector('[data-star-card]')).not.toBeNull()
  })

  it('Murmi 指着的那处还没打开：点它打开星卡，点空地不离开星座', () => {
    const unitId = regionMembers(german, GERMAN)[1].unitId
    const { root, asked, places } = mount({ layer: 'nebula', nebulaId: GERMAN }, german, unitId)
    expect(places()[1]).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(root.querySelector('.planet-surface__scroll')!, { detail: 1 })
    expect(asked).toEqual([])
    fireEvent.click(places()[1], { detail: 1 })
    expect(asked).toEqual([expect.objectContaining({ layer: 'star', nebulaId: GERMAN, unitId })])
  })

  it('还没有课的一处没有章节可进：照旧打开它的星卡', () => {
    const empty = { ...math, stars: math.stars.map((star) => (star.nebulaId === EQUATIONS ? { ...star, chapter: { ...star.chapter, lessonCount: 0, lessonsDone: 0 } } : star)) }
    const { root, asked, places } = mount(region, empty)
    expect(places()[1].tagName).toBe('BUTTON')
    fireEvent.click(places()[1], { detail: 1 })
    expect(asked[asked.length - 1]).toMatchObject({ layer: 'star', unitId: places()[1].dataset.unit })
    expect(root.querySelector('[data-star-card]')).not.toBeNull()
  })

  it('地址里点名的一颗星照旧开星卡，它的岛标出来；收起后整张地图铺回全宽', async () => {
    const user = userEvent.setup()
    const unitId = regionMembers(math, EQUATIONS)[3].unitId
    const { root, places } = mount({ layer: 'star', nebulaId: EQUATIONS, unitId })
    const reach = () => Math.max(...places().map((place) => parseFloat(place.style.left) + parseFloat(place.style.width)))
    expect(root.querySelector('[data-star-card]')).not.toBeNull()
    expect(places()[3]).toHaveAttribute('data-chosen')
    expect(places()[3].getAttribute('aria-label')).toContain(en.ground.map.chosen)
    const beside = reach()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(root.querySelector('[data-star-card]')).toBeNull())
    expect(places().some((place) => place.hasAttribute('data-chosen'))).toBe(false)
    expect(reach()).toBeGreaterThan(beside)
  })

  it('键盘：方向键走到下一处，Esc 离开星座', async () => {
    const user = userEvent.setup()
    const { asked, places } = mount(region)
    act(() => places()[0].focus())
    await user.keyboard('{ArrowRight}')
    expect(places()[1]).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(asked[asked.length - 1]).toMatchObject({ layer: 'map' })
    expect(places()).toHaveLength(0)
  })

  it('别的星球照旧：点一处打开它的星卡，再点一次收起', () => {
    const { root, asked, places } = mount({ layer: 'nebula', nebulaId: GERMAN }, german)
    expect(places()[1].tagName).toBe('BUTTON')
    const unitId = places()[1].dataset.unit!
    fireEvent.click(places()[1], { detail: 1 })
    expect(asked[asked.length - 1]).toMatchObject({ layer: 'star', nebulaId: GERMAN, unitId })
    expect(root.querySelector('[data-star-card]')).not.toBeNull()
    expect(places()[1]).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(places()[1], { detail: 1 })
    expect(asked[asked.length - 1]).toMatchObject({ layer: 'nebula', nebulaId: GERMAN })
    expect(root.querySelector('[data-star-card]')).toBeNull()
  })

  it('别的星球照旧：回车进星卡，Esc 回到这一处', async () => {
    const user = userEvent.setup()
    const { root, places } = mount({ layer: 'nebula', nebulaId: GERMAN }, german)
    act(() => places()[0].focus())
    await user.keyboard('{ArrowRight}{Enter}')
    await waitFor(() => expect(root.querySelector('[data-star-card]')).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(places()[1]).toHaveFocus())
  })

  it('星卡在互不依赖的星座里说一声从哪里开始都行，从不锁', () => {
    const ids = new Set(regionPlaces(math, EQUATIONS).map((place) => place.id))
    const apart = { ...math, prerequisites: math.prerequisites.filter(({ from, to }) => !(ids.has(from) && ids.has(to))) }
    const at: LayerTarget = { layer: 'star', nebulaId: EQUATIONS, unitId: [...ids][3] }
    const open = mount(at, apart).root
    expect(open.querySelector('[data-starts-anywhere]')).toHaveTextContent(en.ground.anywhere)
    expect(open.querySelector('[data-star-primary]')).toBeEnabled()
    expect(mount(at).root.querySelector('[data-starts-anywhere]')).toBeNull()
  })

  it('新文案四种语言都有', () => {
    const all = [de, en, fr, it_].map(({ ground }) => [ground.anywhere, ...Object.values(ground.legend), ground.map.buildsOn, ground.map.chosen, ground.map.backToMurmi, ...Object.values(ground.map.legend)])
    for (const words of all) expect(words).toHaveLength(16)
    expect(new Set(all.flat()).size).toBe(64)
  })
})
