/*
 * 卡 139 补：画布标签的字型一处定（render/labelType.ts）：字号、字重、行高、描边、对比度、截断；
 * 星名只写一行；网络字体到位之前不写标签，到了再重画。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { contrastRatio, haloInk, LABEL_TYPE, labelFont, labelLineHeight, readableInk, truncateLabel, watchLabelFont } from '@/features/starmap/render/labelType'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

const SKY = '#0B0E17'
const ON_SKY = { text: '#EDE9DE', textBody: 'rgba(255, 255, 255, 0.75)', textCaption: 'rgba(255, 255, 255, 0.65)' }

describe('the label type tokens', () => {
  it('sets the sizes, weights and line height of every canvas label in one place', () => {
    // 卡 143：推荐、在学、选中的星名与其余同号，只加粗；序号圆片与「Next」小字 11px。
    expect(LABEL_TYPE.strong).toEqual({ px: 13, weight: 700 })
    expect(LABEL_TYPE.name).toEqual({ px: 13, weight: 500 })
    expect(LABEL_TYPE.edge).toEqual({ px: 13, weight: 500 })
    expect(LABEL_TYPE.next).toEqual({ px: 11, weight: 600 })
    expect(LABEL_TYPE.number).toEqual({ px: 11, weight: 500 })
    expect(LABEL_TYPE.lineHeight).toBe(1.35)
    expect(LABEL_TYPE.halo).toEqual({ widthPx: 4, alpha: 1 })
    expect(LABEL_TYPE.gapPx).toBe(10)
    expect(LABEL_TYPE.leaderBeyondPx).toBe(24)
    expect(labelFont(LABEL_TYPE.strong, 'Nunito, sans-serif')).toBe('700 13px Nunito, sans-serif')
    expect(labelLineHeight(LABEL_TYPE.name)).toBe(18)
  })

  it('never goes below 11 px (card 143: the number badge and the "Next" tag)', () => {
    expect(labelFont({ px: 10, weight: 500 }, 'Nunito')).toBe('500 11px Nunito')
  })

  it('keeps every ink at 4.5:1 against the sky, dimmed or not', () => {
    for (const colour of Object.values(ON_SKY)) {
      for (const keep of [1, 0.6, 0.35, 0]) expect(contrastRatio(readableInk(colour, SKY, keep), SKY)).toBeGreaterThanOrEqual(4.5)
    }
    // Dimmed is opaque, not a low-opacity grey.
    expect(readableInk(ON_SKY.textCaption, SKY, 0.35)).toMatch(/^rgb\(/)
    // Undimmed is the token itself, laid on the sky.
    expect(readableInk(ON_SKY.text, SKY)).toBe('rgb(237, 233, 222)')
    expect(haloInk(SKY)).toBe('rgba(11, 14, 23, 1)')
  })

  it('cuts a name at 22 characters with an ellipsis, and leaves a short one alone', () => {
    expect(truncateLabel('Plus & minus to 10')).toBe('Plus & minus to 10')
    const cut = truncateLabel('Expressions, equations and inequalities')
    expect([...cut]).toHaveLength(22)
    expect(cut.endsWith('…')).toBe(true)
  })
})

describe('waiting for the label font', () => {
  type Listener = () => void
  function fakeFonts() {
    const listeners = new Set<Listener>()
    let resolve: () => void = () => {}
    const loads: string[] = []
    return {
      loads,
      fonts: {
        check: () => false,
        load: (font: string) => {
          loads.push(font)
          return new Promise<void>((done) => (resolve = done))
        },
        addEventListener: (_: string, listener: Listener) => listeners.add(listener),
        removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
      },
      finish: () => resolve(),
      loadingDone: () => listeners.forEach((listener) => listener()),
      listeners,
    }
  }

  it('asks for the face, reports not ready, then calls back once it has loaded and on every later loadingdone', async () => {
    const fake = fakeFonts()
    const onChange = vi.fn()
    const watch = watchLabelFont('Nunito, sans-serif', onChange, fake.fonts)
    expect(watch.ready).toBe(false)
    expect(fake.loads).toEqual(['700 13px Nunito, sans-serif'])
    fake.finish()
    await Promise.resolve()
    await Promise.resolve()
    expect(onChange).toHaveBeenCalledTimes(1)
    fake.loadingDone()
    expect(onChange).toHaveBeenCalledTimes(2)
    watch.stop()
    fake.loadingDone()
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(fake.listeners.size).toBe(0)
  })

  it('the sky writes no label until the font is there, then redraws with its names', async () => {
    const fake = fakeFonts()
    Object.defineProperty(document, 'fonts', { configurable: true, value: fake.fonts })
    try {
      const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
      const renderer = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
      const clock = fakeClock()
      const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: true, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
      engine.setViewport(1280, 800, 1, { top: 76, bottom: 110 })
      const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
      engine.setData(map, { layer: 'map' })
      engine.focusRegion('math-times-divide')
      for (let i = 0; i < 30; i += 1) clock.advance(100)
      expect(renderer.stats.starNames ?? []).toHaveLength(0)
      expect(counter.texts).toHaveLength(0)
      fake.finish()
      await Promise.resolve()
      await Promise.resolve()
      clock.advance(100)
      expect((renderer.stats.starNames ?? []).length).toBeGreaterThan(0)
      expect(counter.texts!.length).toBeGreaterThan(0)
      // Another weight arriving redraws too.
      const frames = renderer.stats.frames
      fake.loadingDone()
      clock.advance(100)
      expect(renderer.stats.frames).toBeGreaterThan(frames)
      engine.destroy()
      expect(fake.listeners.size).toBe(0)
    } finally {
      delete (document as { fonts?: unknown }).fonts
    }
  })
})
