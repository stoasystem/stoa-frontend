/*
 * 转盘主按钮与新同学的首次落地：主按钮走和点开星座同一条路（StarMapRoute 的 onOpenCluster →
 * useFirstLanding.openCluster），首次落地才算结束：天空标成已落地（返回时不再出 Murmi）。
 * 2026-12 产品决定：新同学按「开始」直接进那颗星的章节（航线页），不再停在星卡上；
 * Murmi 的落地气泡站在转盘卡的主按钮上方。老同学的主按钮照旧：那座星座、那颗星，星卡打开。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Carousel } from '@/features/starmap/components/CarouselCard'
import { layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { allRegions, regionById, regionProgress } from '@/features/starmap/constellation/regions'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { HORIZON, horizonReach } from '@/features/starmap/render/constellations'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { onceKey } from '@/features/starmap/onboarding/shownOnce'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import i18n from '@/i18n'
import { getKnowledgeMap, getReviewSummary } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { guideAlreadyOver } from '../fakes/guide'

vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
}))

const OWNER = 'student-carousel-landing'

beforeAll(async () => {
  await import('@/dev/demo/sky/source')
}, 30_000)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 1280, height: 776, right: 1280, bottom: 776, toJSON: () => ({}),
  } as DOMRect)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.mocked(getReviewSummary).mockReset()
  vi.mocked(getReviewSummary).mockResolvedValue({ dueCount: 0, scheduledCount: 0, nextDueAt: '' })
  guideAlreadyOver(OWNER)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({ user: null })
})

const seen = { path: '', search: '', back: () => {} }
function Where() {
  const location = useLocation()
  const navigate = useNavigate()
  seen.path = location.pathname
  seen.search = location.search
  seen.back = () => navigate(-1)
  return null
}

/**
 * `lit`: a returning student, with this star lit. `offTable`: the recommended star is one the
 * regions' table does not list (as the demo knowledge point), in the topic of mathematics' last
 * constellation, so the layout puts it there.
 */
