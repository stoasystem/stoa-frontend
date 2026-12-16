/**
 * A newcomer's first landing on a sky of clusters (#769) says "start in this
 * constellation": the one it means is ringed on the canvas, and Murmi's
 * bubble over the carousel's card never covers its stars.
 *
 *   A. the ring (`LANDING_MARK`): drawn round the marked cluster's stars by
 *      the real renderer, only while one is marked; it pulses with the
 *      recommended star's breath, and holds still under reduced motion;
 *   B. the bubble's place (`placeOverCard`), with the real engine making room
 *      for the docked one (`setCarouselBubble`): at 1280 x 800 left of the
 *      card's primary button, level with it, at 375 x 812 across the map
 *      above the card, clear of the constellation's stars both times.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { placeOverCard } from '@/features/starmap/onboarding/CarouselLanding'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { recommendedIn } from '@/features/starmap/onboarding/firstLanding'
import { clusterAsDrawn, createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { orderedNebulae, subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import { LANDING_MARK } from '@/features/starmap/view/semanticZoom'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeClock, THEME } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

type Rect = { x0: number; y0: number; x1: number; y1: number }
type Arc = { x: number; y: number; r: number; lineWidth: number; alpha: number }

/** A 2D context that measures text roughly as a browser does and records each arc stroked. */
function context(arcs: Arc[]) {
  const store: Record<string | symbol, unknown> = { globalAlpha: 1, font: '', letterSpacing: '0px', lineWidth: 1 }
  const gradient = { addColorStop() {} }
  let pending: { x: number; y: number; r: number } | null = null
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient
      if (prop === 'measureText') {
        return (text: string) => {
          const px = Number(/(\d+(?:\.\d+)?)px/.exec(String(target.font))?.[1] ?? 12)
          return { width: String(text).length * (px === 12 ? 9.5 : px === 11 ? 8.2 : 0.62 * px) }
        }
      }
      if (prop === 'beginPath') return () => { pending = null }
      if (prop === 'arc') return (x: number, y: number, r: number) => { pending = { x, y, r } }
      if (prop === 'stroke') return () => { if (pending) arcs.push({ ...pending, lineWidth: Number(target.lineWidth), alpha: Number(target.globalAlpha) }) }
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

/** The constellation a newcomer's landing rings: the one holding the recommended star of the galaxy in focus, else its first. */
function landingCluster(map: StarMap): string | null {
  const star = recommendedIn(map)
  if (star) return star.nebulaId
  return orderedNebulae(map).find((nebula) => subjectOfNebula(map, nebula.topicId) === map.subject.subjectId && map.stars.some((s) => s.nebulaId === nebula.topicId))?.topicId ?? null
}

const MAP = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })

