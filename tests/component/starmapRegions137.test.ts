/*
 * 卡 137：71 个星座区（#753 起数学重分，2026-12-22 拆细）的数据层与公共接口（constellation/regions.ts）。
 * 覆盖 271 个知识点、每个只在一个区、每个知识点占一颗连线星或孤星；四语名与数据一致；星座树；
 * 下一颗的规则、区状态、旧星团 id 的重定向、学科切换循环。
 */
import { describe, expect, it } from 'vitest'
import { demoClusterMap, knowledgeBaseOf } from '@/dev/demo/clusters/demoClusterMap'
import { CONSTELLATIONS, REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { allRegions, nextSubject, regionById, regionOfUnit, regionProgress, regionsOf, subjectRegionProgress, SUBJECT_CYCLE } from '@/features/starmap/constellation/regions'
import type { Star } from '@/features/starmap/model/starMap'
import { layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { clusterFocus, LEGACY_CLUSTER_REDIRECT } from '@/features/starmap/route/clusterFocus'
import { clusterPath } from '@/features/starmap/view/layers'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import network from '../fixtures/learningNetwork828.json'

const LOCALES = { de, en, fr, it: it_ } as const

describe('71 个星座区覆盖全部知识点', () => {
  const units = allRegions().flatMap((r) => r.units)

  it('71 区、271 个知识点，每个只在一个区里', () => {
    expect(allRegions()).toHaveLength(71)
    expect(units).toHaveLength(271)
    expect(new Set(units).size).toBe(271)
    for (const unitId of units) expect(regionOfUnit(unitId)?.units).toContain(unitId)
  })

  it('每科的区数：数学 30、英语 20、物理 10、德语 11，与数据表同序', () => {
    expect(['math', 'english', 'physics', 'german'].map((s) => regionsOf(s).length)).toEqual([30, 20, 10, 11])
    expect(REGIONS_137.map((r) => r.regionId)).toEqual(allRegions().map((r) => r.regionId))
    expect(regionsOf('chemistry')).toEqual([])
  })

  it('每个星座只用一次；知识点各占一颗不同的连线星，放不下的是孤星；装饰星数 = 连线星 − 占用', () => {
    const used = allRegions().map((r) => r.constellation)
    expect(new Set(used).size).toBe(71)
    const lines = new Map(CONSTELLATIONS.map((c) => [c.id, c.mag.length]))
    for (const r of REGIONS_137) {
      const n = lines.get(r.constellation)!
      expect(r.star, r.regionId).toHaveLength(r.units.length)
      const placed = r.star.filter((i) => i >= 0)
      expect(new Set(placed).size, r.regionId).toBe(placed.length)
      for (const i of placed) expect(i, r.regionId).toBeLessThan(n)
      expect(r.lone, r.regionId).toHaveLength(3 * (r.units.length - placed.length))
      expect(regionById(r.regionId)!.spare, r.regionId).toBe(n - placed.length)
      for (const flat of [r.seq, r.shape, r.deco]) {
        expect(flat.length % 2, r.regionId).toBe(0)
        for (const i of flat) expect(i, r.regionId).toBeLessThan(n)
      }
    }
  })

  it('知识库里每个知识点都在且只在一个区', () => {
    for (const subject of ['math', 'english', 'physics', 'german'] as const) {
      for (const unit of knowledgeBaseOf(subject)) {
        const holding = allRegions().filter((r) => r.units.includes(unit.unitId))
        expect(holding.map((r) => r.subjectId), unit.unitId).toEqual([subject])
      }
    }
  })

  it('每个区的名字、知识点和次序，与后端的区表一致', () => {
    expect(network.zones.map((z) => z.zoneId).sort()).toEqual(allRegions().map((r) => r.regionId).sort())
    for (const zone of network.zones) {
      const region = REGIONS_137.find((r) => r.regionId === zone.zoneId)!
      expect(region.names, zone.zoneId).toEqual(zone.names)
      // 样本里没有德语的星，德语的区是空的。
      if (zone.subjectId !== 'german') expect(region.units, zone.zoneId).toEqual(zone.unitIds)
    }
  })

  it('区名四语齐全，与生成数据一致，德语不用 ß', () => {
    for (const [lang, file] of Object.entries(LOCALES)) {
      const names = file.regions137
      for (const r of REGIONS_137) {
        expect(names.regions[r.regionId as keyof typeof names.regions], `${lang} ${r.regionId}`).toBe(r.names[lang as keyof typeof r.names])
      }
      expect(Object.keys(names.regions)).toHaveLength(71)
    }
    expect(JSON.stringify(de.regions137)).not.toContain('ß')
    const region = regionById('math-quantities')!
    expect(region.nameKey).toBe('starmap:regions137.regions.math-quantities')
    expect(de.regions137.regions['math-quantities']).toBe('Grössen: Länge, Gewicht, Zeit und Geld')
  })
})

/** 一颗只带进度规则用到的字段的星。 */
function star(unitId: string, state: Star['state'], prereqs: string[] = [], extra: Partial<Star> = {}): Star {
  return { unitId, nebulaId: 'geometrie', order: 0, state, unlitPrerequisiteIds: prereqs, recommendation: null, ...extra } as Star
}
const ELLIPSE = 'geometrie-ellipse'
const PARABOLA = 'geometrie-hyperbel-und-parabel'
/** 在父星座「直线与圆的方程」里的一颗先修。 */
const LINES = 'geometrie-geraden-in-der-koordinatenebene'
const CONICS = 'math-conics'

describe('星座区进度：状态与下一颗', () => {
  it('没动过的区，下一颗是按星序第一颗', () => {
    const p = regionProgress({ stars: [star(PARABOLA, 'ready', [ELLIPSE]), star(ELLIPSE, 'ready')] }, CONICS)
    expect(p).toMatchObject({ lit: 0, total: 2, state: 'untouched', nextUnitId: ELLIPSE, learnFirst: null })
  })

  it('依赖只是推荐：父星座没学完时下一颗照旧，另指出推荐先学的父星座；学完就不再指', () => {
    const p = regionProgress({ stars: [star(ELLIPSE, 'ready', [LINES]), star(PARABOLA, 'ready', [ELLIPSE]), star(LINES, 'ready')] }, CONICS)
    expect(regionById(CONICS)!.parent).toBe('math-analytic-geometry')
    expect(p.learnFirst).toBe('math-analytic-geometry')
    expect(p.nextUnitId).toBe(ELLIPSE)
    const done = regionProgress({ stars: [star(ELLIPSE, 'ready'), star(PARABOLA, 'ready', [ELLIPSE]), star(LINES, 'lit')] }, CONICS)
    expect(done).toMatchObject({ nextUnitId: ELLIPSE, learnFirst: null })
  })

  it('星座树：每科有根，父星座同科、层级比父大、沿父链无环', () => {
    for (const r of allRegions()) {
      if (r.parent === null) {
        expect(r.level, r.regionId).toBe(0)
        continue
      }
      const parent = regionById(r.parent)!
      expect(parent.subjectId, r.regionId).toBe(r.subjectId)
      expect(r.level, r.regionId).toBeGreaterThan(parent.level)
      for (const id of r.also) expect(regionById(id)?.subjectId, `${r.regionId} also ${id}`).toBe(r.subjectId)
    }
    for (const s of SUBJECT_CYCLE) expect(regionsOf(s).some((r) => r.parent === null), s).toBe(true)
  })

  it('连同次要依赖（also）也没有环：父星座与 also 的层级都比自己低，层级是其中最高的加一（stoa-backend#811）', () => {
    for (const r of allRegions()) {
      const before = [...(r.parent ? [r.parent] : []), ...r.also]
      expect(new Set(before).size, r.regionId).toBe(before.length)
      expect(r.level, r.regionId).toBe(before.length === 0 ? 0 : 1 + Math.max(...before.map((id) => regionById(id)!.level)))
    }
  })

  it('英语和物理的星座树与后端的区间依赖一致：真正需要的都是父星座或 also，also 里没有多出来的', () => {
    for (const r of [...regionsOf('english'), ...regionsOf('physics')]) {
      const needs = network.zoneDependencies.filter((d) => d.to === r.regionId && regionById(d.from)!.subjectId === r.subjectId).map((d) => d.from)
      expect([...r.also].sort(), r.regionId).toEqual(needs.filter((id) => id !== r.parent).sort())
    }
  })

  it('先修在本区里成环时，下一颗仍是星序第一颗', () => {
    const p = regionProgress({ stars: [star(ELLIPSE, 'ready', [PARABOLA]), star(PARABOLA, 'ready', [ELLIPSE])] }, CONICS)
    expect(p).toMatchObject({ nextUnitId: ELLIPSE, learnFirst: null })
  })

  it('状态：全亮 done，有学习中 active，亮了一部分 started，没动 untouched', () => {
    const at = (a: Star['state'], b: Star['state']) => regionProgress({ stars: [star(ELLIPSE, a), star(PARABOLA, b)] }, CONICS)
    expect(at('lit', 'lit')).toMatchObject({ state: 'done', lit: 2, nextUnitId: null })
    expect(at('lit', 'in_progress').state).toBe('active')
    expect(at('lit', 'ready').state).toBe('started')
    expect(at('ready', 'ready').state).toBe('untouched')
  })

  it('接着学：推荐的优先，其次学习中的，再次第一颗没点亮的，前置未点亮也不跳过', () => {
    const recommendation = { reason: 'x' } as unknown as Star['recommendation']
    expect(regionProgress({ stars: [star(ELLIPSE, 'ready'), star(PARABOLA, 'ready', [], { recommendation })] }, CONICS).nextUnitId).toBe(PARABOLA)
    expect(regionProgress({ stars: [star(ELLIPSE, 'ready'), star(PARABOLA, 'in_progress')] }, CONICS).nextUnitId).toBe(PARABOLA)
    expect(regionProgress({ stars: [star(ELLIPSE, 'in_progress'), star(PARABOLA, 'ready', [], { recommendation })] }, CONICS).nextUnitId).toBe(PARABOLA)
    expect(regionProgress({ stars: [star(ELLIPSE, 'ready', [LINES]), star(PARABOLA, 'ready')] }, CONICS).nextUnitId).toBe(ELLIPSE)
  })

  it('读模型原样与已布局的地图结果相同；未知区抛错', () => {
    const map = demoClusterMap('en')
    const placed = { stars: map.stars.map((s) => ({ ...s, nebulaId: regionOfUnit(s.unitId)!.regionId })) }
    expect(subjectRegionProgress(placed, 'math')).toEqual(subjectRegionProgress(map, 'math'))
    expect(subjectRegionProgress(map, 'math').map((p) => p.region.regionId)).toEqual(regionsOf('math').map((r) => r.regionId))
    expect(subjectRegionProgress(map, 'math').reduce((sum, p) => sum + p.total, 0)).toBe(101)
    expect(() => regionProgress(map, 'numbers')).toThrow()
  })
})

describe('旧星团 id 重定向到旧星团第一个知识点所在的区', () => {
  const raw = demoClusterMap('en')
  const map = { ...raw, ...layoutConstellationSky(raw, 'en') }
  // Where the address sends an old id: the region, or null when it is not sent anywhere else.
  const redirectedClusterId = (id: string, star: string | null = null) => {
    const focus = clusterFocus(map, id, star, 'en')
    if (focus.kind === 'focus') return null
    const region = focus.to.match(/\/cluster\/([^?]+)/)?.[1]
    return region ?? null
  }

  it('每个旧 id 都指向一个现存的区，旧 id 本身已不是区', () => {
    expect(Object.keys(LEGACY_CLUSTER_REDIRECT)).toHaveLength(23)
    for (const [old, region] of Object.entries(LEGACY_CLUSTER_REDIRECT)) {
      expect(regionById(region), old).not.toBeNull()
      expect(regionById(old), old).toBeNull()
    }
  })

  it('数学四个旧星团', () => {
    expect(['numbers', 'geometry', 'algebra', 'data'].map((id) => redirectedClusterId(id))).toEqual(['math-counting-to-1000', 'math-plane-shapes', 'math-linear-equations', 'math-data-chance'])
  })

  it('带着 ?star= 时去那颗星所在的区；现存区与未知 id 不重定向', () => {
    expect(redirectedClusterId('geometry', 'geometrie-trigonometrie')).toBe('math-circles-similarity-trig')
    expect(clusterFocus(map, 'geometry', 'geometrie-trigonometrie', 'en')).toEqual({ kind: 'redirect', to: clusterPath('math', 'math-circles-similarity-trig', 'geometrie-trigonometrie') })
    expect(redirectedClusterId('geometry', 'nobody')).toBe('math-plane-shapes')
    expect(redirectedClusterId('math-counting-to-1000')).toBeNull()
    expect(redirectedClusterId('nowhere')).toBeNull()
  })
})

describe('学科切换循环', () => {
  it('数学 → 英语 → 物理 → 德语 → 数学，反向亦然', () => {
    expect(SUBJECT_CYCLE).toEqual(['math', 'english', 'physics', 'german'])
    const forward = ['math']
    for (let i = 0; i < 4; i += 1) forward.push(nextSubject(forward[i], 1))
    expect(forward).toEqual(['math', 'english', 'physics', 'german', 'math'])
    expect(nextSubject('math', -1)).toBe('german')
    expect(nextSubject('english', -1)).toBe('math')
  })

  it('只在给出的学科里循环，认不得的接在后面，返回原样 id', () => {
    expect(nextSubject('math', 1, ['german', 'math'])).toBe('german')
    expect(nextSubject('german', 1, ['german', 'math'])).toBe('math')
    expect(nextSubject('german', 1, ['german', 'math', 'chemistry'])).toBe('chemistry')
    expect(nextSubject('chemistry', 1, ['german', 'math', 'chemistry'])).toBe('math')
  })

  it('不在循环里的 id：向前取第一个，向后取最后一个', () => {
    expect(nextSubject('biology', 1)).toBe('math')
    expect(nextSubject('biology', -1)).toBe('german')
    expect(nextSubject('math', 1, [])).toBe('english')
  })
})
