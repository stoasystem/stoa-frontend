/*
 * The design preview draws the production star map (#747): the demo
 * backend's `GET /practice/knowledge-map` has the real mathematics knowledge
 * base, which the production read model gathers into the constellation
 * regions of card 137, and the demo knowledge point -- the one star with a
 * chapter -- is in "Circles, similarity and trigonometry", mathematics'
 * recommendation, so that region's route opens on a star whose
 * "Start practising" opens a real chapter.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PreviewLighting } from '@/dev/preview/lighting'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import { DEMO_BRIDGE_STAR, DEMO_KNOWLEDGE_POINT } from '@/dev/demo/sky/demoSky'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { SURFACES } from '@/dev/preview/surfaces'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { planetsInRouteOrder } from '@/features/starmap/constellation/regionSky'
import { regionById, regionProgress } from '@/features/starmap/constellation/regions'
import { resolveTarget } from '@/features/starmap/view/layers'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))

const regionsOf = (subject: string) => REGIONS_137.filter((r) => r.subjectId === subject).map((r) => r.regionId)

describe('the design preview star map (#747)', () => {
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const clusters = planetsInRouteOrder(map, 'en')

  it('is mathematics in thirty constellation regions', () => {
    expect(clusters.map((cluster) => cluster.regionId)).toEqual(regionsOf('math'))
    expect(clusters.reduce((sum, cluster) => sum + cluster.stars.length, 0)).toBe(102)
  })

  it('opens Circles, similarity and trigonometry on the demo knowledge point, which has a chapter', () => {
    const next = regionProgress(map, 'math-circles-similarity-trig').nextUnitId
    expect(next).toBe(DEMO_KNOWLEDGE_POINT.unitId)
    expect(map.stars.find((star) => star.unitId === next)!.chapter.lessonCount).toBeGreaterThan(0)
  })

  it('draws physics, German and English from the knowledge base too, in clusters, and keeps chemistry a cluster a topic', () => {
    const of = (subjectId: string) => planetsInRouteOrder(projectStarMap(demoKnowledgeMap(1000), { subjectId, language: 'en' }), 'en').map((p) => ({ clusterId: p.regionId, stars: p.stars, total: p.stars.length }))
    expect(of('physics').map((cluster) => cluster.clusterId)).toEqual(regionsOf('physics'))
    expect(of('physics').reduce((sum, cluster) => sum + cluster.total, 0)).toBe(36)
    // Refraction, the demo sky's star that builds on the demo knowledge point, joins Oscillations, sound and light.
    const waves = of('physics').find((cluster) => cluster.clusterId === 'physics-waves-sound-light')!
    // 卡 140 重排后该区有几颗按表算，再加上 Refraction 一颗。
    expect(waves.total).toBe(regionById('physics-waves-sound-light')!.units.length + 1)
    expect(waves.stars.some((star) => star.unitId === DEMO_BRIDGE_STAR)).toBe(true)
    expect(of('german').map((cluster) => cluster.clusterId)).toEqual(regionsOf('german'))
    expect(of('english').map((cluster) => cluster.clusterId)).toEqual(regionsOf('english'))
    expect(of('chemistry').map((cluster) => cluster.clusterId)).toContain('reactions')
    // Refraction still waits on the demo knowledge point, across subjects.
    const refraction = waves.stars.find((star) => star.unitId === DEMO_BRIDGE_STAR)!
    expect(refraction.unlitPrerequisiteIds).toEqual([DEMO_KNOWLEDGE_POINT.unitId])
  })

  it('has one recommendation in each subject the demo student takes', () => {
    const sky = demoKnowledgeMap(1000)
    const subjectOf = new Map(sky.nebulae.map((nebula) => [nebula.topicId, nebula.subjectId]))
    const recommended = sky.stars.filter((star) => star.recommendation).map((star) => subjectOf.get(star.nebulaId))
    expect(recommended.sort()).toEqual(['english', 'german', 'math', 'physics'])
  })

  it('opens every star map surface on what it names', () => {
    for (const surface of SURFACES.filter((s) => s.id.startsWith('map-') && !s.demo)) {
      const [pathname] = surface.path(1000).split('?')
      const [, , subjectId, topicId, unitId] = pathname.split('/')
      if (topicId === 'cluster' || !topicId) continue
      const projected = projectStarMap(demoKnowledgeMap(1000), { subjectId, language: 'en' })
      expect(resolveTarget(projected, topicId, unitId).layer, surface.id).toBe(unitId ? 'star' : 'nebula')
    }
  })
})

/*
 * The preview builds its own tree around AppRoutes (`src/dev/preview/main.tsx`),
 * not AppRouter, so the production source has to be mounted there too: with
 * PreviewLighting giving no sky of its own, the map otherwise fell back to the
 * empty sky and said "Your star map is on its way".
 */
