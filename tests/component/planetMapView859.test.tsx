/*
 * 土星地图画出来的样子与动作（#859）：谁是金的、谁在睡、路怎么画、火箭在哪一段；刚学会一处以后火箭飞下一段、
 * 灰岛醒来、Murmi 到站；看不见 Murmi 时的「回到 Murmi」；点岛的放大和跳过。排版由 planetMap859 看着。
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buttonSize } from '@/features/chapter/island/buttonSize'
import { islandGeometry } from '@/features/chapter/island/geometry'
import { InsideLand } from '@/features/chapter/island/InsideLand'
import { Landform } from '@/features/starmap/planetMap/art/Landform'
import { islandZoom } from '@/features/starmap/planetMap/islandZoom'
import { asleep, journeyOf } from '@/features/starmap/planetMap/mapState'
import { PlanetMap, type PlanetMapProps } from '@/features/starmap/planetMap/PlanetMap'
import { KINDS } from '@/features/starmap/planetMap/planets/kinds'
import type { PlaceProgress } from '@/features/starmap/surface/progress'
import { SURFACE_PLANETS } from '@/features/starmap/surface/themes'
import i18n from '@/i18n'

const IDS = ['a', 'b', 'c', 'd', 'e', 'f']
const LIT: PlaceProgress = { state: 'lit', done: 3, total: 3 }
const GOING: PlaceProgress = { state: 'in_progress', done: 1, total: 3 }
const READY: PlaceProgress = { state: 'ready', done: 0, total: 3 }
const upTo = (n: number, at: PlaceProgress = GOING): Record<string, PlaceProgress> => Object.fromEntries(IDS.map((id, i) => [id, i < n ? LIT : i === n ? at : READY]))
const places = IDS.map((id, i) => ({ id, name: `Place ${id}`, needs: i ? [IDS[i - 1]] : [] }))

const base: PlanetMapProps = {
  subjectId: 'math', name: 'Numbers', heading: 'Numbers', places, progress: upTo(3), selectedId: null, currentId: 'd', onSelect: () => {},
  width: 1440, height: 844, layout: 'wide', reserved: { top: 148, right: 12, bottom: 138 },
  linkOf: (id) => ({ to: `/chapter/${id}`, state: null, onClick: () => {} }),
}
const page = (props: Partial<PlanetMapProps> = {}) => (
  <I18nextProvider i18n={i18n}>
    <MemoryRouter>
      <PlanetMap {...base} {...props} />
    </MemoryRouter>
  </I18nextProvider>
)
const islands = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('.planet-surface__place')]
const looks = (root: HTMLElement) => islands(root).map((one) => one.querySelector<HTMLElement>('.planet-surface__name')!.dataset.look)
const sleeping = (root: HTMLElement) => islands(root).map((one) => one.querySelector('.planet-map__isle')!.hasAttribute('data-asleep'))
const legs = (root: HTMLElement) => [...root.querySelectorAll<SVGElement>('[data-leg]')].map((leg) => leg.dataset.leg)
const murmiAt = (root: HTMLElement) => root.querySelector('.planet-surface__murmi')?.closest('li')?.querySelector('.planet-surface__name')?.textContent

/** 浏览器自己的动画：记下每一个，由测试说什么时候完。 */
type Fake = { id: string; onfinish: (() => void) | null; cancel: () => void; pause: () => void; play: () => void; cancelled: boolean }
let animations: Fake[] = []
function fakeAnimations() {
  animations = []
  Element.prototype.animate = function animate(_frames: unknown, options: unknown) {
    const one: Fake = { id: (options as { id: string }).id, onfinish: null, cancelled: false, cancel: () => void (one.cancelled = true), pause: () => {}, play: () => {} }
    animations.push(one)
    return one as unknown as Animation
  }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('地图说的状态', () => {
  it('学会的打勾、走到的一处是金按钮、没开始的灰着；路跟着走到哪里', () => {
    const { container } = render(page())
    expect(looks(container)).toEqual(['learned', 'learned', 'learned', 'now', 'ahead', 'ahead'])
    expect(sleeping(container)).toEqual([false, false, false, false, true, true])
    expect(legs(container)).toEqual(['learned', 'learned', 'now', 'ahead', 'ahead'])
    expect(container.querySelectorAll('.planet-map__tick')).toHaveLength(3)
    expect(container.querySelectorAll('.planet-map__rocket')).toHaveLength(1)
    expect(murmiAt(container)).toBe('Place d')
  })

  it('颜色以外也说清：每节课一格，读屏听得到状态和先学什么', () => {
    const { container } = render(page())
    const bars = islands(container)[3].querySelectorAll('.planet-map__segments > span')
    expect(bars).toHaveLength(3)
    expect([...bars].filter((bar) => bar.childElementCount > 0)).toHaveLength(1)
    expect(screen.getByRole('link', { current: 'step' })).toHaveAccessibleName(/Place d, .*1.*3.*builds on Place c/)
  })

  it('开始过的不睡，哪怕现在不在那里；全学会了没有下一处，也没有火箭', () => {
    expect(asleep(GOING, false)).toBe(false)
    expect(asleep(READY, true)).toBe(false)
    const { container } = render(page({ progress: upTo(6), currentId: null }))
    expect(new Set(looks(container))).toEqual(new Set(['learned']))
    expect(container.querySelector('.planet-map__rocket')).toBeNull()
    expect(container.querySelector('.planet-surface__murmi')).toBeNull()
  })

  it('互不依赖的几处不画路', () => {
    const { container } = render(page({ places: places.map((place) => ({ ...place, needs: [] })) }))
    expect(legs(container)).toEqual([])
    expect(container.querySelector('[data-archipelago]')).not.toBeNull()
  })
})

describe('刚学会一处', () => {
  it('只有刚变成学会、又有下一处时才飞', () => {
    const before = { currentId: 'd', progress: upTo(3) }
    expect(journeyOf(before, { currentId: 'e', progress: upTo(4, READY) })).toBe('e')
    expect(journeyOf(before, { currentId: 'e', progress: upTo(3) })).toBeNull()
    expect(journeyOf({ currentId: 'f', progress: upTo(5) }, { currentId: null, progress: upTo(6) })).toBeNull()
  })

  it('勾和金路先到，火箭在飞时灰岛还睡着；飞到了才醒，Murmi 到站', () => {
    fakeAnimations()
    const { container, rerender } = render(page())
    rerender(page({ progress: upTo(4, READY), currentId: 'e' }))
    expect(looks(container)[3]).toBe('learned')
    expect(legs(container)).toEqual(['learned', 'learned', 'learned', 'now', 'ahead'])
    expect(sleeping(container)[4]).toBe(true)
    expect(murmiAt(container)).toBeUndefined()
    const hop = animations.filter(({ id }) => id === 'hop')
    expect(hop).toHaveLength(2)
    act(() => hop.forEach((one) => one.onfinish?.()))
    expect(sleeping(container)[4]).toBe(false)
    expect(murmiAt(container)).toBe('Place e')
  })

  it('减弱动效：马上是完成的样子', () => {
    fakeAnimations()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    const { container, rerender } = render(page())
    rerender(page({ progress: upTo(4, READY), currentId: 'e' }))
    expect(animations).toEqual([])
    expect(sleeping(container)[4]).toBe(false)
    expect(murmiAt(container)).toBe('Place e')
  })
})

describe('回到 Murmi', () => {
  it('Murmi 的岛看不见时才有；按下去滚回来，焦点到那座岛', () => {
    const watched: { callback: IntersectionObserverCallback; root: unknown }[] = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) { watched.push({ callback, root: options?.root }) }
      observe() {}
      disconnect() {}
    })
    const { container } = render(page({ width: 390, height: 788, layout: 'phone', reserved: { top: 130, right: 0, bottom: 164 } }))
    const see = (isIntersecting: boolean, top: number) => act(() => watched.filter(({ root }) => root).forEach(({ callback }) => callback([{ isIntersecting, boundingClientRect: { top }, rootBounds: { top: 0 } } as IntersectionObserverEntry], null as never)))
    expect(container.querySelector('[data-back-to-murmi]')).toBeNull()
    see(false, 900)
    const back = screen.getByRole('button', { name: 'Back to Murmi' })
    expect(back).toHaveAttribute('data-back-to-murmi', 'down')
    const island = islands(container)[3]
    island.scrollIntoView = vi.fn()
    fireEvent.click(back)
    expect(island.scrollIntoView).toHaveBeenCalled()
    expect(island).toHaveFocus()
    see(true, 300)
    expect(container.querySelector('[data-back-to-murmi]')).toBeNull()
  })
})

