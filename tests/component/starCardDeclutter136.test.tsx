/**
 * Card 136 follow-up: the star map with a star's card open was too busy.
 *
 * 1. No learning order strip: the glow on a star says which to learn.
 * 2. "Best learned first" no longer says "· all lit": each row's star glyph
 *    shows lit or not (the map's own StarGlyph), and its link name says the
 *    state for a screen reader.
 * 3. The constellation's name is not repeated in the card: no "Gemini · …"
 *    line under the title and no "Back to …" row, on a wide card or in a
 *    phone's sheet. The trail's constellation crumb, at the top on both, is
 *    the way back (Escape too).
 * 4. On a wide stage the top right's stack (where you are / the subject
 *    switch, the status chip) folds away while a
 *    card is open, so the card takes the right column; it comes back when the
 *    card closes. The card scrolls as one, no scroll region inside it. A card
 *    opened from inside that stack (a star picked in the search) takes
 *    the focus the hidden control had, and gives it back when it closes.
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { shortNameOf, subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { pathForTarget, type LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import type { KnowledgeMapResponse } from '@/types/practice'
import { fakeClock, recordingRenderer } from './starmapHarness'

function mathSky(): StarMap {
  const map = demoClusterMap('en')
  const response: KnowledgeMapResponse = {
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: map.stars as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  }
  return projectStarMap(response, { subjectId: 'math', language: 'en' })
}

const germanSky = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'german', language: 'en' })

function Where() {
  const { pathname } = useLocation()
  return <output data-where>{pathname}</output>
}

function show(map: StarMap, target: LayerTarget, width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
  const clock = fakeClock()
  const onNavigate = vi.fn()
  const tree = (t: LayerTarget) => (
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[pathForTarget('math', t)]}>
        <div data-surface="sky" className="flex">
          <StarMapView map={map} target={t} onNavigate={onNavigate} scheduler={clock} createRendererFor={() => recordingRenderer()} />
        </div>
        <Where />
      </MemoryRouter>
    </I18nextProvider>
  )
  const view = render(tree(target))
  act(() => clock.advance(20))
  const goTo = (t: LayerTarget) => {
    view.rerender(tree(t))
    act(() => clock.advance(20))
  }
  return { ...view, clock, onNavigate, goTo, where: () => view.container.querySelector('[data-where]')!.textContent }
}

/** A star with prerequisites both lit and not lit in the sky, if there is one; else any with prerequisites. */
function starWithPrerequisites(map: StarMap) {
  const byId = new Map(map.stars.map((s) => [s.unitId, s]))
  const before = (unitId: string) => map.prerequisites.filter((p) => p.to === unitId).map((p) => byId.get(p.from)).filter((s) => s !== undefined)
  const mixed = map.stars.find((s) => {
    const list = before(s.unitId)
    return list.some((b) => b.state === 'lit') && list.some((b) => b.state !== 'lit')
  })
  return mixed ?? map.stars.find((s) => before(s.unitId).length > 0)!
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => vi.restoreAllMocks())

