/*
 * 从星卡回到学科全景（宽屏）：点路径里的学科名，镜头从第 3 级飞回转盘。星卡一关，右上那一列（学科与工具）
 * 重新出现，顶线变高，页面区域在飞行途中变了。落点要按新的区域重算：按旧区域算的全景倍率，在新区域里
 * 已比全景近，镜头停在第 2 级，转盘（和学科的点亮数、收藏数）就不出来了（PR #821 的 litCount139 e2e）。
 */
import { describe, expect, it } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

const DATA = demoKnowledgeMap(1000)

/** 宽屏星卡开着时顶线只剩路径（76）；关上后右上一列回来，顶线到 150。 */
const CARD_OPEN = { top: 76, bottom: 110, panels: { card: 24 + 360, inset: 0 } }
const CARD_CLOSED = { top: 150, bottom: 110 }

describe('飞回学科全景的途中页面区域变了', () => {
  it('落点按新的区域重算，停在第 1 级（转盘）', () => {
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: false, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
    engine.setViewport(1280, 720, 1, CARD_OPEN)
    const map = projectStarMap(DATA, { subjectId: 'english', language: 'en' })
    const star = map.stars.find((s) => s.nebulaId === map.stars[0]!.nebulaId)!
    engine.setData(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
    clock.advance(3000)
    expect(engine.zoomLevel).toBe(3)

    engine.expectTarget({ layer: 'map' }, 'fly')
    engine.setTarget({ layer: 'map' })
    clock.advance(100)
    engine.setViewport(1280, 720, 1, CARD_CLOSED)
    clock.advance(3000)
    expect(engine.zoomLevel).toBe(1)

    // 与在新区域里直接打开全景是同一个取景。
    const fresh = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: false, scheduler: fakeClock(), now: () => 0, foveate: false, galaxy: true })
    fresh.setViewport(1280, 720, 1, CARD_CLOSED)
    fresh.setData(map, { layer: 'map' })
    expect(engine.currentView.k).toBeCloseTo(fresh.currentView.k, 6)
  })
})
