/**
 * 转盘正中星座框装的是星心（卡 138 A），星的圈和星名画在星心外面。框要先让出 CAROUSEL.starRoom，
 * 最靠边的星连学习中的呼吸环、推荐的虚线环和两行星名都落在信息卡顶以上，不压在卡的眉题和标题下面。
 *
 *   A. 规则本身：任何舞台、任何卡高，框边上的星加最大的圈（字形上限 40 px）和两行星名，不出框外的那一圈；
 *   B. 真引擎：数学「Lines, angles, triangles and circles」在 1280 x 800 与 375 x 812 上，每颗星的圈和星名
 *      都在信息卡顶以上（这座的第 12 颗星排在星座最下沿，曾压在「GEOMETRY · 9 / 16」下面）。
 */
import { describe, expect, it } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { STATE_GLYPH } from '@/features/starmap/render/glyph'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import { CAROUSEL, carouselSlot, REVEAL } from '@/features/starmap/view/semanticZoom'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ATTN } from '@/lib/attention'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

/** 一颗星画出去最远的圈：学习中的呼吸环放到最大，或推荐的虚线环，取大的；box 是星的字形框。 */
const ringReach = (box: number) => Math.max(STATE_GLYPH.inProgress.ring * ATTN.breathe.scale, STATE_GLYPH.recommended.ring) * box + 1
/** 星名两行高（同 canvas2d 的 nameHeight(2)），画在星的圈下面。 */
const twoLineName = 17 + REVEAL.keyName.lineHeightPx

const WIDE = { width: 1280, height: 800, top: 76, bottom: 110 }
const PHONE = { width: 375, height: 812, top: 144, bottom: 68, sheet: sheetBand(0) }

describe('A. 星座框给星的圈和星名留了位', () => {
  it('最大的圈和两行星名都能放进框外让出的那一圈', () => {
    const reach = ringReach(40)
    expect(CAROUSEL.starRoom.edgePx).toBeGreaterThanOrEqual(reach)
    expect(CAROUSEL.starRoom.edgePx + CAROUSEL.starRoom.labelPx).toBeGreaterThanOrEqual(reach + twoLineName)
  })

  it.each([
    ['wide', WIDE, 288],
    ['wide, tall card', WIDE, 360],
    ['phone', PHONE, 336],
    ['phone, short card', PHONE, 300],
  ])('%s：框边上的星连圈带名都在信息卡顶以上、顶栏以下、舞台以内', (_name, viewport, cardRoom) => {
    const slot = carouselSlot(viewport, cardRoom)
    const reach = ringReach(40)
    const cardTop = viewport.height - cardRoom
    // 框挤不下（舞台太矮）时框保底 80 px 高，那时不保证；这几种舞台都放得下。
    expect(slot.h).toBeGreaterThan(80)
    expect(slot.cy + slot.h / 2 + reach + twoLineName).toBeLessThanOrEqual(cardTop - CAROUSEL.gapPx)
    expect(slot.cy - slot.h / 2 - reach).toBeGreaterThanOrEqual(viewport.top + CAROUSEL.gapPx)
    expect(slot.cx - slot.w / 2 - reach).toBeGreaterThanOrEqual(0)
    expect(slot.cx + slot.w / 2 + reach).toBeLessThanOrEqual(viewport.width)
  })
})

describe('B. 真引擎里，几何那座的星不压信息卡', () => {
  const REGION = 'math-plane-geometry'

  it.each([
    ['1280 x 800', WIDE, 288],
    ['375 x 812', PHONE, 336],
  ])('%s', (_name, { width, height, ...bands }, cardRoom) => {
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
    engine.setViewport(width, height, 1, bands)
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
    engine.setData(map, { layer: 'map' })
    engine.setCarouselRoom(cardRoom)
    for (let i = 0; i < 20; i += 1) clock.advance(100)
    engine.carouselTo(REGION)
    for (let i = 0; i < 20; i += 1) clock.advance(100)

    const own = map.stars.filter((star) => star.nebulaId === REGION)
    expect(own.length).toBeGreaterThan(5)
    const cardTop = height - cardRoom
    const reach = ringReach(Math.max(14, engine.glyphSize))
    let lowest = -Infinity
    for (const star of own) {
      const at = engine.starOnScreen(star.unitId)!
      lowest = Math.max(lowest, at.y)
      expect(at.y + reach + twoLineName, `${star.unitId} 的圈和星名`).toBeLessThanOrEqual(cardTop)
      expect(at.y - reach, `${star.unitId} 的圈`).toBeGreaterThanOrEqual(bands.top)
      expect(at.x - reach).toBeGreaterThanOrEqual(0)
      expect(at.x + reach).toBeLessThanOrEqual(width)
    }
    // 最下面那颗星贴着框底，框确实用满了，不是把星座缩没了。
    const slot = carouselSlot({ width, height, ...bands }, cardRoom)
    expect(lowest).toBeGreaterThan(slot.cy)
  })
})
