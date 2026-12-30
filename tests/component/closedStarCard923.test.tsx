/*
 * 关掉的星卡不再打开（#923）：`?star=` 只属于星座区那一个地址，从那里去别处都不带走它。
 *
 *   - Esc 关掉星卡、回到全景后，再点同一座星座，打开的是星座；浏览器后退仍回到那张星卡；
 *   - StarMapRoute 交给星图的每个跳转都去掉旧的 star，其余参数照留，新选的星写自己的；
 *   - 点亮后的落点、第一次点亮后拉远、找一颗星，自己换地址时也一样。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { openOnTree } from './openOnTree'
import type { ComponentProps, ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { DEMO_KNOWLEDGE_POINT } from '@/dev/demo/sky/demoSky'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { demoStarMapOverride } from '@/dev/preview/lighting'
import type { StarMapView } from '@/features/starmap/components/StarMapView'
import { regionById } from '@/features/starmap/constellation/regions'
import { useFindStar, type FindStarArrival } from '@/features/starmap/findStar/useFindStar'
import { FLARE_MS, FLARE_PEAK_MS } from '@/features/starmap/lighting/flare'
import { LightingEventSourceContext, type LightingEventSource } from '@/features/starmap/lighting/lightingEvents'
import { useLightingStage } from '@/features/starmap/lighting/useLightingStage'
import { REVEAL_HOLD_MS, useFirstReveal, type FirstReveal } from '@/features/starmap/onboarding/useFirstReveal'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import { useLitMomentsStore } from '@/store/litMomentsStore'
import type { KnowledgeMapResponse } from '@/types/practice'

type ViewProps = ComponentProps<typeof StarMapView>
/** What the route last handed the map: its ways to other addresses. */
const shown = vi.hoisted(() => ({ props: null as unknown }))

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))
vi.mock('@/features/starmap/components/StarMapView', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/starmap/components/StarMapView')>()
  return {
    ...actual,
    StarMapView: (props: ViewProps) => {
      shown.props = props
      return <actual.StarMapView {...props} />
    },
  }
})

const REGION = 'math-counting-to-1000'
const [OTHER, STAR] = regionById(REGION)!.units
const ELSEWHERE = 'math-linear-equations'
const ELSEWHERE_STAR = regionById(ELSEWHERE)!.units[0]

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

let go: NavigateFunction
function Where() {
  const location = useLocation()
  go = useNavigate()
  return <output data-testid="where">{location.pathname + location.search}</output>
}
const where = () => screen.getByTestId('where').textContent

beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.mocked(getKnowledgeMap).mockReset()
  vi.mocked(getKnowledgeMap).mockResolvedValue(knowledgeBaseSky())
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
  useLitMomentsStore.setState({ byOwner: {} })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
})

async function openAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <KnowledgeMapSourceProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/map/:subjectId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId/:unitId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
            </Routes>
            <Where />
          </MemoryRouter>
        </KnowledgeMapSourceProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  const layer = () => container.querySelector('[data-starmap-stage]')?.getAttribute('data-layer')
  await waitFor(() => expect(layer()).toBe(path.includes('star=') ? 'star' : 'nebula'))
  const escape = async (to: string) => {
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(layer()).toBe(to))
  }
  const openRegion = async () => {
    await openOnTree(container, REGION)
    await waitFor(() => expect(layer()).not.toBe('map'))
  }
  return { layer, escape, openRegion }
}

describe('a star card closed on a ?star= address', () => {
  it('stays closed: the same constellation tapped on the whole view opens as a constellation', async () => {
    const { layer, escape, openRegion } = await openAt(`/map/math/cluster/${REGION}?star=${STAR}`)
    expect(screen.getByRole('article')).toBeInTheDocument()
    await escape('nebula')
    expect(where()).toBe(`/map/math/${REGION}`)
    await escape('map')
    expect(where()).toBe('/map/math')
    await openRegion()
    expect(where()).toBe(`/map/math/cluster/${REGION}`)
    expect(layer()).toBe('nebula')
    expect(screen.queryByRole('article')).toBeNull()
  })

  it('opens the constellation just as from an address without a star', async () => {
    const { layer, escape, openRegion } = await openAt(`/map/math/cluster/${REGION}`)
    await escape('map')
    await openRegion()
    expect(where()).toBe(`/map/math/cluster/${REGION}`)
    expect(layer()).toBe('nebula')
  })

  it("is there again on the browser's back", async () => {
    const { layer, escape } = await openAt(`/map/math/cluster/${REGION}?star=${STAR}`)
    await escape('nebula')
    act(() => void go(-1))
    await waitFor(() => expect(layer()).toBe('star'))
    expect(where()).toBe(`/map/math/cluster/${REGION}?star=${STAR}`)
    expect(screen.getByRole('article')).toBeInTheDocument()
  })
})

