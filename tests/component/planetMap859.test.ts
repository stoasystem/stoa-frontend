/*
 * 土星地图的排版（#859）：数学每一座真星座，六种画布、四种语言，都不许名字压岛、岛压岛、压到页头、
 * 工具、星座导航和提问栏；路不穿岛、不穿名字。图形怎么画不在这里看。
 */
import { describe, expect, it } from 'vitest'
import { CONSTELLATIONS_859, constellationName, placesOf } from '@/dev/surfaceData'
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { landformOf, landformsOf } from '@/features/starmap/planetMap/landforms'
import { mapLayout, MOST_SEGMENTS } from '@/features/starmap/planetMap/mapLayout'
import { headerCorner } from '@/features/starmap/planetMap/PlanetMap'
import { KINDS } from '@/features/starmap/planetMap/planets/kinds'
import { touches, type MapInput, type MapPlace } from '@/features/starmap/planetMap/mapSites'
import { labelLines, textWidth } from '@/features/starmap/surface/geometry/label'
import { isArchipelago } from '@/features/starmap/surface/geometry/route'
import type { Box } from '@/features/starmap/surface/geometry/types'
import { SURFACE_PLANETS, surfacePlanetOf } from '@/features/starmap/surface/themes'

const LANGUAGES = ['de', 'en', 'fr', 'it'] as const
const MATH = CONSTELLATIONS_859.filter(({ subjectId }) => subjectId === 'math')

/** 画布不含顶栏的 56；页头、导航、提问栏按页面上量到的让。 */
const CANVASES = [
  [1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 640],
].map(([width, screen]) => {
  const phone = width < 700
  return { width, height: screen - 56, layout: phone ? ('phone' as const) : ('wide' as const), reserved: phone ? { top: 130, right: 0, bottom: 164 } : { top: 148, right: 12, bottom: width < 900 ? 182 : 138 } }
})
type Canvas = (typeof CANVASES)[number]

const lessonsOf = (i: number) => [3, 5, 2, 12, 1][i % 5]
const inputOf = (places: readonly MapPlace[], canvas: Canvas, name: string): MapInput => ({ ...canvas, places, corner: canvas.layout === 'phone' ? undefined : headerCorner(name, canvas.width, canvas.reserved.right) })
const meet = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

function faults(input: MapInput): string[] {
  const map = mapLayout(input)
  const { sites, legs, scale } = map
  const found: string[] = []
  const { width, height, reserved, corner } = input
  const header: Box = { left: 0, top: 0, right: corner?.left ?? width, bottom: reserved.top - 12 }
  const tools: Box = { left: corner?.right ?? width, top: 0, right: width, bottom: corner?.bottom ?? 0 }
  const taller = map.height - height
  const foot = map.height - reserved.bottom
  sites.forEach((site, i) => {
    const { label, island } = site
    if (label.left < 0 || label.right > width - reserved.right || island.left < 0 || island.right > width - reserved.right) found.push(`${i} 出了边`)
    if (label.bottom > foot + 1 || island.bottom > foot + 1) found.push(`${i} 在导航底下`)
    if (island.top < 0) found.push(`${i} 出了顶`)
    if (input.layout === 'wide' && label.left < 80 && label.bottom > foot - 70) found.push(`${i} 的名字压着左下角的帮助星`)
    for (const [what, box] of [['页头', header], ['工具', tools]] as const) if (meet(label, box) || touches(site, scale, box)) found.push(`${i} 压着${what}`)
    sites.forEach((other, j) => {
      if (i === j) return
      if (j > i && meet(label, other.label)) found.push(`${i} 与 ${j} 的名字相压`)
      if (touches(other, scale, label)) found.push(`${i} 的名字压着岛 ${j}`)
      if (j > i && touches(other, scale, { left: site.x - 100 * scale, right: site.x + 100 * scale, top: site.y - 40 * scale, bottom: site.y + 60 * scale }) && site.kind !== 'moon' && other.kind !== 'moon') found.push(`岛 ${i} 与 ${j} 相压`)
    })
  })
  for (const { to, points } of legs) {
    for (const [x, y] of points) {
      const at = { left: x, right: x, top: y, bottom: y }
      sites.forEach((site, i) => {
        if (meet({ left: x - 1, right: x + 1, top: y - 1, bottom: y + 1 }, site.label)) found.push(`到 ${to} 的路穿过 ${i} 的名字`)
        if (touches(site, scale, at)) found.push(`到 ${to} 的路穿过岛 ${i}`)
      })
      if (x < 0 || x > width || y < 0) found.push(`到 ${to} 的路出了边`)
    }
  }
  if (taller < 0) found.push('比画布还矮')
  return [...new Set(found)]
}

