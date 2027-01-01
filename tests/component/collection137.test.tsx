/**
 * 卡 137：星座收藏的口径、首页成就卡、新收集徽章只翻一次、首页起点换成星座区。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { badgeTarget, badgesOf, collectionOf, nearlyDone, nextToCollect } from '@/features/collection/collection'
import { allRegions, regionById, regionProgress } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import { homeStartOf } from '@/features/solarSystem/solarHome'
import { SolarSystemHome } from '@/features/solarSystem/SolarSystemHome'
import i18n from '@/i18n'
import enStarmap from '@/i18n/locales/en/starmap.json'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import { lightFirst, sky137, unitsOf } from '../fakes/constellationSky137'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/components/notifications/NotificationCenter', () => ({ NotificationCenter: () => null }))

const c = enStarmap.collection137
const all = (regionId: string) => lightFirst(regionId, unitsOf(regionId).length)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  useAuthStore.setState({
    user: { id: 'student-1', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
  useStarMapStore.setState({ lastSubjects: {} })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 1440, height: 836, right: 1440, bottom: 836, toJSON: () => ({}),
  } as DOMRect)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
  localStorage.clear()
})

/** 点行星落到的学科页：写出地址与导航状态。 */
function Landed() {
  const location = useLocation()
  return <p data-landed={location.pathname}>{JSON.stringify(location.state)}</p>
}

function home(map: StarMap) {
  const source: StarMapSource = { read: () => map, demo: false }
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <StarMapSourceContext.Provider value={source}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<SolarSystemHome />} />
              <Route path="/map/:subjectId" element={<Landed />} />
            </Routes>
          </MemoryRouter>
        </StarMapSourceContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

describe('收藏的口径', () => {
  it('只算在修学科，按 math → english → physics → german 排', () => {
    const sky = sky137({ ...all('math-counting-to-1000'), ...all('english-sounds') }, ['physics', 'math'])
    const collection = collectionOf(sky, sky.subjects)
    expect(collection.subjects.map((s) => s.planet.subjectId)).toEqual(['math', 'physics'])
    expect([collection.done, collection.total]).toEqual([1, 40])
    // 一个都没选时四科都算，与首页太阳一致。
    const none = sky137({}, [])
    expect(collectionOf(none, none.subjects).total).toBe(71)
    // 地图里没有星的星座区不算。
    const vectors = new Set(unitsOf('math-vectors'))
    const fewer = { ...sky, stars: sky.stars.filter((star) => !vectors.has(star.unitId)) }
    expect(collectionOf(fewer, fewer.subjects).total).toBe(39)
  })

  it('快收集到了按还差几颗排；首页徽章已收集的在前；下一个取差得最少的', () => {
    const sky = sky137({ ...all('math-counting-to-1000'), ...lightFirst('math-fractions-decimals', 2), ...lightFirst('math-quantities', unitsOf('math-quantities').length - 1) })
    const { regions } = collectionOf(sky, sky.subjects)
    expect(nearlyDone(regions).map((r) => r.region.regionId)).toEqual(['math-quantities', 'math-fractions-decimals'])
    expect(nextToCollect(regions)?.region.regionId).toBe('math-quantities')
    const badges = badgesOf(regions, 5).map((r) => r.region.regionId)
    expect(badges.slice(0, 3)).toEqual(['math-counting-to-1000', 'math-quantities', 'math-fractions-decimals'])
    expect(badges).toHaveLength(5)
  })

  // #908：点哪座开哪座，父星座没学完也一样。
  it('徽章去处：收齐进近景，没收齐选中它的下一颗，父星座没学完也不跳走', () => {
    const motion = unitsOf('physics-motion-energy')
    const waiting = Object.fromEntries(unitsOf('physics-forces').map((u) => [u, { unlitPrerequisiteIds: [motion[0]] }]))
    const sky = sky137({ ...all('math-counting-to-1000'), ...waiting })
    expect(badgeTarget(regionProgress(sky, 'math-counting-to-1000'))).toBe('/map/math/cluster/math-counting-to-1000')
    // 父星座「数到一千」已收齐。
    expect(badgeTarget(regionProgress(sky, 'math-times-divide'))).toBe(`/map/math/cluster/math-times-divide?star=${unitsOf('math-times-divide')[0]}`)
    // 根星座：星上未点亮的先修不拦它。
    expect(badgeTarget(regionProgress(sky, 'physics-forces'))).toBe(`/map/physics/cluster/physics-forces?star=${unitsOf('physics-forces')[0]}`)
    // 父星座「角与面积」还没学完。
    expect(badgeTarget(regionProgress(sky, 'math-solids'))).toBe(`/map/math/cluster/math-solids?star=${unitsOf('math-solids')[0]}`)
  })
})

