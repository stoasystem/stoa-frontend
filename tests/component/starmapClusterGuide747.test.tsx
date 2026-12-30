/*
 * Guiding a student into the constellations (#747, #769), on the real map
 * route read through the real source (the old panorama hint went with the
 * new onboarding):
 *
 *   A. a returning student's whole view: a sky of regions, drawn once
 *      "About you" is answered or put off;
 *   B. a newcomer's first landing (#769) stays on the whole view of the
 *      chosen subject, the carousel on the recommended star's constellation
 *      and Murmi over its card; a tap on that constellation flies the map to
 *      that star (卡 137: no route scene any more), its card open; back is the
 *      whole view, without the landing again;
 *   and storage that throws breaks none of it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { openOnTree } from './openOnTree'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { isClusterSky } from '@/features/starmap/onboarding/firstLanding'
import { markShown, onceKey, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { putAboutYouOff } from '@/features/starmap/onboarding/useAboutYou'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { KnowledgeMapSourceProvider, projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { askFor, useAskStore } from '@/store/askStore'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import type { StudentProfile } from '@/types/student'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'
import { GRADES } from '../fakes/profileChoices'
import { guideAlreadyOver } from '../fakes/guide'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))

// The real profile request never answers here (#781): a test that mounts the route without
// `openAt`'s server fails every time, not only when the request is slow to fail.
vi.mock('@/services/student/studentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/studentApi')>()),
  getStudentProfile: () => new Promise<never>(() => {}),
}))

const OWNER = 'u-1'
/** The newcomer's recommended star: the first of the main line of Shapes, position and transformations (card 137). */
const START = 'geometrie-ebene-figuren-und-vielecke'

/** The real mathematics knowledge base as the backend sends it (some stars lit: a returning student). */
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

/** The same sky for a student who has not started anything, recommended to start at `START`. */
function newcomerSky(): KnowledgeMapResponse {
  const sky = knowledgeBaseSky()
  return {
    ...sky,
    stars: sky.stars.map((star) => ({
      ...star,
      state: 'ready' as const,
      progress: 0,
      unlitPrerequisiteIds: [],
      recommendation: star.unitId === START ? { source: 'system' as const, reason: 'start' as const, relatedUnitId: null } : null,
    })),
  }
}

/** The constellation that holds `START`; card 140 moved it out of math-shapes. */
const HOME = projectStarMap(newcomerSky(), { subjectId: 'math', language: 'en' }).stars.find((star) => star.unitId === START)!.nebulaId

/** Physics' recommended star in the two-subject sky. */
function physicsStart() {
  const physics = demoClusterMap('en', 'physics')
  return physics.stars.find((star) => star.recommendation) ?? physics.stars[0]
}

/** Mathematics and physics, a newcomer in both: plan B asks between them. */
function twoSubjectNewcomerSky(): KnowledgeMapResponse {
  const math = newcomerSky()
  const physics = demoClusterMap('en', 'physics')
  const start = physicsStart().unitId
  return {
    ...math,
    galaxies: [...math.galaxies, ...physics.subjects],
    nebulae: [...math.nebulae, ...physics.nebulae.map((nebula) => ({ ...nebula, subjectId: 'physics' }))],
    stars: [
      ...math.stars,
      ...(physics.stars.map((star) => ({
        ...star,
        state: 'ready' as const,
        progress: 0,
        unlitPrerequisiteIds: [],
        recommendation: star.unitId === start ? { source: 'system' as const, reason: 'start' as const, relatedUnitId: null } : null,
      })) as KnowledgeMapResponse['stars']),
    ],
    prerequisites: [...math.prerequisites, ...physics.prerequisites],
  }
}

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}
const where = () => screen.getByTestId('where').textContent

/**
 * The map route at `path`, over `sky`. The profile is read from an in-memory server, always (#781):
 * the first landing waits for the profile to be read (`useAboutYou`, `useLanguageFirst`), and with no
 * server here it was the real request, to a host that does not exist, that had to fail first. That
 * took as long as the machine's name lookup did: once over 3 s in the gate, with the landing still held.
 */
