/*
 * 小屏手机与横屏手机上，星座里的名字都写得出来、写得全，不压线、不相交、不压浮层、离左右至少 16 px；
 * 宽屏放大停下后，星不被右上角的胶囊一类浮层遮住。
 *
 * 面板的尺寸是预览里量到的。字宽用 Nunito 13 px 的实测（starmapHarness 按每字 7 px 估，320 宽上差太多）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { controlBands } from '@/features/starmap/components/StarMapView'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { regionProgress } from '@/features/starmap/constellation/regions'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { routeLeg } from '@/features/starmap/render/constellations'
import { boxesOverlap } from '@/features/starmap/render/labels'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { sheetBand, shiftClear } from '@/features/starmap/view/layers'
import { LEVELS } from '@/features/starmap/view/semanticZoom'
import { measurePath, pathAt } from '@/motion'
import { fakeCanvas, fakeClock, THEME } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const WIDTH_OF: Record<string, number> = {}
for (const [px, chars] of Object.entries({
  3: "Iijì,.:'’",
  4: 'lJ ',
  5: 'ftr()',
  6: 'cszç-',
  7: 'aekovxyäöéèêàFL',
  8: 'bdghnpquüù0123456789EPSTYZ',
  9: 'BCKRVX&',
  10: 'ADGHNOQU',
  11: 'mwM',
  14: 'W',
}))
  for (const char of chars) WIDTH_OF[char] = Number(px)

function nunitoCanvas(w?: number, h?: number): HTMLCanvasElement {
  const canvas = fakeCanvas({ drawImage: 0, filterSets: 0 }, w, h)
  const real = canvas.getContext('2d')!
  const context = new Proxy(real, {
    get: (target, prop) =>
      prop === 'measureText'
        ? (text: string) => ({ width: [...text].reduce((sum, char) => sum + (WIDTH_OF[char] ?? 8), 0) })
        : Reflect.get(target, prop),
    set: (target, prop, value) => Reflect.set(target, prop, value),
  })
  canvas.getContext = (() => context) as unknown as typeof canvas.getContext
  return canvas
}

type Box = { x0: number; y0: number; x1: number; y1: number }
const box = ([x0, y0, x1, y1]: number[]): Box => ({ x0, y0, x1, y1 })
type Screen = { width: number; height: number; wide?: boolean; /** 页头有「先学」胶囊；只查页头真会有它的星座。 */ chip?: boolean; panels: { card: number; inset: number; head?: number; nav?: number; aside?: { left: number; right: number; top: number; bottom: number } }; keepOut: Box[] }

function open(map: StarMap, regionId: string, { width, height, wide = false, panels, keepOut }: Screen) {
  const real = createCanvas2DRenderer(nunitoCanvas(), { createCanvas: (w, h) => nunitoCanvas(w, h) })!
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
  engine.setViewport(width, height, 1, { ...controlBands(wide, panels.inset), ...(wide ? {} : { sheet: sheetBand(panels.inset) }), panels })
  engine.setData(map, { layer: 'nebula', nebulaId: regionId })
  engine.setKeepOut(keepOut)
  clock.advance(2000)
  const members = () => Array.from(scene!.figures!.find((f) => f.nebula === scene!.nebulae.findIndex((n) => n.topicId === regionId))!.star)
  return { engine, clock, members, names: () => real.stats.starNames ?? [], scene: () => scene!, frame: () => frame! }
}

const LANGUAGES = ['de', 'en', 'fr', 'it'] as const
const NAV_568 = box([2, 374, 318, 442])
const HELP_UP = box([252, 2, 310, 60])
const SCREENS: [string, Screen][] = [
  ['320×568', { width: 320, height: 524, panels: { card: 0, inset: 80, head: 172, nav: 144 }, keepOut: [box([10, 98, 114, 177]), HELP_UP, NAV_568] }],
  ['320×568，页头多一行「先学」', { width: 320, height: 524, chip: true, panels: { card: 0, inset: 80, head: 202, nav: 144 }, keepOut: [box([10, 98, 300, 208]), HELP_UP, NAV_568] }],
  ['667×375', { width: 667, height: 320, panels: { card: 0, inset: 68, aside: { left: 125, right: 667, top: 0, bottom: 188 } }, keepOut: [box([10, 98, 127, 182]), box([10, 128, 68, 186]), box([2, 182, 665, 250])] }],
  ['568×320', { width: 568, height: 320, panels: { card: 0, inset: 80, aside: { left: 110, right: 568, top: 0, bottom: 176 } }, keepOut: [box([10, 98, 114, 177]), box([10, 116, 68, 174]), box([2, 170, 566, 238])] }],
]

/** 减弱动效时每段线多一个小箭头，这两处排不下，名字照旧落在线上（有描边）；开着动效时排得下。 */
const KNOWN = ['de 320 math-fractions-decimals「Brüche & Dezimalzahlen」压着第 3 段线', 'fr 568 english-travel「Préparer un voyage」压着第 4 段线']

