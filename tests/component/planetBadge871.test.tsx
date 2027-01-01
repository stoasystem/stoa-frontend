/**
 * #871：收藏册的徽章画的是星球自己。三种状态不靠颜色也分得开；71 颗的环与卫星都不碰进度圈；
 * 一页上全部徽章的 SVG id 不重复；新收集的播一次，减弱动效时不播。
 */
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BADGE, badgeScale, wholeReach } from '@/features/collection/badgeBody'
import { PlanetBadge } from '@/features/collection/PlanetBadge'
import { CollectionAlbum } from '@/features/collection/CollectionAlbum'
import { allRegions, regionProgress } from '@/features/starmap/constellation/regions'
import { StarMapSourceContext } from '@/features/starmap/starMapSource'
import { lightFirst, sky137, unitsOf } from '../fakes/constellationSky137'

const IDS = allRegions().map((region) => region.regionId)
const ID = 'math-fractions-decimals'
const inner = BADGE.ring - BADGE.line / 2

const badge = (lit: number, props: { fresh?: boolean } = {}) => {
  const sky = sky137(lightFirst(ID, lit))
  return render(<PlanetBadge progress={regionProgress(sky, ID)} {...props} />).container.firstElementChild as HTMLElement
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(Element.prototype, 'animate')
  localStorage.clear()
})

describe('星球徽章', () => {
  it('71 颗的星球、环和卫星都在进度圈里面，也没有哪颗小得过分', () => {
    expect(IDS).toHaveLength(71)
    // 真有带自由卫星、带环的在里面，不是空测。
    expect(wholeReach('physics-forces')).toBe(71)
    expect(wholeReach('physics-throws-orbits')).toBe(69)
    for (const id of IDS) {
      // 与 RegionPlanetGlyph 画出来的卫星对得上：量真正画出来的位置。
      const { container, unmount } = render(<PlanetBadge progress={regionProgress(sky137({}), id)} />)
      const reach = [...container.querySelectorAll('[data-planet-moon]')].map((moon) => {
        const [x, y] = /translate\((\S+) (\S+)\)/.exec(moon.getAttribute('transform')!)!.slice(1).map(Number)
        return Math.hypot(x, y) + Number(moon.querySelector('circle')!.getAttribute('r'))
      })
      for (const ring of container.querySelectorAll('ellipse[fill="none"]')) {
        if (!ring.closest('[clip-path]')) reach.push(Number(ring.getAttribute('rx')) + Number(ring.getAttribute('stroke-width')) / 2)
      }
      const size = parseFloat(container.querySelector('[data-region-planet]')!.getAttribute('width')!) / 100
      const drawn = (Math.max(40, ...reach) * size * BADGE.box) / 144
      expect(drawn, id).toBeLessThanOrEqual(inner - BADGE.gap + 0.05)
      expect(badgeScale(id), id).toBeGreaterThanOrEqual(BADGE.scale * 0.88)
      unmount()
    }
  })

  it('收齐的一整圈金；学过的金弧加灰轨；没开始的没有圈', () => {
    const total = unitsOf(ID).length
    const done = badge(total)
    expect(done.dataset.state).toBe('done')
    expect(done.querySelector('.collection-ring-track')).toBeNull()
    expect(done.querySelector('.collection-ring-lit')).not.toHaveAttribute('stroke-dasharray')
    const part = badge(2)
    expect(part.querySelector('.collection-ring-track')).not.toBeNull()
    expect(part.querySelector('.collection-ring-lit')).toHaveAttribute('stroke-dasharray', `${2 / total} 1`)
    const none = badge(0)
    expect(none.dataset.state).toBe('untouched')
    expect(none.querySelector('.collection-ring')).toBeNull()
    for (const one of [done, part, none]) expect(one.querySelector(`[data-region-planet="${ID}"]`)).not.toBeNull()
  })

  it('收藏册里全部徽章的 id 各不相同，学科旁不画行星', () => {
    const map = sky137(lightFirst(ID, 2), [])
    const { container } = render(
      <StarMapSourceContext.Provider value={{ read: () => map, demo: false }}>
        <MemoryRouter>
          <CollectionAlbum />
        </MemoryRouter>
      </StarMapSourceContext.Provider>,
    )
    expect(container.querySelectorAll('[data-collection-cell] [data-region-planet]')).toHaveLength(71)
    const ids = [...container.querySelectorAll('svg [id]')].map((node) => node.id)
    expect(ids.length).toBeGreaterThan(71)
    expect(new Set(ids).size).toBe(ids.length)
    for (const used of container.innerHTML.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(used[1])
    expect(container.querySelector('[data-planet]')).toBeNull()
  })

  it('新收集的播一次就停，不循环；减弱动效时不播', () => {
    const animate = vi.fn<(frames: Keyframe[], timing: KeyframeAnimationOptions) => object>(() => ({ cancel: vi.fn(), onfinish: null }))
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate })
    badge(unitsOf(ID).length)
    expect(animate).not.toHaveBeenCalled()
    badge(unitsOf(ID).length, { fresh: true })
    expect(animate).toHaveBeenCalledTimes(2)
    for (const [, timing] of animate.mock.calls) {
      expect(timing.id).toBe('collect')
      expect(timing.iterations).toBeUndefined()
    }
    animate.mockClear()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    badge(unitsOf(ID).length, { fresh: true })
    expect(animate).not.toHaveBeenCalled()
  })
})
