/*
 * Star clusters in production (#747, ADR 0007): the read model places the
 * sky as a few large clusters, and a tap on the whole view opens a cluster
 * (zoomed in, stars and nebulae are chosen as before).
 * Card 137: the clusters are the constellation regions (16 in mathematics); a region's
 * address is the same map flown to it, with its heading and learning order, not a route scene;
 * an old cluster id redirects to its region.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { CLUSTER_TABLE } from '@/features/starmap/route/clusters'
import { nextSubject, regionById, regionProgress } from '@/features/starmap/constellation/regions'
import { regionPorts } from '@/features/starmap/components/RegionShell'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { KnowledgeMapSourceProvider, projectStarMap } from '@/features/starmap/readModelSource'
import { resolveTarget, type LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))

/** The real mathematics knowledge base as the backend sends it: 98 stars in seven topics. */
function knowledgeBaseSky(): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  return {
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: map.stars as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  }
}

const CLUSTERS = CLUSTER_TABLE.filter((d) => d.clusterId.startsWith('math-')).map((d) => d.clusterId)

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(async () => {
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

describe('the read model places the sky as star clusters', () => {
  it('gathers mathematics into sixteen regions, every star in one, named in the language on screen', () => {
    const map = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' })
    expect(map.nebulae.map((nebula) => nebula.topicId)).toEqual(CLUSTERS)
    expect(map.stars).toHaveLength(98)
    expect(map.stars.every((star) => CLUSTERS.includes(star.nebulaId))).toBe(true)
    expect(map.nebulae.slice(0, 4).map((nebula) => nebula.name)).toEqual(['Numbers, arithmetic and logic', 'Fractions, decimals and percentages', 'Divisibility and number systems', 'Patterns and sequences'])
    const de = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'de' })
    expect(de.nebulae[0].name).toBe('Zahlen, Rechnen und Logik')
  })

  it('draws the same picture whatever the student has lit', () => {
    const sky = knowledgeBaseSky()
    const fresh = { ...sky, stars: sky.stars.map((star) => ({ ...star, state: 'ready' as const, unlitPrerequisiteIds: [] })) }
    const at = (response: KnowledgeMapResponse) => projectStarMap(response, { subjectId: 'math', language: 'en' }).stars.map((s) => [s.unitId, s.x, s.y])
    expect(at(fresh)).toEqual(at(sky))
  })

  it('finds a star from a link made with its topic, not its cluster (the chapter, Ask, a lighting)', () => {
    const map = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' })
    const unitId = 'brueche-brueche-kuerzen-addieren-und-subtrahieren'
    expect(resolveTarget(map, 'brueche', unitId)).toEqual({ layer: 'star', nebulaId: 'math-fractions', unitId })
    expect(resolveTarget(map, 'math-fractions', unitId)).toEqual({ layer: 'star', nebulaId: 'math-fractions', unitId })
    expect(resolveTarget(map, 'brueche', undefined)).toEqual({ layer: 'nebula', nebulaId: 'math-fractions' })
    // Card 137: a topic spread over several regions goes to the region of the star it names.
    expect(resolveTarget(map, 'zahlen', 'zahlen-rechnen-mit-dezimalzahlen')).toEqual({ layer: 'star', nebulaId: 'math-fractions', unitId: 'zahlen-rechnen-mit-dezimalzahlen' })
    expect(resolveTarget(map, 'zahlen', undefined)).toEqual({ layer: 'nebula', nebulaId: 'math-integers' })
    // A topic nobody knows, with a star that is there: that star's cluster.
    expect(resolveTarget(map, 'trigonometry', 'geometrie-trigonometrie')).toEqual({ layer: 'star', nebulaId: 'math-plane-geometry', unitId: 'geometrie-trigonometrie' })
    expect(resolveTarget(map, 'nowhere', 'nobody')).toEqual({ layer: 'map' })
  })
})

