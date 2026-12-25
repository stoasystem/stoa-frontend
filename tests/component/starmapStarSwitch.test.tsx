/*
 * 星座里换一颗星：选中的那一圈从旧的沿画出来的线走到新的（2026-12-25 产品负责人：切换课程时没有动效），星卡留在原处、换内容。
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarCard } from '@/features/starmap/components/StarCard'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { routeWay } from '@/features/starmap/render/constellations'
import type { SceneData, SceneFrame, StarMapRenderer } from '@/features/starmap/render/types'
import { projectStarMap } from '@/features/starmap/readModelSource'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import i18n from '@/i18n'
import { fakeLayout } from '../fakes/layout'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

const REGION = 'math-circles-similarity-trig'
const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })

beforeEach(() => vi.stubGlobal('Path2D', class {}))
afterEach(() => vi.unstubAllGlobals())

function sky({ reducedMotion = false } = {}) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let scene: SceneData | null = null
  let frame: SceneFrame | null = null
  let frames = 0
  const renderer: StarMapRenderer = {
    ...real,
    setData: (next) => {
      scene = next
      real.setData(next)
    },
    draw: (next) => {
      frame = next
      frames += 1
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(1440, 900, 1, { top: 76, bottom: 110, panels: { card: 384, inset: 64 } })
  const figure = () => scene!.figures!.find((each) => scene!.nebulae[each.nebula].topicId === REGION)!
  engine.setData(map, { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  // The stars in the order of the route.
  const stops = Array.from(figure().star).filter((i) => i >= 0)
  const unit = (i: number) => {
    const found = map.stars.find((star) => star.nebulaId === REGION && Math.abs(engine.starOnScreen(star.unitId)!.x - frame!.x[i]) < 0.01 && Math.abs(engine.starOnScreen(star.unitId)!.y - frame!.y[i]) < 0.01)
    return found!.unitId
  }
  const units = stops.map(unit)
  const choose = (n: number) => engine.setTarget({ layer: 'star', nebulaId: REGION, unitId: units[n] } satisfies LayerTarget)
  choose(0)
  settle()
  return { engine, clock, settle, stops, units, choose, frame: () => frame!, frames: () => frames, marks: () => frame!.choice!.marks }
}

describe('the ring round the chosen star', () => {
  it('leaves the one star and goes to the other, and rests as its own mark there', () => {
    const s = sky()
    expect(s.marks()).toMatchObject([{ at: null, goal: s.stops[0], seen: 1 }])
    s.choose(1)
    s.clock.advance(120)
    const [mark, ...rest] = s.marks()
    expect(rest).toEqual([])
    const { x, y } = s.frame()
    const [a, b] = s.stops
    expect(mark.at!.x).toBeGreaterThan(Math.min(x[a], x[b]))
    expect(mark.at!.x).toBeLessThan(Math.max(x[a], x[b]))
    // On the line between them.
    const share = (mark.at!.x - x[a]) / (x[b] - x[a])
    expect(mark.at!.y).toBeCloseTo(y[a] + (y[b] - y[a]) * share, 3)
    // The dimming goes over with it.
    const { shares } = s.frame().choice!
    expect(shares.get(a)! + shares.get(b)!).toBeCloseTo(1)
    s.settle()
    expect(s.marks()).toMatchObject([{ at: null, goal: b, seen: 1 }])
    expect(s.engine.settled).toBe(true)
  })

  it('passes every star between two that are far apart', () => {
    const s = sky()
    const last = s.stops.length - 1
    s.choose(last)
    const near = new Map(s.stops.map((i) => [i, Infinity]))
    for (let ms = 0; ms < 600; ms += 1000 / 60) {
      s.clock.advance(1000 / 60)
      const at = s.marks()[0].at
      if (at) for (const i of s.stops) near.set(i, Math.min(near.get(i)!, Math.hypot(at.x - s.frame().x[i], at.y - s.frame().y[i])))
    }
    for (const i of s.stops.slice(1, last)) expect(near.get(i)).toBeLessThan(140)
    expect(s.marks()[0]).toMatchObject({ at: null, goal: s.stops[last] })
  })

  it('chosen again on the way: from where it is, one ring', () => {
    const s = sky()
    s.choose(2)
    s.clock.advance(120)
    const before = s.marks()[0].at!
    s.choose(0)
    s.clock.advance(17)
    expect(s.marks()).toHaveLength(1)
    expect(Math.hypot(s.marks()[0].at!.x - before.x, s.marks()[0].at!.y - before.y)).toBeLessThan(60)
    s.settle()
    expect(s.marks()).toMatchObject([{ at: null, goal: s.stops[0] }])
  })

  it('two stars chosen quickly do not push the constellation aside', () => {
    const s = sky()
    const still = s.stops.map((i) => [s.frame().x[i], s.frame().y[i]])
    s.choose(1)
    s.clock.advance(130)
    s.choose(2)
    s.settle()
    s.stops.forEach((i, n) => {
      expect(s.frame().x[i]).toBeCloseTo(still[n][0], 0)
      expect(s.frame().y[i]).toBeCloseTo(still[n][1], 0)
    })
  })

  it('with the card closed it goes out where it is', () => {
    const s = sky()
    s.engine.setTarget({ layer: 'nebula', nebulaId: REGION })
    s.clock.advance(80)
    expect(s.marks()).toMatchObject([{ at: null, goal: s.stops[0] }])
    expect(s.marks()[0].seen).toBeLessThan(1)
    s.settle()
    expect(s.marks()).toEqual([])
  })

  it('in the picture for the way into a chapter it is where it was going', () => {
    const s = sky()
    s.choose(2)
    s.clock.advance(100)
    s.engine.drawWithout(s.units[2])
    expect(s.marks()).toMatchObject([{ at: null, goal: s.stops[2], seen: 1 }])
  })

  it('reduced motion: simply there', () => {
    const s = sky({ reducedMotion: true })
    s.choose(3)
    s.clock.advance(17)
    expect(s.marks()).toMatchObject([{ at: null, goal: s.stops[3], seen: 1 }])
  })
})

it('a way goes along drawn lines only, never through a decoration', () => {
  const figure = { star: Int32Array.from([0, 1, 2, -1]), segments: Uint16Array.from([0, 1, 1, 2, 0, 3, 3, 2]), segKind: Uint8Array.from([0, 0, 2, 2]) }
  expect(routeWay(figure, 0, 2)).toEqual([0, 1, 2])
  expect(routeWay({ ...figure, segments: Uint16Array.from([0, 3, 3, 2]) }, 0, 2)).toBeNull()
})

describe('the wide card', () => {
  const [one, two] = map.stars.filter((star) => star.nebulaId === REGION && star.chapter.lessonCount > 0)
  const nebula = map.nebulae.find((each) => each.topicId === REGION)!
  let layout: ReturnType<typeof fakeLayout>
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    layout = fakeLayout({ '[data-star-card]': [900, 88, 360, 400] })
  })
  afterEach(() => layout.restore())

  function open() {
    const page = (star: typeof one) => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <StarCard map={map} star={star} nebula={nebula} reducedMotion={false} />
        </MemoryRouter>
      </I18nextProvider>
    )
    const view = render(page(one))
    return { ...view, card: () => view.container.querySelector<HTMLElement>('[data-star-card]')!, show: (star: typeof one) => view.rerender(page(star)) }
  }

  it('is the same card, about the new star at once', async () => {
    const { card, show, getByRole } = open()
    const same = card()
    show(two)
    expect(card()).toBe(same)
    expect(getByRole('heading', { level: 1 })).toHaveTextContent(two.name)
    expect(getByRole('article', { name: two.name })).toBe(same)
    expect(same.querySelectorAll('[data-motion-swap="out"][inert]')).toHaveLength(1)
    await act(() => vi.advanceTimersByTimeAsync(700))
    expect(same.querySelectorAll('[data-motion-swap]')).toHaveLength(1)
  })

  it('keeps the focus in it: from button to button, else on the card', () => {
    const { card, show } = open()
    card().querySelector<HTMLElement>('[data-star-primary]')!.focus()
    show(two)
    expect(card().querySelector('[data-motion-swap="in"] [data-star-primary]')).toHaveFocus()
    const other = card().querySelector<HTMLElement>('[data-motion-swap="in"] [data-relation-star], [data-motion-swap="in"] [data-star-quiz-take]')
    if (!other) throw new Error('the test star has only one way on')
    fireEvent.focus(other)
    other.focus()
    show(one)
    expect(card()).toHaveFocus()
  })
})
