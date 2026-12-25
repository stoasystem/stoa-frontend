/*
 * The subject's constellation tree with its foundations folded, its far
 * constellations in fog and the student's lighthouses (2026-12-17: the
 * card-140 map extended in place of the learning-network page).
 */
import { directNeeds } from '@/features/starmap/fold/dependencies'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer, type FakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { inRegion, regionById } from '@/features/starmap/constellation/regions'
import { FOG_YEARS_AHEAD, prerequisiteFarAhead } from '@/features/starmap/fold/constellationFold'
import { MapExtrasValue, type MapExtras } from '@/features/starmap/fold/mapExtras'
import { GUIDE_SEEN_KEY } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import type { StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { onEveryRoute, showRoute, showRouteOf } from './starmapTreeRoutes'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

beforeEach(() => {
  window.localStorage.removeItem(GUIDE_SEEN_KEY)
})

function mapFor(year: number, options: { gaps?: boolean; lit?: string[] } = {}) {
  return projectStarMap(withDemoYears(demoKnowledgeMap(1000), year, options), { subjectId: 'math', language: 'en' })
}

/** `map` with the last star of multiplying and dividing (below year 9) not lit: a foundation left unfinished, without evidence of a gap. */
function withUnfinishedTimes(map: StarMap): StarMap {
  const last = regionById('math-times-divide')!.units.slice(-1)[0]
  return { ...map, stars: map.stars.map((star) => (star.unitId === last ? { ...star, state: 'ready', progress: 0 } : star)) }
}

/** What a constellation needs by the table: what it hangs from, and the others. */
const needsOf = (id: string): readonly string[] => {
  const region = regionById(id)
  return region ? [...(region.parent ? [region.parent] : []), ...region.also] : []
}

function draw({
  year = 9,
  extras,
  server = fakeLighthouseServer(),
  onOpen = vi.fn(),
  gaps = false,
  wide = true,
  map,
  width,
  height,
}: {
  year?: number
  extras?: Partial<MapExtras> | null
  server?: FakeLighthouseServer
  onOpen?: (id: string) => void
  gaps?: boolean
  wide?: boolean
  map?: StarMap
  width?: number
  height?: number
} = {}) {
  const tree = (
    <ConstellationTree
      map={map ?? mapFor(year, { gaps })}
      subjectId="math"
      subjectName="Mathematics"
      wide={wide}
      width={width ?? (wide ? 1280 : 375)}
      top={0}
      bottom={height ?? (wide ? 600 : 700)}
      reducedMotion
      onOpen={onOpen}
    />
  )
  const wrap = (children: ReactNode) =>
    extras === null ? (
      children
    ) : (
      <MapExtrasValue value={{ studentYear: year, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true, ...extras }}>
        <LighthouseServerProvider value={server}>{children}</LighthouseServerProvider>
      </MapExtrasValue>
    )
  render(<I18nextProvider i18n={i18n}>{wrap(tree)}</I18nextProvider>)
  return { onOpen, server }
}

const bandOf = (id: string) => document.querySelector(`[data-tree-node="${id}"]`)?.closest('li')?.getAttribute('data-tree-band') ?? null
const drawn = (band: string) => [...document.querySelectorAll(`li[data-tree-band="${band}"] [data-tree-node]`)].map((node) => node.getAttribute('data-tree-node'))

describe('the folded constellation tree', () => {
  it('folds the constellations below a year-9 student into Foundations, and opens them back on tap', async () => {
    draw({ year: 9, extras: { lighthouses: ['math-vectors'] } })
    showRouteOf('math-counting-to-1000')
    const foundations = screen.getByRole('button', { name: /Show the foundations: \d+ constellations below your school year/ })
    const count = Number(foundations.getAttribute('data-tree-foundations'))
    expect(count).toBeGreaterThan(0)
    expect(drawn('folded')).toEqual([])
    expect(bandOf('math-counting-to-1000')).toBeNull()
    expect(bandOf('math-rational-powers')).toBe('view')

    await userEvent.click(foundations)
    expect(foundations).toHaveAttribute('aria-expanded', 'true')
    expect(drawn('folded')).toHaveLength(count)
    expect(bandOf('math-counting-to-1000')).toBe('folded')
    expect(screen.getByRole('button', { name: /^Numbers to 1000, below your school year/ })).toBeInTheDocument()
  })

  it('folds more for a year-11 student and leaves less in the fog', () => {
    draw({ year: 9, extras: { lighthouses: ['math-vectors'] } })
    const inAll = () => {
      const each = onEveryRoute(() => ({ folded: Number(document.querySelector('[data-tree-foundations]')?.getAttribute('data-tree-foundations') ?? 0), fog: drawn('fog').length }))
      return { folded: each.reduce((sum, one) => sum + one.folded, 0), fog: each.reduce((sum, one) => sum + one.fog, 0) }
    }
    const at9 = inAll()
    cleanup()
    draw({ year: 11, extras: { lighthouses: ['math-vectors'] } })
    const at11 = inAll()
    expect(at11.folded).toBeGreaterThan(at9.folded)
    expect(at11.fog).toBeLessThan(at9.fog)
  })

  it('keeps a constellation with an evidenced gap out of the fold, marked', () => {
    // Quantities (years 3-4) folds at year 9 unless the gap the demo puts on it is there.
    draw({ year: 9, gaps: true, extras: { lighthouses: ['math-vectors'] } })
    showRouteOf('math-quantities')
    expect(bandOf('math-quantities')).toBe('gap')
    const gap = document.querySelector('[data-tree-node="math-quantities"]')!
    expect(gap.querySelector('[data-tree-gap]')).not.toBeNull()
    expect(gap).toHaveAccessibleName(/gap in the foundations/)
  })

  it('draws a fogged constellation dim and named; picking it offers to open it, and keeps what it needs bright', async () => {
    const { onOpen } = draw({ year: 9, extras: { lighthouses: ['math-vectors'] } })
    showRouteOf('math-calculus')
    expect(bandOf('math-calculus')).toBe('fog')
    const fogged = document.querySelector('[data-tree-node="math-calculus"]')!.closest('li')!
    expect(fogged.querySelector('.starmap-tree-name')).toHaveTextContent(/^Derivatives$/) // card 143: the short name
    expect(Number(within(fogged).getByRole('button').style.opacity)).toBeLessThan(1)
    expect(screen.getByRole('button', { name: /^Far ahead, in the fog: Derivatives/ })).toBeInTheDocument()
    expect(bandOf('math-functions-basics')).toBe('view')
    expect(document.querySelector('[data-tree-node="math-functions-basics"]')!.closest('li')!.querySelector('.starmap-tree-name')).not.toBeNull()

    await userEvent.click(within(fogged).getByRole('button'))
    expect(onOpen).not.toHaveBeenCalled()
    // What it builds on here stays bright, each with a route to it and a line in the card; the one on another route is a sentence there.
    const needs = directNeeds('math-calculus', needsOf).filter((id) => document.querySelector(`[data-tree-node="${id}"]`))
    expect(needs).toEqual(['math-exponentials'])
    expect([...document.querySelectorAll('[data-tree-needs-elsewhere]')].map((e) => e.textContent)).toEqual(['Needs “Line & circle equations” from Geometry'])
    const inCard = [...document.querySelectorAll('[data-tree-needs]')].map((e) => e.getAttribute('data-tree-needs'))
    const comeIn = [...document.querySelectorAll('[data-tree-branch="math-calculus"]')].map((g) => g.getAttribute('data-tree-from'))
    expect(inCard).toEqual(expect.arrayContaining(needs))
    expect(comeIn).toEqual(inCard)
    for (const id of needs) expect(document.querySelector(`[data-tree-node="${id}"]`)!.closest('li')).not.toHaveAttribute('data-tree-faded')
    await userEvent.click(document.querySelector('[data-tree-open="math-calculus"]')!)
    expect(onOpen).toHaveBeenCalledWith('math-calculus')
  })

  it('picks a constellation in view on the first click and draws the way there; a second click enters it', async () => {
    const { onOpen } = draw({ year: 9, extras: { lighthouses: ['math-vectors'] } })
    showRouteOf('math-quadratics')
    expect(bandOf('math-quadratics')).toBe('view')
    const node = document.querySelector<HTMLElement>('[data-tree-node="math-quadratics"]')!
    await userEvent.click(node)
    expect(onOpen).not.toHaveBeenCalled()
    expect(document.querySelector('[data-picked-route]')?.getAttribute('data-picked-route')?.split(' ')).toContain('math-quadratics')
    expect(document.querySelector('[data-tree-open="math-quadratics"]')).not.toBeNull()
    // Everything off its way fades; it and the way there stay bright.
    const faded = [...document.querySelectorAll<HTMLElement>('[data-tree-faded]')].map((el) => el.querySelector<HTMLElement>('[data-tree-node]')?.dataset.treeNode ?? 'foundations')
    expect(faded.length).toBeGreaterThan(0)
    expect(faded).not.toContain('math-quadratics')
    for (const id of document.querySelector('[data-picked-route]')!.getAttribute('data-picked-route')!.split(' ')) expect(faded).not.toContain(id)
    await userEvent.click(node)
    expect(onOpen).toHaveBeenCalledWith('math-quadratics')
  })

  it('lets the pick go on Esc or a click on empty sky', async () => {
    draw({ year: 9 })
    showRouteOf('math-quadratics')
    const node = document.querySelector<HTMLElement>('[data-tree-node="math-quadratics"]')!
    await userEvent.click(node)
    expect(document.querySelector('[data-tree-faded]')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(document.querySelector('[data-tree-faded]')).toBeNull()
    expect(document.querySelector('[data-tree-open]')).toBeNull()
    await userEvent.click(node)
    await userEvent.click(document.querySelector<HTMLElement>('[data-constellation-tree] svg')!)
    expect(document.querySelector('[data-tree-faded]')).toBeNull()
  })

  it('looks as before without the page’s extras: nothing folded, nothing in fog, no Murmi', () => {
    draw({ year: 9, extras: null })
    expect(document.querySelector('[data-tree-foundations]')).toBeNull()
    expect(onEveryRoute(() => [...drawn('fog'), ...drawn('folded')]).flat()).toEqual([])
    expect(document.querySelector('[data-lighthouse-toggle]')).toBeNull()
  })

  it('shows no Murmi where the profile carries no lighthouses (a backend before stoa-backend#757)', () => {
    draw({ year: 9, extras: { provided: false } })
    expect(document.querySelector('[data-lighthouse-toggle]')).toBeNull()
    expect(document.querySelector('[data-tree-foundations]')).not.toBeNull()
  })
})

describe('lighthouses on the tree', () => {
  it('marks a lighthouse, names it even in the fog, and draws its route from where the student is', () => {
    draw({ year: 9, extras: { lighthouses: ['math-calculus', 'horizon-math-linear-algebra'] } })
    const route = onEveryRoute(() => document.querySelector('[data-lighthouse-route]')?.getAttribute('data-lighthouse-route')?.split(' ') ?? []).flat()
    showRouteOf('math-calculus')
    expect(bandOf('math-calculus')).toBe('fog')
    const mark = document.querySelector('[data-tree-node="math-calculus"]')!
    expect(mark.querySelector('[data-tree-lighthouse]')).not.toBeNull()
    expect(mark).toHaveAccessibleName(/Lighthouse: Derivatives/)
    expect(mark.closest('li')!.querySelector('.starmap-tree-name')).toHaveTextContent(/^Derivatives$/)
    expect(route).toEqual(expect.arrayContaining(['math-calculus', 'horizon-math-linear-algebra', 'math-vectors']))
    expect(document.querySelectorAll('[data-lighthouse-step]').length).toBeGreaterThan(0)
    // The horizon chapter is drawn past the tree, in the fog band, on the route its constellations are on.
    showRoute('math-geometry')
    expect(bandOf('horizon-math-linear-algebra')).toBe('horizon')
    expect(screen.getByRole('button', { name: /^Horizon chapter: Linear algebra/ })).toBeInTheDocument()
  })

  it('Murmi opens by itself for a student with no lighthouse; a suggestion set becomes a lighthouse on the tree', async () => {
    const server = fakeLighthouseServer()
    draw({ year: 9, server })
    const guide = await screen.findByRole('region', { name: 'Find a lighthouse with Murmi' })
    await userEvent.type(within(guide).getByLabelText('Tell Murmi what you like'), 'I love music')
    await userEvent.click(within(guide).getByRole('button', { name: 'Send' }))
    const set = await within(guide).findByRole('button', { name: /^Set as lighthouse: / })
    const id = set.closest('[data-lighthouse-card]')!.getAttribute('data-lighthouse-card')!
    await userEvent.click(set)
    await waitFor(() => expect(server.lighthouses).toEqual([id]))
    expect(document.querySelector(`[data-tree-node="${id}"] [data-tree-lighthouse]`)).not.toBeNull()
    expect(window.localStorage.getItem(GUIDE_SEEN_KEY)).toBe('1')
  })

  it('goes through the real prerequisites one by one, gold where they are lit, each of them named', () => {
    draw({ year: 9, map: mapFor(9, { gaps: true, lit: ['math-triangles-proof'] }), extras: { lighthouses: ['math-analytic-geometry'] } })
    const steps = [...document.querySelectorAll('[data-lighthouse-step]')].map((g) => {
      const branch = g.closest('[data-tree-branch]')!
      return [branch.getAttribute('data-tree-from'), branch.getAttribute('data-tree-branch'), g.getAttribute('data-lighthouse-step')]
    })
    expect(steps).toEqual([
      ['@foundations', 'math-triangles-proof', 'walked'],
      ['math-triangles-proof', 'math-circles-similarity-trig', 'ahead'],
      ['math-circles-similarity-trig', 'math-analytic-geometry', 'ahead'],
    ])
    for (const [, id] of steps) expect(document.querySelector(`[data-tree-name="${id}"]`)).toHaveTextContent(/\w/)
  })

  it('picked on a lighthouse’s route: dotted in, whole with an arrowhead out, the rest of the routes dashed (#867)', async () => {
    draw({ year: 9, gaps: true, extras: { lighthouses: ['math-analytic-geometry', 'math-vectors'] } })
    const dashed = (id: string) => document.querySelector(`[data-tree-branch="${id}"] path`)!.classList.contains('starmap-tree-route-lighthouse')
    const line = (selector: string) => document.querySelector(`${selector} path`)!.getAttribute('d')
    expect(['math-circles-similarity-trig', 'math-analytic-geometry', 'math-vectors'].map(dashed)).toEqual([true, true, true])
    const before = line('[data-tree-branch="math-analytic-geometry"]')
    await userEvent.click(document.querySelector('[data-tree-node="math-circles-similarity-trig"]')!)
    expect(dashed('math-circles-similarity-trig')).toBe(false)
    expect(document.querySelector('[data-tree-branch="math-analytic-geometry"]')).toBeNull()
    expect(document.querySelector('[data-tree-out="math-analytic-geometry"] [data-tree-way-out]')).not.toBeNull()
    expect(['math-triangles-proof', 'math-vectors'].map(dashed)).toEqual([true, true])
    // Where it was a lighthouse's step, only how it is drawn changes, not where it goes.
    expect(line('[data-tree-out="math-analytic-geometry"]')).toBe(before)
  })

  it('draws what two lighthouses’ routes share once', () => {
    draw({ year: 9, gaps: true, extras: { lighthouses: ['math-analytic-geometry', 'math-vectors'] } })
    const drawnSteps = [...document.querySelectorAll('[data-lighthouse-step]')].map((g) => g.closest('[data-tree-branch]')!).map((g) => `${g.getAttribute('data-tree-from')}>${g.getAttribute('data-tree-branch')}`)
    expect(drawnSteps.sort()).toEqual(
      ['@foundations>math-triangles-proof', 'math-triangles-proof>math-circles-similarity-trig', 'math-circles-similarity-trig>math-analytic-geometry', 'math-triangles-proof>math-vectors'].sort(),
    )
  })

  it.each([
    ['wide', { wide: true, width: 1280, height: 482 }],
    ['a phone', { wide: false, width: 375, height: 468 }],
  ])('scrolls the lighthouse just set into sight on %s, and folds the chat out of its way', async (_, size) => {
    draw({ year: 9, gaps: true, ...size })
    const scroller = document.querySelector<HTMLElement>('[data-tree-scroll]')!
    const guide = await screen.findByRole('region', { name: 'Find a lighthouse with Murmi' })
    await userEvent.type(within(guide).getByLabelText('Tell Murmi what you like'), 'I like music and sound')
    await userEvent.click(within(guide).getByRole('button', { name: 'Send' }))
    const set = await within(guide).findByRole('button', { name: /^Set as lighthouse: / })
    const id = set.closest('[data-lighthouse-card]')!.getAttribute('data-lighthouse-card')
    expect(document.querySelector(`[data-tree-node="${id}"]`)).toBeNull() // on another route, before
    await userEvent.click(set)
    const node = await waitFor(() => document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)!.closest('li')!)
    const top = parseFloat(node.style.top)
    await waitFor(() => expect(scroller.scrollTop).toBeLessThanOrEqual(top))
    expect(top + parseFloat(node.style.width)).toBeLessThan(scroller.scrollTop + size.height)
    await waitFor(() => expect(guide).toHaveAttribute('data-peek'))
    // What was picked before lets go: the tree goes to the lighthouse.
    expect(document.querySelector('[data-tree-card]')).toBeNull()
    // Less motion: on a phone it is Murmi alone at once; a tap opens the chat again.
    if (size.wide) {
      expect(guide).not.toHaveAttribute('data-tucked')
      return
    }
    const murmi = await within(guide).findByRole('button', { name: 'Keep chatting' })
    await waitFor(() => expect(murmi).toHaveAttribute('data-lighthouse-tucked'))
    await waitFor(() => expect(murmi).toHaveFocus())
    // It makes room for the card of one that is picked.
    const other = document.querySelector('[data-tree-node="math-exponentials"]')!
    await userEvent.click(other)
    expect(document.querySelector('[data-tree-card]')).not.toBeNull()
    expect(guide).toHaveClass('invisible')
    await userEvent.keyboard('{Escape}')
    expect(document.querySelector('[data-tree-card]')).toBeNull()
    expect(guide).not.toHaveClass('invisible')
    await userEvent.click(murmi)
    expect(within(guide).getByLabelText('Tell Murmi what you like')).toBeInTheDocument()
  })

  it('does not open by itself once put aside, and opens from its button', async () => {
    window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
    draw({ year: 9 })
    await act(async () => {})
    expect(screen.queryByRole('region', { name: 'Find a lighthouse with Murmi' })).toBeNull()
    fireEvent.click(document.querySelector('[data-lighthouse-toggle]')!)
    expect(await screen.findByRole('region', { name: 'Find a lighthouse with Murmi' })).toBeInTheDocument()
  })
})

describe('a prerequisite far above (ADR 0008 point 4)', () => {
  it('counts as far only past the fog\u2019s two years, and only when both years are known', () => {
    expect(FOG_YEARS_AHEAD).toBe(2)
    expect(prerequisiteFarAhead(8, 5)).toBe(true)
    expect(prerequisiteFarAhead(7, 5)).toBe(false)
    expect(prerequisiteFarAhead(5, 8)).toBe(false)
    expect(prerequisiteFarAhead(null, 5)).toBe(false)
    expect(prerequisiteFarAhead(8, undefined)).toBe(false)
  })

  it('keeps the branch from such a prerequisite, dash and dot; no other branch is drawn so', () => {
    const base = mapFor(5)
    const [parentId, childId] = ['math-quadratics', 'math-functions-basics']
    const point = () => fireEvent.focus(document.querySelector(`[data-tree-node="${childId}"]`)!)
    draw({ year: 5, map: base })
    showRouteOf(childId)
    point()
    expect(document.querySelector(`[data-tree-branch="${childId}"][data-tree-from="${parentId}"]`)).not.toBeNull()
    expect(document.querySelectorAll('[data-tree-far]')).toHaveLength(0)
    cleanup()

    // The prerequisite three years above the constellation that needs it.
    const parent = regionById(parentId)!
    const child = regionById(childId)!
    const map: StarMap = {
      ...base,
      stars: base.stars.map((star) => (inRegion(star, parent) ? { ...star, schoolYear: 9 } : inRegion(star, child) ? { ...star, schoolYear: 6 } : star)),
    }
    draw({ year: 5, map })
    showRouteOf(childId)
    point()
    const far = [...document.querySelectorAll('[data-tree-far]')]
    expect(far.map((g) => g.getAttribute('data-tree-branch'))).toEqual([childId])
    expect(far[0].getAttribute('data-tree-from')).toBe(parentId)
    expect(document.querySelectorAll('.starmap-tree-route-far')).toHaveLength(1)
  })
})

describe('planets and space routes over the subject (the user, 2026-12-22)', () => {
  const named = () => [...document.querySelectorAll('[data-tree-name]')].map((e) => e.getAttribute('data-tree-name'))
  const nodes = () => [...document.querySelectorAll('[data-tree-node]')].map((e) => e.getAttribute('data-tree-node'))
  const box = (id: string) => {
    const li = document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)!.closest('li')!
    const size = parseFloat(li.style.width)
    return { x: parseFloat(li.style.left) + size / 2, y: parseFloat(li.style.top) + size / 2, size }
  }

  it.each([
    ['wide', { wide: true, width: 1280, height: 600 }],
    ['a small laptop', { wide: true, width: 1024, height: 510 }],
    ['a phone', { wide: false, width: 375, height: 468 }],
  ])('names every planet on %s, folded and opened, inside the stage', async (_, size) => {
    draw({ year: 9, gaps: true, ...size })
    let seen = 0
    for (const [route, open] of ['math-numbers', 'math-algebra', 'math-geometry', 'math-data'].flatMap((id) => [[id, false], [id, true]] as const)) {
      showRoute(route)
      if (open) await userEvent.click(document.querySelector('[data-tree-foundations]')!)
      if (open) seen += nodes().length
      expect(named()).toEqual(nodes())
      const tall = Number(document.querySelector('[data-tree-scroll] svg')!.getAttribute('height'))
      expect(Number(document.querySelector('[data-tree-scroll] svg')!.getAttribute('width'))).toBe(size.width)
      for (const id of nodes()) {
        const at = box(id!)
        expect(at.x - at.size / 2).toBeGreaterThanOrEqual(0)
        // The map's corner buttons stand on the last 70px of a wide screen, 62px of a phone.
        expect(at.x + at.size / 2).toBeLessThanOrEqual(size.width - (size.wide ? 70 : 54))
        expect(at.y - at.size / 2).toBeGreaterThanOrEqual(0)
        expect(at.y + at.size / 2).toBeLessThan(tall)
      }
    }
    // All 30 of mathematics and its two horizon chapters.
    expect(seen).toBe(32)
  })

  const drawnRoutes = () => [...document.querySelectorAll('[data-tree-branch]')].map((g) => g.getAttribute('data-tree-branch'))

  it('at rest draws only the route to the next one, with the ship; pointing at a planet draws the way to it', () => {
    draw({ year: 9 })
    const next = document.querySelector('[aria-current="step"]')!.getAttribute('data-tree-node')
    expect(drawnRoutes()).toEqual([next])
    expect(document.querySelectorAll('[data-tree-ship]')).toHaveLength(1)
    const distances = document.querySelector('[data-tree-node="math-dot-product"]')!
    fireEvent.focus(distances)
    // Every direct prerequisite has a route in; the way further back is only hinted at.
    const comeIn = [...document.querySelectorAll('[data-tree-branch="math-dot-product"]')].map((g) => g.getAttribute('data-tree-from'))
    expect(comeIn).toEqual(directNeeds('math-dot-product', needsOf))
    expect(document.querySelector('[data-tree-branch="math-triangles-proof"]')).toHaveAttribute('data-tree-back')
    expect(document.querySelector('[data-tree-branch="math-dot-product"]')).not.toHaveAttribute('data-tree-back')
    fireEvent.blur(distances)
    expect(drawnRoutes()).toEqual([next])
  })

  it('keeps every name while one is picked; the bar to enter it stands by its planet', async () => {
    draw({ year: 9, width: 1024 })
    showRouteOf('math-statistics')
    const before = named()
    await userEvent.click(document.querySelector('[data-tree-node="math-statistics"]')!)
    const bar = document.querySelector<HTMLElement>('[data-tree-card="math-statistics"]')!
    expect(named()).toEqual(before)
    const at = box('math-statistics')
    const [left, top, width] = [parseFloat(bar.style.left), parseFloat(bar.style.top), parseFloat(bar.style.width)]
    expect(left).toBeGreaterThanOrEqual(0)
    expect(left + width).toBeLessThanOrEqual(1024)
    // It names what the constellation holds, and stands by its planet without covering it.
    expect([...bar.querySelectorAll('[data-tree-holds]')].map((e) => e.getAttribute('data-tree-holds'))).toEqual(regionById('math-statistics')!.units)
    const [right, bottom] = [left + width, top + parseFloat(bar.style.height)]
    const [dx, dy] = [Math.max(left - at.x, 0, at.x - right), Math.max(top - at.y, 0, at.y - bottom)]
    expect(Math.hypot(dx, dy)).toBeGreaterThan(at.size / 2 - 12)
    expect(Math.hypot(dx, dy)).toBeLessThan(140)
  })
})