describe('a tap on the whole view', () => {
  function engineOn(onOpenCluster?: (id: string) => boolean) {
    const clock = fakeClock()
    const asked: LayerTarget[] = []
    const engine = new StarMapEngine({
      renderer: recordingRenderer(),
      theme: THEME,
      reducedMotion: true,
      scheduler: clock,
      now: clock.now,
      galaxy: true,
      onRequestTarget: (target) => asked.push(target),
      onOpenCluster,
    })
    engine.setViewport(1440, 900, 1, { top: 120, bottom: 90 })
    engine.setData(projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' }), { layer: 'map' })
    clock.advance(20)
    const tapStar = (unitId: string) => {
      const at = engine.starOnScreen(unitId)!
      engine.pointerDown(1, at.x, at.y)
      engine.pointerUp(1, at.x, at.y)
      clock.advance(600)
    }
    return { engine, clock, asked, tapStar }
  }
  const star = 'gleichungen-lineare-gleichungen-loesen'

  it('opens the cluster under it, with no flight and no card', () => {
    const opened = vi.fn(() => true)
    const { engine, asked, tapStar } = engineOn(opened)
    expect(engine.zoom.wholeView).toBe(true)
    tapStar(star)
    expect(opened).toHaveBeenCalledWith('math-equations')
    expect(asked).toEqual([])
  })

  it('zoomed in past the whole view, chooses as before', () => {
    const opened = vi.fn(() => true)
    const { engine, clock, asked, tapStar } = engineOn(opened)
    for (let i = 0; i < 6; i += 1) {
      engine.step('in')
      clock.advance(1000)
    }
    expect(engine.zoom.wholeView).toBe(false)
    const target = engine.starOnScreen(star)
    expect(target).not.toBeNull()
    tapStar(star)
    expect(opened).not.toHaveBeenCalled()
    expect(asked.length).toBeGreaterThan(0)
  })

  it('flies in as before on a page that opens no cluster', () => {
    const { asked, tapStar } = engineOn()
    tapStar(star)
    expect(asked[0]).toMatchObject({ nebulaId: 'math-equations' })
  })
})

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}

describe('a region on the map route (card 137: no route scene, the same map flown to it)', () => {
  beforeEach(() => {
    vi.mocked(getKnowledgeMap).mockReset()
    vi.mocked(getKnowledgeMap).mockResolvedValue(knowledgeBaseSky())
    useAuthStore.setState({
      user: { id: 'u-1', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
      accessToken: 'token',
      isAuthenticated: true,
    })
    // The clusters' hint (#747) has its own tests (starmapClusterGuide747).
    localStorage.setItem('stoa.starmap.constellationHint.u-1', '1')
  })

  async function openAt(path: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    const view = render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <KnowledgeMapSourceProvider>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route path="/map/:subjectId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
                <Route path="*" element={null} />
              </Routes>
              <Where />
            </MemoryRouter>
          </KnowledgeMapSourceProvider>
        </QueryClientProvider>
      </I18nextProvider>,
    )
    await waitFor(() => expect(view.container.querySelector('[data-starmap-stage]')).not.toBeNull())
    return view
  }
  const where = () => screen.getByTestId('where').textContent

  it('names every cluster on the whole view; a cluster chosen there is the same map flown to it, with its heading and learning order', async () => {
    const { container } = await openAt('/map/math')
    expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-whole-view', 'true')
    const links = [...container.querySelectorAll<HTMLAnchorElement>('[data-nebula-link]')].map((link) => link.dataset.nebulaLink)
    expect(links).toEqual(CLUSTERS)

    fireEvent.click(container.querySelector('[data-nebula-link="math-equations"]')!)
    expect(where()).toBe('/map/math/cluster/math-equations')
    // No route scene: the map itself, at the region's level, not out of reach.
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'nebula'))
    expect(container.querySelector('[data-cluster-route], [data-cluster-scene]')).toBeNull()
    expect(container.querySelector('[data-starmap-stage]')!.closest('[inert]')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Expressions, equations and inequalities' })).toBeInTheDocument()
    // The learning order: the region's stars in the order the regroup table gives them.
    const order = [...container.querySelectorAll<HTMLElement>('[data-order-unit]')].map((b) => b.dataset.orderUnit)
    const units = regionById('math-equations')!.units
    expect(order).toEqual(units.filter((unitId) => order.includes(unitId)))
    expect(order.length).toBeGreaterThan(3)
  })

  it('goes back to the whole view, focus on the cluster it opened', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math')
    fireEvent.click(container.querySelector('[data-nebula-link="math-statistics"]')!)
    await waitFor(() => expect(container.querySelector('[data-learning-order]')).not.toBeNull())
    await user.click(container.querySelector<HTMLElement>('[data-starmap-map-link]')!)
    await waitFor(() => expect(where()).toBe('/map/math'))
    expect(container.querySelector('[data-learning-order]')).toBeNull()
    await waitFor(() => expect(container.querySelector('[data-nebula-link="math-statistics"]')).toHaveFocus())
  })

  it('opens ?star= on that star, its card open; a star picked in the learning order opens that one', async () => {
    const user = userEvent.setup()
    const units = regionById('math-integers')!.units
    const { container } = await openAt(`/map/math/cluster/math-integers?star=${units[1]}`)
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'star'))
    expect(container.querySelector(`[data-order-unit="${units[1]}"]`)).toBeNull()
    expect(screen.getByRole('article')).toBeInTheDocument()
    // Back on the region, the learning order is there to pick from.
    await user.click(container.querySelector<HTMLElement>('[data-star-back]')!)
    await waitFor(() => expect(container.querySelector(`[data-order-unit="${units[2]}"]`)).not.toBeNull())
    expect(where()).not.toContain('star=')
    await user.click(container.querySelector<HTMLElement>(`[data-order-unit="${units[2]}"]`)!)
    await waitFor(() => expect(where()).toBe(`/map/math/math-integers/${units[2]}`))
  })

  it('says to learn another region first where nothing here can start yet, and goes there', async () => {
    const sky = knowledgeBaseSky()
    const fresh = { ...sky, stars: sky.stars.map((star) => ({ ...star, state: 'ready' as const, recommendation: null })) }
    // Every prerequisite unlit: a region whose every star waits on another region.
    const ids = new Set(fresh.stars.map((s) => s.unitId))
    const waiting = new Map<string, string[]>()
    for (const { from, to } of fresh.prerequisites) if (ids.has(from)) waiting.set(to, [...(waiting.get(to) ?? []), from])
    const blocked = { ...fresh, stars: fresh.stars.map((star) => ({ ...star, unlitPrerequisiteIds: waiting.get(star.unitId) ?? [] })) }
    const map = projectStarMap(blocked, { subjectId: 'math', language: 'en' })
    const region = CLUSTERS.map((id) => regionProgress(map, id)).find((p) => p.startBlockedBy !== null)!
    expect(region).toBeDefined()
    vi.mocked(getKnowledgeMap).mockResolvedValue(blocked)
    const user = userEvent.setup()
    const { container } = await openAt(`/map/math/cluster/${region.region.regionId}`)
    const pill = await waitFor(() => {
      const found = container.querySelector<HTMLElement>(`[data-learn-first="${region.startBlockedBy}"]`)
      expect(found).not.toBeNull()
      return found!
    })
    const other = map.nebulae.find((n) => n.topicId === region.startBlockedBy)!.name
    expect(pill).toHaveTextContent(`Learn ${other} first`)
    await user.click(pill)
    await waitFor(() => expect(where()).toBe(`/map/math/${region.startBlockedBy}`))
  })

  it('sends an old cluster id to its constellation region, or to the region of the star it names (card 137)', async () => {
    await openAt('/map/math/cluster/numbers')
    await act(async () => {})
    expect(where()).toBe('/map/math/cluster/math-integers')
  })

  it('takes ?star= along to the region that holds it', async () => {
    const { container } = await openAt('/map/math/cluster/geometry?star=geometrie-trigonometrie')
    await act(async () => {})
    expect(where()).toBe('/map/math/cluster/math-plane-geometry?star=geometrie-trigonometrie')
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'star'))
    expect(screen.getByRole('article')).toBeInTheDocument()
  })

  it('sends a cluster the sky does not have to the subject seen whole', async () => {
    await openAt('/map/math/cluster/nowhere')
    await act(async () => {})
    expect(where()).toBe('/map/math')
  })
})