describe('首页的收藏卡', () => {
  it('在右下，写已收集几座、五枚徽章，文字链接打开收藏册', () => {
    home(sky137({ ...all('math-counting-to-1000'), ...lightFirst('math-fractions-decimals', 3), 'physik-praxis-messen-energiesparen-steuern': 'in_progress' }))
    const card = screen.getByRole('complementary', { name: c.title })
    expect(within(card).getByText('1 of 40 planets collected')).toBeInTheDocument()
    expect(card.querySelectorAll('[data-collection-badge]')).toHaveLength(5)
    expect(card.querySelector('[data-collection-badge]')).toHaveAttribute('data-state', 'done')
    expect(within(card).getByRole('link', { name: c.open })).toHaveAttribute('href', '/me/album')
    // 不加金色实底按钮：全屏金色主按钮只有「继续」那一个。
    expect(card.querySelector('.solar-primary')).toBeNull()
    expect(document.querySelectorAll('.solar-primary').length).toBeLessThanOrEqual(1)
  })

  it('「下一颗」：窄卡看得见、写短名，在进度条上方；宽卡只给读屏；都只有一句，全收齐了就没有', () => {
    const lit = { ...all('math-counting-to-1000'), ...lightFirst('math-fractions-decimals', 3) }
    const cardAt = (width: number, sky: StarMap) => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        x: 0, y: 0, left: 0, top: 0, width, height: 800, right: width, bottom: 800, toJSON: () => ({}),
      } as DOMRect)
      const view = home(sky)
      return { card: view.container.querySelector<HTMLElement>('[data-home-collection]')!, unmount: view.unmount }
    }
    const full = i18n.t(regionById('math-fractions-decimals')!.nameKey, { ns: 'starmap' })
    for (const [width, compact] of [[1440, true], [1360, true], [1280, false]] as const) {
      const { card, unmount } = cardAt(width, sky137(lit))
      const lines = within(card).getAllByText(/^Next: .+ · 2 stars to go$/)
      expect(lines, `${width}`).toHaveLength(1)
      const line = card.querySelector('[data-home-collection-next]')!
      expect(lines[0].parentElement).toBe(line)
      expect(line.closest('[aria-hidden]')).toBeNull()
      expect(line.querySelector('.sr-only') !== null, `${width}`).toBe(!compact)
      if (compact) {
        expect(line.classList.contains('basis-full')).toBe(true)
        expect(line).toHaveAttribute('title', full)
        expect(line.nextElementSibling?.classList.contains('collection-meter')).toBe(true)
      } else expect(line.textContent).toContain(full)
      unmount()
    }
    const every = Object.assign({}, ...allRegions().map((region) => all(region.regionId)))
    const { card } = cardAt(1440, sky137(every))
    expect(card.querySelectorAll('[data-collection-badge][data-state="done"]')).toHaveLength(5)
    expect(card.querySelector('[data-home-collection-next]')).toBeNull()
    expect(card.querySelector('.collection-meter')).toBeNull()
    expect(within(card).queryByText(/^Next:/)).toBeNull()
  })

  it('宽屏时「继续学习」卡与收藏卡同一行：同上沿同下沿、同内边距、同眉题样式，底行贴底；「继续」是 M3 常用按钮', () => {
    for (const width of [1440, 1280]) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        x: 0, y: 0, left: 0, top: 0, width, height: 800, right: width, bottom: 800, toJSON: () => ({}),
      } as DOMRect)
      // 物理有一颗学到一半的星：「继续」去那里。
      const view = home(sky137({ ...all('math-counting-to-1000'), ...lightFirst('math-fractions-decimals', 3), 'physik-praxis-messen-energiesparen-steuern': 'in_progress' }))
      const row = document.querySelector<HTMLElement>('[data-solar-cards]')!
      expect(row, `${width}`).not.toBeNull()
      const album = row.querySelector<HTMLElement>('[data-home-collection]')!
      const cont = row.querySelector<HTMLElement>('[data-solar-continue]')!
      // 两张卡都在这一行里，由行定位（行是 flex、align-items: stretch），不各自贴底。
      expect(album.style.position).toBe('')
      expect(cont.style.position).toBe('relative')
      expect(cont.style.bottom).toBe('')
      // 眉题同一个排版记号，且是各自卡片的第一行。
      expect(cont.firstElementChild!.classList.contains('t-eyebrow')).toBe(true)
      expect(album.querySelector('#home-collection-title')!.classList.contains('t-eyebrow')).toBe(true)
      // 底行推到卡底。
      expect(cont.querySelector('[data-solar-review]')?.classList.contains('mt-auto') ?? true).toBe(true)
      expect(album.querySelector('[data-home-collection-link]')!.parentElement!.classList.contains('mt-auto')).toBe(true)
      const button = cont.querySelector<HTMLElement>('[data-solar-continue-link]')!
      expect(button.style.height).toBe('40px')
      expect(button.style.fontSize).toBe('14px')
      expect(button.style.fontWeight).toBe('500')
      expect(button.style.paddingLeft).toBe('24px')
      expect(button.style.paddingRight).toBe('24px')
      view.unmount()
    }
  })

  it('卡 139 补：手机上不放收藏卡，「继续学习」卡贴在 Ask 停靠栏上方 12；收藏册从标题「我的星空」进', () => {
    for (const width of [375, 360]) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        x: 0, y: 0, left: 0, top: 0, width, height: 812, right: width, bottom: 812, toJSON: () => ({}),
      } as DOMRect)
      const view = home(sky137({ ...all('math-counting-to-1000'), ...lightFirst('math-fractions-decimals', 3), 'physik-praxis-messen-energiesparen-steuern': 'in_progress' }))
      expect(document.querySelector('[data-solar-home="phone"]'), `${width}`).not.toBeNull()
      expect(document.querySelector('[data-home-collection]'), `${width}`).toBeNull()
      const cont = document.querySelector<HTMLElement>('[data-solar-continue]')!
      expect(cont.style.bottom).toBe('calc(var(--page-bottom-inset, 0px) + var(--space-12) + 0px)')
      expect(document.querySelector('[data-solar-sun-link]')).toHaveAttribute('href', '/me/album')
      view.unmount()
    }
  })


  it('新收集的徽章只标一次；第一次来只记下不播', () => {
    const before = sky137({ ...all('math-counting-to-1000'), 'physik-praxis-messen-energiesparen-steuern': 'in_progress' })
    const first = home(before)
    expect(document.querySelector('[data-fresh]')).toBeNull()
    first.unmount()
    const after = sky137({ ...all('math-counting-to-1000'), ...all('math-quantities'), 'physik-praxis-messen-energiesparen-steuern': 'in_progress' })
    const second = home(after)
    const fresh = [...document.querySelectorAll('[data-fresh]')].map((node) => node.getAttribute('data-collection-badge'))
    expect(fresh).toEqual(['math-quantities'])
    second.unmount()
    home(after)
    expect(document.querySelector('[data-fresh]')).toBeNull()
  })
})

