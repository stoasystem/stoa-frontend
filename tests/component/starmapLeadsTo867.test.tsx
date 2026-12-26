/*
 * What a picked constellation leads to (#867) and what it is tied to in the
 * other subject (#868), on the subject's constellation tree.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { HINT_HEIGHT } from '@/features/starmap/components/TreeLinks'
import { regionById, regionOfUnit, regionsOf } from '@/features/starmap/constellation/regions'
import { directNeeds } from '@/features/starmap/fold/dependencies'
import { EDGE_HINT, placeHints } from '@/features/starmap/fold/edgeHints'
import { crossSubjectLinks, leadsTo } from '@/features/starmap/fold/leadsTo'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { crossSubjectPrerequisites, type Sky } from '@/features/starmap/model/starMap'
import { routesOf } from '@/features/starmap/routes/subjectRoutes'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { onEveryRoute, showRouteOf } from './starmapTreeRoutes'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => vi.restoreAllMocks())

type Subject = 'math' | 'physics'
const NAMES = { math: 'Mathematics', physics: 'Physics' }
const mapFor = (subject: Subject, year = 9) => projectStarMap(withDemoYears(demoKnowledgeMap(1000), year), { subjectId: subject, language: 'en' })

const needsOf = (id: string): readonly string[] => {
  const horizon = DEMO_HORIZON_CHAPTERS.find((h) => h.chapterId === id)
  if (horizon) return horizon.zoneIds
  const region = regionById(id)
  return region ? [...(region.parent ? [region.parent] : []), ...region.also] : []
}

function draw({ subject = 'math', wide = true, height = wide ? 482 : 468, ...props }: { subject?: Subject; wide?: boolean; height?: number } & Partial<Parameters<typeof ConstellationTree>[0]> = {}) {
  const onAcross = vi.fn()
  const map = mapFor(subject)
  const tree = (more: Partial<Parameters<typeof ConstellationTree>[0]> = {}) => (
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
        <ConstellationTree map={map} subjectId={subject} subjectName={NAMES[subject]} wide={wide} width={wide ? 1280 : 375} top={0} bottom={height} reducedMotion onOpen={vi.fn()} onAcross={onAcross} {...props} {...more} />
      </MapExtrasValue>
    </I18nextProvider>
  )
  const { rerender } = render(tree())
  return { onAcross, again: (more: Partial<Parameters<typeof ConstellationTree>[0]>) => rerender(tree(more)) }
}

const all = (selector: string, attribute: string) => [...document.querySelectorAll(selector)].map((e) => e.getAttribute(attribute)!)
const node = (id: string) => document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)!
const pickOne = (id: string) => {
  showRouteOf(id)
  fireEvent.click(node(id))
}

describe('what a constellation leads to (#867)', () => {
  // Picks every constellation there is: four runs, each with time to spare on a busy machine.
  it.each([[true, false], [true, true], [false, false], [false, true]])('names every first-hop end of every constellation of mathematics, with one line to it (wide: %s, unfolded: %s)', { timeout: 40_000 }, (wide, unfolded) => {
    draw({ wide })
    // Folded away, a constellation can still be led to; unfolded, every one can be picked.
    const drawnFolded = new Set(
      onEveryRoute(() => {
        const ids = all('[data-tree-node]', 'data-tree-node')
        if (unfolded) fireEvent.click(document.querySelector('[data-tree-foundations]')!)
        return ids
      }).flat(),
    )
    const ids = [...regionsOf('math').map((r) => r.regionId), ...DEMO_HORIZON_CHAPTERS.map((h) => h.chapterId)]
    let checked = 0
    for (const id of regionsOf('math').map((r) => r.regionId)) {
      if (!unfolded && !drawnFolded.has(id)) continue
      pickOne(id)
      expect(node(id), id).not.toBeNull()
      // A phone's card names them all: nothing floats over the sky.
      if (!wide) expect(document.querySelector('[data-tree-hint], [data-tree-hints], [data-tree-hint-line]'), id).toBeNull()
      // On its route also what it leads to there straight, though another route has a longer way round.
      const own = routesOf('math').find((route) => route.regionIds.includes(id))!.regionIds
      const expected = [...new Set([...leadsTo(id, ids, needsOf), ...leadsTo(id, own, (at) => needsOf(at).filter((need) => own.includes(need)))])]
      // On its own route in the list, on another in a sentence (#859).
      const elsewhere = all('[data-tree-leads-elsewhere]', 'data-tree-leads-elsewhere')
      expect([...all('[data-tree-leads]', 'data-tree-leads').filter((lead) => ids.includes(lead)), ...elsewhere].sort(), id).toEqual([...expected].sort())
      for (const lead of expected) {
        expect(document.querySelector(`[data-tree-leads="${lead}"], [data-tree-leads-elsewhere="${lead}"]`)!.textContent!.trim(), `${id} > ${lead}`).not.toBe('')
        checked += 1
        if (elsewhere.includes(lead)) expect(document.querySelector(`[data-tree-out="${lead}"], [data-tree-branch="${lead}"]`), `${id} > ${lead}`).toBeNull()
        if (!node(lead)) continue
        expect(document.querySelector(`[data-tree-name="${lead}"]`)!.textContent!.trim(), `${id} > ${lead}`).not.toBe('')
        expect(node(lead).closest('li')).not.toHaveAttribute('data-tree-faded')
        // One line for the relation, whichever way it is drawn.
        const lines = document.querySelectorAll(`[data-tree-out="${lead}"][data-tree-from="${id}"], [data-tree-branch="${lead}"][data-tree-from="${id}"], [data-tree-branch="${id}"][data-tree-from="${lead}"]`)
        expect(lines, `${id} > ${lead}`).toHaveLength(1)
      }
      fireEvent.keyDown(window, { key: 'Escape' })
    }
    expect(checked).toBeGreaterThan(unfolded ? 20 : 10)
  })

  it('leads from Exponentials & logs to Sine & cosine, and from there to the horizon chapter', async () => {
    draw()
    pickOne('math-exponentials')
    const list = screen.getByRole('group', { name: 'Leads to' })
    await userEvent.click(within(list).getByRole('button', { name: 'Leads to: Sine & cosine' }))
    expect(document.querySelector('[data-tree-card="math-trig-functions"]')).not.toBeNull()
    expect(node('math-trig-functions')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Leads to: Fourier analysis' })).toBeInTheDocument()
  })

  it('tells the way out from the way in by its shape: a whole line with an arrowhead, never gold', () => {
    draw()
    pickOne('math-trig-functions')
    const out = document.querySelector('[data-tree-out="horizon-math-fourier-analysis"]')!
    expect(out.querySelector('.starmap-tree-way-out')).not.toBeNull()
    expect(out.querySelector('.starmap-tree-way-out-head')).not.toBeNull()
    expect(out.querySelector('.starmap-tree-route, .starmap-tree-route-walked')).toBeNull()
    expect(document.querySelectorAll('[data-tree-branch="math-trig-functions"] .starmap-tree-way-out-head')).toHaveLength(0)
  })

  it('at the keyboard: the card’s lines are reached with Tab and followed with Enter', async () => {
    draw()
    pickOne('math-circles-similarity-trig')
    const line = document.querySelector<HTMLElement>('[data-tree-leads="math-dot-product"]')!
    document.querySelector<HTMLElement>('[data-tree-open]')!.focus()
    for (let i = 0; i < 10 && document.activeElement !== line; i += 1) await userEvent.tab()
    expect(line).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(document.querySelector('[data-tree-card="math-dot-product"]')).not.toBeNull()
  })

  it('unfolds the Foundations for one folded away', async () => {
    draw({ pick: { id: 'math-times-divide', at: 1 } })
    await waitFor(() => expect(document.querySelector('[data-tree-card="math-times-divide"]')).not.toBeNull())
    expect(document.querySelector('[data-tree-foundations]')).toHaveAttribute('aria-expanded', 'true')
  })

  it('points to an end scrolled out of sight, and scrolls to it', () => {
    const scrollTo = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo })
    try {
      draw({ height: 200 })
      const scroller = document.querySelector<HTMLElement>('[data-tree-scroll]')!
      const y = (id: string) => parseFloat(node(id).closest('li')!.style.top)
      scroller.scrollTop = y('math-circles-similarity-trig') - 60
      pickOne('math-circles-similarity-trig')
      expect(y('math-dot-product')).toBeLessThan(scroller.scrollTop - 60)
      const up = document.querySelector<HTMLElement>('[data-tree-hint="math-dot-product"]')!
      expect(up).toHaveAccessibleName('Leads to: Dot product & distances')
      expect(up).toHaveAttribute('data-tree-hint-way', 'up')
      expect(up).toHaveTextContent('Dot product & distances')
      fireEvent.click(up)
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }))
      expect(scrollTo.mock.lastCall![0].top).toBeLessThan(y('math-dot-product'))
      // In sight now: no hint for it any more.
      scroller.scrollTop = scrollTo.mock.lastCall![0].top
      fireEvent.scroll(scroller)
      expect(document.querySelector('[data-tree-hint="math-dot-product"]')).toBeNull()
      // Its planet's middle at the very edge, its name whole below: still in sight. Gone past its name: not.
      scroller.scrollTop = y('math-dot-product')
      fireEvent.scroll(scroller)
      expect(document.querySelector('[data-tree-hint="math-dot-product"]')).toBeNull()
      scroller.scrollTop = y('math-dot-product') + 60
      fireEvent.scroll(scroller)
      expect(document.querySelector('[data-tree-hint="math-dot-product"]')).not.toBeNull()
      expect(document.querySelector('[data-tree-card="math-circles-similarity-trig"]')).not.toBeNull()
    } finally {
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo
    }
  })
})

describe('across subjects (#868)', () => {
  it('the preview’s sky carries prerequisites between mathematics and physics, trigonometric functions to waves among them', () => {
    const map = mapFor('physics')
    const edges = crossSubjectPrerequisites(map as unknown as Sky)
    expect(edges).toContainEqual({ from: 'gleichungen-trigonometrische-funktionen', to: 'physik-mechanik-mechanische-wellen' })
    expect(edges.length).toBeGreaterThanOrEqual(28)
    for (const { from, to } of edges) expect([regionOfUnit(from)?.subjectId ?? 'math', regionOfUnit(to)?.subjectId ?? 'physics']).toEqual(['math', 'physics'])
  })

  it('gathers them by constellation, leaves out what another of the same subject builds on, whatever order they come in', () => {
    const map = mapFor('physics')
    const { before, after } = crossSubjectLinks(map)
    expect(before.get('physics-waves-sound-light')).toEqual(['math-trig-functions'])
    expect(after.get('math-trig-functions')).toContain('physics-waves-sound-light')
    expect(crossSubjectLinks({ ...map, prerequisites: [...map.prerequisites].reverse() }).before.get('physics-heat')).toEqual(before.get('physics-heat'))
    for (const [id, list] of before) expect(directNeeds(id, (at) => (at === id ? list : needsOf(at)))).toEqual(list)
  })

  it('counts the other subject’s constellations under a horizon chapter, and is empty without any edge', () => {
    const horizon = { chapterId: 'horizon-physics-signals', subjectId: 'physics', zoneIds: ['physics-ac-radio', 'math-sequences'] }
    const none = { stars: mapFor('math').stars, prerequisites: [] }
    expect(crossSubjectLinks(none, [horizon]).after.get('math-sequences')).toEqual(['horizon-physics-signals'])
    expect(crossSubjectLinks(none).before.size).toBe(0)
  })

  it('names the mathematics under Waves & light in the card and at the edge, each the way there', async () => {
    const { onAcross } = draw({ subject: 'physics' })
    pickOne('physics-waves-sound-light')
    const line = document.querySelector<HTMLElement>('[data-tree-needs="math-trig-functions"]')!
    expect(line).toHaveTextContent('Sine & cosine')
    expect(line).toHaveTextContent('Mathematics')
    const hint = document.querySelector<HTMLElement>('[data-tree-hint="math-trig-functions"]')!
    expect(hint).toHaveAccessibleName('Builds on: Sine & cosine, Mathematics')
    await userEvent.click(line)
    await userEvent.click(hint)
    expect(onAcross.mock.calls).toEqual([
      ['math', 'math-trig-functions'],
      ['math', 'math-trig-functions'],
    ])
  })

  it('names the physics Sine & cosine leads to, on a phone too', () => {
    for (const wide of [true, false]) {
      draw({ wide })
      pickOne('math-trig-functions')
      expect(document.querySelector('[data-tree-leads="physics-waves-sound-light"]')).toHaveAccessibleName('Leads to: Waves & light, Physics')
      cleanup()
    }
  })

  it('joins the hint to the picked planet with a line in, on the ground under the tree', () => {
    draw({ subject: 'physics' })
    pickOne('physics-waves-sound-light')
    const hint = document.querySelector<HTMLElement>('[data-tree-hint="math-trig-functions"]')!
    expect(parseFloat(hint.style.top)).toBeGreaterThanOrEqual(482)
    const line = document.querySelector('[data-tree-hint-line="math-trig-functions"] path')!
    expect(line).toHaveClass('starmap-tree-route')
    expect(line.getAttribute('d')).toMatch(/^M.+L/)
    // What it leads to has no such line.
    expect(document.querySelectorAll('[data-tree-hint-line]')).toHaveLength(1)
  })

  it('has one hint for several of the other subject, with their number and a way out to it, that goes to its map and picks none', async () => {
    const { onAcross } = draw()
    // Scrolled to where the top edge is free; where the tree opens follows the next step.
    document.querySelector('[data-tree-scroll]')!.scrollTop = 120
    pickOne('math-trig-functions')
    expect(document.querySelectorAll('[data-tree-hint-way="across"]')).toHaveLength(1)
    const hint = document.querySelector<HTMLElement>('[data-tree-hint="leads:physics"]')!
    expect(hint).toHaveTextContent('Leads to · Physics (3)')
    expect(hint).toHaveAccessibleName('Leads to: 3 constellations in Physics')
    // Along the top edge: its first row, or the next where a name is in the way.
    expect([0, 1].map((row) => `${EDGE_HINT.inset + row * (HINT_HEIGHT + EDGE_HINT.gap)}px`)).toContain(hint.style.top)
    expect(document.querySelector('[data-tree-hint-line="leads:physics"] .starmap-tree-way-out')!.getAttribute('d')).toMatch(/^M.+L/)
    await userEvent.click(hint)
    expect(onAcross.mock.calls).toEqual([['physics']])
    // Each by its name is in the card.
    expect(all('[data-tree-leads^="physics-"]', 'data-tree-leads')).toHaveLength(3)
  })

  it.each([[true], [false]])('lists what it builds on before what it leads to (wide: %s)', (wide) => {
    draw({ wide })
    pickOne('math-trig-functions')
    expect(within(document.querySelector<HTMLElement>('[data-tree-card]')!).getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual(['Builds on', 'Leads to'])
  })

  it('picks the one asked for once its subject’s map is up, once; a pick does not follow to another subject', () => {
    const onPickTaken = vi.fn()
    const { again } = draw({ onPickTaken })
    pickOne('math-trig-functions')
    const pick = { id: 'physics-waves-sound-light', at: 7 }
    again({ pick })
    expect(onPickTaken).not.toHaveBeenCalled()
    again({ pick, map: mapFor('physics'), subjectId: 'physics', subjectName: 'Physics' })
    expect(onPickTaken).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-tree-card="physics-waves-sound-light"]')).not.toBeNull()
    again({ pick: null, map: mapFor('math') })
    expect(document.querySelector('[data-tree-card], [data-tree-faded]')).toBeNull()
  })
})

describe('where the hints stand', () => {
  const stage = { width: 400, height: 300, left: 10, right: 60 }
  const want = (id: string, edge: 'top' | 'bottom', x = 200) => ({ id, edge, x, width: 120, height: 34 })

  it('stands them along their edge, apart, inside the stage', () => {
    const placed = placeHints([want('a', 'top'), want('b', 'top'), want('c', 'bottom')], stage, [])
    expect(placed.get('a')!.top).toBe(EDGE_HINT.inset)
    expect(placed.get('c')!.top + 34).toBe(300 - EDGE_HINT.inset)
    const [a, b] = [placed.get('a')!, placed.get('b')!]
    expect(Math.abs(a.left - b.left) >= 120 || Math.abs(a.top - b.top) >= 34).toBe(true)
    for (const box of placed.values()) {
      expect(box.left).toBeGreaterThanOrEqual(10)
      expect(box.left + box.width).toBeLessThanOrEqual(340)
    }
  })

  it('keeps off what must stay seen', () => {
    const box = { left: 120, top: 0, width: 160, height: 60 }
    const at = placeHints([want('a', 'top')], stage, [{ box, weight: 900 }]).get('a')!
    expect(at.left >= 280 || at.left + 120 <= 120 || at.top >= 60).toBe(true)
  })
})
