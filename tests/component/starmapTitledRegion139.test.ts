/*
 * 卡 139 补：页面在星图上方写着转盘正中那座的标题时，画布不再写它的区名、星座名与进度条（一个名字只写一遍），
 * 两侧的照写；同一状态下「下一步：名字」照写，包括转盘拉近了一点、还在第 1 级的时候。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { CanvasText, SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const TEXT: CanvasText = { startHere: 'Start here', collected: 'Collected', locked: 'Locked', next: 'Next' }

function sky(width: number, height: number) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas({ drawImage: 0, filterSets: 0 }, w, h) })!
  let scene: SceneData | null = null
  const frames: SceneFrame[] = []
  const renderer: StarMapRenderer = {
    ...real,
    setData: (next) => {
      scene = next
      real.setData(next)
    },
    draw: (next) => {
      frames.push(next)
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const phone = width < 768
  engine.setViewport(width, height, 1, phone ? { top: 112, bottom: 68, sheet: sheetBand(0) } : { top: 76, bottom: 110 })
  engine.setCanvasText(TEXT)
  engine.setData(projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' }), { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  const centre = () => scene!.nebulae.findIndex((n) => n.topicId === engine.carouselRegion)
  return { engine, real, clock, settle, frames, centre, scene: () => scene! }
}

/** What the canvas wrote for nebula `n` this frame: its region name or one of its figures' names. */
function namedOnCanvas(s: ReturnType<typeof sky>, n: number) {
  const region = (s.real.stats.nebulaNames ?? []).some((box) => box.nebula === n && box.alpha > 0.01)
  const figure = (s.real.stats.figureNameBoxes ?? []).some((box) => s.scene().figures![box.figure].nebula === n)
  return region || figure
}

describe('the carousel title and the canvas never both name the constellation in the middle', () => {
  it.each([[1024, 768], [1280, 800], [1440, 900], [375, 812]] as const)('%i×%i: the titled constellation keeps its name off the canvas through a small zoom, and its next star is named', (w, h) => {
    const s = sky(w, h)
    expect(s.engine.zoomLevel).toBe(1)
    const n = s.centre()
    expect(n).toBeGreaterThanOrEqual(0)
    // Zoom in step by step while the page still shows the title (level 1): the carousel lets go and names come back.
    let sawOthers = false
    const dbg: string[] = []
    for (let i = 0; i < 40 && s.engine.zoomLevel === 1; i += 1) {
      s.engine.wheelBy(-60, w / 2, h / 2)
      s.clock.advance(60)
      if (s.engine.zoomLevel !== 1) break
      const frame = s.frames[s.frames.length - 1]
      expect(frame.titledNebula).toBe(n)
      expect(namedOnCanvas(s, n), `step ${i}`).toBe(false)
      expect((s.real.stats.starNames ?? []).some((box) => box.next), `next at step ${i}`).toBe(true)
      dbg.push(`${i}:L${s.engine.zoomLevel} a=${frame.nebulaLabelAlpha.toFixed(2)} lvl=${(frame.levelAmount ?? 0).toFixed(2)}`)
      if (frame.nebulaLabelAlpha > 0.1) sawOthers = true
    }
    // It did pass through the frames where the carousel lets go and the canvas names come back, still at level 1.
    expect(sawOthers, dbg.join(' ')).toBe(true)
    s.engine.destroy()
  })

  it('past level 1 (the page drops the title) the canvas names the constellation again', () => {
    const s = sky(1280, 800)
    // One with enough stars to be drawn past FIGURE_NAMES: a short route is hardly larger at level 2 than on the carousel.
    s.engine.carouselTo('math-linear-equations')
    s.settle()
    const n = s.centre()
    s.engine.focusRegion(s.scene().nebulae[n].topicId)
    s.settle()
    expect(s.engine.zoomLevel).toBe(2)
    expect(s.frames[s.frames.length - 1].titledNebula).toBe(-1)
    expect(namedOnCanvas(s, n)).toBe(true)
    s.engine.destroy()
  })
})