describe('every way the route gives the map out of a ?star= address', () => {
  const ways: [name: string, take: (props: ViewProps) => void, to: string][] = [
    ['the constellation', (p) => p.onNavigate({ layer: 'nebula', nebulaId: REGION }), `/map/math/${REGION}?points=1000`],
    ['the whole view', (p) => p.onNavigate({ layer: 'map' }), '/map/math?points=1000'],
    ['another star', (p) => p.onNavigate({ layer: 'star', nebulaId: REGION, unitId: OTHER }), `/map/math/${REGION}/${OTHER}?points=1000`],
    ['a pan to another galaxy', (p) => p.onCentreGalaxy!('physics'), '/map/physics?points=1000'],
    ['a constellation opened', (p) => void p.onOpenCluster!(ELSEWHERE), `/map/math/cluster/${ELSEWHERE}?points=1000`],
    ['a constellation opened on a star', (p) => void p.onOpenCluster!(ELSEWHERE, ELSEWHERE_STAR), `/map/math/cluster/${ELSEWHERE}?points=1000&star=${ELSEWHERE_STAR}`],
    ['a jump to a constellation', (p) => p.onJump!({ subjectId: 'math', regionId: ELSEWHERE }), '/map/math?points=1000'],
    ['a jump to a star', (p) => p.onJump!({ subjectId: 'math', regionId: ELSEWHERE, unitId: ELSEWHERE_STAR }), `/map/math/cluster/${ELSEWHERE}?star=${ELSEWHERE_STAR}&points=1000`],
    ["another subject's tree", (p) => p.onTreeAcross!('physics'), '/map/physics?points=1000'],
  ]
  it.each(ways)('%s: the old star left behind, the other parameters kept', async (_, take, to) => {
    await openAt(`/map/math/cluster/${REGION}?points=1000&star=${STAR}`)
    act(() => take(shown.props as ViewProps))
    expect(where()).toBe(to)
  })
})

describe('the addresses the map changes by itself', () => {
  const KP = DEMO_KNOWLEDGE_POINT.unitId
  const TOPIC = DEMO_KNOWLEDGE_POINT.topicId
  const LESSONS = DEMO_KNOWLEDGE_POINT.lessons.map((lesson) => lesson.lessonId)
  const demoMap = (completed: readonly string[] = []) =>
    demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000, completed)
  const at = (probe: ReactNode, state?: unknown) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: `/map/math/cluster/${TOPIC}`, search: `?star=${KP}&points=1000`, state }]}>
        {probe}
        <Where />
      </MemoryRouter>,
    )

  it('back from a lighting, the constellation in place of its star', async () => {
    const waiting = [{ unitId: KP, litAt: '2026-10-04T09:00:00.000Z', litAtSource: 'observed' as const }]
    const source: LightingEventSource = { unacknowledged: async () => waiting, known: () => waiting, acknowledge: async () => {}, subscribe: () => () => {} }
    const map = demoMap(LESSONS)
    const target: LayerTarget = { layer: 'star', nebulaId: TOPIC, unitId: KP }
    const Probe = () => {
      const onStar = useLocation().pathname.includes('/cluster/')
      useLightingStage(map, onStar ? target : { layer: 'nebula', nebulaId: TOPIC })
      return null
    }
    at(
      <LightingEventSourceContext.Provider value={source}>
        <Probe />
      </LightingEventSourceContext.Provider>,
    )
    await act(async () => {})
    expect(where()).toBe(`/map/math/${TOPIC}?points=1000`)
  })

  it('pulled back after the first lighting, and on to the next star', () => {
    vi.useFakeTimers()
    const map = asNewcomer(demoMap(), LESSONS)
    const out = { current: null as FirstReveal | null }
    const Probe = () => {
      const { pathname } = useLocation()
      out.current = useFirstReveal(map, pathname === '/map/math' ? { layer: 'map' } : { layer: 'nebula', nebulaId: TOPIC }, () => {})
      return null
    }
    at(<Probe />)
    act(() => out.current!.onReveal(KP))
    act(() => void vi.advanceTimersByTime(FLARE_MS - FLARE_PEAK_MS + REVEAL_HOLD_MS))
    expect(where()).toBe('/map/math?points=1000')
    const next = out.current!.star!
    expect(out.current!.next).toBe(`/map/math/${next.nebulaId}/${next.unitId}?points=1000`)
  })

  it('finding a star with others missing on the way', () => {
    const map = demoMap()
    const Probe = () => {
      useFindStar(map)
      return null
    }
    const arrival: FindStarArrival = { findStar: { unitId: 'algebra-64' } }
    at(<Probe />, arrival)
    expect(where()).toBe('/map/math?points=1000')
  })
})