describe('one picked that is folded away', () => {
  const stars = mapFor(9).stars
  const holder = stars.find((star) => star.recommendation && star.state !== 'lit')!.nebulaId
  /** Year 9's map with the recommendation on a star of this constellation instead. */
  const recommending = (id: string): StarMap => {
    const map = withUnfinishedTimes(mapFor(9))
    const unit = map.stars.find((star) => star.nebulaId === id && star.state !== 'lit')!.unitId
    return { ...map, stars: map.stars.map((star) => ({ ...star, recommendation: star.unitId === unit ? { source: 'system' as const } : null })) }
  }
  const tree = (map: StarMap) => (
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: [], provided: false }}>
        <ConstellationTree map={map} subjectId="math" subjectName="Mathematics" wide width={1280} top={0} bottom={600} reducedMotion onOpen={vi.fn()} />
      </MapExtrasValue>
    </I18nextProvider>
  )
  const cards = () => document.querySelectorAll('[data-tree-card], [data-tree-faded]').length

  it('lets go when the recommendation that kept it drawn moves on', async () => {
    const { rerender } = render(tree(recommending('math-times-divide')))
    await userEvent.click(document.querySelector('[data-tree-node="math-times-divide"]')!)
    expect(document.querySelector('[data-tree-card="math-times-divide"]')).not.toBeNull()
    expect(document.querySelector('[data-tree-faded]')).not.toBeNull()

    rerender(tree(recommending(holder)))
    expect(document.querySelector('[data-tree-node="math-times-divide"]')).toBeNull()
    expect(cards()).toBe(0)
  })

  it('lets go when Foundations is closed over it', async () => {
    render(tree(recommending(holder)))
    showRouteOf('math-times-divide')
    await userEvent.click(document.querySelector('[data-tree-foundations]')!)
    await userEvent.click(document.querySelector('[data-tree-node="math-times-divide"]')!)
    expect(cards()).toBeGreaterThan(1)

    await userEvent.click(document.querySelector('[data-tree-foundations]')!)
    expect(document.querySelector('[data-tree-node="math-times-divide"]')).toBeNull()
    expect(cards()).toBe(0)
  })
})

