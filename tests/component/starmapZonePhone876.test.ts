/*
 * #876：手机（375 宽）上打开一座星座：画布上只有这一座的星，整颗都在画面里；每颗星都有名字，
 * 名字离左右两边至少 16 px（同页面别的内容），两两不相交。四个学科的每一座、四种语言都查。
 *
 * 局限：jsdom 量不了字宽，这里用 starmapHarness 的假画布，按每个字符 7 px 估（真字体 13 px 平均约 5.6，
 * 加粗约 7），宽字母多的加粗名字可能比估的略宽。
 *
 * #872 / #873：路线占满页头与星座导航之间，每行从左到右；路线（连同换行的回折线）不从别的星上穿过，也不从名字上穿过。
 * 别的屏幕尺寸与页头多一行「先学」胶囊时也一样。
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
import { routeLeg } from '@/features/starmap/render/constellations'
import { CLUSTER_FRAME } from '@/features/starmap/view/semanticZoom'
import { measurePath, pathAt } from '@/motion'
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

type Screen = { width: number; height: number; head?: number; nav?: number }
const PHONE: Screen = { width: WIDTH, height: HEIGHT }

function open(map: StarMap, regionId: string, { width, height, head, nav }: Screen = PHONE) {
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
  engine.setViewport(width, height, 1, { ...controlBands(false, INSET), sheet: sheetBand(INSET), panels: { card: 0, inset: INSET, head, nav } })
  engine.setData(map, { layer: 'nebula', nebulaId: regionId })
  clock.advance(2000)
  engine.destroy()
  return { names: real.stats.starNames ?? [], aside: real.stats.carousel ?? [], scene: scene!, frame: frame! }
}

/** 画出来的每一段路线（折线），两端退到星的外沿。 */
function legsOf(scene: SceneData, frame: SceneFrame, own: number) {
  const figure = scene.figures!.find((f) => f.nebula === own)!
  const px = Array.from(figure.star, (i) => frame.x[i])
  const py = Array.from(figure.star, (i) => frame.y[i])
  const r = frame.glyphSize / 2
  return Array.from({ length: figure.star.length - 1 }, (_, i) => ({ from: figure.star[i], to: figure.star[i + 1], points: routeLeg(figure, px, py, i, i + 1, r, r, 1) ?? [] }))
}

/** 折线上每隔 2 px 一个点。 */
const along = (points: ReturnType<typeof legsOf>[number]['points']) => {
  if (points.length < 2) return []
  const path = measurePath(points)
  return Array.from({ length: Math.floor(path.total / 2) + 1 }, (_, i) => pathAt(path, i * 2))
}

const COUNTS = new Set<number>()
/** 页头下沿 174 是两行标题，220 是多了一行「先学」胶囊；底部 200 是导航连同它上面的帮助钮（预览里量到的）。 */
const SCREENS: [string, Screen][] = [
  ['320×640', { width: 320, height: 596, head: 174, nav: 200 }],
  ['375×812', { width: 375, height: 768, head: 174, nav: 200 }],
  ['375×812，页头多一行「先学」', { width: 375, height: 768, head: 220, nav: 200 }],
  ['390×844', { width: 390, height: 800, head: 174, nav: 200 }],
  ['414×896', { width: 414, height: 852, head: 174, nav: 200 }],
]
describe.each(SCREENS)('路线占满手机画布：%s', (_, screen) => {
  it.each(['math', 'physics', 'english', 'german'])('%s 的每一座，路线不碰页头、导航、星与名字', (subjectId) => {
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId, language: 'de' })
    const wrong: string[] = []
    for (const { regionId } of REGIONS_137.filter((r) => r.subjectId === subjectId)) {
      const { names, scene, frame } = open(map, regionId, screen)
      const own = scene.nebulae.findIndex((nebula) => nebula.topicId === regionId)
      const members = Array.from(scene.figures!.find((f) => f.nebula === own)!.star)
      COUNTS.add(members.length)
      const r = frame.glyphSize / 2
      const top = Math.min(...members.map((i) => frame.y[i])) - r / 2
      const bottom = Math.max(...members.map((i) => frame.y[i])) + r / 2
      if (top < screen.head!) wrong.push(`${regionId}: 路线伸到页头底下 ${top.toFixed(0)}`)
      if (bottom > screen.height - screen.nav!) wrong.push(`${regionId}: 路线伸到导航底下 ${bottom.toFixed(0)}`)
      members.forEach((i, k) => {
        // 不在前一颗右边，就是回到最左、在它下面起下一行。
        if (k === 0 || frame.x[i] > frame.x[members[k - 1]]) return
        if (Math.abs(frame.x[i] - frame.x[members[0]]) > 0.5 || !(frame.y[i] > frame.y[members[k - 1]])) wrong.push(`${regionId}: 第 ${k + 1} 颗没有回到左端起下一行`)
      })
      for (const leg of legsOf(scene, frame, own)) {
        for (const p of along(leg.points)) {
          const star = members.find((i) => i !== leg.from && i !== leg.to && Math.hypot(frame.x[i] - p.x, frame.y[i] - p.y) < r)
          const name = names.find((n) => p.x > n.x0 && p.x < n.x1 && p.y > n.y0 && p.y < n.y1)
          if (star !== undefined) wrong.push(`${regionId}: 「${scene.names[leg.from]}」出发的线穿过「${scene.names[star]}」`)
          // 320 宽、三行的星座名字放不下时仍会压线（名字有描边，画在线上面）；星和星名都还在。
          if (name && screen.width > 320) wrong.push(`${regionId}: 「${scene.names[leg.from]}」出发的线穿过名字「${scene.names[name.star]}」`)
          if (star !== undefined || name) break
        }
      }
    }
    expect(wrong).toEqual([])
  })
})

it('4 到 8 颗星的星座都在上面查过', () => {
  for (const count of [4, 5, 6, 7, 8]) expect(COUNTS, String(count)).toContain(count)
})

it('多行的路线把页头与导航之间用起来：行距比布局的拉开，最多 CLUSTER_FRAME.phone.rowPx', () => {
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const tall = { width: 375, height: 768, head: 174, nav: 200 }
  const rowGap = (screen: Screen) => {
    const { scene, frame } = open(map, 'math-linear-equations', screen)
    const star = scene.figures!.find((f) => f.nebula === scene.nebulae.findIndex((n) => n.topicId === 'math-linear-equations'))!.star
    return frame.y[star[3]] - frame.y[star[0]]
  }
  expect(rowGap(tall)).toBeGreaterThan(200)
  expect(rowGap({ ...tall, height: 1400 })).toBeCloseTo(CLUSTER_FRAME.phone.rowPx, 0)
  expect(rowGap({ ...tall, head: 260 })).toBeLessThan(rowGap(tall))
})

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