/** The whole view of mathematics at `width` x `height`, as the page sets its bands, settled, by the real renderer. */
function wholeView(width: number, height: number, { reducedMotion = true, newcomer = false } = {}) {
  const arcs: Arc[] = []
  const main = { width: 1, height: 1, getContext: () => context(arcs) } as unknown as HTMLCanvasElement
  const offscreen = (w: number, h: number) => ({ width: w, height: h, getContext: () => context([]) }) as unknown as HTMLCanvasElement
  const real = createCanvas2DRenderer(main, { createCanvas: offscreen })!
  const frames: SceneFrame[] = []
  let scene: SceneData | null = null
  const renderer: StarMapRenderer = {
    ...real,
    draw: (next) => {
      frames.push(next)
      real.draw(next)
    },
    setData: (next) => {
      scene = next
      real.setData(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(width, height, 1, width < 768 ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 164 })
  // 卡 137：一屏常驻动效最多两类，学习中的呼吸在先；新同学的天空没有学习中的星，圈住的星座才轮得到动。
  const map = newcomer ? newcomerSky(MAP()) : MAP()
  engine.setData(map, { layer: 'map' })
  for (let i = 0; i < 20; i += 1) clock.advance(100)
  return { engine, clock, real, arcs, frames, map, scene: () => scene! }
}

/** 一颗都没开始的天空：学习中的星改成可以学。 */
function newcomerSky(map: ReturnType<typeof MAP>): ReturnType<typeof MAP> {
  return { ...map, stars: map.stars.map((star) => (star.state === 'in_progress' ? { ...star, state: 'ready' as const, progress: 0 } : star)) }
}

/** Where the marked cluster's stars are drawn now: the box round them, as the ring goes round them. */
function starsOf(view: ReturnType<typeof wholeView>, clusterId: string): Rect {
  const frame = view.frames[view.frames.length - 1]
  const scene = view.scene()
  const n = scene.nebulae.findIndex((nebula) => nebula.topicId === clusterId)
  const around = clusterAsDrawn(n, scene.nebula, frame.x, frame.y, frame.starAlpha, frame.x.length)!
  return { x0: around.x - around.r, y0: around.y - around.r, x1: around.x + around.r, y1: around.y + around.r }
}

const meets = (a: Rect, b: Rect) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)

describe('A. the ring round the cluster to start in', () => {
  it('is drawn round the marked cluster only while one is marked', () => {
    const view = wholeView(1280, 800)
    const clusterId = landingCluster(view.map)!
    const index = view.scene().nebulae.findIndex((nebula) => nebula.topicId === clusterId)
    expect(view.real.stats.markCluster ?? -1).toBe(-1)

    // 卡 138 A：第 1 级是转盘，页面把要圈的那座转到正中（aimRegionId）再圈。
    view.engine.carouselTo(clusterId)
    view.clock.advance(600)
    view.engine.setMarkedCluster(clusterId)
    view.arcs.length = 0
    view.clock.advance(100)
    expect(view.real.stats.markCluster).toBe(index)
    const stars = starsOf(view, clusterId)
    const ring = view.arcs.find((arc) => arc.lineWidth === LANDING_MARK.width)!
    expect(ring).toBeDefined()
    // Round the cluster's stars, a little outside them.
    expect(ring.x).toBeCloseTo((stars.x0 + stars.x1) / 2, 0)
    expect(ring.r).toBeGreaterThan((stars.x1 - stars.x0) / 2 + LANDING_MARK.pad - 1)
    // 卡 136：扁平，只有一圈实线，没有加宽的发光描边。
    expect(view.arcs.some((arc) => arc.lineWidth === LANDING_MARK.width * LANDING_MARK.glowWide)).toBe(false)

    view.engine.setMarkedCluster(null)
    view.arcs.length = 0
    view.clock.advance(100)
    expect(view.real.stats.markCluster).toBe(-1)
    // 卡 138 B：进行中的进度弧也是 2px，按半径认金圈（它包住整个星座）。
    expect(view.arcs.some((arc) => arc.lineWidth === LANDING_MARK.width && arc.r > (stars.x1 - stars.x0) / 2)).toBe(false)
    view.engine.destroy()
  })

  it('holds still under reduced motion, and pulses with the breath otherwise', () => {
    const still = wholeView(1280, 800)
    still.engine.setMarkedCluster(landingCluster(still.map))
    for (let i = 0; i < 10; i += 1) still.clock.advance(170)
    expect(new Set(still.frames.slice(-8).map((frame) => frame.markAlpha))).toEqual(new Set([1]))
    still.engine.destroy()

    const moving = wholeView(1280, 800, { reducedMotion: false, newcomer: true })
    moving.engine.setMarkedCluster(landingCluster(moving.map))
    // One look a step, over one breath and more.
    const alphas: number[] = []
    for (let i = 0; i < 30; i += 1) {
      moving.clock.advance(170)
      alphas.push(moving.frames[moving.frames.length - 1].markAlpha ?? 1)
    }
    expect(Math.min(...alphas)).toBeLessThan(0.9)
    expect(Math.min(...alphas)).toBeGreaterThanOrEqual(LANDING_MARK.pulseFrom - 1e-6)
    expect(Math.max(...alphas)).toBeGreaterThan(0.9)
    moving.engine.destroy()
  })
})

// 卡 138 A：转盘上区名不写在画布上。新同学的气泡（CarouselLanding）宽屏站在主按钮左边、与它齐平；
// 手机上贴边横跨在信息卡上方，页面把它的框交给画布（setCarouselBubble），正中星座连金圈一起让出它：气泡不压那座的星。
describe("B. the bubble over the carousel's card keeps clear of the constellation's stars", () => {
  /** Each of mathematics' constellations in turn on the carousel, the card `room` px tall from the bottom: where the bubble goes. */
  function placeFor(view: ReturnType<typeof wholeView>, layer: { width: number; height: number }, room: number, size: { width: number; height: number }, docked: boolean) {
    const ids = view.map.nebulae.filter((nebula) => subjectOfNebula(view.map, nebula.topicId) === 'math').map((nebula) => nebula.topicId)
    view.engine.setCarouselRoom(room)
    return ids.map((clusterId) => {
      view.engine.carouselTo(clusterId)
      view.clock.advance(600)
      // The primary button: left of the card's middle on a wide screen (90 px wide, its middle 100 px under the card's top), across it on a phone.
      const spot = docked
        ? { x: layer.width / 2, y: layer.height - room, size: 0 }
        : { x: layer.width / 2 - 80, y: layer.height - room, size: 0, left: layer.width / 2 - 125, middle: layer.height - room + 100 }
      const at = placeOverCard(spot, size, layer, docked)
      const bubble = { x0: at.x, y0: at.y, x1: at.x + (at.width ?? size.width), y1: at.y + size.height }
      // Only the docked bubble takes room from the constellation (StarMapView's `landingDocked`).
      if (docked) view.engine.setCarouselBubble(bubble)
      view.clock.advance(600)
      return { clusterId, spot, bubble, stars: starsOf(view, clusterId) }
    })
  }

  it('left of the primary button at 1280 x 800, level with it, whichever constellation it is', () => {
    const view = wholeView(1280, 800)
    const placed = placeFor(view, { width: 1280, height: 800 }, 236, { width: 320, height: 96 }, false)
    expect(placed.length).toBe(16)
    for (const each of placed) {
      expect(each.bubble.x1, `${each.clusterId}: left of the button`).toBeLessThanOrEqual(each.spot.x)
      expect(each.bubble.y0 < each.spot.y + 100 && each.spot.y + 100 < each.bubble.y1, `${each.clusterId}: level with the button`).toBe(true)
      expect(meets(each.bubble, each.stars), `${each.clusterId}: its stars`).toBe(false)
    }
    view.engine.destroy()
  })

  it('across the map just above the card at 375 x 812, whichever constellation it is', () => {
    const view = wholeView(375, 812)
    const placed = placeFor(view, { width: 375, height: 812 }, 330, { width: 343, height: 150 }, true)
    expect(placed.length).toBe(16)
    for (const each of placed) {
      expect(each.bubble).toMatchObject({ x0: 16, x1: 359 })
      expect(each.bubble.y1, `${each.clusterId}: above the card`).toBeLessThanOrEqual(each.spot.y)
      expect(each.bubble.y0, `${each.clusterId}: under the top controls`).toBeGreaterThanOrEqual(180)
      expect(meets(each.bubble, each.stars), `${each.clusterId}: its stars`).toBe(false)
    }
    view.engine.destroy()
  })
})
