/*
 * 卡 139 补：星图上的鼠标指针与星座悬停。
 * - 能点的（星座、星、「下一步：」、远处的星团）一律 pointer，星图上不再出现 zoom-in / zoom-out；
 *   空的天空能拖（平移、转转盘）才是 grab，拖着是 grabbing。
 * - 鼠标悬停一座星座：它的线与星提亮（透明度 +15%、线宽 +0.5 px），150 ms 缓入缓出，减少动效时一步到位；
 *   藏着的名字写出来（转盘上不写：页面已经写了）；一次一座；触摸没有悬停。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import type { CanvasText, SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const TEXT: CanvasText = { startHere: 'Start here', collected: 'Collected', locked: 'Locked', next: 'Next:' }

function sky(reducedMotion = true) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas({ drawImage: 0, filterSets: 0 }, w, h) })!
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
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(1280, 800, 1, { top: 76, bottom: 110 })
  engine.setCanvasText(TEXT)
  engine.setData(projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' }), { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  return { engine, real, clock, settle, scene: () => scene!, frame: () => frame! }
}

type Sky = ReturnType<typeof sky>

/** A drawn star of nebula `n` on screen. */
function starOf(s: Sky, n: number): { x: number; y: number } {
  const f = s.frame()
  for (let i = 0; i < s.scene().count; i += 1) {
    if (s.scene().nebula[i] === n && f.x[i] > 40 && f.x[i] < 1240 && f.y[i] > 90 && f.y[i] < 680) return { x: f.x[i], y: f.y[i] }
  }
  throw new Error(`no star of ${n} on screen`)
}

/** A spot of sky far from every star and name. */
function emptySky(s: Sky): { x: number; y: number } {
  const f = s.frame()
  for (let y = 120; y < 660; y += 20) {
    for (let x = 60; x < 1220; x += 20) {
      let clear = true
      for (let i = 0; i < s.scene().count && clear; i += 1) if (Math.hypot(f.x[i] - x, f.y[i] - y) < 140) clear = false
      if (clear) return { x, y }
    }
  }
  throw new Error('no empty sky')
}

const centre = (s: Sky) => s.scene().nebulae.findIndex((n) => n.topicId === s.engine.carouselRegion)

describe('cursor on the star map (card 139 follow-up)', () => {
  it('level 1: pointer on the constellations and their stars, grab on empty sky, grabbing while dragging; never a magnifier', () => {
    const s = sky()
    expect(s.engine.zoomLevel).toBe(1)
    const n = centre(s)
    const star = starOf(s, n)
    expect(s.engine.cursorAt(star.x, star.y)).toBe('pointer')
    const next = (s.real.stats.starNames ?? []).find((box) => box.next)!
    expect(s.engine.cursorAt((next.x0 + next.x1) / 2, (next.y0 + next.y1) / 2)).toBe('pointer')
    const side = s.frame().carousel!
    const aside = Array.from(side.shown).findIndex((on, m) => on === 1 && m !== n && side.alpha[m] > 0.3)
    expect(aside).toBeGreaterThanOrEqual(0)
    const beside = starOf(s, aside)
    expect(s.engine.cursorAt(beside.x, beside.y)).toBe('pointer')
    const empty = emptySky(s)
    expect(s.engine.cursorAt(empty.x, empty.y)).toBe('grab')
    s.engine.pointerDown(1, empty.x, empty.y, 'mouse')
    s.engine.pointerMove(1, empty.x - 40, empty.y)
    expect(s.engine.cursorAt(empty.x - 40, empty.y)).toBe('grabbing')
    s.engine.pointerUp(1, empty.x - 40, empty.y)
    s.engine.destroy()
  })

  it('level 2: pointer on stars and constellations, grab on empty sky; no cursor anywhere is zoom-in or zoom-out', () => {
    const s = sky()
    s.engine.focusRegion(s.engine.carouselRegion)
    s.settle()
    expect(s.engine.zoomLevel).toBe(2)
    const star = starOf(s, centre(s))
    expect(s.engine.cursorAt(star.x, star.y)).toBe('pointer')
    const seen = new Set<string>()
    for (let y = 80; y < 700; y += 37) for (let x = 20; x < 1260; x += 37) seen.add(s.engine.cursorAt(x, y))
    expect(seen.has('zoom-in')).toBe(false)
    expect(seen.has('zoom-out')).toBe(false)
    expect(seen.has('pointer')).toBe(true)
    // Dragging a star: grabbing.
    s.engine.pointerDown(2, star.x, star.y, 'mouse')
    s.engine.pointerMove(2, star.x + 30, star.y + 10)
    expect(s.engine.cursorAt(star.x + 30, star.y + 10)).toBe('grabbing')
    s.engine.pointerUp(2, star.x + 30, star.y + 10)
    s.engine.destroy()
  })
})

describe('hovering a constellation lights it (card 139 follow-up)', () => {
  it('lights only the hovered one, at once under reduced motion, and lets go when the pointer leaves', () => {
    const s = sky(true)
    s.engine.focusRegion(s.engine.carouselRegion)
    s.settle()
    const n = centre(s)
    const star = starOf(s, n)
    s.engine.hoverAt(star.x, star.y)
    s.clock.advance(16)
    expect(s.engine.hoveredFigure).toBe(n)
    const glow = s.frame().figureGlow!
    expect(glow[n]).toBe(1)
    expect(Array.from(glow).filter((g) => g > 0)).toHaveLength(1)
    expect(s.frame().figureGlowNames).toBe(true)
    // Its name is written while hovered.
    expect((s.real.stats.nebulaNames ?? []).some((box) => box.nebula === n && box.alpha > 0.5) || (s.real.stats.figureNameBoxes ?? []).some((box) => s.scene().figures![box.figure].nebula === n)).toBe(true)
    s.engine.hoverAt(null)
    s.clock.advance(16)
    expect(s.engine.hoveredFigure).toBe(-1)
    expect(Array.from(s.frame().figureGlow!).every((g) => g === 0)).toBe(true)
    s.engine.destroy()
  })

  it('eases in over 150 ms with motion', () => {
    const s = sky(false)
    s.engine.focusRegion(s.engine.carouselRegion)
    s.settle()
    const n = centre(s)
    const star = starOf(s, n)
    s.engine.hoverAt(star.x, star.y)
    s.clock.advance(16)
    s.clock.advance(60)
    const mid = s.frame().figureGlow![n]
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    for (let i = 0; i < 12; i += 1) s.clock.advance(16)
    expect(s.frame().figureGlow![n]).toBe(1)
    s.engine.destroy()
  })

  it('on the carousel the hovered constellation lights but writes no name on the canvas (the page names it)', () => {
    const s = sky(true)
    const n = centre(s)
    const star = starOf(s, n)
    s.engine.hoverAt(star.x, star.y)
    s.clock.advance(16)
    expect(s.engine.hoveredFigure).toBe(n)
    expect(s.frame().figureGlowNames).toBe(false)
    s.engine.destroy()
  })

  it('a touch never lights a constellation (no hover on touch)', () => {
    const s = sky(true)
    s.engine.focusRegion(s.engine.carouselRegion)
    s.settle()
    const star = starOf(s, centre(s))
    s.engine.pointerDown(3, star.x, star.y, 'touch')
    s.clock.advance(16)
    expect(s.engine.hoveredFigure).toBe(-1)
    s.engine.pointerUp(3, star.x, star.y)
    s.engine.destroy()
  })
})
