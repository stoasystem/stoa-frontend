/*
 * #876：手机（375 宽）上打开一座星座：画布上只有这一座的星，整颗都在画面里；每颗星都有名字，
 * 名字离左右两边至少 16 px（同页面别的内容），两两不相交。四个学科的每一座、四种语言都查。
 *
 * 局限：jsdom 量不了字宽，这里用 starmapHarness 的假画布，按每个字符 7 px 估（真字体 13 px 平均约 5.6，
 * 加粗约 7），宽字母多的加粗名字可能比估的略宽。只看星和名字，不看连线。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { controlBands } from '@/features/starmap/components/StarMapView'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { boxesOverlap } from '@/features/starmap/render/labels'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const WIDTH = 375
/** 375×812 的屏，去掉 44 px 顶栏后的画布高。 */
const HEIGHT = 768
/** 页头与底部控件的左右边距。 */
const MARGIN = 16
/** 底部输入框连同它下方占的高。 */
const INSET = 80

function open(map: StarMap, regionId: string) {
  const real = createCanvas2DRenderer(fakeCanvas({ drawImage: 0, filterSets: 0 }), { createCanvas: (w, h) => fakeCanvas({ drawImage: 0, filterSets: 0 }, w, h) })!
  let scene: SceneData | null = null
  let frame: SceneFrame | null = null
  const renderer: StarMapRenderer = {
    ...real,
    setData: (next) => {
      scene = next
      real.setData(next)
    },
    draw: (next) => {
      frame = next
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(WIDTH, HEIGHT, 1, { ...controlBands(false, INSET), sheet: sheetBand(INSET), panels: { card: 0, inset: INSET } })
  engine.setData(map, { layer: 'nebula', nebulaId: regionId })
  clock.advance(2000)
  engine.destroy()
  return { names: real.stats.starNames ?? [], aside: real.stats.carousel ?? [], scene: scene!, frame: frame! }
}

describe.each(['de', 'en', 'fr', 'it'] as const)('手机上的星座近景：%s', (language) => {
  it.each(['math', 'physics', 'english', 'german'])('%s 的每一座', (subjectId) => {
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId, language })
    const wrong: string[] = []
    const regions = REGIONS_137.filter((r) => r.subjectId === subjectId)
    expect(regions.length).toBeGreaterThan(0)
    for (const { regionId } of regions) {
      const { names, aside, scene, frame } = open(map, regionId)
      const own = scene.nebulae.findIndex((nebula) => nebula.topicId === regionId)
      if (aside.length > 0) wrong.push(`${regionId}: 旁边还画着 ${aside.length} 座`)
      const r = frame.glyphSize / 2
      for (let i = 0; i < scene.count; i += 1) {
        const [x, y] = [frame.x[i], frame.y[i]]
        if (scene.nebula[i] !== own) {
          if (x > -r && x < WIDTH + r && y > -r && y < HEIGHT + r) wrong.push(`${regionId}: 别的星座的「${scene.names[i]}」在画面里`)
          continue
        }
        if (x - r < 0 || x + r > WIDTH || y - r < 0 || y + r > HEIGHT) wrong.push(`${regionId}: 「${scene.names[i]}」的星出了画面`)
        if (!names.some((name) => name.star === i)) wrong.push(`${regionId}: 「${scene.names[i]}」没有名字`)
      }
      names.forEach((a, k) => {
        if (a.x0 < MARGIN || a.x1 > WIDTH - MARGIN || a.y0 < 0 || a.y1 > HEIGHT) wrong.push(`${regionId}: 「${scene.names[a.star]}」贴边 ${a.x0.toFixed(1)}–${a.x1.toFixed(1)}`)
        for (const b of names.slice(k + 1)) if (boxesOverlap(a, b)) wrong.push(`${regionId}: 「${scene.names[a.star]}」与「${scene.names[b.star]}」相交`)
      })
    }
    expect(wrong).toEqual([])
  })
})
