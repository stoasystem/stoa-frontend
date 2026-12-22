/*
 * 卡 136：学科星图按真实星座布局（constellation/layoutConstellationSky.ts）。
 * 卡 137：天区换成 41 个星座区（#753 起 48 个，数学 23 座），知识点按星序落在连线星上；原「主题占星座、按学习顺序借暗星」
 * 与「天区圆互不相交」两条断言按新分组改写（理由见各条）。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { nebulaDiscs } from '@/features/starmap/view/geometry'
import { layoutClusteredSky } from '@/features/starmap/route/clusteredSky'
import { constellationOf, layoutConstellationSky, CONSTELLATION_SKY } from '@/features/starmap/constellation/layoutConstellationSky'
import { CONSTELLATIONS, REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { orient, StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { segmentLook } from '@/features/starmap/render/constellations'
import { FLAT_INK, FLAT_TOKENS } from '@/features/starmap/render/flatInk'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, type SceneData, type StarMapRenderer } from '@/features/starmap/render/types'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'
import type { Star, StarMap } from '@/features/starmap/model/starMap'

const subjects = ['math', 'physics', 'german', 'english'] as const

describe('星座数据', () => {
  it('70 个星座区各占一个星座，四语名齐全，德语不写 ß', () => {
    expect(REGIONS_137).toHaveLength(70)
    expect(new Set(REGIONS_137.map((r) => r.constellation)).size).toBe(70)
    expect(CONSTELLATIONS).toHaveLength(70)
    for (const c of CONSTELLATIONS) {
      for (const lang of ['de', 'en', 'fr', 'it'] as const) expect(c.names[lang]).toBeTruthy()
      expect(c.names.de).not.toMatch(/ß/)
      expect(c.stars.length).toBe(c.mag.length * 2)
      for (const line of c.lines) for (const i of line) expect(i).toBeLessThan(c.mag.length)
    }
    expect(constellationOf('math-patterns-logic')?.id).toBe('LMi')
    expect(constellationOf('math-patterns-logic')?.names.de).toBe('Kleiner Löwe')
    expect(constellationOf('geometrie')).toBeNull()
  })
})

describe.each(subjects)('layoutConstellationSky：%s', (subject) => {
  const map = demoClusterMap('en', subject)
  const sky = layoutConstellationSky(map, 'en')
  const clustered = layoutClusteredSky(map, 'en')

  it('天区、nebulaId 与章节与星团布局一致，只换坐标', () => {
    // 卡 143：星座天空给天区加了短名，其余不变
    expect(sky.nebulae.map((n) => ({ ...n, shortName: undefined }))).toEqual(clustered.nebulae)
    expect(sky.nebulae.every((n) => typeof n.shortName === 'string' && n.shortName.length > 0)).toBe(true)
    expect(sky.stars.map((s) => [s.unitId, s.nebulaId, s.routeChapterId])).toEqual(clustered.stars.map((s) => [s.unitId, s.nebulaId, s.routeChapterId]))
    expect(sky.stars.map((s) => s.topicId)).toEqual(map.stars.map((s) => s.nebulaId))
  })

  it('每颗星都有自己的位置，互不重合', () => {
    const seen = new Set<string>()
    for (const s of sky.stars) {
      expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true)
      const key = `${s.x.toFixed(6)},${s.y.toFixed(6)}`
      expect(seen.has(key)).toBe(false)
      seen.add(key)
    }
  })

  it('星座保持真实形状：只等比缩放平移', () => {
    for (const figure of sky.figures) {
      const data = constellationOf(figure.topicId)
      if (!data) continue
      const lines = figure.points.filter((p) => p.kind === 'line')
      expect(lines).toHaveLength(data.mag.length)
      const k = (lines[1].x - lines[0].x) / (data.stars[2] - data.stars[0]) || (lines[1].y - lines[0].y) / (data.stars[3] - data.stars[1])
      lines.forEach((p, i) => {
        expect(p.x - lines[0].x).toBeCloseTo((data.stars[i * 2] - data.stars[0]) * k, 9)
        expect(p.y - lines[0].y).toBeCloseTo((data.stars[i * 2 + 1] - data.stars[1]) * k, 9)
      })
    }
  })

  // 卡 140：第 i 个知识点占方案指定的连线星 star[i]，其余连线星是装饰星；star[i] 为 -1 的是孤星，落在界内暗星上不连线。
  // 原「第 i 个知识点占第 i 颗连线星」随星座重组改写。
  it('知识点落在方案指定的连线星上，其余是装饰星，孤星不连线；连线依次是推荐路线、图形、装饰', () => {
    const present = new Set(map.stars.map((s) => s.unitId))
    for (const figure of sky.figures) {
      const region = REGIONS_137.find((r) => r.regionId === figure.nebulaId)!
      const lines = figure.points.filter((p) => p.kind === 'line')
      const expected: (string | null)[] = Array.from({ length: CONSTELLATIONS.find((c) => c.id === region.constellation)!.mag.length }, () => null)
      region.units.forEach((unitId, i) => {
        if (region.star[i] >= 0 && present.has(unitId)) expected[region.star[i]] = unitId
      })
      expect(lines.map((p) => p.unitId), figure.nebulaId).toEqual(expected)
      const lone = region.units.filter((unitId, i) => region.star[i] < 0 && present.has(unitId))
      const others = figure.points.filter((p) => p.kind !== 'line')
      expect(others.map((p) => p.unitId), figure.nebulaId).toEqual(lone)
      expect(others.every((p) => p.kind === 'field')).toBe(true)
      const pairs = (flat: readonly number[]) => Array.from({ length: flat.length / 2 }, (_, k) => [flat[2 * k], flat[2 * k + 1]])
      const groups = [region.seq, region.shape, region.deco]
      expect(figure.segments, figure.nebulaId).toEqual(groups.flatMap(pairs))
      expect(figure.kinds, figure.nebulaId).toEqual(groups.flatMap((flat, kind) => pairs(flat).map(() => kind)))
      // 推荐路线从先学的指向后学的。
      const rank = new Map(region.star.map((k, i) => [k, i]))
      for (const [a, b] of pairs(region.seq)) if (rank.has(a) && rank.has(b)) expect(rank.get(a)!, `${figure.nebulaId} ${a}->${b}`).toBeLessThan(rank.get(b)!)
      expect(figure.sector).toBe(region.sector)
      expect(figure.sectorName).toBeTruthy()
    }
    expect(sky.figures.map((f) => f.nebulaId)).toEqual(sky.nebulae.map((n) => n.topicId))
  })

  // 卡 137：一个学科 6~16 个小天区，引擎天区圆的绝对边（NEBULA_DISC）比格子还宽，圆必然相交；
  // 改为：星座连同下方标签位互不重叠，点在任一天区的圆心上（引擎 nebulaAt 的取法）选中的就是它。
  it('星座连同标签位互不重叠，点天区圆心选中的就是它', () => {
    const room = CONSTELLATION_SKY.labelRoom * sky.unit
    for (const a of sky.figures) {
      for (const b of sky.figures) {
        if (a === b) continue
        const apart = a.box.x1 < b.box.x0 || b.box.x1 < a.box.x0 || a.box.y1 + room < b.box.y0 || b.box.y1 + room < a.box.y0
        expect(apart, `${a.nebulaId} / ${b.nebulaId}`).toBe(true)
      }
    }
    const discs = [...nebulaDiscs({ nebulae: sky.nebulae, stars: sky.stars })]
    for (const [id, disc] of discs) {
      const picked = discs.reduce((best, cand) => (Math.hypot(cand[1].x - disc.x, cand[1].y - disc.y) - cand[1].r * 1.1 < Math.hypot(best[1].x - disc.x, best[1].y - disc.y) - best[1].r * 1.1 ? cand : best))
      expect(picked[0]).toBe(id)
    }
  })

  it('同样的输入同样的天空，状态不改位置', () => {
    const relit = layoutConstellationSky({ ...map, stars: map.stars.map((s, i) => ({ ...s, state: i % 2 ? ('lit' as const) : ('ready' as const) })) }, 'en')
    expect(relit.stars.map((s) => [s.x, s.y])).toEqual(sky.stars.map((s) => [s.x, s.y]))
  })
})

describe('兜底', () => {
  const map = demoClusterMap('en', 'math')
  const extra = (topic: string, n: number, prefix: string): Star[] =>
    Array.from({ length: n }, (_, i) => ({ ...map.stars[0], unitId: `${prefix}-${i}`, nebulaId: topic, order: 1000 + i }))

  it('表外的主题、表外又放不下的知识点都能落位，不崩', () => {
    const grown: StarMap = {
      ...map,
      nebulae: [...map.nebulae, { topicId: 'neues-thema', name: 'Neu', order: 99, subjectId: map.nebulae[0].subjectId }],
      stars: [...map.stars, ...extra('neues-thema', 7, 'neu'), ...extra('brueche', 30, 'mehr')],
    }
    const sky = layoutConstellationSky(grown, 'en')
    expect(sky.stars).toHaveLength(grown.stars.length)
    for (const s of sky.stars) expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true)
    const fresh = sky.figures.find((f) => f.topicId === 'neues-thema')!
    expect(fresh.constellationId).toBeNull()
    expect(fresh.segments).toEqual([])
    // 表外的知识点没有先修：归主题的第一个星座区（brueche -> math-fractions-decimals），先借暗星再排在下方。
    const lep = sky.figures.find((f) => f.nebulaId === 'math-fractions-decimals')!
    expect(lep.constellationId).toBe(REGIONS_137.find((r) => r.regionId === 'math-fractions-decimals')!.constellation)
    expect(lep.points.some((p) => p.kind === 'field' && p.unitId)).toBe(true)
    expect(lep.points.some((p) => p.kind === 'loose' && p.unitId)).toBe(true)
    const region = REGIONS_137.find((r) => r.regionId === 'math-fractions-decimals')!
    expect(lep.points.filter((p) => p.unitId)).toHaveLength(map.stars.filter((s) => region.units.includes(s.unitId)).length + 30)
  })

  // 卡 138 A：带星座的图横竖都排成同一条转盘，区内只等比缩放、不旋转。
  it('竖屏不旋转带星座的图', () => {
    const sky = layoutConstellationSky(map, 'en')
    const placed: StarMap = { ...map, nebulae: sky.nebulae, stars: sky.stars, figures: sky.figures }
    const portrait = orient(placed, 'portrait')
    expect(portrait.stars).toBe(orient(placed, 'landscape').stars)
    const own = placed.stars.flatMap((star, i) => (star.nebulaId === placed.stars[0].nebulaId ? [i] : [])).slice(0, 3)
    expect(own.length).toBe(3)
    const [a, b, c] = own
    const dx = (m: StarMap, i: number, j: number) => m.stars[j].x - m.stars[i].x
    const dy = (m: StarMap, i: number, j: number) => m.stars[j].y - m.stars[i].y
    const ratio = dx(portrait, a, b) / dx(placed, a, b)
    expect(ratio).toBeGreaterThan(0)
    expect(dy(portrait, a, c) / dy(placed, a, c)).toBeCloseTo(ratio, 6)
  })
})

describe('扁平星座的画法', () => {
  it('FLAT_INK 与 sky 面的 --starmap-* token 同值', () => {
    const css = readFileSync(path.resolve(__dirname, '../../src/styles/brand-tokens.css'), 'utf8')
    const sky = css.slice(css.indexOf('[data-surface="sky"] {'))
    for (const [field, name] of Object.entries(FLAT_TOKENS)) {
      const value = new RegExp(`${name}:\\s*([^;]+);`).exec(sky)?.[1].trim()
      expect(value, name).toBe(FLAT_INK[field as keyof typeof FLAT_TOKENS])
    }
  })

  it('两端都点亮的段为金线，一端点亮一端学习中为虚线，其余暗线', () => {
    const state = [STATE_LIT, STATE_LIT, STATE_IN_PROGRESS, STATE_READY]
    expect(segmentLook(state, 0, 1)).toBe('lit')
    expect(segmentLook(state, 1, 2)).toBe('next')
    expect(segmentLook(state, 2, 3)).toBe('dark')
    expect(segmentLook(state, 0, 3)).toBe('dark')
    expect(segmentLook(state, 0, -1)).toBe('dark')
  })

  it('引擎把星座图交给渲染器，画出的金线数与点亮的相邻知识点对一致，数学的地平线是土星', () => {
    vi.stubGlobal('Path2D', class {})
    const map = demoClusterMap('en', 'math')
    const sky = layoutConstellationSky(map, 'en')
    // 每个星座点亮前两段的端点。
    const lit = new Set<string>()
    for (const figure of sky.figures) {
      for (const [a, b] of figure.segments.slice(0, 2)) for (const at of [a, b]) if (figure.points[at].unitId) lit.add(figure.points[at].unitId!)
    }
    const withState = (s: Star): Star => ({ ...s, state: lit.has(s.unitId) ? 'lit' : 'ready' })
    const placed: StarMap = { ...map, nebulae: sky.nebulae, stars: sky.stars.map(withState), figures: sky.figures }
    const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
    const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
    let scene: SceneData | null = null
    const renderer: StarMapRenderer = {
      ...real,
      setData: (next) => {
        scene = next
        real.setData(next)
      },
    }
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, galaxy: true, foveate: false })
    engine.setViewport(1440, 900, 1, { top: 76, bottom: 164 })
    engine.setData(placed, { layer: 'map' })
    clock.advance(200)
    expect(scene!.figures).toHaveLength(sky.figures.length)
    // 卡 138 A：第 1 级转盘只画正中与两侧露出的星座区。
    const drawn = new Set((real.stats.carousel ?? []).map((c) => c.nebula))
    drawn.add(scene!.nebulae.findIndex((nebula) => nebula.topicId === engine.carouselRegion))
    expect(drawn.size).toBeGreaterThan(1)
    let expected = 0
    for (const figure of sky.figures) {
      if (!drawn.has(scene!.nebulae.findIndex((nebula) => nebula.topicId === figure.nebulaId))) continue
      for (const [a, b] of figure.segments) {
        const ua = figure.points[a].unitId
        const ub = figure.points[b].unitId
        if (ua && ub && lit.has(ua) && lit.has(ub)) expected += 1
      }
    }
    expect(expected).toBeGreaterThan(0)
    expect(real.stats.figures!.litSegments).toBe(expected)
    expect(real.stats.horizon).toBe('saturn')
    engine.destroy()
    vi.unstubAllGlobals()
  })
})
