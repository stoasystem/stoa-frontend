/*
 * The star clusters' names on the whole view (#747), drawn by the real
 * renderer over the real engine: every cluster of the subject in focus is
 * named on a phone as on a wide screen, the names clear of each other and of
 * the clusters, readable (not shrunk below 10 px).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { boxesOverlap } from '@/features/starmap/render/labels'
import { figureBox } from '@/features/starmap/render/constellations'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import type { KnowledgeMapResponse } from '@/types/practice'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import type { SupportedLanguage } from '@/i18n/languages'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

/** Characters measured at about the size the names are drawn: 12 px, letter-spaced. */
const CHAR = 8.5
/**
 * As a browser measures them, the widest of the cluster names (measured in the preview, Nunito
 * semibold capitals): 12 px with 1.5 px letter-spacing up to 9.4 px a character, a phone's 11 px
 * with 1 px up to 8.1.
 */
const BROWSER_CHAR = -1
const browserChar = (px: number) => (px <= 11 ? 8.2 : 9.5)

function textContext(log: { text: string; x: number; y: number; font: string }[], char = CHAR) {
  const store: Record<string | symbol, unknown> = { globalAlpha: 1, font: '' }
  const gradient = { addColorStop() {} }
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient
      if (prop === 'measureText') {
        const px = Number(/(\d+(?:\.\d+)?)px/.exec(String(target.font))?.[1] ?? 12)
        return (text: string) => ({ width: (char === BROWSER_CHAR ? browserChar(px) : char) * String(text).length })
      }
      if (prop === 'fillText') return (text: string, x: number, y: number) => log.push({ text, x, y, font: String(target.font) })
      return () => undefined
    },
    set(target, prop, value) {
      target[prop] = value
      return true
    },
    has(target, prop) {
      return prop in target
    },
  }) as unknown as CanvasRenderingContext2D
}

function sky(): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  return {
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: map.stars as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  }
}

function wholeView(width: number, height: number, data: KnowledgeMapResponse = sky(), subjectId = 'math', char = CHAR, language: SupportedLanguage = 'en') {
  const log: { text: string; x: number; y: number; font: string }[] = []
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const main = { width: 1, height: 1, getContext: () => textContext(log, char) } as unknown as HTMLCanvasElement
  const real = createCanvas2DRenderer(main, { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let frame: SceneFrame | null = null
  let scene: SceneData | null = null
  const renderer: StarMapRenderer = {
    ...real,
    draw: (next) => {
      frame = next
      real.draw(next)
    },
    setData: (next) => {
      scene = next
      real.setData(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(width, height, 1, width < 768 ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 164 })
  engine.setData(projectStarMap(data, { subjectId, language }), { layer: 'map' })
  for (let i = 0; i < 20; i += 1) clock.advance(100)
  log.length = 0
  real.draw(frame!)
  return { boxes: real.stats.nebulaNames ?? [], scene: scene!, frame: frame!, log }
}

// 卡 137：每科的星团换成星座区，数学 16 个。
const regionsOf = (subject: string) => REGIONS_137.filter((r) => r.subjectId === subject).map((r) => r.regionId)

/*
 * 卡 138 A：第 1 级是单星座转盘，区名、星座名写在正中星座下的信息卡里，画布上不再写区名。
 * 原先「全景写出全部 16 个区名、不出屏、不小于 10 px」的断言随之改为「全景画布上一个区名都不写」；
 * 写出的区名守的版式规矩，由 starmapRegionNames136 在第 2 级守着。
 */
describe('the clusters named on the whole view', () => {
  it.each([
    ['wide', 1440, 900],
    ['phone', 375, 812],
  ] as const)('卡 138 A：转盘上不在画布写区名：%s', (_size, width, height) => {
    const { boxes, log } = wholeView(width, height)
    expect(boxes).toEqual([])
    expect(log.filter((entry) => /[A-Z]{3}/.test(entry.text))).toEqual([])
  })
})

/*
 * The design preview's whole sky (#747): four subjects of the knowledge base side by side, and
 * chemistry. With every subject on the band the engine's disc margin, fixed in the sky's units,
 * came to more star steps than the dark between a small subject's clusters: German's and physics'
 * discs ran into each other, and names a browser's width wide found no place.
 */
describe('every cluster named on the whole view, in the sky of four subjects', () => {
  const clusters: Record<string, string[]> = {
    math: regionsOf('math'),
    physics: regionsOf('physics'),
    german: regionsOf('german'),
    english: regionsOf('english'),
  }
  const cases = (size: string, width: number, height: number) =>
    Object.keys(clusters).flatMap((subject) => (['de', 'en', 'fr', 'it'] as const).map((language) => [subject, language, size, width, height])) as [string, SupportedLanguage, string, number, number][]
  // 卡 137：版面上各区的包围盒互不重叠，手机也一样，这条不随 Z 包变。
  it.each([...cases('phone', 375, 812), ...cases('wide', 1440, 900)])('draws every region of %s apart in %s: %s', (subject, language, _size, width, height) => {
    const { scene, frame } = wholeView(width, height, demoKnowledgeMap(1000), subject, BROWSER_CHAR, language)
    const own = scene.nebulae.flatMap((nebula, n) => (clusters[subject].includes(nebula.topicId) ? [n] : []))
    expect(own).toHaveLength(clusters[subject].length)
    const regionBox = (n: number) =>
      scene.figures!.filter((figure) => figure.nebula === n).map((figure) => figureBox(figure, frame)).reduce((a, b) => ({
        x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
      }))
    for (const a of own) for (const b of own) if (a < b) expect(boxesOverlap(regionBox(a), regionBox(b))).toBe(false)
  })
  // 卡 138 A：全景是转盘，区名在信息卡里，画布上哪一科都不写。
  it.each(cases('wide', 1440, 900))('writes no region name of %s in %s on the carousel: %s', (subject, language, _size, width, height) => {
    const { boxes, scene, frame } = wholeView(width, height, demoKnowledgeMap(1000), subject, BROWSER_CHAR, language)
    expect(boxes).toEqual([])
    // The subject's clusters are drawn apart. 卡 136：星座天空按天区包围盒排开（横屏重排成更宽的网格），盒与盒不重叠。
    const own = scene.nebulae.flatMap((nebula, n) => (clusters[subject].includes(nebula.topicId) ? [n] : []))
    const regionBox = (n: number) =>
      scene.figures!.filter((figure) => figure.nebula === n).map((figure) => figureBox(figure, frame)).reduce((a, b) => ({
        x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
      }))
    for (const a of own) for (const b of own) if (a < b) expect(boxesOverlap(regionBox(a), regionBox(b))).toBe(false)
  })
})
