/*
 * Star clusters in production (#747, ADR 0007): the read model places the
 * sky as a few large clusters, and a tap on the whole view opens a cluster
 * (zoomed in, stars and nebulae are chosen as before).
 * Card 137: the clusters are the constellation regions (23 in mathematics); a region's
 * address is the same map flown to it, with its heading (and, but for mathematics, the bar to other constellations: #859), not a route scene;
 * an old cluster id redirects to its region.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { CLUSTER_TABLE } from '@/features/starmap/route/clusters'
import { SHORT_NAMES } from '@/features/starmap/constellation/shortNames.data'
import { nextSubject, regionById, regionProgress } from '@/features/starmap/constellation/regions'
import { routeProgress } from '@/features/starmap/routes/subjectRoutes'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { KnowledgeMapSourceProvider, projectStarMap } from '@/features/starmap/readModelSource'
import { resolveTarget, type LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'
import { guideAlreadyOver } from '../fakes/guide'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))

/** The real mathematics knowledge base as the backend sends it: 101 stars in seven topics. */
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
  guideAlreadyOver('u-1')
})

afterEach(async () => {
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

describe('the read model places the sky as star clusters', () => {
  it('gathers mathematics into thirty regions, every star in one, named in the language on screen', () => {
    const map = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' })
    expect(map.nebulae.map((nebula) => nebula.topicId)).toEqual(CLUSTERS)
    expect(map.stars).toHaveLength(101)
    expect(map.stars.every((star) => CLUSTERS.includes(star.nebulaId))).toBe(true)
    expect(map.nebulae.slice(0, 4).map((nebula) => nebula.name)).toEqual(['Numbers to 1000: place value, adding and subtracting', 'Multiplying, dividing and the rules of arithmetic', 'Patterns, logic and counting', 'Quantities: length, weight, time and money'])
    const de = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'de' })
    expect(de.nebulae[0].name).toBe('Zahlen bis 1000: Stellenwert, Plus und Minus')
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
    expect(resolveTarget(map, 'brueche', unitId)).toEqual({ layer: 'star', nebulaId: 'math-fractions-decimals', unitId })
    expect(resolveTarget(map, 'math-fractions-decimals', unitId)).toEqual({ layer: 'star', nebulaId: 'math-fractions-decimals', unitId })
    expect(resolveTarget(map, 'brueche', undefined)).toEqual({ layer: 'nebula', nebulaId: 'math-fractions-decimals' })
    // Card 137: a topic spread over several regions goes to the region of the star it names.
    expect(resolveTarget(map, 'zahlen', 'zahlen-dezimalstellen-runden-und-ueberschlagen')).toEqual({ layer: 'star', nebulaId: 'math-fractions-decimals', unitId: 'zahlen-dezimalstellen-runden-und-ueberschlagen' })
    expect(resolveTarget(map, 'zahlen', undefined)).toEqual({ layer: 'nebula', nebulaId: 'math-counting-to-1000' })
    // A topic nobody knows, with a star that is there: that star's cluster.
    expect(resolveTarget(map, 'trigonometry', 'geometrie-trigonometrie')).toEqual({ layer: 'star', nebulaId: 'math-circles-similarity-trig', unitId: 'geometrie-trigonometrie' })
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
    const { engine, clock, asked, tapStar } = engineOn(opened)
    expect(engine.zoom.wholeView).toBe(true)
    // 卡 138 A：第 1 级是转盘，点正中那座才打开它。
    engine.carouselTo('math-linear-equations')
    clock.advance(600)
    tapStar(star)
    expect(opened).toHaveBeenCalledWith('math-linear-equations')
    expect(asked).toEqual([])
  })

  it('卡 138 A：点转盘两侧的星座是转过去，不打开', () => {
    const opened = vi.fn(() => true)
    const { engine, clock, asked, tapStar } = engineOn(opened)
    engine.carouselTo('math-linear-equations')
    clock.advance(600)
    // 右边紧挨的那座在正中右侧约一格宽处。
    const centre = engine.starOnScreen(star)!
    const others = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' }).stars.filter((s) => s.nebulaId !== 'math-linear-equations')
    const gap = (unitId: string) => {
      const at = engine.starOnScreen(unitId)!
      return Math.abs(at.x - 720 - 470) + Math.abs(at.y - centre.y)
    }
    const other = others.reduce((best, s) => (gap(s.unitId) < gap(best.unitId) ? s : best))
    expect(gap(other.unitId), 'a neighbour constellation is on the screen').toBeLessThan(200)
    tapStar(other!.unitId)
    clock.advance(600)
    expect(opened).not.toHaveBeenCalled()
    expect(asked).toEqual([])
    expect(engine.carouselRegion).toBe(other!.nebulaId)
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
    const { engine, clock, asked, tapStar } = engineOn()
    engine.carouselTo('math-linear-equations')
    clock.advance(600)
    tapStar(star)
    expect(asked[0]).toMatchObject({ nebulaId: 'math-linear-equations' })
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

  it('names every cluster on the whole view; a cluster chosen there is the same map flown to it, with its heading', async () => {
    const { container } = await openAt('/map/math')
    expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-whole-view', 'true')
    const links = [...container.querySelectorAll<HTMLAnchorElement>('[data-nebula-link]')].map((link) => link.dataset.nebulaLink)
    expect(links).toEqual(CLUSTERS)

    fireEvent.click(container.querySelector('[data-nebula-link="math-linear-equations"]')!)
    expect(where()).toBe('/map/math/cluster/math-linear-equations')
    // No route scene: the map itself, at the region's level, not out of reach.
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'nebula'))
    expect(container.querySelector('[data-cluster-route], [data-cluster-scene]')).toBeNull()
    expect(container.querySelector('[data-starmap-stage]')!.closest('[inert]')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Expressions and linear equations' })).toBeInTheDocument()
    // Mathematics: the planet's own map, with no bar to other constellations (#859).
    expect(container.querySelector('[data-constellation-nav]')).toBeNull()
  })

  it('in another subject the bar to other constellations stands on the one open, goes with a star’s card and with the whole view', async () => {
    vi.mocked(getKnowledgeMap).mockResolvedValue(demoKnowledgeMap(1000))
    const user = userEvent.setup()
    const { container } = await openAt('/map/german')
    const bar = () => container.querySelector('[data-constellation-nav]')
    fireEvent.click(container.querySelector('[data-nebula-link="german-reading"]')!)
    // (Its stars, in learning order: constellationNav.test.tsx, with a canvas.)
    await waitFor(() => expect(container.querySelector('[data-constellation-nav] [data-here]')).not.toBeNull())
    await user.click(container.querySelector<HTMLElement>('[data-starmap-map-link]')!)
    await waitFor(() => expect(where()).toBe('/map/german'))
    expect(bar()).toBeNull()
    await waitFor(() => expect(container.querySelector('[data-nebula-link="german-reading"]')).toHaveFocus())
    cleanup()

    const star = await openAt(`/map/german/cluster/german-reading?star=${regionById('german-reading')!.units[1]}`)
    await waitFor(() => expect(star.container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'star'))
    expect(star.container.querySelector('[data-constellation-nav]')).toBeNull()
    // Back on the region, the bar to the others is there again.
    await user.click(star.container.querySelector<HTMLElement>('[data-starmap-crumb-nebula]')!)
    await waitFor(() => expect(star.container.querySelector('[data-constellation-nav]')).not.toBeNull())
  })

  it('goes back to the whole view, focus on the cluster it opened', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math')
    fireEvent.click(container.querySelector('[data-nebula-link="math-statistics"]')!)
    await waitFor(() => expect(container.querySelector('[data-region-heading="math-statistics"]')).not.toBeNull())
    await user.click(container.querySelector<HTMLElement>('[data-starmap-map-link]')!)
    await waitFor(() => expect(where()).toBe('/map/math'))
    await waitFor(() => expect(container.querySelector('[data-region-heading]')).toBeNull())
    await waitFor(() => expect(container.querySelector('[data-nebula-link="math-statistics"]')).toHaveFocus())
  })

  it('opens ?star= on that star, its card open; closed, the region is there', async () => {
    const user = userEvent.setup()
    const units = regionById('math-counting-to-1000')!.units
    const { container } = await openAt(`/map/math/cluster/math-counting-to-1000?star=${units[1]}`)
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'star'))
    expect(screen.getByRole('article')).toBeInTheDocument()
    await user.click(container.querySelector<HTMLElement>('[data-starmap-crumb-nebula]')!)
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).toHaveAttribute('data-layer', 'nebula'))
    expect(screen.queryByRole('article')).toBeNull()
    expect(container.querySelector('[data-region-heading="math-counting-to-1000"]')).not.toBeNull()
    expect(container.querySelector('[data-constellation-nav]')).toBeNull()
    expect(where()).not.toContain('star=')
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
    const region = CLUSTERS.map((id) => regionProgress(map, id)).find((p) => p.learnFirst !== null)!
    expect(region).toBeDefined()
    vi.mocked(getKnowledgeMap).mockResolvedValue(blocked)
    const user = userEvent.setup()
    const { container } = await openAt(`/map/math/cluster/${region.region.regionId}`)
    const pill = await waitFor(() => {
      const found = container.querySelector<HTMLElement>(`[data-learn-first="${region.learnFirst}"]`)
      expect(found).not.toBeNull()
      return found!
    })
    const other = map.nebulae.find((n) => n.topicId === region.learnFirst)!
    // 卡 140：先修只是推荐，不锁。
    expect(pill).toHaveTextContent(i18n.t('starmap:shell137.learnFirst', { region: other.shortName ?? other.name }))
    expect(pill).toHaveAccessibleName(i18n.t('starmap:shell137.learnFirst', { region: other.name }))
    await user.click(pill)
    await waitFor(() => expect(where()).toBe(`/map/math/${region.learnFirst}`))
  })

  it('sends an old cluster id to its constellation region, or to the region of the star it names (card 137)', async () => {
    await openAt('/map/math/cluster/numbers')
    await act(async () => {})
    expect(where()).toBe('/map/math/cluster/math-counting-to-1000')
  })

  it('takes ?star= along to the region that holds it', async () => {
    const { container } = await openAt('/map/math/cluster/geometry?star=geometrie-trigonometrie')
    await act(async () => {})
    expect(where()).toBe('/map/math/cluster/math-circles-similarity-trig?star=geometrie-trigonometrie')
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

  // 卡 140：第 1 级默认是星座树，转盘要按树右下角的按钮切过去。
  const toCarousel = async (container: HTMLElement, user: ReturnType<typeof userEvent.setup>) => {
    const button = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-tree-to-carousel]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(button).toHaveAccessibleName(i18n.t('starmap:tree.showCarousel'))
    expect(button.textContent).toBe('')
    await user.click(button)
    await waitFor(() => expect(container.querySelector('[data-constellation-tree]')).toBeNull())
  }

  it('卡 140：第 1 级是星座树，节点是星球，状态随进度，点开进那座', async () => {
    wideStage()
    const user = userEvent.setup()
    const { container } = await mount('/map/math', fourSubjects())
    const tree = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-constellation-tree]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(container.querySelector('[data-carousel-card]')).toBeNull()
    const map = projectStarMap(fourSubjects(), { subjectId: 'math', language: 'en' })
    const nodes = [...tree.querySelectorAll<HTMLElement>('[data-tree-node]')]
    expect(nodes.length).toBeGreaterThan(1)
    for (const node of nodes) {
      const progress = regionProgress(map, node.dataset.treeNode!)
      expect(node.dataset.state).toBe(progress.state)
      expect(node.querySelector('.starmap-tree-planet')?.getAttribute('data-state')).toBe(progress.state)
      expect(node).toHaveAccessibleName(new RegExp(`^${SHORT_NAMES[node.dataset.treeNode!]!.en!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `))
    }
    // 卡 143：节点下写短名，带学习状态的样子；推荐的那座一定写。读屏听到的是同一个名字（#878）。
    const labels = [...tree.querySelectorAll<HTMLElement>('[data-tree-name]')]
    expect(labels.length).toBeGreaterThan(1)
    for (const label of labels) {
      expect(label.textContent).toContain(SHORT_NAMES[label.dataset.treeName!]!.en!)
      expect(['next', 'active', 'done', 'open', 'later']).toContain(label.dataset.look)
    }
    expect(labels.filter((label) => label.dataset.look === 'next')).toHaveLength(1)
    const pick = nodes[0].dataset.treeNode!
    // The first click picks it and draws the way there; the second enters.
    await user.click(nodes[0])
    expect(where()).not.toContain(pick)
    await user.click(nodes[0])
    await waitFor(() => expect(where()).toContain(pick))
  })

  // 卡 138 A：第 1 级是转盘：两侧按钮与方向键转一座，转到学科末尾再往后是下一科的第一座。
  it('卡 138 A：转盘两侧按钮转到下一座，按钮下写它的名字；方向键也转，输入框里不转', async () => {
    wideStage()
    const user = userEvent.setup()
    const { container } = await mount('/map/math', fourSubjects())
    await toCarousel(container, user)
    const card = () => container.querySelector<HTMLElement>('[data-carousel-card]')
    await waitFor(() => expect(card()).not.toBeNull())
    const first = card()!.dataset.carouselRegion!
    const next = container.querySelector<HTMLElement>('[data-carousel-step="next"]')!
    const to = next.dataset.carouselTo!
    expect(to).not.toBe(first)
    expect(next.textContent).toBe(i18n.t(regionById(to)!.nameKey))
    await user.click(next)
    await waitFor(() => expect(card()!.dataset.carouselRegion).toBe(to))
    expect(where()).toBe('/map/math')

    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    fireEvent.keyDown(field, { key: 'ArrowLeft' })
    expect(card()!.dataset.carouselRegion).toBe(to)
    field.remove()
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
    await waitFor(() => expect(card()!.dataset.carouselRegion).toBe(first))
  })

  it('卡 138 A：转到学科最后一座，后一个按钮写「下一科」，按下转到下一科的第一座并换到它的地址', async () => {
    wideStage()
    const user = userEvent.setup()
    const { container } = await mount('/map/math', fourSubjects())
    await toCarousel(container, user)
    const ids = projectStarMap(fourSubjects(), { subjectId: 'math', language: 'en' }).subjects.map((g) => g.subjectId)
    const card = () => container.querySelector<HTMLElement>('[data-carousel-card]')
    await waitFor(() => expect(card()).not.toBeNull())
    const step = () => container.querySelector<HTMLElement>('[data-carousel-step="next"]')!
    // 从倒数第二座开始，只转一下就到最后一座：一座座转完整科要十秒。用标题里的星座列表跳过去。
    const map = projectStarMap(fourSubjects(), { subjectId: 'math', language: 'en' })
    const ring = routeProgress(map, 'math').flatMap(({ rows }) => rows.map((p) => p.region.regionId))
    const [start, last] = ring.slice(-2)
    await user.click(container.querySelector<HTMLElement>('[data-carousel-title] [data-starmap-index-button]')!)
    await user.click(container.querySelector<HTMLElement>(`[data-carousel-title] [data-index-region="${start}"]`)!)
    await waitFor(() => expect(card()!.dataset.carouselRegion).toBe(start))
    // 还没到最后一座：后一个按钮仍是本科的下一座。
    expect(step().dataset.carouselSubject).toBeUndefined()
    expect(step().dataset.carouselTo).toBe(last)
    await user.click(step())
    await waitFor(() => expect(card()!.dataset.carouselRegion).toBe(last))
    const subject = step().dataset.carouselSubject!
    expect(subject).toBe(nextSubject('math', 1, ids))
    const name = map.subjects.find((g) => g.subjectId === subject)!.name
    expect(step().getAttribute('aria-label')).toBe(i18n.t('starmap:shell137.nextSubject', { name }))
    const firstOfNext = step().dataset.carouselTo!
    expect(regionById(firstOfNext)?.subjectId).toBe(subject)
    await user.click(step())
    await waitFor(() => expect(card()!.dataset.carouselRegion).toBe(firstOfNext))
    await waitFor(() => expect(where()).toBe(`/map/${subject}`))
  })

  it('卡 138 A：信息卡的主按钮按状态写，按下进那座的近景并选中那颗星', async () => {
    wideStage()
    const user = userEvent.setup()
    const { container } = await mount('/map/math', fourSubjects())
    await toCarousel(container, user)
    const card = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-carousel-card]')
      expect(found).not.toBeNull()
      return found!
    })
    const regionId = card.dataset.carouselRegion!
    const map = projectStarMap(fourSubjects(), { subjectId: 'math', language: 'en' })
    const progress = regionProgress(map, regionId)
    const primary = card.querySelector<HTMLElement>('[data-carousel-primary]')!
    const kind = primary.dataset.carouselPrimary
    expect(kind).toBe(progress.state === 'done' ? 'again' : progress.state === 'untouched' ? 'start' : 'continue')
    await user.click(primary)
    if (kind === 'start' || kind === 'continue') await waitFor(() => expect(where()).toBe(`/map/math/cluster/${regionId}?star=${progress.nextUnitId}`))
  })

  it('卡 138 补：星座区名与「星座名、进度格、点亮数」一行在正中星座上方；底部的卡只剩按钮与圆点。分区与第几座只留给读屏，没有金色状态句', async () => {
    wideStage()
    const { container } = await mount('/map/math', fourSubjects())
    await toCarousel(container, userEvent.setup())
    const card = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-carousel-card]')
      expect(found).not.toBeNull()
      return found!
    })
    const regionId = card.dataset.carouselRegion!
    const region = regionById(regionId)!
    const map = projectStarMap(fourSubjects(), { subjectId: 'math', language: 'en' })
    const { route } = routeProgress(map, 'math').find(({ route }) => route.regionIds.includes(regionId))!
    const members = regionMembers(map, regionId)
    const lit = members.filter((s) => s.state === 'lit').length

    // 标题块：同一座，标题一行，下面一个容器装星座名、进度格、分数。
    const title = container.querySelector<HTMLElement>('[data-carousel-title]')!
    expect(title.dataset.carouselRegion).toBe(regionId)
    expect(title.querySelector('h2')!.textContent).toBe(i18n.t(region.nameKey))
    const meta = title.querySelector<HTMLElement>('[data-carousel-meta]')!
    expect(meta.querySelector('[data-carousel-progress]')).not.toBeNull()
    expect(meta.querySelectorAll('[data-segment]')).toHaveLength(members.length)
    expect(meta.firstElementChild!.textContent).toBe(i18n.t(region.constellationNameKey))
    expect(meta.firstElementChild!.className).toContain('truncate')
    expect(meta.textContent).toContain(i18n.t('starmap:summary.lit', { lit, total: members.length }))

    // 底部的卡不再重复名字与进度：只有按钮与位置圆点，名字只给读屏（卡的组名）。
    expect(card.querySelector('h2, [data-carousel-meta]')).toBeNull()
    expect(card).toHaveAttribute('aria-label', i18n.t(region.nameKey))

    // 航线与它在上面的编号还在，但只给读屏。
    const position = title.querySelector<HTMLElement>('[data-carousel-position]')!
    expect(position).toHaveClass('sr-only')
    expect(position.textContent).toBe(
      i18n.t('starmap:carousel138.position', { sector: i18n.t(route.nameKey!), index: route.regionIds.indexOf(regionId) + 1, count: route.regionIds.length }),
    )

    // 金色状态句去掉了。
    expect(container.querySelector('[data-carousel-hint]')).toBeNull()
    expect(i18n.exists('starmap:carousel138.hint.untouched')).toBe(false)
  })

  it('has no subject buttons once a region is open', async () => {
    const { container } = await mount('/map/math/cluster/math-linear-equations')
    await waitFor(() => expect(container.querySelector('[data-region-heading="math-linear-equations"]')).not.toBeNull())
    expect(container.querySelector('[data-subject-step]')).toBeNull()
  })

  // 卡 140：星座页两侧「来自哪里 / 通向哪里」栏已删，宽屏也不再有。
  it('has no sides of where a region comes from and leads to, even on a wide stage', async () => {
    wideStage()
    const { container } = await mount('/map/math/cluster/math-linear-equations')
    await waitFor(() => expect(container.querySelector('[data-region-heading="math-linear-equations"]')).not.toBeNull())
    expect(container.querySelector('[data-region-ports], [data-region-port-side], [data-region-port]')).toBeNull()
    expect(container.textContent).not.toMatch(/Where it comes from|Leads on to|prerequisites?\b/)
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
    await waitFor(() => expect(where()).toMatch(/^\/map\/math\/cluster\/math-[a-z0-9-]+\?star=/))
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