describe('首页起点换成星座区', () => {
  // 卡 139：原先直接进起点星的第 3 级，用户只看到一颗放大的星；改为进学科第 1 级，转盘停在起点星座。
  // 卡 140：「从……开始」不再写在行星下，只在行星链接的读屏名里。
  it('0 进度学科对读屏说「从 <星座区> 开始」，点行星进学科转盘并停在起点星座', () => {
    const sky = sky137({ ...lightFirst('math-counting-to-1000', 2) })
    const start = homeStartOf(sky, 'physics')!
    expect(start.regionId).toBe('physics-forces')
    expect(start.star.unitId).toBe(unitsOf('physics-forces')[0])
    expect(homeStartOf(sky, 'math')).toBeNull()
    home(sky)
    const physics = document.querySelector('[data-solar-planet="physics"]')!
    const name = i18n.t(start.regionNameKey)
    expect(physics.querySelector('[data-solar-start]')).toBeNull()
    expect(physics.getAttribute('aria-label')).toContain(`Start with ${name}`)
    expect(physics.getAttribute('href')).toBe('/map/physics')
    fireEvent.click(physics)
    const landed = document.querySelector('[data-landed]')!
    expect(landed.getAttribute('data-landed')).toBe('/map/physics')
    expect(JSON.parse(landed.textContent!)).toEqual({ carouselTo: 'physics-forces' })
  })

  it('有推荐星时取推荐星所在的星座区与那颗星', () => {
    const solids = unitsOf('physics-heat')
    const sky = sky137({ ...lightFirst('math-counting-to-1000', 1), [solids[1]]: { recommendation: { source: 'system', reason: 'grade' } as never } })
    const start = homeStartOf(sky, 'physics')!
    expect([start.regionId, start.star.unitId]).toEqual(['physics-heat', solids[1]])
  })
})
