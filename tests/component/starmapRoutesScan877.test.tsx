/*
 * The whole demo sky, drawn as the page draws it: every subject, every school
 * year, a wide stage and a phone's, every constellation picked. No line crosses a
 * planet or a name it does not join (stoa-frontend#877), and every prerequisite is
 * on a lower orbit (stoa-frontend#870).
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree, TREE } from '@/features/starmap/components/ConstellationTree'
import { inRegion, regionById, regionsOf } from '@/features/starmap/constellation/regions'
import { allBefore } from '@/features/starmap/routes/routeOrder'
import { foldConstellation } from '@/features/starmap/fold/constellationFold'
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { ORBIT } from '@/features/starmap/fold/orbitLayout'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'

type Lang = 'en' | 'de'
beforeAll(async () => {
  await i18n.changeLanguage('en')
})

const SUBJECTS = ['math', 'physics', 'german', 'english'] as const
const YEARS = Array.from({ length: 13 }, (_, i) => i + 1)
/** The tree's stage in a window of 1440 x 900 and of 375 x 812. */
const STAGES = { wide: { width: 1440, height: 582 }, phone: { width: 375, height: 468 } } as const

type Size = keyof typeof STAGES
type Drawn = { id: string; band: string; x: number; y: number; r: number; name: { left: number; right: number; top: number; bottom: number } }

/** The subject's sky for a student of `year`; `recommended`: its recommendation moved to that constellation's first star. */
function skyOf(subjectId: string, year: number, { language = 'en' as Lang, recommended = null as string | null } = {}) {
  const map = projectStarMap(withDemoYears(demoKnowledgeMap(1000), year), { subjectId, language })
  if (!recommended) return map
  const region = regionById(recommended)!
  const first = map.stars.find((star) => inRegion(star, region))!.unitId
  return {
    ...map,
    stars: map.stars.map((star) => ({ ...star, ...(star.unitId === first ? { state: 'ready' as const, recommendation: { source: 'system' as const } } : { recommendation: null }) })),
  }
}

function draw(subjectId: string, year: number, size: Size, { lighthouses = [] as string[], height = STAGES[size].height as number, language = 'en' as Lang, recommended = null as string | null, aside = 0 } = {}) {
  const map = skyOf(subjectId, year, { language, recommended })
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: year, lighthouses, horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
        <ConstellationTree map={map} subjectId={subjectId} subjectName={subjectId} wide={size === 'wide'} width={STAGES[size].width} top={0} bottom={height} aside={aside} reducedMotion onOpen={vi.fn()} onAcross={vi.fn()} />
      </MapExtrasValue>
    </I18nextProvider>,
  )
  return container
}

/** Every planet and name as drawn: the names' places are where the lines break off for them. */
function drawnIn(container: HTMLElement): Drawn[] {
  const breaks = [...container.querySelectorAll('mask rect')].slice(1)
  const nodes = [...container.querySelectorAll<HTMLElement>('li[data-tree-band]')].map((li, i): Drawn => {
    const of = (key: string) => Number(breaks[i].getAttribute(key))
    const side = parseFloat(li.style.width)
    const [x, y] = [parseFloat(li.style.left) + side / 2, parseFloat(li.style.top) + side / 2]
    const pad = TREE.name.padX / 4
    return {
      id: li.querySelector('[data-tree-node]')!.getAttribute('data-tree-node')!,
      band: li.getAttribute('data-tree-band')!,
      x,
      y,
      r: of('y') - ORBIT.nameGap - y,
      name: { left: of('x') - pad, right: of('x') + of('width') + pad, top: of('y'), bottom: of('y') + of('height') },
    }
  })
  const glyph = container.querySelector('[data-tree-foundations]')?.parentElement
  if (glyph) {
    const { r } = TREE.station
    const [x, y] = [parseFloat(glyph.style.left) + r, parseFloat(glyph.style.top) + r]
    const text = glyph.querySelector('.starmap-tree-name')!.textContent!
    nodes.push({ id: FOUNDATIONS, band: 'station', x, y, r, name: { left: x + r, right: x + r + TREE.name.padX + text.length * TREE.name.size * 0.6, top: y - 8, bottom: y + 8 } })
  }
  return nodes
}

/** What the line `d` goes over, other than the two it joins, looked at every px. */
function crossed(d: string, nodes: readonly Drawn[], ends: readonly string[]): string[] {
  const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number))
  const hits = new Set<string>()
  for (let i = 1; i < points.length; i += 1) {
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]]
    const parts = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
    for (let k = 0; k <= parts; k += 1) {
      const [x, y] = [x0 + ((x1 - x0) * k) / parts, y0 + ((y1 - y0) * k) / parts]
      for (const node of nodes) {
        if (ends.includes(node.id)) continue
        if (Math.hypot(x - node.x, y - node.y) < node.r) hits.add(node.id)
        if (x > node.name.left && x < node.name.right && y > node.name.top && y < node.name.bottom) hits.add(`the name of ${node.id}`)
      }
    }
  }
  return [...hits]
}

