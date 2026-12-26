/*
 * 星图边上的文字换内容时的动效（2026-12-25 产品负责人：「侧边文字的变化呢？也应该有个动效」）：
 * 换星座的页头与导航、开关星卡时右上角那一叠与路径、换星。动效本身在 motionSideText.test.tsx。
 * 用德语：数学的星球地图上没有换星座的导航和列表（#859）；它的地面来去也在这里看着。
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { STAR_TITLE_ID } from '@/features/starmap/components/StarCard'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { routeProgress } from '@/features/starmap/routes/subjectRoutes'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import { fakeLayout } from '../fakes/layout'
import { fakeClock, recordingRenderer } from './starmapHarness'

const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'german', language: 'en' })
const math = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
const regions = routeProgress(map, 'german').flatMap(({ rows }) => rows.map((p) => p.region.regionId))
const HERE = 'german-spelling-rules'
const at = regions.indexOf(HERE)
const stars = regionMembers(map, HERE)
const zone = (nebulaId: string): LayerTarget => ({ layer: 'nebula', nebulaId })
const starAt = (n: number): LayerTarget => ({ layer: 'star', nebulaId: HERE, unitId: stars[n].unitId })

let layout: ReturnType<typeof fakeLayout>
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)
const x = (element: Element | null | undefined) => Number(/translate\((-?[\d.e-]+)px/.exec((element as HTMLElement | null)?.style.transform ?? '')?.[1] ?? 0)
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** The layer a thing is on. */
const layer = (selector: string, way: 'in' | 'out') => $$(selector).map((each) => each.closest<HTMLElement>('[data-motion-swap]')).find((each) => each?.dataset.motionSwap === way)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  layout = fakeLayout({
    '[data-star-card]': [900, 90, 360, 400],
    '[data-starmap-top-tools], [data-starmap-top-tools] *': [1000, 16, 250, 120],
    '[data-starmap-top-where], [data-starmap-top-where] *': [24, 16, 300, 120],
    '[data-starmap-trail], [data-starmap-trail] *': [24, 16, 300, 40],
    '[data-constellation-nav], [data-constellation-nav] *': [300, 700, 120, 44],
    '[data-starmap-help-corner]': [24, 700, 46, 46],
    '[data-starmap-zoom]': [1210, 660, 46, 90],
    '[data-starmap-ground], [data-starmap-map-rows], [data-starmap-tree-sky]': [0, 0, 1280, 800],
    '[data-starmap-stage], [data-starmap-stage] canvas': [0, 0, 1280, 800],
    '[data-motion-copy]': [900, 90, 360, 400],
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

function show(target: LayerTarget, sky = map) {
  const clock = fakeClock()
  const onNavigate = vi.fn()
  const tree = (t: LayerTarget) => (
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky">
          <StarMapView map={sky} target={t} onNavigate={onNavigate} scheduler={clock} createRendererFor={() => recordingRenderer()} />
        </div>
      </MemoryRouter>
    </I18nextProvider>
  )
  const view = render(tree(target))
  act(() => clock.advance(3000))
  return {
    ...view,
    onNavigate,
    goTo: (t: LayerTarget) => {
      view.rerender(tree(t))
      act(() => clock.advance(20))
    },
  }
}

describe('another constellation', () => {
  it('the next one: heading and both names go left, as the picture does; back, right', async () => {
    const { goTo } = show(zone(HERE))
    expect(at).toBeGreaterThan(0)
    goTo(zone(regions[at + 1]))
    expect(layer('[data-region-heading]', 'in')!.querySelector('[data-region-heading]')).toHaveAttribute('data-region-heading', regions[at + 1])
    expect(x(layer('[data-region-heading]', 'in'))).toBeGreaterThan(0)
    for (const side of ['prev', 'next']) expect(x($(`[data-constellation-step="${side}"] [data-motion-swap="in"]`))).toBeGreaterThan(0)
    await pass(48)
    expect(x(layer('[data-region-heading]', 'out'))).toBeLessThan(0)
    await pass(800)
    expect($$('[data-region-heading]')).toHaveLength(1)
    goTo(zone(HERE))
    expect(x(layer('[data-region-heading]', 'in'))).toBeLessThan(0)
  })

  it('turned three times in a hurry: one heading, of the last', async () => {
    const { goTo, getAllByRole } = show(zone(HERE))
    for (const n of [1, 2, 3]) {
      goTo(zone(regions[at + n]))
      await pass(40)
      // To a screen reader there is ever only the one there now.
      expect(getAllByRole('heading', { level: 1 })).toHaveLength(1)
    }
    await pass(800)
    expect($$('[data-region-heading]').map((each) => each.dataset.regionHeading)).toEqual([regions[at + 3]])
  })

  it('the focus on its name stays on the name', () => {
    const { goTo } = show(zone(HERE))
    act(() => $('[data-starmap-index-button]')!.focus())
    goTo(zone(regions[at + 1]))
    expect(layer('[data-starmap-index-button]', 'in')).toContainElement(document.activeElement as HTMLElement)
  })

  it('a pager button keeps the focus while its name changes, and fades at the end of the row', async () => {
    const { goTo } = show(zone(regions[regions.length - 2]))
    const next = $('[data-constellation-step="next"]')!
    goTo(zone(regions[regions.length - 3]))
    expect($('[data-constellation-step="next"]')).toBe(next)
    await pass(800)
    goTo(zone(regions[regions.length - 1]))
    expect($('[data-constellation-step="next"]:not([data-motion-copy] *)')).toBeNull()
    expect($('[data-motion-copy] [data-constellation-step="next"]')).not.toBeNull()
    await pass(600)
    expect($('[data-motion-copy]')).toBeNull()
  })
})

describe('the star card', () => {
  const card = () => $('[data-star-card]:not([data-motion-copy])')
  const tools = () => $('[data-starmap-top-tools]')!

  it('opened by an address it just stands there', () => {
    show(starAt(0))
    expect(card()).not.toHaveAttribute('data-motion-moving')
    expect(card()!.style.clipPath).toBe('')
    expect($('[data-motion-copy]')).toBeNull()
  })

  it('opens from its own top edge while the stack fades: its state is there at once', async () => {
    const { goTo } = show(zone(HERE))
    goTo(starAt(0))
    expect(tools().hidden).toBe(true)
    expect(card()).toHaveAttribute('data-motion-moving')
    // Only its lower edge is on the way.
    expect(card()!.style.clipPath).toMatch(/^inset\(0px 0px \d/)
    expect(card()!.style.transform).toBe('')
    // The name of the constellation is at the left, over its ground, and stays (#859).
    expect($('[data-motion-copy] [data-starmap-tools-row]')).not.toBeNull()
    expect($('[data-motion-copy] [data-region-heading]')).toBeNull()
    expect(x(layer('[data-starmap-crumb-nebula]', 'in'))).toBeGreaterThan(0)
    await pass(1000)
    expect(card()!.style.clipPath).toBe('')
    expect(card()).not.toHaveAttribute('data-motion-moving')
    expect($('[data-motion-copy]')).toBeNull()
  })

  it('closes the other way round; gone at once for everyone', async () => {
    const { goTo } = show(starAt(0))
    goTo(zone(HERE))
    expect(card()).toBeNull()
    expect(tools().hidden).toBe(false)
    expect($$(`#${STAR_TITLE_ID}`)).toHaveLength(0)
    await pass(0)
    const copy = $('[data-motion-copy][data-star-card]')!
    expect(copy).toHaveAttribute('aria-hidden', 'true')
    await pass(48)
    expect(copy.style.clipPath).toMatch(/^inset\(/)
    expect(tools().style.opacity).toBe('0')
    expect(x(layer('[data-starmap-crumb-nebula]', 'out'))).toBeGreaterThan(0)
    await pass(1000)
    expect($('[data-motion-copy]')).toBeNull()
    expect($('[data-starmap-crumb-nebula]')).toBeNull()
    expect(tools().style.opacity).toBe('')
  })

  it('opened, closed and opened in a hurry: one card, one copy of the stack at most', async () => {
    const { goTo } = show(zone(HERE))
    for (let i = 0; i < 5; i += 1) {
      goTo(i % 2 === 0 ? starAt(0) : zone(HERE))
      await pass(50)
      for (const one of ['[data-region-heading]', '[data-constellation-dots]', '[data-starmap-help-button]']) expect($$(`[data-motion-copy] ${one}`).length).toBeLessThanOrEqual(1)
    }
    expect($$('[data-star-card]')).toHaveLength(1)
    await pass(1000)
    expect(card()!.style.clipPath).toBe('')
    expect($('[data-motion-copy]')).toBeNull()
  })

  it('another star, also while it is still opening: its words go by the order they are learned in', async () => {
    const { goTo } = show(zone(HERE))
    goTo(starAt(0))
    await pass(60)
    goTo(starAt(1))
    expect(x(card()!.querySelector('[data-motion-swap="in"]'))).toBeGreaterThan(0)
    expect($$(`#${STAR_TITLE_ID}`)).toHaveLength(1)
    await pass(1000)
    expect(card()!.querySelectorAll('[data-motion-swap]')).toHaveLength(1)
    goTo(starAt(0))
    expect(x(card()!.querySelector('[data-motion-swap="in"]'))).toBeLessThan(0)
  })

  it('Escape on the way in is heard at once', async () => {
    const { goTo, container, onNavigate } = show(zone(HERE))
    goTo(starAt(0))
    await pass(40)
    fireEvent.keyDown(container.querySelector('[data-starmap-stage]')!, { key: 'Escape' })
    expect(onNavigate).toHaveBeenLastCalledWith(zone(HERE))
  })
})

describe('the bottom of the stage, with the stack', () => {
  const copies = () => $$('[data-motion-copy]')

  it('a star opened: the help star goes as the stack does, the pager stays on the ground (#859); closed, it is there at once and fades in', async () => {
    const { goTo } = show(zone(HERE))
    expect(copies()).toHaveLength(0)
    goTo(starAt(0))
    // Nothing of them is left on the stage for a finger, a reader, or what makes room for them.
    for (const gone of ['[data-starmap-help-corner]', '[data-starmap-help-button]:not([data-motion-copy] *)']) expect($(gone)).toBeNull()
    expect($('[data-constellation-nav]')!.hidden).toBe(false)
    expect($('[data-motion-copy] [data-constellation-dots]')).toBeNull()
    expect($('[data-motion-copy] [data-starmap-help-button]')).not.toBeNull()
    for (const copy of copies()) {
      expect(copy).toHaveAttribute('aria-hidden', 'true')
      expect(copy).not.toHaveAttribute('data-canvas-keepout')
      expect(copy).not.toHaveAttribute('data-starmap-overlay')
    }
    await pass(400)
    expect(copies()).toHaveLength(0)
    goTo(zone(HERE))
    const back = $('[data-starmap-help-corner]')!
    expect(back.hidden).toBe(false)
    expect(back.style.opacity).toBe('0')
    await pass(900)
    expect(back.style.opacity).toBe('')
  })

  it('opened, closed, opened on the way: one of each at the most, and one help button', async () => {
    const { goTo } = show(zone(HERE))
    for (const to of [starAt(0), zone(HERE), starAt(0), zone(HERE)]) {
      goTo(to)
      await pass(48)
      expect($$('[data-constellation-dots]').length).toBeLessThanOrEqual(1)
    }
    await pass(900)
    expect(copies()).toHaveLength(0)
    expect($$('[data-starmap-help-button]')).toHaveLength(1)
    expect($$('[data-constellation-nav]')).toHaveLength(1)
  })
})

describe('from the whole map into a constellation, and out', () => {
  const still = () => $$('[data-starmap-overlay], [data-motion-swap]').map((each) => each.style.opacity)

  it('the name, the way back, the planet and the pager are there at once, the old ones only fade; nothing goes sideways', async () => {
    const { goTo } = show({ layer: 'map' })
    expect($('[data-motion-copy]')).toBeNull()
    expect(still().join('')).toBe('')
    goTo(zone(HERE))
    const old = $('[data-motion-copy] [data-subject-heading]')!.closest<HTMLElement>('[data-motion-copy]')!
    const fresh = $('[data-region-heading]')!.closest<HTMLElement>('[data-starmap-ground]')!
    expect(fresh.style.opacity).toBe('0')
    expect([fresh.style.transform, old.style.transform]).toEqual(['', 'none'])
    expect(old).toHaveAttribute('aria-hidden', 'true')
    expect($$('[data-starmap-map-link]')).toHaveLength(1)
    expect($$('[data-planet-toggle]:not([data-motion-copy] *)')).toHaveLength(1)
    expect($('[data-constellation-nav]')!.hidden).toBe(false)
    expect($('[data-starmap-zoom]')).toBeNull()
    await pass(900)
    expect($('[data-motion-copy]')).toBeNull()
    expect($$('[data-region-heading]')).toHaveLength(1)
    expect($('[data-subject-heading]')).toBeNull()
  })

  const grounds = [['German', map, HERE], ['mathematics', math, 'math-circles-similarity-trig']] as const

  it.each(grounds)('the ground is there at once, and going out it goes as a copy (%s)', async (_, sky, here) => {
    const { goTo } = show({ layer: 'map' }, sky)
    goTo(zone(here))
    expect($$('[data-region-surface]')).toHaveLength(1)
    expect($('[data-motion-copy] [data-region-surface]')).toBeNull()
    // Between the map that goes and the ground that comes: the sky, not the canvas with its own drawing of it.
    expect($('[data-starmap-tree-sky]:not([data-motion-copy])')!.hidden).toBe(false)
    await pass(900)
    goTo({ layer: 'map' })
    expect($$('[data-region-surface]')).toHaveLength(1)
    expect($('[data-region-surface]')!.closest('[data-motion-copy]')).toHaveAttribute('aria-hidden', 'true')
    await pass(900)
    expect($('[data-region-surface]')).toBeNull()
  })

  it.each(grounds)('in and out in a hurry: one ground at the most, and none is left (%s)', async (_, sky, here) => {
    const { goTo } = show({ layer: 'map' }, sky)
    for (const to of [zone(here), { layer: 'map' }, zone(here), { layer: 'map' }] as LayerTarget[]) {
      goTo(to)
      await pass(40)
      expect($$('[data-region-surface]').length).toBeLessThanOrEqual(1)
    }
    await pass(1200)
    expect($('[data-motion-copy], [data-region-surface], [data-region-heading]')).toBeNull()
  })

  it('a constellation opened by its address has no entrance', () => {
    show(zone(HERE))
    expect($('[data-motion-copy]')).toBeNull()
    expect(still().join('')).toBe('')
  })
})