describe('the star map with a card open says each thing once (card 136 follow-up)', () => {
  // 2026-12-22：先学哪颗由光晕说，近景里没有学习顺序条；底部没有换星座的导航（#859）。
  it('a constellation close up has no learning order strip and no bar to other constellations', () => {
    for (const [sky, nebulaId] of [[mathSky, 'math-counting-to-1000'], [germanSky, 'german-reading']] as const) {
      const { container, unmount } = show(sky(), { layer: 'nebula', nebulaId }, 1280, 800)
      expect(container.querySelector('[data-region-heading]')).not.toBeNull()
      expect(container.querySelector('[data-learning-order], [data-constellation-nav]')).toBeNull()
      unmount()
    }
    for (const locale of [de, en, fr, it_]) {
      expect(locale.shell137).not.toHaveProperty('orderNote')
      expect(locale.shell137).not.toHaveProperty('allLit')
      expect(locale.nav).not.toHaveProperty('backToNebula')
    }
  })

  it('"Best learned first" shows lit with each row’s glyph and names the state, without "all lit"', () => {
    const map = mathSky()
    const star = starWithPrerequisites(map)
    const { container } = show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, 1280, 800)
    const heading = container.querySelector<HTMLElement>('#starmap-star-prerequisites')!
    expect(heading.textContent).toBe(en.star.prerequisites)
    const rows = [...container.querySelectorAll<HTMLAnchorElement>('#starmap-star-prerequisites ~ ul a[data-relation-star]')]
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const other = map.stars.find((s) => s.unitId === row.dataset.relationStar)!
      // The glyph is the map's: lit draws the gold sparkle, anything else its dim look.
      const glyph = row.querySelector<HTMLElement>('[data-glyph-state]')!
      expect(glyph.dataset.glyphState === 'lit').toBe(other.state === 'lit')
      // Not colour alone: the link's name carries the state.
      expect(row.getAttribute('aria-label')).toBe(`${other.name}, ${en.state[other.state]}`)
    }
    expect(container.querySelector('[data-star-card]')!.textContent).not.toMatch(/all lit/i)
  })

  it('a wide card has no subtitle and no back row; the trail’s constellation crumb goes back', () => {
    const map = mathSky()
    const star = map.stars.find((s) => s.nebulaId === 'math-counting-to-1000')!
    const nebula = map.nebulae.find((n) => n.topicId === star.nebulaId)!
    const { container, where } = show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, 1280, 800)
    const card = container.querySelector<HTMLElement>('[data-star-card]')!
    expect(card.querySelector('[data-star-back], [data-star-belongs]')).toBeNull()
    expect(card.textContent).not.toContain(nebula.name)
    const crumb = container.querySelector<HTMLAnchorElement>('[data-starmap-crumb-nebula]')!
    // 卡 143：路径上的星座名写短名，全名在 title 里。
    expect(crumb.textContent).toBe(shortNameOf(nebula))
    expect(crumb.getAttribute('title')).toBe(nebula.name)
    const nebulaPath = pathForTarget(subjectOfNebula(map, nebula.topicId), { layer: 'nebula', nebulaId: nebula.topicId })
    expect(crumb.getAttribute('href')).toBe(nebulaPath)
    act(() => {
      fireEvent.click(crumb)
    })
    expect(where()).toBe(nebulaPath)
  })

  it('a phone’s sheet has no back row either; the crumb is at the top', () => {
    const map = mathSky()
    const star = map.stars.find((s) => s.nebulaId === 'math-counting-to-1000')!
    const { container } = show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, 390, 844)
    const sheet = container.querySelector<HTMLElement>('[data-star-sheet]')!
    expect(sheet).not.toBeNull()
    expect(sheet.querySelector('[data-star-back]')).toBeNull()
    const crumb = container.querySelector<HTMLElement>('[data-starmap-crumb-nebula]')!
    expect(crumb.closest('[data-starmap-phone-top]')).not.toBeNull()
  })

  it.each([['math', mathSky, 'math-counting-to-1000'], ['german', germanSky, 'german-reading']] as const)('folds the top right stack away while a wide card is open, and the card scrolls as one (%s)', (_, sky, nebulaId) => {
    const map = sky()
    const star = map.stars.find((s) => s.nebulaId === nebulaId)!
    const open = show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, 1280, 800)
    const tools = open.container.querySelector<HTMLElement>('[data-starmap-top-tools]')!
    expect(tools.hidden).toBe(true)
    const card = open.container.querySelector<HTMLElement>('[data-star-card]')!
    expect(card.className).toContain('overflow-y-auto')
    expect(card.querySelector('[class*="overflow-y-auto"], [class*="overflow-auto"]')).toBeNull()
    open.unmount()
    vi.restoreAllMocks()

    const closed = show(map, { layer: 'nebula', nebulaId: star.nebulaId }, 1280, 800)
    expect(closed.container.querySelector('[data-star-card]')).toBeNull()
    // #873: no zoom buttons in a constellation, and no way back while the whole of it is on screen.
    expect(closed.container.querySelector('[data-starmap-zoom], [data-starmap-whole]')).toBeNull()
    // On the planet's ground (#859) the name stands at the left, over the sky, and stays with a card open.
    const heading = closed.container.querySelector('[data-starmap-top-where] [data-region-heading]')
    expect(heading).not.toBeNull()
    // No list of constellations on a planet's own map, by the name or in the tools row.
    expect(closed.container.querySelector('[data-starmap-index-button]')).toBeNull()
    expect(closed.container.querySelector<HTMLElement>('[data-starmap-top-tools]')!.hidden).toBe(false)
  })

  describe('the focus, when the stack folds away under it', () => {
    function openFromStack(drop: boolean) {
      const map = mathSky()
      const star = map.stars.find((s) => s.nebulaId === 'math-counting-to-1000')!
      const view = show(map, { layer: 'nebula', nebulaId: star.nebulaId }, 1280, 800)
      const tools = view.container.querySelector<HTMLElement>('[data-starmap-top-tools]')!
      // The planet and its ▾ (the other subjects).
      const control = tools.querySelector<HTMLElement>('button')!
      expect(control).not.toBeNull()
      act(() => control.focus())
      expect(control).toHaveFocus()
      // A browser drops the focus of a control as it is hidden; jsdom keeps it. Both are covered.
      if (drop) act(() => control.blur())
      view.goTo({ layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
      return { ...view, star, tools, control }
    }

    for (const drop of [false, true]) {
      it(`goes to the card, not the page, when the control it was on is hidden${drop ? ' (and already dropped)' : ''}`, () => {
        const { container, tools } = openFromStack(drop)
        expect(tools.hidden).toBe(true)
        expect(container.querySelector('[data-star-card]')).toHaveFocus()
        expect(document.activeElement).not.toBe(document.body)
      })
    }

    it('goes back to that control when the card closes and the stack is back', () => {
      const { container, star, tools, control, goTo } = openFromStack(false)
      expect(container.querySelector('[data-star-card]')).toHaveFocus()
      goTo({ layer: 'nebula', nebulaId: star.nebulaId })
      expect(tools.hidden).toBe(false)
      expect(control).toHaveFocus()
    })

    it('leaves the focus alone when the card is opened from elsewhere', () => {
      const map = mathSky()
      const star = map.stars.find((s) => s.nebulaId === 'math-counting-to-1000')!
      const view = show(map, { layer: 'nebula', nebulaId: star.nebulaId }, 1280, 800)
      const stage = view.container.querySelector<HTMLElement>('[data-starmap-stage]')!
      act(() => stage.focus())
      view.goTo({ layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
      expect(stage).toHaveFocus()
    })
  })
})

// An open knowledge point gave the page two h1: the map's and the card's
// (#994). The card's title is an h2 under the map's heading.
describe('an open knowledge point’s headings', () => {
  it.each([
    ['a wide card', 1280, 800, '[data-star-card]'],
    ['a phone’s sheet', 390, 844, '[data-star-sheet]'],
  ])('%s names the star in an h2, and the page keeps one h1', (_, width, height, selector) => {
    const map = mathSky()
    const star = map.stars.find((s) => s.nebulaId === 'math-counting-to-1000')!
    const { container } = show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, width, height)
    const title = container.querySelector<HTMLElement>(`${selector} #starmap-star-title`)!
    expect(title.tagName).toBe('H2')
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  // A star whose constellation is not in the region table lands on no ground,
  // and had no h1 left: on a phone the map draws none at that level, and on a
  // wide screen the stack that holds the constellation's folds away under the
  // card. Only headings not folded away count.
  const shownH1s = (container: HTMLElement) => [...container.querySelectorAll('h1')].filter((h1) => !h1.closest('[hidden]'))
  const offTable = (sky: StarMap, topicId: string): StarMap => ({
    ...sky,
    nebulae: sky.nebulae.map((n) => (n.topicId === topicId ? { ...n, topicId: 'fractions' } : n)),
    stars: sky.stars.map((s) => (s.nebulaId === topicId ? { ...s, nebulaId: 'fractions' } : s)),
  })
  it.each([
    ['a wide card', 1280, 800],
    ['a phone’s sheet', 390, 844],
  ])('%s keeps one shown h1, also for a star off the region table', (_, width, height) => {
    const sky = mathSky()
    const star = sky.stars.find((s) => s.nebulaId === 'math-counting-to-1000')!
    for (const map of [sky, offTable(sky, star.nebulaId)]) {
      const { container, unmount } = show(map, { layer: 'star', nebulaId: map === sky ? star.nebulaId : 'fractions', unitId: star.unitId }, width, height)
      expect(container.querySelector('#starmap-star-title')!.textContent).toBe(star.name)
      expect(shownH1s(container)).toHaveLength(1)
      unmount()
    }
  })

  it('puts the card’s sections under its title, as h3', () => {
    const map = mathSky()
    const star = starWithPrerequisites(map)
    const { container } = show(map, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, 1280, 800)
    expect(container.querySelector('#starmap-star-prerequisites')!.tagName).toBe('H3')
  })
})