describe('土星地图的排版', () => {
  it.each(CANVASES)('$width×$height：数学每座星座、四种语言都不相压', (canvas) => {
    const bad = MATH.flatMap((one) =>
      LANGUAGES.flatMap((lang) => {
        const places = placesOf(one, lang).map((place, i) => ({ ...place, lessons: lessonsOf(i) }))
        return faults(inputOf(places, canvas, constellationName(one.id, lang))).map((fault) => `${one.id} ${lang}：${fault}`)
      }),
    )
    expect(MATH.length).toBeGreaterThan(20)
    expect(bad).toEqual([])
  })

  it.each(CANVASES)('$width×$height：一处到八处、一节课到十几节、长名字也排得下', (canvas) => {
    const bad = Array.from({ length: 8 }, (_, n) => {
      const places = Array.from({ length: n + 1 }, (_, i) => ({ id: `p${i}`, name: i % 3 ? 'Kurz' : 'Geraden- & Kreisgleichungen', needs: i ? [`p${i - 1}`] : [], lessons: i + 1 }))
      return faults(inputOf(places, canvas, 'Numbers')).map((fault) => `${n + 1} 处：${fault}`)
    }).flat()
    expect(bad).toEqual([])
  })

  it('宽屏按学习顺序从左下往上，最后一处是天上的月亮；手机左右交替往上', () => {
    const one = MATH.find(({ id }) => id === 'math-counting-to-1000')!
    const places = placesOf(one, 'en').map((place) => ({ ...place, lessons: 3 }))
    const wide = mapLayout(inputOf(places, CANVASES[0], 'Numbers'))
    expect(wide.sites.map(({ kind }) => kind)).toEqual(['ice', 'sea', 'volcano', 'dunes', 'cloud', 'moon'])
    expect(wide.sites.map(({ row }) => row)).toEqual([0, 0, 0, 1, 1, 2])
    expect(wide.sites[0].x).toBeLessThan(wide.sites[1].x)
    expect(wide.sites[3].x).toBeGreaterThan(wide.sites[4].x)
    expect(wide.sites[5].label.top).toBeLessThan(wide.horizon.y + 20)
    expect(wide.height).toBe(CANVASES[0].height)
    const phone = mapLayout(inputOf(places, CANVASES[4], 'Numbers'))
    phone.sites.slice(1).forEach((site, i) => {
      expect(site.y).toBeLessThan(phone.sites[i].y)
      expect(Math.sign(site.x - phone.sites[i].x)).toBe(i % 2 ? -1 : 1)
    })
    expect(phone.height).toBeGreaterThan(CANVASES[4].height)
  })

  it('宽屏不挤：一排岛最多占六成宽，岛与岛之间留得出路', () => {
    const one = MATH.find(({ id }) => id === 'math-counting-to-1000')!
    const places = placesOf(one, 'en').map((place) => ({ ...place, lessons: 3 }))
    for (const [width, height] of [[1440, 844], [1086, 1050], [1920, 1024]]) {
      const { sites } = mapLayout(inputOf(places, { width, height, layout: 'wide', reserved: { top: 148, right: 12, bottom: 100 } }, 'Numbers'))
      const row = sites.filter((site) => site.row === 0)
      expect(row.reduce((sum, { island }) => sum + island.right - island.left, 0) / width).toBeLessThan(0.6)
      row.slice(1).forEach(({ island }, i) => expect(island.left - row[i].island.right).toBeGreaterThan(90))
    }
  })

  it('一座里相邻两处地貌不同；月亮只在天上', () => {
    for (const one of MATH) {
      const kinds = landformsOf(placesOf(one, 'en').map(({ id }) => id), one.units.length > 3)
      kinds.slice(1).forEach((kind, i) => expect(kind).not.toBe(kinds[i]))
      expect(kinds.slice(0, -1)).not.toContain('moon')
    }
  })

  it('岛里和地图上是同一种地貌，地图少了几颗星也一样', () => {
    for (const one of MATH) {
      const kept = [one.units, one.units.filter((_, i) => i !== 1)]
      for (const units of kept) {
        const places = placesOf(one, 'en').filter(({ id }) => units.includes(id))
        const onMap = mapLayout(inputOf(places.map((place) => ({ ...place, lessons: 3 })), CANVASES[0], 'Numbers')).sites.map(({ kind }) => kind)
        const stars = places.map(({ id }) => ({ unitId: id }))
        expect(places.map(({ id }) => landformOf(id, 'saturn', stars))).toEqual(onMap)
      }
    }
  })

  it('互不依赖的没有路；只是建议的先后不说成要先学', () => {
    const at = (needs: string[][]) => mapLayout(inputOf(needs.map((need, i) => ({ id: `p${i}`, name: `P${i}`, needs: need, lessons: 3 })), CANVASES[0], 'Numbers'))
    const apart = at([[], [], []])
    expect(apart.archipelago).toBe(true)
    expect(apart.legs).toEqual([])
    expect(at([[], ['p0'], [], ['p2']]).legs.map(({ kind }) => kind)).toEqual(['builds', 'order', 'builds'])
  })

  it('同样的地方给同样的地图；课太多就合成一条', () => {
    const places = [0, 1, 2].map((i) => ({ id: `p${i}`, name: `P${i}`, needs: i ? ['p0'] : [], lessons: i ? 3 : MOST_SEGMENTS + 4 }))
    const input = inputOf(places, CANVASES[0], 'Numbers')
    expect(mapLayout(input)).toEqual(mapLayout(input))
    const [long, short] = mapLayout(input).sites
    expect(long.label.segment).toBeGreaterThan(short.label.segment)
  })
})