function mountNewcomer({ lit, offTable = false }: { lit?: string; offTable?: boolean } = {}) {
  const map = demoClusterMap('en')
  const mathRegions = allRegions().filter((region) => region.subjectId === 'math')
  const lastMath = mathRegions[mathRegions.length - 1]!
  const host = map.stars.find((star) => lastMath.units.includes(star.unitId))!
  const extra = offTable
    ? [{ ...host, unitId: 'off-table-star', name: 'Off the table', order: 999, recommendation: { source: 'system' as const, reason: 'grade' as const, relatedUnitId: null } }]
    : []
  vi.mocked(getKnowledgeMap).mockResolvedValue({
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars: [...map.stars, ...extra].map((star) =>
      star.unitId === lit
        ? { ...star, state: 'lit' as const, progress: 1, recommendation: null, unlitPrerequisiteIds: [] }
        : { ...star, state: 'ready' as const, progress: 0, unlitPrerequisiteIds: [], ...(offTable && star.unitId !== 'off-table-star' ? { recommendation: null } : {}) },
    ) as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  })
  localStorage.removeItem(onceKey('clusterHint', OWNER))
  useAuthStore.setState({ user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never, accessToken: 'token', isAuthenticated: true })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <KnowledgeMapSourceProvider>
          <MemoryRouter initialEntries={['/map/math']}>
            <Where />
            <Routes>
              <Route path="/map/:subjectId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
              <Route path="/chapter/:unitId" element={<p data-chapter-page />} />
            </Routes>
          </MemoryRouter>
        </KnowledgeMapSourceProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

// 卡 140：首次落地时第 1 级是转盘；落地之外默认是星座树，转盘要按树上的按钮切过去。
const cardOf = (container: HTMLElement) =>
  waitFor(() => {
    container.querySelector<HTMLElement>('[data-tree-to-carousel]')?.click()
    const found = container.querySelector<HTMLElement>('[data-carousel-card]')
    expect(found).not.toBeNull()
    return found!
  })
const treeOf = (container: HTMLElement) =>
  waitFor(() => {
    const found = container.querySelector<HTMLElement>('[data-constellation-tree]')
    expect(found).not.toBeNull()
    return found!
  })

describe('the carousel’s primary button during a newcomer’s first landing', () => {
  it('rests on the starting constellation, Murmi over its primary button', async () => {
    const view = mountNewcomer()
    await waitFor(() => expect(view.container.querySelector('[data-cluster-landing]')).not.toBeNull())
    const card = await cardOf(view.container)
    const landing = view.container.querySelector<HTMLElement>('[data-cluster-landing]')!
    // The constellation Murmi's line is about is the one the carousel rests on.
    expect(landing.getAttribute('data-cluster-landing')).toBe(card.dataset.carouselRegion)
    expect(card.querySelector('[data-carousel-primary="start"]')).not.toBeNull()
    expect(landing.textContent).toContain('Each constellation is a chapter, and its stars are what you’ll learn. Start with the first one.')
    // One bubble: no clusters' hint, no star card.
    expect(view.container.querySelector('[data-cluster-hint]')).toBeNull()
    expect(view.container.querySelector('[data-first-landing]')).toBeNull()
  })

  it('goes straight into that star’s chapter, and ends the landing: none back on the sky', async () => {
    const view = mountNewcomer()
    await waitFor(() => expect(view.container.querySelector('[data-cluster-landing]')).not.toBeNull())
    const card = await cardOf(view.container)
    const primary = card.querySelector<HTMLButtonElement>('[data-carousel-primary="start"]')
    expect(primary, 'a newcomer is offered to start').not.toBeNull()
    const map = demoClusterMap('en')
    const startUnitId = regionProgress({ ...map, stars: map.stars.map((star) => ({ ...star, state: 'ready' as const })) }, card.dataset.carouselRegion!).startUnitId!

    act(() => {
      fireEvent.click(primary!)
    })

    // The chapter page (the flight path), not the star's card.
    await waitFor(() => expect(seen.path).toBe(`/chapter/${encodeURIComponent(startUnitId)}`))
    expect(view.container.querySelector('[data-chapter-page]')).not.toBeNull()
    expect(sessionStorage.getItem(`stoa.starmap.firstLanding.dismissed.${OWNER}`)).toBeNull()

    // Back on the sky the landing is over: no Murmi by the card again, nor the clusters' hint.
    act(() => seen.back())
    await waitFor(() => expect(seen.path).toBe('/map/math'))
    await treeOf(view.container)
    await act(async () => {})
    expect(view.container.querySelector('[data-cluster-landing]')).toBeNull()
    expect(view.container.querySelector('[data-cluster-hint]')).toBeNull()
  })

  it('still goes into the chapter once Murmi was waved away', async () => {
    const view = mountNewcomer()
    await waitFor(() => expect(view.container.querySelector('[data-cluster-landing]')).not.toBeNull())
    fireEvent.click([...view.container.querySelectorAll<HTMLButtonElement>('[data-cluster-landing] button')].find((button) => button.textContent === 'Look around first')!)
    await waitFor(() => expect(view.container.querySelector('[data-cluster-landing]')).toBeNull())
    const card = await cardOf(view.container)
    act(() => {
      fireEvent.click(card.querySelector<HTMLButtonElement>('[data-carousel-primary="start"]')!)
    })
    await waitFor(() => expect(seen.path).toMatch(/^\/chapter\//))
  })

  it('stays on the landing’s constellation once Murmi was waved away, and "Start here" names the same one', async () => {
    // The recommended star is not in the regions' table: the landing, the carousel and "Start here"
    // all find it in the constellation it is laid out in.
    const view = mountNewcomer({ offTable: true })
    await waitFor(() => expect(view.container.querySelector('[data-cluster-landing]')).not.toBeNull())
    const region = view.container.querySelector<HTMLElement>('[data-cluster-landing]')!.getAttribute('data-cluster-landing')!
    const firstMath = allRegions().find((each) => each.subjectId === 'math')!
    expect(region).not.toBe(firstMath.regionId)
    await waitFor(async () => expect((await cardOf(view.container)).dataset.carouselRegion).toBe(region))

    fireEvent.click([...view.container.querySelectorAll<HTMLButtonElement>('[data-cluster-landing] button')].find((button) => button.textContent === 'Look around first')!)
    await waitFor(() => expect(view.container.querySelector('[data-cluster-landing]')).toBeNull())
    await waitFor(() => expect(view.container.querySelector('[data-start-here]')?.getAttribute('data-start-here')).toBe(region))
    expect((await cardOf(view.container)).dataset.carouselRegion).toBe(region)
  })
})

describe('the carousel’s primary button for a student who has lit a star', () => {
  it('opens as before: that constellation, on the star it names, its card open', async () => {
    const map = demoClusterMap('en')
    const view = mountNewcomer({ lit: map.stars[0].unitId })
    const card = await cardOf(view.container)
    await act(async () => {})
    expect(view.container.querySelector('[data-cluster-landing]')).toBeNull()
    const primary = card.querySelector<HTMLButtonElement>('[data-carousel-primary="start"], [data-carousel-primary="continue"]')!
    const regionId = card.dataset.carouselRegion!
    act(() => {
      fireEvent.click(primary)
    })
    await waitFor(() => expect(seen.path).toBe(`/map/math/cluster/${encodeURIComponent(regionId)}`))
    expect(new URLSearchParams(seen.search).get('star')).toBeTruthy()
  })
})

describe('the carousel stands over the planet’s horizon (card 139 follow-up)', () => {
  it('measures the horizon’s height at its centre onto the stage, and keeps the card 12 over it as over the composer', async () => {
    const view = mountNewcomer()
    const card = await waitFor(() => {
      const found = view.container.querySelector<HTMLElement>('[data-carousel-card]')
      expect(found).not.toBeNull()
      return found!
    })
    const stage = view.container.querySelector<HTMLElement>('[data-starmap-stage]')!
    // The stage is 776 tall here: the planet rises a tenth of it (77.6), its dark rim and edge 6 more.
    expect(stage.style.getPropertyValue('--starmap-horizon')).toBe(`${Math.ceil(horizonReach(776))}px`)
    expect(Math.ceil(horizonReach(776))).toBe(84)
    // Wide: 24 over the composer, or 12 over the horizon, whichever is higher.
    expect(card.className).toContain('bottom-[max(calc(var(--space-24)+var(--page-bottom-inset,0px)),calc(var(--starmap-horizon,0px)+var(--space-12)))]')
  })

  it('reaches as high as the drawn planet: its rise, clamped, its rim, and the rim’s smoothed edge', () => {
    // A short stage: the least rise; a tall one: the most.
    expect(horizonReach(300)).toBe(HORIZON.minPx + HORIZON.rim + HORIZON.smoothPx)
    expect(horizonReach(800)).toBeCloseTo(80 + HORIZON.rim + HORIZON.smoothPx)
    expect(horizonReach(1400)).toBe(HORIZON.maxPx + HORIZON.rim + HORIZON.smoothPx)
  })
})

describe('the carousel’s primary button names its star to the page', () => {
  const sky = () => {
    const map = demoClusterMap('en')
    const newcomer = { ...map, stars: map.stars.map((star) => ({ ...star, state: 'ready' as const, progress: 0 })) }
    const laid = layoutConstellationSky(newcomer, 'en', { seed: 116 })
    const full: StarMap = { ...newcomer, nebulae: laid.nebulae, stars: laid.stars, figures: laid.figures }
    const regionId = full.nebulae.find((nebula) => regionById(nebula.topicId) && regionProgress(full, nebula.topicId).startUnitId)!.topicId
    return { map: full, regionId, startUnitId: regionProgress(full, regionId).startUnitId! }
  }

  function mount(map: StarMap, regionId: string, onOpen?: (regionId: string, unitId: string) => boolean) {
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/map/math?points=10']}>
          <Where />
          <Routes>
            <Route path="*" element={<Carousel map={map} regionId={regionId} prevId={null} nextId={null} wide slotY={200} titleTop={120} onTurn={() => {}} onTurnTo={() => {}} onZoomIn={() => {}} onOpen={onOpen} />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )
  }

  it('hands the page the constellation and the star it names, and leaves the way there to the page', () => {
    const { map, regionId, startUnitId } = sky()
    const onOpen = vi.fn(() => true)
    const view = mount(map, regionId, onOpen)
    fireEvent.click(view.container.querySelector<HTMLButtonElement>('[data-carousel-primary="start"]')!)
    expect(onOpen).toHaveBeenCalledWith(regionId, startUnitId)
    expect(seen.path).toBe('/map/math')
  })

  it('goes there itself when the page does not open it: that star in its constellation’s scene', () => {
    const { map, regionId, startUnitId } = sky()
    const view = mount(map, regionId, () => false)
    fireEvent.click(view.container.querySelector<HTMLButtonElement>('[data-carousel-primary="start"]')!)
    expect(seen.path).toBe(`/map/${subjectOfNebula(map, regionId)}/cluster/${encodeURIComponent(regionId)}`)
    expect(new URLSearchParams(seen.search).get('star')).toBe(startUnitId)
    expect(new URLSearchParams(seen.search).get('points')).toBe('10')
  })
})