/** Every line now drawn that crosses something; how many there are. */
function look(container: HTMLElement, nodes: readonly Drawn[], when: string) {
  const lines = [...container.querySelectorAll('[data-tree-out], [data-tree-branch]')]
  const bad = lines.flatMap((line) => {
    const to = line.getAttribute('data-tree-out') ?? line.getAttribute('data-tree-branch')!
    const from = line.getAttribute('data-tree-from') ?? ''
    const d = line.querySelector('path')?.getAttribute('d')
    if (!d) return [`${when}: ${from} > ${to} has no line`]
    return crossed(d, nodes, [from, to]).map((what) => `${when}: ${from} > ${to} over ${what}`)
  })
  return { count: lines.length, bad }
}

const needsOf = (id: string): readonly string[] => {
  const horizon = DEMO_HORIZON_CHAPTERS.find((h) => h.chapterId === id)
  if (horizon) return horizon.zoneIds
  const region = regionById(id)
  return region ? [...(region.parent ? [region.parent] : []), ...region.also] : []
}

describe('the lines of the star map, over the whole demo sky (#877)', () => {
  // A few school years at a time: mathematics draws over a hundred trees' worth of picks.
  const YEAR_PARTS = [YEARS.slice(0, 5), YEARS.slice(5, 9), YEARS.slice(9)]
  const seenIn = new Map<string, Set<string>>()
  it.each(SUBJECTS.flatMap((subjectId) => (['wide', 'phone'] as const).flatMap((size) => YEAR_PARTS.map((years) => [subjectId, size, years] as const))))(
    '%s, %s, years %j: none crosses a planet or a name it does not join',
    { timeout: 120_000 },
    (subjectId, size, years) => {
      const seen = seenIn.get(`${subjectId} ${size}`) ?? new Set<string>()
      seenIn.set(`${subjectId} ${size}`, seen)
      const already = seen.size
      let count = 0
      const bad: string[] = []
      const take = (found: { count: number; bad: string[] }) => {
        count += found.count
        bad.push(...found.bad)
      }
      for (const year of years) {
        const container = draw(subjectId, year, size)
        const nodes = drawnIn(container)
        // Many years draw the same tree.
        const key = JSON.stringify(nodes)
        if (!seen.has(key)) {
          seen.add(key)
          take(look(container, nodes, `year ${year}`))
          for (const { id } of nodes) {
            if (id === FOUNDATIONS) continue
            fireEvent.click(container.querySelector(`[data-tree-node="${id}"]`)!)
            take(look(container, nodes, `year ${year}, ${id} picked`))
            fireEvent.keyDown(window, { key: 'Escape' })
          }
          const ids = nodes.filter((node) => node.id !== FOUNDATIONS).map((node) => node.id)
          cleanup()
          // And two lighthouses at a time, from across the tree.
          const half = Math.ceil(ids.length / 2)
          for (let i = 0; i < half; i += 3) {
            const lighthouses = [...new Set([ids[i], ids[Math.min(ids.length - 1, i + half)]])]
            const lit = draw(subjectId, year, size, { lighthouses })
            take(look(lit, drawnIn(lit), `year ${year}, lighthouses ${lighthouses.join(' and ')}`))
            cleanup()
          }
        }
        cleanup()
      }
      expect(bad).toEqual([])
      // Nothing new to look at where every one of these years draws a tree seen before.
      if (seen.size > already) expect(count).toBeGreaterThan(subjectId === 'math' ? 100 : 10)
    },
  )

  it('on a phone in German, two lighthouses', async () => {
    await i18n.changeLanguage('de')
    try {
      const container = draw('math', 9, 'phone', { lighthouses: ['math-trig-functions', 'math-vectors'], language: 'de' })
      const seen = look(container, drawnIn(container), 'de')
      expect(seen.bad).toEqual([])
      expect(seen.count).toBeGreaterThan(2)
    } finally {
      cleanup()
      await i18n.changeLanguage('en')
    }
  })

  it.each(SUBJECTS)('%s on a phone whose view toggle stands beside the zoom pair, taking 56 px of the tree', { timeout: 120_000 }, (subjectId) => {
    const container = draw(subjectId, 1, 'phone', { aside: 56 })
    const nodes = drawnIn(container)
    const bad: string[] = []
    for (const { id } of nodes) {
      if (id === FOUNDATIONS) continue
      fireEvent.click(container.querySelector(`[data-tree-node="${id}"]`)!)
      bad.push(...look(container, nodes, `${id} picked`).bad)
      fireEvent.keyDown(window, { key: 'Escape' })
    }
    cleanup()
    expect(bad).toEqual([])
  })

  it('would be seen crossing one', () => {
    const nodes: Drawn[] = [{ id: 'a', band: 'view', x: 100, y: 100, r: 20, name: { left: 60, right: 140, top: 125, bottom: 145 } }]
    expect(crossed('M0 100L200 100', nodes, [])).toEqual(['a'])
    expect(crossed('M0 135L200 135', nodes, [])).toEqual(['the name of a'])
    expect(crossed('M0 100L200 100', nodes, ['a'])).toEqual([])
  })
})

