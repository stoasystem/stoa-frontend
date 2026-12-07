/**
 * The star layer kept clean (2026-12, `view/chosenStarView.ts`): with a
 * star chosen, only it and its direct neighbours are named, their names keep
 * off the chosen star's ring, and only its own relation lines are drawn --
 * at any zoom, not faded to a web under it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { CHOSEN } from '@/features/starmap/render/glyph'
import { boxHitsCircle } from '@/features/starmap/render/labels'
import { drawLinks } from '@/features/starmap/render/links'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { CHOSEN_VIEW, chosenRingReach, neighboursOf } from '@/features/starmap/view/chosenStarView'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { fakeCanvas, fakeClock, skyMap, THEME, type CanvasCounter } from './starmapHarness'

afterEach(() => vi.unstubAllGlobals())
beforeEach(() => vi.stubGlobal('Path2D', class {}))

/** The real renderer over the one sky with its prerequisites. */
function sky(width: number, height: number) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let frame: SceneFrame | null = null
  const renderer: StarMapRenderer = { ...real, draw: (next) => { frame = next; real.draw(next) } }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const map = skyMap(1000, 'math', { relations: true })
  engine.setViewport(width, height, 1)
  engine.setData(map, { layer: 'map' })
  clock.advance(20)
  const go = (target: LayerTarget) => {
    engine.setTarget(target)
    clock.advance(1500)
  }
  const scene = () => (engine as unknown as { scene: SceneData }).scene
  return { real, clock, engine, map, go, scene, frame: () => frame! }
}

/** A 2D context that notes each stroke's [x0, y0, x1, y1]. */
function strokeContext() {
  const strokes: [number, number, number, number][] = []
  let path: number[] = []
  const store: Record<string | symbol, unknown> = {}
  const gradient = { addColorStop() {} }
  const ctx = new Proxy(store, {
    get(target, prop) {
      if (prop === 'strokes') return strokes
      if (prop in target) return target[prop]
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient
      if (prop === 'measureText') return (text: string) => ({ width: 7 * String(text).length })
      if (prop === 'beginPath') return () => (path = [])
      if (prop === 'moveTo' || prop === 'lineTo') return (x: number, y: number) => path.push(x, y)
      if (prop === 'stroke') return () => {
        if (path.length >= 4) strokes.push([path[0], path[1], path[path.length - 2], path[path.length - 1]])
      }
      return () => undefined
    },
    set(target, prop, value) {
      target[prop] = value
      return true
    },
  })
  return ctx as unknown as CanvasRenderingContext2D & { strokes: typeof strokes }
}

/** The star with the most relations inside its own nebula that is not recommended: a busy one to choose. */
function busyStar(scene: SceneData): number {
  const recommended = new Set(scene.recommendations ?? [scene.recommended])
  let best = -1
  let most = 0
  for (let i = 0; i < scene.count; i += 1) {
    if (recommended.has(i)) continue
    const inside = scene.starLinks.filter(({ from, to }) => (from === i || to === i) && scene.nebula[from] === scene.nebula[to]).length
    if (inside > most) {
      most = inside
      best = i
    }
  }
  return best
}

function chooseBusyStar(width: number, height: number) {
  const s = sky(width, height)
  const stars = () => (s.engine as unknown as { stars: { unitId: string; nebulaId: string }[] }).stars
  const star = busyStar(s.scene())
  expect(star, 'the fixture has a star with relations').toBeGreaterThanOrEqual(0)
  const { unitId, nebulaId } = stars()[star]
  s.go({ layer: 'star', nebulaId, unitId })
  const scene = s.scene()
  const chosen = stars().findIndex((candidate) => candidate.unitId === unitId)
  return { ...s, chosen, scene }
}

