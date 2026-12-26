/*
 * The card of a picked constellation, over the whole demo sky (stoa-frontend#875):
 * every subject, four languages, a wide stage and a phone's, every constellation
 * picked. It stands over none of what the picked one is tied to, their names or
 * their lines, nor in the strip of the map's own buttons. Widths here are the
 * tree's estimate; a real browser's were scanned by hand (the pull request says how).
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree, TREE } from '@/features/starmap/components/ConstellationTree'
import { cardHeight, inSight, placeCard, scrollStops } from '@/features/starmap/fold/cardPlace'
import { hintLine } from '@/features/starmap/fold/edgeHints'
import { cross } from '@/features/starmap/fold/flightPaths'
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { ORBIT } from '@/features/starmap/fold/orbitLayout'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { onEveryRoute } from './starmapTreeRoutes'

afterAll(async () => {
  await i18n.changeLanguage('en')
})

const SUBJECTS = ['math', 'physics', 'german', 'english'] as const
const LANGUAGES = ['en', 'de', 'fr', 'it'] as const
/** The tree's stage in a window of 1440 x 900 and of 375 x 812. */
const STAGES = { wide: { width: 1440, height: 582 }, phone: { width: 375, height: 468 } } as const
type Rect = { left: number; right: number; top: number; bottom: number }

function draw(subjectId: string, language: (typeof LANGUAGES)[number], size: keyof typeof STAGES) {
  const map = projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId, language })
  const { width, height } = STAGES[size]
  return render(
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
        <ConstellationTree map={map} subjectId={subjectId} subjectName={subjectId} wide={size === 'wide'} width={width} top={0} bottom={height} reducedMotion onOpen={vi.fn()} onAcross={vi.fn()} />
      </MapExtrasValue>
    </I18nextProvider>,
  ).container
}

/** Every planet and every name as drawn, by id; the Foundations station too. */
function drawnIn(container: HTMLElement): Map<string, Rect[]> {
  const breaks = [...container.querySelectorAll('mask rect')].slice(1)
  const all = new Map(
    [...container.querySelectorAll<HTMLElement>('li[data-tree-band]')].map((li, i): [string, Rect[]] => {
      const of = (key: string) => Number(breaks[i].getAttribute(key))
      const side = parseFloat(li.style.width)
      const [x, y] = [parseFloat(li.style.left) + side / 2, parseFloat(li.style.top) + side / 2]
      const r = of('y') - ORBIT.nameGap - y
      return [li.querySelector('[data-tree-node]')!.getAttribute('data-tree-node')!, [
        { left: x - r, right: x + r, top: y - r, bottom: y + r },
        { left: of('x'), right: of('x') + of('width'), top: of('y'), bottom: of('y') + of('height') },
      ]]
    }),
  )
  const glyph = container.querySelector('[data-tree-foundations]')?.parentElement
  if (glyph) {
    const [left, top] = [parseFloat(glyph.style.left), parseFloat(glyph.style.top)]
    all.set(FOUNDATIONS, [{ left, right: left + 2 * TREE.station.r, top, bottom: top + 2 * TREE.station.r }])
  }
  return all
}

const meet = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const pointsOf = (d: string) => d.slice(1).split('L').map((pair) => pair.split(' ').map(Number))

/** The picked one and what it is tied to straight (but for the ground), and the lines between. */
function tiedTo(container: HTMLElement, id: string, drawn: ReadonlyMap<string, Rect[]>) {
  const lines = [...container.querySelectorAll(`[data-tree-out], [data-tree-branch="${id}"]`)].filter((line) => !line.hasAttribute('data-tree-back'))
  const ends = lines.map((line) => line.getAttribute('data-tree-out') ?? line.getAttribute('data-tree-from')!)
  return { ids: [...new Set([id, ...ends.filter((end) => drawn.has(end))])], paths: lines.map((line) => line.querySelector('path')!.getAttribute('d')!) }
}