describe('the design preview mounts the production star map source (#747)', () => {
  it('in main.tsx, inside the router and inside PreviewLighting, around AppRoutes', () => {
    const main = readFileSync('src/dev/preview/main.tsx', 'utf8')
    const at = (text: string) => main.indexOf(text)
    expect(at('<KnowledgeMapSourceProvider>')).toBeGreaterThan(at('<MemoryRouter'))
    expect(at('<MemoryRouter')).toBeGreaterThan(at('<PreviewLighting'))
    expect(at('<AppRoutes />')).toBeGreaterThan(at('<KnowledgeMapSourceProvider>'))
    expect(at('</KnowledgeMapSourceProvider>')).toBeGreaterThan(at('<AppRoutes />'))
  })

  it('so the map surface draws the demo backend sky, not the empty one', async () => {
    vi.mocked(getKnowledgeMap).mockResolvedValue(demoKnowledgeMap(1000))
    useAuthStore.setState({
      user: { id: 'demo-student', name: 'Demo', email: 'demo@example.com', role: 'student', mustChangePassword: false } as never,
      accessToken: 'design-preview',
      isAuthenticated: true,
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <PreviewLighting>
            <MemoryRouter initialEntries={['/map/math']}>
              <KnowledgeMapSourceProvider>
                <Routes>
                  <Route path="/map/:subjectId" element={<StarMapRoute />} />
                </Routes>
              </KnowledgeMapSourceProvider>
            </MemoryRouter>
          </PreviewLighting>
        </QueryClientProvider>
      </I18nextProvider>,
    )
    await waitFor(() => expect(container.querySelector('[data-starmap-stage]')).not.toBeNull())
    expect(container.querySelector('[data-starmap-empty]')).toBeNull()
    const clusters = [...container.querySelectorAll<HTMLElement>('[data-tree-node]:not([data-motion-copy] *)')].map((node) => node.dataset.treeNode)
    expect(clusters).toEqual(expect.arrayContaining(['math-counting-to-1000', 'math-circles-similarity-trig', 'math-linear-equations', 'math-statistics']))
  })

  it.each(['physics', 'german', 'english'])('opens the %s surfaces: the whole view of its clusters, and a region close up (card 137)', async (subject) => {
    vi.mocked(getKnowledgeMap).mockResolvedValue(demoKnowledgeMap(1000))
    useAuthStore.setState({
      user: { id: 'demo-student', name: 'Demo', email: 'demo@example.com', role: 'student', mustChangePassword: false } as never,
      accessToken: 'design-preview',
      isAuthenticated: true,
    })
    const mount = (path: string) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
      return render(
        <I18nextProvider i18n={i18n}>
          <QueryClientProvider client={client}>
            <PreviewLighting>
              <MemoryRouter initialEntries={[path]}>
                <KnowledgeMapSourceProvider>
                  <Routes>
                    <Route path="/map/:subjectId" element={<StarMapRoute />} />
                    <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
                  </Routes>
                </KnowledgeMapSourceProvider>
              </MemoryRouter>
            </PreviewLighting>
          </QueryClientProvider>
        </I18nextProvider>,
      )
    }
    const whole = SURFACES.find((s) => s.id === `map-${subject}`)!
    const panorama = mount(whole.path(1000).split('?')[0])
    await waitFor(() => expect(panorama.container.querySelector('[data-starmap-stage]')).not.toBeNull())
    const own = planetsInRouteOrder(projectStarMap(demoKnowledgeMap(1000), { subjectId: subject, language: 'en' }), 'en').map((p) => p.regionId)
    const links = [...panorama.container.querySelectorAll<HTMLElement>('[data-tree-node]:not([data-motion-copy] *)')].map((node) => node.dataset.treeNode)
    expect(links).toEqual(expect.arrayContaining(own))
    panorama.unmount()

    const scene = SURFACES.find((s) => s.id === `map-cluster-${subject}`)!
    const opened = mount(scene.path(1000))
    await waitFor(() => expect(opened.container.querySelector('[data-region-heading]')).not.toBeNull())
    const [, , , , clusterId] = scene.path(1000).split('/')
    expect(own).toContain(clusterId)
    opened.unmount()
  })
})
