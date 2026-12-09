/*
 * 卡 136：学科星图按真实星座布局（constellation/layoutConstellationSky.ts）。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { nebulaDiscs } from '@/features/starmap/view/geometry'
import { layoutClusteredSky } from '@/features/starmap/route/clusteredSky'
import { constellationOf, layoutConstellationSky, CONSTELLATION_SKY } from '@/features/starmap/constellation/layoutConstellationSky'
import { CONSTELLATIONS, TOPIC_CONSTELLATION } from '@/features/starmap/constellation/constellationSky.data'
import { orient, StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { segmentLook } from '@/features/starmap/render/constellations'
import { FLAT_INK, FLAT_TOKENS } from '@/features/starmap/render/flatInk'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, type SceneData, type StarMapRenderer } from '@/features/starmap/render/types'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'
import type { Star, StarMap } from '@/features/starmap/model/starMap'

const subjects = ['math', 'physics', 'german', 'english'] as const

describe('星座数据', () => {
  it('35 个主题各占一个星座，四语名齐全，德语不写 ß', () => {
    expect(Object.keys(TOPIC_CONSTELLATION)).toHaveLength(35)
    expect(new Set(Object.values(TOPIC_CONSTELLATION)).size).toBe(35)
    expect(CONSTELLATIONS).toHaveLength(35)
    for (const c of CONSTELLATIONS) {
      for (const lang of ['de', 'en', 'fr', 'it'] as const) expect(c.names[lang]).toBeTruthy()
      expect(c.names.de).not.toMatch(/ß/)
      expect(c.stars.length).toBe(c.mag.length * 2)
      for (const line of c.lines) for (const i of line) expect(i).toBeLessThan(c.mag.length)
    }
    expect(constellationOf('geometrie')?.id).toBe('UMa')
    expect(constellationOf('geometrie')?.names.de).toBe('Grosser Bär')
  })
})

describe.each(subjects)('layoutConstellationSky：%s', (subject) => {
  const map = demoClusterMap('en', subject)
  const sky = layoutConstellationSky(map, 'en')
  const clustered = layoutClusteredSky(map, 'en')

  it('天区、nebulaId 与章节与星团布局一致，只换坐标', () => {
    expect(sky.nebulae).toEqual(clustered.nebulae)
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

  it('知识点按学习顺序先占连线星，再借暗星', () => {
    for (const figure of sky.figures) {
      const members = map.stars.filter((s) => s.nebulaId === figure.topicId).sort((a, b) => a.order - b.order || (a.unitId < b.unitId ? -1 : 1))
      const occupied = figure.points.filter((p) => p.unitId)
      expect(occupied.map((p) => p.unitId)).toEqual(members.map((s) => s.unitId))
      const firstField = figure.points.findIndex((p) => p.kind === 'field')
      if (firstField >= 0) expect(figure.points.filter((p) => p.kind === 'line').every((p) => p.unitId)).toBe(true)
    }
  })

  it('同一天区的星座互不重叠，天区圆互不相交', () => {
    const room = CONSTELLATION_SKY.labelRoom * sky.unit
    for (const a of sky.figures) {
      for (const b of sky.figures) {
        if (a === b || a.nebulaId !== b.nebulaId) continue
        const apart = a.box.x1 < b.box.x0 || b.box.x1 < a.box.x0 || a.box.y1 + room < b.box.y0 || b.box.y1 + room < a.box.y0
        expect(apart).toBe(true)
      }
    }
    const discs = [...nebulaDiscs({ nebulae: sky.nebulae, stars: sky.stars }).values()]
    for (let i = 0; i < discs.length; i += 1) {
      for (let j = i + 1; j < discs.length; j += 1) {
        expect(Math.hypot(discs[i].x - discs[j].x, discs[i].y - discs[j].y)).toBeGreaterThan(discs[i].r + discs[j].r)
      }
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

  it('mapping 里没有的主题、超出连线星与暗星的知识点都能落位，不崩', () => {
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
    const cas = sky.figures.find((f) => f.topicId === 'brueche')!
    expect(cas.points.some((p) => p.kind === 'field' && p.unitId)).toBe(true)
    expect(cas.points.some((p) => p.kind === 'loose' && p.unitId)).toBe(true)
    expect(cas.points.filter((p) => p.unitId)).toHaveLength(map.stars.filter((s) => s.nebulaId === 'brueche').length + 30)
  })

  it('竖屏不旋转带星座的图', () => {
    const sky = layoutConstellationSky(map, 'en')
    const placed: StarMap = { ...map, nebulae: sky.nebulae, stars: sky.stars, figures: sky.figures }
    expect(orient(placed, 'portrait')).toBe(placed)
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
    let expected = 0
    for (const figure of sky.figures) {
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