describe('点岛时的放大', () => {
  function scene() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 1440, height: 844, right: 1440, bottom: 844, toJSON: () => ({}) } as DOMRect)
    const { container } = render(<main>{page()}</main>)
    const root = container.querySelector<HTMLElement>('.planet-map')!
    islands(container)[3].dataset.unit = 'd'
    const [behind, above] = [document.createElement('div'), document.createElement('div')]
    document.body.append(above)
    const giveUp = vi.fn()
    return { above, giveUp, zoom: islandZoom(root.parentElement, 'd', '/map/math/x', { layers: { behind, above }, giveUp, goBack: vi.fn() })! }
  }

  it('地图的一张静止副本放大，里面的页面到了才散开；到头就收走', () => {
    const { above, zoom } = scene()
    expect(above.querySelector('[data-motion-copy]')).not.toBeNull()
    expect(zoom.endAt('/chapter/d')).toBe(1)
    expect(zoom.endAt('/map/math/x')).toBe(0)
    expect(zoom.reach(1, false)).toBeLessThan(1)
    zoom.page('chapter', document.createElement('div'))
    expect(zoom.reach(1, false)).toBe(1)
    zoom.frame(0.4, 1)
    expect(above.querySelector<HTMLElement>('.planet-surface')!.style.transform).toMatch(/^scale\(1\.[5-9]/)
    zoom.frame(1, 1)
    expect(above.style.opacity).toBe('0')
    zoom.rest(1)
    expect(above.childElementCount).toBe(0)
    expect(above.hidden).toBe(true)
  })

  it('按一下、按个键就不等了；返回不播', () => {
    const { giveUp, zoom } = scene()
    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.pointerDown(window)
    expect(giveUp).toHaveBeenCalledTimes(2)
    expect(zoom.wake(0)).toBe(false)
    zoom.drop()
    fireEvent.pointerDown(window)
    expect(giveUp).toHaveBeenCalledTimes(2)
  })
})

it('每颗星球的每种地貌和月亮，地图上、岛里都有图', () => {
  const size = buttonSize('Place a', { state: 'now', width: 1440 })
  const geometry = islandGeometry({ width: 1440, height: 844, header: { w: 540, h: 150 }, foot: 68, stops: [size, size, size], goal: size, says: null })
  for (const planet of SURFACE_PLANETS) {
    for (const kind of [...KINDS[planet], 'moon']) {
      const { container, unmount } = render(
        <svg>
          <g data-on="map"><Landform planet={planet} kind={kind} /></g>
          <g data-on="inside"><InsideLand planet={planet} land={kind} geometry={geometry} clip="land" /></g>
        </svg>,
      )
      for (const on of ['map', 'inside']) expect(container.querySelector(`[data-on="${on}"]`)!.childElementCount, `${planet} ${kind} ${on}`).toBeGreaterThan(0)
      unmount()
    }
  }
})