describe('the next one on a phone', () => {
  // The preview's phone: the tree 375 × 468. At year 9 multiplying and dividing is folded into Foundations.
  const phone = { year: 9, wide: false, width: 375, height: 468 }

  it('is the one holding the recommendation, drawn whatever its year', () => {
    const map = mapFor(9)
    const recommended = map.stars.find((star) => star.recommendation && star.state !== 'lit')!
    draw({ ...phone, map })
    const next = document.querySelector('[aria-current="step"]')!
    expect(next.getAttribute('data-tree-node')).toBe(recommended.nebulaId)
    expect(next.closest('li')).toHaveAttribute('data-tree-band', 'view')
  })

  it('without a recommendation is the first unfinished one: no ship while it is folded away, there once Foundations is opened', async () => {
    const map = withUnfinishedTimes(mapFor(9))
    draw({ ...phone, map: { ...map, stars: map.stars.map((star) => ({ ...star, recommendation: null })) } })
    expect(document.querySelector('[data-tree-node="math-times-divide"]')).toBeNull()
    expect(document.querySelector('[data-tree-ship]')).toBeNull()
    expect(document.querySelector('[aria-current="step"]')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /Show the foundations/ }))
    expect(document.querySelectorAll('[data-tree-ship]')).toHaveLength(1)
    expect(document.querySelector('[aria-current="step"]')).toHaveAttribute('data-tree-node', 'math-times-divide')
  })

  it('is always named, though the column is too narrow for the names around it', () => {
    // With the demo's gaps out of the fold the column is crowded enough that the next one's name would lose its place.
    draw({ ...phone, gaps: true })
    const id = document.querySelector('[aria-current="step"]')!.getAttribute('data-tree-node')
    expect(document.querySelector(`[data-tree-name="${id}"]`)!.getAttribute('data-look')).toBe('next')
  })
})
