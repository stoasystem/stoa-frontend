/*
 * 卡 139：星座近景的取景。用户反馈点进物理只看到一颗放大的星：第 2 级星散满全屏、压在侧栏下，
 * 第 3 级拉近到只剩选中的那颗。这里四个学科的每个星座区、宽屏与手机，量出整座星座的星都落在面板之外。
 * 面板的位置按页面实测写死在这里，不从取景代码里取，免得量的和被量的是同一个数。
 */
import { describe, expect, it } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

const DATA = demoKnowledgeMap(1000)
const SUBJECTS = ['math', 'physics', 'german', 'english'] as const

/** 实测（1440×900，界面英语）：侧栏 left-6 宽 236，星卡 right-6 宽 360，学习顺序条底边距 12、高 78；手机页头底在 218，路径行底在 140，顺序条底边距 8、高 73。 */
const PORT_EDGE = 24 + 236
const CARD_EDGE = 24 + 360
const ORDER_TOP = 12 + 78
const PHONE_HEADING_BOTTOM = 218
const PHONE_CRUMB_BOTTOM = 140
const PHONE_ORDER_TOP = 8 + 73
/** 星的圆心离面板至少这么远：字形的半径。 */
const GLYPH = 12

type Area = { left: number; top: number; right: number; bottom: number }

const SIZES = [
  { name: '1440×900', width: 1440, height: 900, phone: false, ports: true },
  { name: '1280×800', width: 1280, height: 800, phone: false, ports: true },
  { name: '1024×768', width: 1024, height: 768, phone: false, ports: false },
  { name: '390×844', width: 390, height: 844, phone: true, ports: false },
] as const

function freeArea(size: (typeof SIZES)[number], layer: 'nebula' | 'star'): Area {
  const { width, height } = size
  if (size.phone) return layer === 'nebula' ? { left: 0, top: PHONE_HEADING_BOTTOM, right: width, bottom: height - PHONE_ORDER_TOP } : { left: 0, top: PHONE_CRUMB_BOTTOM, right: width, bottom: height - sheetBand(0) }
  const side = layer === 'nebula' && size.ports ? PORT_EDGE : 0
  return { left: side, top: 76, right: width - (layer === 'star' ? CARD_EDGE : side), bottom: height - ORDER_TOP }
}

function engineFor(size: (typeof SIZES)[number], subjectId: string, target: Parameters<StarMapEngine['setData']>[1]) {
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const panels = { port: size.ports ? PORT_EDGE : 0, card: size.phone ? 0 : CARD_EDGE, inset: 0 }
  engine.setViewport(size.width, size.height, 1, size.phone ? { top: 112, bottom: 68, sheet: sheetBand(0), panels } : { top: 76, bottom: 110, panels })
  engine.setData(projectStarMap(DATA, { subjectId, language: 'en' }), target)
  for (let i = 0; i < 30; i += 1) clock.advance(100)
  return engine
}

const regions = SUBJECTS.flatMap((subjectId) => {
  const map = projectStarMap(DATA, { subjectId, language: 'en' })
  return REGIONS_137.filter((r) => r.subjectId === subjectId)
    .map((r) => ({ subjectId, regionId: r.regionId, stars: map.stars.filter((s) => s.nebulaId === r.regionId).map((s) => s.unitId) }))
    .filter((r) => r.stars.length > 0)
})

describe.each(SIZES)('星座近景取景 %s', (size) => {
  it('覆盖 2~12 星以上的星座区', () => {
    const counts = regions.map((r) => r.stars.length)
    expect(Math.min(...counts)).toBeLessThanOrEqual(2)
    expect(Math.max(...counts)).toBeGreaterThanOrEqual(12)
  })

  it.each(regions.map((r) => [`${r.regionId}（${r.stars.length} 星）`, r] as const))('第 2 级：%s 整座在面板之外', (_name, region) => {
    const engine = engineFor(size, region.subjectId, { layer: 'nebula', nebulaId: region.regionId })
    const area = freeArea(size, 'nebula')
    for (const unitId of region.stars) {
      const spot = engine.starOnScreen(unitId)!
      expect(spot.x, unitId).toBeGreaterThanOrEqual(area.left + GLYPH)
      expect(spot.x, unitId).toBeLessThanOrEqual(area.right - GLYPH)
      expect(spot.y, unitId).toBeGreaterThanOrEqual(area.top + GLYPH)
      expect(spot.y, unitId).toBeLessThanOrEqual(area.bottom - GLYPH)
    }
    expect(engine.zoomLevel).toBe(2)
  })

  it.each(regions.map((r) => [`${r.regionId}（${r.stars.length} 星）`, r] as const))('第 3 级：%s 选中末颗星，整座仍在星卡之外', (_name, region) => {
    const chosen = region.stars[region.stars.length - 1]
    const engine = engineFor(size, region.subjectId, { layer: 'star', nebulaId: region.regionId, unitId: chosen })
    const area = freeArea(size, 'star')
    for (const unitId of region.stars) {
      const spot = engine.starOnScreen(unitId)!
      expect(spot.x, unitId).toBeGreaterThanOrEqual(area.left + GLYPH)
      expect(spot.x, unitId).toBeLessThanOrEqual(area.right - GLYPH)
      expect(spot.y, unitId).toBeGreaterThanOrEqual(area.top + GLYPH)
      expect(spot.y, unitId).toBeLessThanOrEqual(area.bottom - GLYPH)
    }
    expect(engine.zoomLevel).toBe(3)
  })
})