describe('每颗星球', () => {
  it('四科各一颗，别的学科落在其中一颗上', () => {
    expect(['math', 'english', 'german', 'physics'].map(surfacePlanetOf)).toEqual(['saturn', 'earth', 'mars', 'jupiter'])
    expect(SURFACE_PLANETS).toContain(surfacePlanetOf('chemistry'))
  })

  it('不在星座表里的知识点，也是所给那颗星球的地貌', () => {
    expect(regionOfUnit('optics')).toBeNull()
    for (const planet of SURFACE_PLANETS) {
      expect(KINDS[planet]).toContain(landformOf('optics', planet))
      expect(KINDS[planet]).toContain(landformOf('optics', planet, [{ unitId: 'optics' }]))
    }
  })
})

it('群岛：没有一处需要本座里的另一处；隔着一处的前置也算', () => {
  const chain = (...needs: string[][]) => needs.map((need, i) => ({ id: `p${i}`, name: `P${i}`, needs: need }))
  expect(isArchipelago(chain(['elsewhere'], ['elsewhere'], []))).toBe(true)
  expect(isArchipelago(chain([], [], ['p0']))).toBe(false)
  expect(CONSTELLATIONS_859.filter((one) => isArchipelago(placesOf(one, 'en')))).toHaveLength(18)
})

it('长名字排成两行，短的一行', () => {
  expect(labelLines('Verbs', 8)).toEqual(['Verbs'])
  const lines = labelLines('Relativity and quanta', 8)
  expect(lines).toHaveLength(2)
  expect(lines.join(' ')).toBe('Relativity and quanta')
  expect(Math.max(...lines.map(textWidth))).toBeLessThan(textWidth('Relativity and quanta'))
})