describe('the card of a picked constellation covers nothing it is tied to (#875)', () => {
  it.each(LANGUAGES.flatMap((language) => SUBJECTS.map((subject) => [language, subject] as const)))('wide, %s, %s', { timeout: 60_000 }, async (language, subject) => {
    await i18n.changeLanguage(language)
    const container = draw(subject, language, 'wide')
    const bad: string[] = []
    let cards = 0
    onEveryRoute(() => {
      const drawn = drawnIn(container)
      for (const id of drawn.keys()) {
        const node = container.querySelector(`[data-tree-node="${id}"]`)
        if (!node) continue
        fireEvent.click(node)
        const card = container.querySelector<HTMLElement>('[data-tree-card]')
        if (card) {
          cards += 1
          const [left, top] = [parseFloat(card.style.left), parseFloat(card.style.top)]
          const box = { left, top, right: left + parseFloat(card.style.width), bottom: top + parseFloat(card.style.height) }
          const { ids, paths } = tiedTo(container, id, drawn)
          for (const one of ids) if (drawn.get(one)?.some((rect) => meet(rect, box))) bad.push(`${id}: over ${one}`)
          for (const d of paths) if (pointsOf(d).some(([x, y]) => x > box.left && x < box.right && y > box.top && y < box.bottom)) bad.push(`${id}: over a line`)
          // The lighthouse, carousel and zoom buttons stand in this strip.
          if (box.right > STAGES.wide.width - TREE.wide.right) bad.push(`${id}: in the buttons' strip`)
        }
        fireEvent.keyDown(window, { key: 'Escape' })
      }
    }, container)
    expect(bad).toEqual([])
    expect(cards).toBeGreaterThan(5)
    cleanup()
  })

  it.each(LANGUAGES.flatMap((language) => SUBJECTS.map((subject) => [language, subject] as const)))('phone, %s, %s: the tree ends where the card begins, scrolled to show as much as any scroll would', { timeout: 60_000 }, async (language, subject) => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value(this: HTMLElement, to: { top: number }) { this.scrollTop = to.top } })
    try {
      await i18n.changeLanguage(language)
      const container = draw(subject, language, 'phone')
      const scroller = container.querySelector<HTMLElement>('[data-tree-scroll]')!
      let cards = 0
      onEveryRoute(() => {
        const drawn = drawnIn(container)
        const tall = Number(scroller.querySelector('svg[height]')!.getAttribute('height'))
        for (const id of drawn.keys()) {
          const node = container.querySelector(`[data-tree-node="${id}"]`)
          if (!node) continue
          fireEvent.click(node)
          const card = container.querySelector<HTMLElement>('[data-tree-card]')
          if (card) {
            cards += 1
            const height = parseFloat(card.style.height)
            expect(card.style.bottom, id).toBe('0px')
            expect(parseFloat(scroller.style.bottom), id).toBe(height)
            expect(parseFloat(card.style.left) + parseFloat(card.style.width), id).toBeLessThanOrEqual(STAGES.phone.width - TREE.phone.right)
            // The route buttons take their room off the tree (#859).
            const view = parseFloat(container.querySelector<HTMLElement>('[data-constellation-tree]')!.style.height) - height - TREE.openBar.gap
            const [planet, name] = drawn.get(id)!
            expect(planet.top, id).toBeGreaterThanOrEqual(scroller.scrollTop)
            expect(name.bottom, id).toBeLessThanOrEqual(scroller.scrollTop + view)
            const whole = tiedTo(container, id, drawn).ids.filter((one) => one !== id).map((one) => drawn.get(one)!)
            const seen = (at: number) => whole.filter((rects) => rects.every((r) => r.top >= at && r.bottom <= at + view)).length
            // Nothing it is tied to is left out where all of them would fit.
            if (scrollStops(tall, view).some((at) => seen(at) === whole.length && planet.top >= at + 9 && name.bottom <= at + view - 1 && whole.every((rects) => rects.every((r) => r.top >= at + 9 && r.bottom <= at + view - 1)))) expect(seen(scroller.scrollTop), id).toBe(whole.length)
          }
          fireEvent.keyDown(window, { key: 'Escape' })
        }
      }, container)
      expect(cards).toBeGreaterThan(5)
    } finally {
      cleanup()
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo
    }
  })
})

describe('where a card stands', () => {
  const ask = { planet: { x: 500, y: 300 }, beside: { aside: 60, over: 30, under: 60 }, width: 200, heights: [300, 180], room: { left: 0, right: 1000, top: 0, bottom: 600 }, boxes: [], lines: [] }
  const over = (place: { left: number; top: number; height: number }, box: { left: number; top: number; width: number; height: number }) =>
    meet({ left: place.left, right: place.left + 200, top: place.top, bottom: place.top + place.height }, { left: box.left, right: box.left + box.width, top: box.top, bottom: box.top + box.height })

  it('at full height by its planet where nothing is in the way', () => {
    const place = placeCard({ ...ask, boxes: [{ box: { left: 470, top: 270, width: 60, height: 80 }, weight: 20000 }] })
    expect(place.height).toBe(300)
    expect(Math.min(Math.abs(place.left - 500), Math.abs(place.left + 200 - 500))).toBeLessThan(110)
  })

  it('goes round what it must not cover, and is made lower only when there is no other way', () => {
    // A band free of anything, too low for the tall one.
    const boxes = [{ box: { left: 0, top: 0, width: 1000, height: 200 }, weight: 4000 }, { box: { left: 0, top: 410, width: 1000, height: 190 }, weight: 4000 }, { box: { left: 470, top: 270, width: 60, height: 80 }, weight: 20000 }]
    const place = placeCard({ ...ask, boxes })
    expect(place.height).toBe(180)
    for (const { box } of boxes) expect(over(place, box)).toBe(false)
  })

  it('a phone’s keeps its rows unless fewer bring more in sight', () => {
    const at = (top: number, worth: number) => ({ box: { left: 0, top, width: 40, height: 60 }, worth })
    const viewOver = (height: number) => 468 - height - 8
    expect(cardHeight([182, 146, 110], [at(400, 1000), at(500, 3)], 900, viewOver)).toBe(182)
    expect(cardHeight([182, 146, 110], [at(400, 1000), at(100, 3)], 900, viewOver)).toBe(182)
    expect(cardHeight([182, 146, 110], [at(400, 1000), at(120, 3)], 900, viewOver)).toBe(182)
    expect(cardHeight([182, 146, 110], [at(400, 1000), at(172, 10)], 900, viewOver)).toBe(146)
    expect(inSight([at(400, 1000)], 400, 100)).toBe(0)
  })

  it('a line to a hint goes round the picked one’s own', () => {
    const from = { x: 200, y: 300, r: 20 }
    const hint = { left: 260, top: 6, width: 200, height: 44 }
    const wall = [{ x: 205, y: 180 }, { x: 330, y: 180 }]
    const points = (d: string) => pointsOf(d).map(([x, y]) => ({ x, y }))
    expect(cross(points(hintLine(from, hint, [])), wall)).toBe(true)
    expect(cross(points(hintLine(from, hint, [], [wall])), wall)).toBe(false)
  })
})