async function openAt(path: string, sky: KnowledgeMapResponse = knowledgeBaseSky(), server: FakeAskServer = createFakeAskServer(), drawn = true) {
  vi.mocked(getKnowledgeMap).mockResolvedValue(sky)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const routes = (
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
  )
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AskServerProvider value={server}>{routes}</AskServerProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  if (drawn) await waitFor(() => expect(view.container.querySelector('[data-starmap-stage], [data-cluster-route]')).not.toBeNull())
  return view
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  // Plan B's question answered in this tab: mathematics.
  sessionStorage.setItem(`stoa.starmap.firstLanding.subject.${OWNER}`, 'math')
  vi.mocked(getKnowledgeMap).mockReset()
  useAuthStore.setState({
    user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
  guideAlreadyOver(OWNER)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

describe('shown once, per account', () => {
  it('remembers a hint per account, and treats storage that throws as not shown yet', () => {
    expect(shownBefore('prerequisitesTip', OWNER)).toBe(false)
    markShown('prerequisitesTip', OWNER)
    expect(localStorage.getItem(onceKey('prerequisitesTip', OWNER))).toBe('1')
    expect(shownBefore('prerequisitesTip', OWNER)).toBe(true)
    expect(shownBefore('prerequisitesTip', 'someone-else')).toBe(false)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(shownBefore('prerequisitesTip', OWNER)).toBe(false)
    expect(() => markShown('prerequisitesTip', OWNER)).not.toThrow()
  })
})

describe('A. the whole view of a returning student', () => {
  it('is a sky of regions only where the stars have their route chapters', () => {
    const map = projectStarMap(knowledgeBaseSky(), { subjectId: 'math', language: 'en' })
    expect(isClusterSky(map)).toBe(true)
    expect(isClusterSky({ stars: map.stars.map((star) => ({ ...star, routeChapterId: undefined })) })).toBe(false)
  })

  it('waits for "About you": the map sends the student home for it, and is drawn once it is put off', async () => {
    // A profile with no year group: "About you" asks first (#591), on the home now.
    const server = createFakeAskServer()
    server.profile = {
      id: 'p-1', userId: OWNER, name: 'Ada', email: 'ada@example.com', grade: '', primarySubjects: [], preferredAnswerLanguage: 'en',
      guardianStatus: 'not_linked', createdAt: '2026-09-01T09:00:00Z', updatedAt: '2026-09-01T09:00:00Z', choices: { grade: GRADES },
    } as StudentProfile
    const first = await openAt('/map/math', knowledgeBaseSky(), server, false)
    await waitFor(() => expect(where()).toBe('/'))
    expect(first.container.querySelector('[data-about-you]')).toBeNull()
    first.unmount()
    // "Later" on the home, in this tab: the map is drawn.
    putAboutYouOff(OWNER)
    const { container } = await openAt('/map/math', knowledgeBaseSky(), server)
    expect(where()).toBe('/map/math')
    expect(container.querySelector('[data-about-you]')).toBeNull()
  })
})

describe("B. a newcomer's first landing (#769)", () => {
  const landing = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-cluster-landing]')

  it('lands on the whole view, Murmi over the carousel’s card on the recommended star’s constellation, and nothing else', async () => {
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    expect(where()).toBe('/map/math')
    expect(landing(container)!.getAttribute('data-cluster-landing')).toBe(HOME)
    expect(landing(container)!.textContent).toContain('Every planet has islands. Do an island’s lessons and its star lights up. Start with the first planet.')
    expect(container.querySelector('[data-cluster-scene]')).toBeNull()
    expect(container.querySelector('[data-first-landing]')).toBeNull()
  })

  it('a tap on that cluster flies the map to the recommended star, its card open, no Murmi over it', async () => {
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    fireEvent.click(container.querySelector(`[data-nebula-link="${HOME}"]`)!)
    await waitFor(() => expect(where()).toBe(`/map/math/cluster/${HOME}?star=${START}`))
    await waitFor(() => expect(container.querySelector('[data-star-card], [data-star-sheet]')).not.toBeNull())
    expect(container.querySelector('[data-starmap-stage]')!.getAttribute('data-layer')).toBe('star')
    // The scene's own "Start here" is gone: the star's card covered it (2026-12).
    expect(container.querySelector('[data-first-landing]')).toBeNull()
    expect(landing(container)).toBeNull()
  })

  it('back from the scene is the whole view: no landing decided again; in another tab it is decided afresh', async () => {
    const user = userEvent.setup()
    const { container, unmount } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    fireEvent.click(container.querySelector(`[data-nebula-link="${HOME}"]`)!)
    await waitFor(() => expect(where()).toBe(`/map/math/cluster/${HOME}?star=${START}`))
    await user.click(container.querySelector<HTMLElement>('[data-starmap-map-link]')!)
    await waitFor(() => expect(where()).toBe('/map/math'))
    await act(async () => {})
    expect(landing(container)).toBeNull()
    expect(where()).toBe('/map/math')
    unmount()
    sessionStorage.clear()
    const elsewhere = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(elsewhere.container)).not.toBeNull())
  })

  it('"Find my own star" on the constellation\u2019s landing offers the examples over Ask\u2019s docked composer, nothing covering it (#788)', async () => {
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    // Since card 140 the choice stands on the landing itself: a tap on the
    // constellation flies to its star with the card open and no Murmi over it.
    fireEvent.click([...landing(container)!.querySelectorAll('button')].find((button) => button.textContent === 'Find my own star')!)
    // The close-up is the star map itself (card 137), not a scene laid over the page.
    expect(container.querySelector('[data-cluster-scene]')).toBeNull()
    expect(askFor(useAskStore.getState(), OWNER).examples?.length).toBeGreaterThan(0)
  })

  it('another cluster tapped opens as any cluster does, and ends the landing', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="math-linear-equations"]')!)
    await waitFor(() => expect(where()).toBe('/map/math/cluster/math-linear-equations'))
    expect(container.querySelector('[data-first-landing]')).toBeNull()
    await user.click(container.querySelector<HTMLElement>('[data-starmap-map-link]')!)
    await waitFor(() => expect(where()).toBe('/map/math'))
    await act(async () => {})
    expect(landing(container)).toBeNull()
  })

  it('"Look around first" sends Murmi away for this tab, the whole view staying', async () => {
    const { container, unmount } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    // The bubble is laid out but kept hidden in jsdom, which places nothing.
    fireEvent.click([...landing(container)!.querySelectorAll('button')].find((button) => button.textContent === 'Look around first')!)
    await waitFor(() => expect(landing(container)).toBeNull())
    await act(async () => {})
    expect(where()).toBe('/map/math')
    expect(sessionStorage.getItem(`stoa.starmap.firstLanding.dismissed.${OWNER}`)).toBe('1')
    // The recommended cluster now opens as any other.
    await openOnTree(container, HOME)
    await waitFor(() => expect(where()).toBe(`/map/math/cluster/${HOME}`))
    unmount()
    const again = await openAt('/map/math', newcomerSky())
    await act(async () => {})
    expect(landing(again.container)).toBeNull()
  })

  it("frames the chosen subject's galaxy: plan B's answer in another subject moves the whole view there", async () => {
    sessionStorage.setItem(`stoa.starmap.firstLanding.subject.${OWNER}`, 'physics')
    const { container } = await openAt('/map/math', twoSubjectNewcomerSky())
    await waitFor(() => expect(where()).toBe('/map/physics'))
    await waitFor(() => expect(landing(container)).not.toBeNull())
    const projected = projectStarMap(twoSubjectNewcomerSky(), { subjectId: 'physics', language: 'en' })
    const cluster = projected.stars.find((star) => star.unitId === physicsStart().unitId)!.nebulaId
    expect(landing(container)!.getAttribute('data-cluster-landing')).toBe(cluster)
  })

  it('rings the recommended cluster on the canvas only while Murmi’s bubble is up', async () => {
    const mark = vi.spyOn(StarMapEngine.prototype, 'setMarkedCluster')
    const last = () => mark.mock.lastCall?.[0] ?? null
    const { container, unmount } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(landing(container)).not.toBeNull())
    expect(last()).toBe(HOME)
    fireEvent.click([...landing(container)!.querySelectorAll('button')].find((button) => button.textContent === 'Look around first')!)
    await waitFor(() => expect(landing(container)).toBeNull())
    // The canvas is told in an effect, which may run after the bubble has left the page.
    await waitFor(() => expect(last()).toBeNull())
    unmount()
    // Opened from the bubble: the ring goes with it.
    sessionStorage.removeItem(`stoa.starmap.firstLanding.dismissed.${OWNER}`)
    mark.mockClear()
    const again = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(last()).toBe(HOME))
    fireEvent.click(again.container.querySelector(`[data-nebula-link="${HOME}"]`)!)
    await waitFor(() => expect(where()).toBe(`/map/math/cluster/${HOME}?star=${START}`))
    await waitFor(() => expect(last()).toBeNull())
    again.unmount()
    // A returning student: never a ring.
    mark.mockClear()
    await openAt('/map/math')
    await act(async () => {})
    expect(mark.mock.calls.filter(([id]) => id !== null)).toEqual([])
  })

  it('a student who has started something opens on the whole view as before, with no landing', async () => {
    const { container } = await openAt('/map/math')
    expect(where()).toBe('/map/math')
    await act(async () => {})
    expect(landing(container)).toBeNull()
  })
})