describe('the shell around the map (card 137)', () => {
  beforeEach(() => {
    vi.mocked(getKnowledgeMap).mockReset()
    useAuthStore.setState({
      user: { id: 'u-1', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
      accessToken: 'token',
      isAuthenticated: true,
    })
    localStorage.setItem('stoa.starmap.constellationHint.u-1', '1')
    sessionStorage.clear()
  })

  async function mount(path: string, sky: KnowledgeMapResponse = knowledgeBaseSky()) {
    vi.mocked(getKnowledgeMap).mockResolvedValue(sky)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    const view = render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <KnowledgeMapSourceProvider>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route path="/map/:subjectId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/:topicId/:unitId" element={<StarMapRoute />} />
                <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
                <Route path="*" element={null} />
              </Routes>
              <Where />
            </MemoryRouter>
          </KnowledgeMapSourceProvider>
        </QueryClientProvider>
      </I18nextProvider>,
    )
    await waitFor(() => expect(view.container.querySelector('[data-starmap-stage]')).not.toBeNull())
    return view
  }
  const where = () => screen.getByTestId('where').textContent

  it('cycles the subjects both ways, wrapping at the ends', () => {
    const all = ['math', 'english', 'physics', 'german']
    expect(nextSubject('math', 1, all)).toBe('english')
    expect(nextSubject('german', 1, all)).toBe('math')
    expect(nextSubject('math', -1, all)).toBe('german')
    expect(nextSubject('chemistry', 1, ['physics', 'chemistry'])).toBe('physics')
  })

  const wideStage = () =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900, toJSON: () => ({}),
    } as DOMRect)
  /** The demo backend's sky: mathematics, English, physics, German and chemistry, each with its stars. */
  const fourSubjects = (): KnowledgeMapResponse => demoKnowledgeMap(1000)

  it('names the subject on each side of the panorama, and goes there; the arrow keys do too, not from a field', async () => {
    wideStage()
    const user = userEvent.setup()
    const { container } = await mount('/map/math', fourSubjects())
    const prev = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-subject-step="prev"]')
      expect(found).not.toBeNull()
      return found!
    })
    const next = container.querySelector<HTMLElement>('[data-subject-step="next"]')!
    const ids = projectStarMap(fourSubjects(), { subjectId: 'math', language: 'en' }).subjects.map((g) => g.subjectId)
    expect(next.dataset.subjectStepTo).toBe(nextSubject('math', 1, ids))
    expect(prev.dataset.subjectStepTo).toBe(nextSubject('math', -1, ids))
    await user.click(next)
    await waitFor(() => expect(where()).toBe(`/map/${nextSubject('math', 1, ids)}`))

    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    fireEvent.keyDown(field, { key: 'ArrowLeft' })
    expect(where()).toBe(`/map/${nextSubject('math', 1, ids)}`)
    field.remove()
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
    await waitFor(() => expect(where()).toBe('/map/math'))
  })

  it('has no subject buttons once a region is open', async () => {
    const { container } = await mount('/map/math/cluster/math-equations')
    await waitFor(() => expect(container.querySelector('[data-learning-order]')).not.toBeNull())
    expect(container.querySelector('[data-subject-step]')).toBeNull()
  })

  it('lists where a region comes from and leads to, and goes to one', async () => {
    wideStage()
    const user = userEvent.setup()
    const map = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' })
    const { container } = await mount('/map/math/cluster/math-equations')
    const ports = regionPorts(map, 'math-equations')
    expect(ports.from.length + ports.to.length).toBeGreaterThan(0)
    const first = ports.from[0] ?? ports.to[0]
    const button = await waitFor(() => {
      const found = container.querySelector<HTMLElement>(`[data-region-port="${first.nebulaId}"]`)
      expect(found).not.toBeNull()
      return found!
    })
    await user.click(button)
    await waitFor(() => expect(where()).toBe(`/map/math/${first.nebulaId}`))
  })

  it('offers "start here" once a session where nothing in the subject is started, and goes to that star', async () => {
    const sky = knowledgeBaseSky()
    const untouched = { ...sky, stars: sky.stars.map((star) => ({ ...star, state: 'ready' as const, recommendation: null, unlitPrerequisiteIds: [] })) }
    const user = userEvent.setup()
    const first = await mount('/map/math', untouched)
    const pill = await waitFor(() => {
      const found = first.container.querySelector<HTMLElement>('[data-start-here-go]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(pill.textContent).toMatch(/^Start here: .+ · .+$/)
    await user.click(pill)
    await waitFor(() => expect(where()).toMatch(/^\/map\/math\/cluster\/math-[a-z-]+\?star=/))
    first.unmount()
    const again = await mount('/map/math', untouched)
    await act(async () => {})
    expect(again.container.querySelector('[data-start-here]')).toBeNull()
  })

  it('outlines "Practise again" on a lit star; gold is for starting and going on', async () => {
    const sky = knowledgeBaseSky()
    const lit = sky.stars.find((star) => star.state === 'lit')!
    const ready = sky.stars.find((star) => star.state === 'ready')!
    const map = projectStarMap(sky, { subjectId: 'math', language: 'en' })
    const nebulaOf = (unitId: string) => map.stars.find((s) => s.unitId === unitId)!.nebulaId
    const one = await mount(`/map/math/${nebulaOf(lit.unitId)}/${lit.unitId}`, sky)
    const primary = await waitFor(() => {
      const found = one.container.querySelector<HTMLElement>('[data-star-primary]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(primary.dataset.starPrimary).toBe('outline')
    expect(primary.closest('.starmap-outline')).not.toBeNull()
    expect(primary.closest('.starmap-gold')).toBeNull()
    expect(primary).toHaveTextContent('Practise again')
    one.unmount()
    const two = await mount(`/map/math/${nebulaOf(ready.unitId)}/${ready.unitId}`, sky)
    await waitFor(() => expect(two.container.querySelector('[data-star-primary]')).not.toBeNull())
    expect(two.container.querySelector<HTMLElement>('[data-star-primary]')!.dataset.starPrimary).toBe('gold')
  })
})