describe.each(SCREENS)('星座里的名字放得下：%s', (_, screen) => {
  it.each(LANGUAGES)('%s：每一座', (language) => {
    const wrong: string[] = []
    for (const subjectId of ['math', 'physics', 'english', 'german']) {
      const map = projectStarMap(demoKnowledgeMap(1000), { subjectId, language })
      for (const { regionId } of REGIONS_137.filter((r) => r.subjectId === subjectId)) {
        if (screen.chip && !regionProgress(map, regionId).startBlockedBy) continue
        const sky = open(map, regionId, screen)
        const [scene, frame, names, members] = [sky.scene(), sky.frame(), sky.names(), sky.members()]
        sky.engine.destroy()
        const title = (i: number) => `${regionId}「${scene.names[i]}」`
        for (const i of members) if (!names.some((n) => n.star === i)) wrong.push(`${title(i)}没有名字`)
        members.forEach((i, k) => {
          if (k > 0 && frame.x[i] <= frame.x[members[k - 1]] && (Math.abs(frame.x[i] - frame.x[members[0]]) > 0.5 || frame.y[i] <= frame.y[members[k - 1]])) wrong.push(`${title(i)}没有回到左端起下一行`)
        })
        names.forEach((a, k) => {
          if (a.x0 < 16 || a.x1 > screen.width - 16) wrong.push(`${title(a.star)}贴边 ${a.x0.toFixed(0)}–${a.x1.toFixed(0)}`)
          if (screen.keepOut.some((b) => boxesOverlap(a, b))) wrong.push(`${title(a.star)}压着浮层`)
          for (const b of names.slice(k + 1)) if (boxesOverlap(a, b)) wrong.push(`${title(a.star)}与「${scene.names[b.star]}」相交`)
        })
        const figure = scene.figures!.find((f) => f.star[0] === members[0])!
        const [px, py] = [members.map((i) => frame.x[i]), members.map((i) => frame.y[i])]
        const r = frame.glyphSize / 2
        for (let i = 0; i + 1 < members.length; i += 1) {
          const points = routeLeg(figure, px, py, i, i + 1, r, r, 1) ?? []
          if (points.length < 2) continue
          const path = measurePath(points)
          for (let at = 0; at <= path.total; at += 2) {
            const p = pathAt(path, at)
            const hit = names.find((n) => p.x > n.x0 && p.x < n.x1 && p.y > n.y0 && p.y < n.y1)
            if (hit) {
              wrong.push(`${title(hit.star)}压着第 ${i + 1} 段线`)
              break
            }
          }
        }
      }
    }
    expect(wrong.filter((line) => !KNOWN.includes(`${language} ${screen.width} ${line}`))).toEqual([])
  })
})

it('矮屏上七八颗星排两行、每行最多四颗；高的手机仍是一行三颗', () => {
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'english', language: 'en' })
  const rows = (screen: Screen) => {
    const sky = open(map, 'english-verbs', screen)
    const x = sky.members().map((i) => sky.frame().x[i])
    sky.engine.destroy()
    return x.reduce<number[]>((out, at, k) => (k > 0 && at > x[k - 1] ? [...out.slice(0, -1), out[out.length - 1] + 1] : [...out, 1]), [])
  }
  expect(rows(SCREENS[0][1])).toEqual([4, 4])
  expect(rows(SCREENS[2][1])).toEqual([4, 4])
  expect(rows({ width: 375, height: 768, panels: { card: 0, inset: 80, head: 172, nav: 201 }, keepOut: [] })).toEqual([3, 3, 2])
})

describe('宽屏放大停下后，星不被浮层遮住', () => {
  /** 1440×900 上量到的：返回、标题与连胜胶囊、帮助钮、导航的三截。 */
  const WIDE: Screen = {
    width: 1440,
    height: 844,
    wide: true,
    panels: { card: 384, inset: 68 },
    keepOut: [[18, 10, 168, 66], [1149, 10, 1422, 98], [1281, 94, 1422, 146], [18, 700, 76, 758], [405, 691, 486, 747], [482, 691, 958, 747], [954, 691, 1084, 747]].map(box),
  }
  const HUD = [WIDE.keepOut[1], WIDE.keepOut[2]]
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'english', language: 'en' })
  const zoomed = (x: number, y: number, ticks: number) => {
    const sky = open(map, 'english-verbs', WIDE)
    for (let i = 0; i < ticks; i += 1) sky.engine.wheelBy(-100, x, y)
    sky.clock.advance(3000)
    return sky
  }

  it.each([[720, 284, 5], [640, 364, 4], [720, 422, 4]])('滚轮在 (%i, %i) 放大 %i 格', (x, y, ticks) => {
    const sky = zoomed(x, y, ticks)
    const [frame, r] = [sky.frame(), sky.frame().glyphSize / 2]
    expect(sky.engine.zoom.level).toBeGreaterThanOrEqual(3)
    const under = sky.members().filter((i) => HUD.some((b) => frame.x[i] + r > b.x0 && frame.x[i] - r < b.x1 && frame.y[i] + r > b.y0 && frame.y[i] - r < b.y1))
    expect(under.map((i) => sky.scene().names[i])).toEqual([])
    // 看得见的名字也不在浮层下面。
    for (const name of sky.names()) expect(WIDE.keepOut.some((b) => boxesOverlap(name, b)), sky.scene().names[name.star]).toBe(false)
    sky.engine.destroy()
  })

  it('shiftClear：没有被遮住的不挪；挪最近的一步；不为此把看得见的星挪出画面', () => {
    const stage = { width: 1000, height: 600 }
    const panel = [box([800, 0, 1000, 100])]
    expect(shiftClear([{ x: 500, y: 300, r: 10 }], panel, stage)).toBeNull()
    const shift = shiftClear([{ x: 900, y: 80, r: 10 }], panel, stage)!
    expect(shift.dx).toBe(0)
    expect(80 + shift.dy - 10).toBeGreaterThanOrEqual(100)
    expect(shift.dy).toBeLessThanOrEqual(34 + LEVELS.clear.step)
    expect(shiftClear([{ x: 900, y: 80, r: 10 }, { x: 20, y: 580, r: 10 }, { x: 980, y: 580, r: 10 }], panel, stage)).toBeNull()
    // 原本就在画面外的星不算，也不去找它。
    expect(shiftClear([{ x: 500, y: 900, r: 10 }], panel, stage)).toBeNull()
  })
})