/** Checks that every prerequisite drawn stands lower, but where two need each other; how many there are. */
function lowerFirst(all: readonly Drawn[], when: string): number {
  const nodes = new Map(all.map((node) => [node.id, node]))
  let checked = 0
  for (const node of nodes.values()) {
    for (const need of new Set(needsOf(node.id))) {
      const below = nodes.get(need)
      if (!below) continue
      if (allBefore(need, needsOf).has(node.id)) continue
      checked += 1
      expect(below.y, `${when}: ${need} under ${node.id}`).toBeGreaterThan(node.y)
    }
  }
  return checked
}

describe('what comes before stands lower (#870)', () => {
  it.each(SUBJECTS)('%s, every year, wide and phone: also one in the fog', { timeout: 60_000 }, (subjectId) => {
    let checked = 0
    for (const size of ['wide', 'phone'] as const) {
      for (const height of [STAGES[size].height, 1000]) {
        for (const year of YEARS) {
          const container = draw(subjectId, year, size, { height })
          checked += lowerFirst(drawnIn(container), `year ${year}, ${size} ${height}`)
          cleanup()
        }
      }
    }
    expect(checked).toBeGreaterThan(20)
  })

  it('a prerequisite in the fog too: the order of the course, not the school year, says how high (#859)', () => {
    // Waves & light (year 10) also needs Throws & orbits (year 12), which is in a year-9 student's fog.
    const [waves, throws] = ['physics-waves-sound-light', 'physics-throws-orbits']
    const container = draw('physics', 9, 'wide', { height: 900 })
    const at = new Map(drawnIn(container).map((node) => [node.id, node]))
    expect(at.get(throws)!.band).toBe('fog')
    expect(at.get(throws)!.y).toBeGreaterThan(at.get(waves)!.y)
    fireEvent.click(container.querySelector(`[data-tree-node="${waves}"]`)!)
    expect(container.querySelector(`[data-tree-branch="${waves}"][data-tree-from="${throws}"]`)).not.toHaveAttribute('data-tree-far')
  })
})

describe('the recommendation in what would be Foundations or fog (#908)', () => {
  it.each(SUBJECTS.filter((subjectId) => subjectId !== 'german').flatMap((subjectId) => (['wide', 'phone'] as const).map((size) => [subjectId, size] as const)))(
    '%s, %s: it is drawn in view with the ship on its way there, and the lines and the orbits hold',
    { timeout: 120_000 },
    (subjectId, size) => {
      const bad: string[] = []
      let count = 0
      for (const year of [3, 6, 9, 11]) {
        const plain = skyOf(subjectId, year)
        for (const region of regionsOf(subjectId)) {
          const stars = plain.stars.filter((star) => inRegion(star, region)).map((star) => ({ ...star, recommendation: null }))
          if (!['folded', 'fog'].includes(foldConstellation(region.regionId, stars, year).band)) continue
          const when = `year ${year}, ${region.regionId} recommended`
          const container = draw(subjectId, year, size, { recommended: region.regionId })
          // The route it is on is the one shown, without a tap.
          const nodes = drawnIn(container)
          expect(nodes.find((node) => node.id === region.regionId)?.band, when).toBe('view')
          expect(container.querySelector('[aria-current="step"]'), when).toHaveAttribute('data-tree-node', region.regionId)
          expect(container.querySelectorAll('[data-tree-ship]'), when).toHaveLength(1)
          lowerFirst(nodes, when)
          bad.push(...look(container, nodes, when).bad)
          fireEvent.click(container.querySelector(`[data-tree-node="${region.regionId}"]`)!)
          bad.push(...look(container, nodes, `${when} and picked`).bad)
          cleanup()
          count += 1
        }
      }
      expect(bad).toEqual([])
      expect(count).toBeGreaterThan(10)
    },
  )
})