describe('the star layer, a star chosen: names', () => {
  for (const [width, height] of [[1400, 900], [375, 812]] as const) {
    it(`${width}×${height}: only the chosen star and its direct neighbours are named`, () => {
      const s = chooseBusyStar(width, height)
      const frame = s.frame()
      expect(frame.focusStar).toBe(s.chosen)
      expect(frame.chosenStar).toBe(1)
      const named = s.real.stats.starNames!.filter((box) => box.alpha > 0.01).map((box) => box.star)
      const neighbours = neighboursOf(s.chosen, s.scene.starLinks)
      expect(named, 'the chosen star is named').toContain(s.chosen)
      expect(named.filter((i) => !neighbours.has(i)), 'a star that is not a neighbour is named').toEqual([])
      expect(named.length, 'a neighbour is named too').toBeGreaterThan(1)

      // With no star chosen (the same frame, the choice eased out) others are named again.
      s.real.draw({ ...frame, chosenStar: 0, starFocus: 0, dim: 1, focusStar: -1 })
      const rest = s.real.stats.starNames!.filter((box) => box.alpha > 0.01).map((box) => box.star)
      expect(rest.some((i) => !neighbours.has(i)), 'the rule ran without a star chosen').toBe(true)
    })

    it(`${width}×${height}: the chosen star's name keeps off its ring`, () => {
      const s = chooseBusyStar(width, height)
      const frame = s.frame()
      const box = s.real.stats.starNames!.find((b) => b.star === s.chosen)
      expect(box, 'the chosen star is named').toBeDefined()
      const glyphR = Math.max(frame.glyphSize * 0.42, frame.dotRadius * 2)
      const ring = { x: frame.x[s.chosen], y: frame.y[s.chosen], r: glyphR * CHOSEN.ring.gap + CHOSEN.ring.pad + CHOSEN.ring.width / 2 }
      expect(boxHitsCircle(box!, ring), `name ${JSON.stringify(box)} on the ring ${JSON.stringify(ring)}`).toBe(false)
      // And so does a chip where the chosen star's lines lead.
      const keepOff = { ...ring, r: chosenRingReach(glyphR) - CHOSEN_VIEW.ringClearPx }
      for (const chip of s.real.stats.edgeLabels ?? []) expect(boxHitsCircle(chip, keepOff), `chip ${chip.text} on the ring`).toBe(false)
    })
  }

  it('the ring the names keep off is the one drawn: one ring, past the glyph', () => {
    expect(chosenRingReach(10)).toBeGreaterThan(10 * CHOSEN.ring.gap + CHOSEN.ring.pad + CHOSEN.ring.width / 2)
    expect(CHOSEN.ring).toBe(CHOSEN_VIEW.ring)
  })
})

describe('the star layer, a star chosen: relation lines', () => {
  it('draws only the chosen star’s own lines, even before the zoom has closed in', () => {
    const s = chooseBusyStar(1400, 900)
    const frame = s.frame()
    const trim = Math.max(frame.glyphSize * 0.5, frame.dotRadius * 2) + 2
    const fromChosen = ([x0, y0, x1, y1]: [number, number, number, number]) =>
      Math.min(Math.hypot(x0 - frame.x[s.chosen], y0 - frame.y[s.chosen]), Math.hypot(x1 - frame.x[s.chosen], y1 - frame.y[s.chosen])) <= trim + 1

    // Half way into the star's zoom: the old rule left every other line at its zoom's share.
    for (const starFocus of [1, 0.3, 0]) {
      const ctx = strokeContext()
      const stats = drawLinks(ctx, s.scene, { ...frame, starFocus }, THEME, { segments: [], boxes: [] })
      expect(stats.lines, `starFocus ${starFocus}: its own lines are drawn`).toBeGreaterThan(0)
      expect(ctx.strokes.filter((stroke) => !fromChosen(stroke)), `starFocus ${starFocus}: another star's line`).toEqual([])
    }

    // The same frame with no star chosen draws other stars' lines: the check above is not empty.
    const ctx = strokeContext()
    drawLinks(ctx, s.scene, { ...frame, starFocus: 0, chosenStar: 0, focusStar: -1 }, THEME, { segments: [], boxes: [] })
    expect(ctx.strokes.some((stroke) => !fromChosen(stroke))).toBe(true)
  })

  it('names at the edge only where the chosen star’s own lines lead', () => {
    const s = chooseBusyStar(1400, 900)
    const frame = s.frame()
    const labels: { text: string; x: number; y: number; box: { x0: number; y0: number; x1: number; y1: number }; alpha: number }[] = []
    drawLinks(strokeContext(), s.scene, frame, THEME, { segments: [], boxes: [], labels })
    const own = new Set(
      s.scene.starLinks
        .filter(({ from, to }) => from === s.chosen || to === s.chosen)
        .map(({ from, to }) => s.scene.nebula[from === s.chosen ? to : from])
        .filter((n) => n !== s.scene.nebula[s.chosen])
        .map((n) => s.scene.nebulae[n].name),
    )
    for (const label of labels) {
      const name = label.text.replace(/^[↖↗↙↘] /, '').split(' · ')[0]
      expect(own.has(name) || s.scene.galaxies?.some((g) => g.name === label.text), `${label.text} is not where the chosen star leads`).toBe(true)
    }
  })
})
