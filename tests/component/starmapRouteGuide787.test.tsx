/*
 * The first entry into a cluster's learning route (#787), on the real map
 * route read through the real source: Murmi's tour, in `MurmiBubble`, a step
 * at a time -- the main line, a side path, a chapter, an entrance from
 * another cluster, where to start -- a step left out where the route has no
 * such element. Shown once per account, on the first entry into any
 * cluster's route; after a newcomer's landing bubble, never beside it.
 * "Next", "Skip", Escape; each step said once; a still hand under reduced
 * motion; the words in all four languages.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { SURFACES } from '@/dev/preview/surfaces'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { clustersOf } from '@/features/starmap/route/clusters'
import { TOUR_STEPS, tourSteps } from '@/features/starmap/route/RouteGuide'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { KnowledgeMapSourceProvider, projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { createFakeAskServer } from '../fakes/askServer'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))
vi.mock('@/services/student/studentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/studentApi')>()),
  getStudentProfile: () => new Promise<never>(() => {}),
}))

const OWNER = 'u-787'
/** The newcomer's recommended star: the first of Geometry's main line. */
const START = 'geometrie-ebene-figuren-und-vielecke'

function knowledgeBaseSky(subject: 'math' | 'physics' | 'german' = 'math'): KnowledgeMapResponse {
  const map = demoClusterMap('en', subject)
  return {
    subjectId: subject,
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: subject })),
    stars: map.stars as KnowledgeMapResponse['stars'],
    prerequisites: map.prerequisites,
    summary: map.summary,
  }
}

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

/** A subject's clusters as the scene draws them. */
function clustersIn(subject: 'math' | 'physics' | 'german') {
  return clustersOf(projectStarMap(knowledgeBaseSky(subject), { subjectId: subject, language: 'en' }), 'en')
}

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}
const where = () => screen.getByTestId('where').textContent

async function openAt(path: string, sky: KnowledgeMapResponse = knowledgeBaseSky()) {
  vi.mocked(getKnowledgeMap).mockResolvedValue(sky)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AskServerProvider value={createFakeAskServer()}>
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
        </AskServerProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await waitFor(() => expect(view.container.querySelector('[data-starmap-stage], [data-cluster-route]')).not.toBeNull())
  return view
}

const tour = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-route-tour]')
/** The tour's bubble, once Murmi has arrived (jsdom lays out nothing: every box is at 0,0, so it arrives there). */
const placed = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-route-tour] [data-shown]')
const step = (container: HTMLElement) => tour(container)?.dataset.routeTour

/** Every step's id, walking the tour with "Next" to its last step. */
async function walk(container: HTMLElement, user: ReturnType<typeof userEvent.setup>) {
  const seen: string[] = []
  await waitFor(() => expect(placed(container)).not.toBeNull())
  for (;;) {
    seen.push(step(container)!)
    const next = container.querySelector<HTMLElement>('[data-route-tour] [data-tour-next]')
    if (!next) break
    await user.click(next)
    await waitFor(() => expect(step(container)).not.toBe(seen[seen.length - 1]))
    await waitFor(() => expect(placed(container)).not.toBeNull())
  }
  return seen
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  sessionStorage.setItem(`stoa.starmap.firstLanding.subject.${OWNER}`, 'math')
  // The panorama's hint seen: this is about the route.
  markShown('clusterHint', OWNER)
  // The map tour walked (#787): this is about the route.
  markShown('mapTour', OWNER)
  vi.mocked(getKnowledgeMap).mockReset()
  useAuthStore.setState({
    user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

describe('the steps', () => {
  it('are the main line, a side path, a chapter, an entrance and where to start, each left out where the route has none', () => {
    expect(TOUR_STEPS).toEqual(['main', 'branch', 'chapter', 'entrance', 'start'])
    const all = { main: true, branch: true, chapter: true, entrance: true, start: true }
    expect(tourSteps(all)).toEqual([...TOUR_STEPS])
    expect(tourSteps({ ...all, branch: false, entrance: false })).toEqual(['main', 'chapter', 'start'])
    expect(tourSteps({ ...all, start: false })).toEqual(['main', 'branch', 'chapter', 'entrance'])
  })

  it('walks a route with every element through all five, each on that element, then ends for good', async () => {
    const user = userEvent.setup()
    const { container, unmount } = await openAt('/map/math/cluster/algebra')
    const route = container.querySelector('[data-cluster-route]')!
    const expected = tourSteps({
      main: route.querySelector('[data-main]') !== null,
      branch: route.querySelector('[data-unit]:not([data-main])') !== null,
      chapter: route.querySelector('[data-chapter-header]') !== null,
      entrance: route.querySelector('[data-route-entrance]') !== null,
      start: route.querySelector('[data-next]') !== null,
    })
    expect(expected).toEqual([...TOUR_STEPS])
    expect(await walk(container, user)).toEqual(expected)
    // The last step points at the star to start at, and ends with "Got it".
    expect(container.querySelector('[data-tour-ring="start"]')).not.toBeNull()
    expect(screen.getByText('Tap this star, then “Start practising” on its card.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    await waitFor(() => expect(tour(container)).toBeNull())
    expect(container.querySelector('[data-tour-ring]')).toBeNull()
    expect(shownBefore('routeTour', OWNER)).toBe(true)
    // "Got it" hands focus to the star to start at.
    expect(document.activeElement).toBe(route.querySelector('[data-next]'))
    unmount()
  })

  it('leaves out the entrance on a route with none', async () => {
    // Physics' Mechanics and heat builds on no other cluster.
    const plain = clustersIn('physics').find((cluster) => !cluster.route.nodes.some((n) => n.kind === 'entrance'))
    expect(plain, 'a physics cluster with no entrance').toBeDefined()
    const user = userEvent.setup()
    const { container } = await openAt(`/map/physics/cluster/${plain!.clusterId}`, knowledgeBaseSky('physics'))
    expect(container.querySelector('[data-route-entrance]')).toBeNull()
    const seen = await walk(container, user)
    expect(seen).toEqual(['main', 'branch', 'chapter', 'start'])
    expect(container.querySelectorAll('[data-tour-dots] > span')).toHaveLength(seen.length)
  })

  it('leaves out the side path on a route with none', async () => {
    // German's clusters of sentences and of reading are one main line each.
    const straight = clustersIn('german').find((cluster) => cluster.route.nodes.every((n) => n.kind !== 'star' || n.main))
    expect(straight, 'a German cluster with no side path').toBeDefined()
    const user = userEvent.setup()
    const { container } = await openAt(`/map/german/cluster/${straight!.clusterId}`, knowledgeBaseSky('german'))
    expect(container.querySelector('[data-cluster-route] [data-unit]:not([data-main])')).toBeNull()
    const seen = await walk(container, user)
    expect(seen).not.toContain('branch')
    expect(seen[0]).toBe('main')
  })
})

describe('first entry, once per account', () => {
  it('shows on the first entry into a cluster from the sky, in Murmi’s bubble, and not on the next', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math')
    fireEvent.click(container.querySelector('[data-nebula-link="algebra"]')!)
    await waitFor(() => expect(where()).toBe('/map/math/cluster/algebra'))
    await waitFor(() => expect(placed(container)).not.toBeNull())
    const bubble = tour(container)!
    expect(bubble.dataset.routeTour).toBe('main')
    expect(bubble.querySelector('h2')!.textContent).toBe('Follow the main route')
    expect(bubble.textContent).toContain('Swipe or drag sideways. Left to right is the order I recommend.')
    expect(bubble.querySelector('.starmap-first-landing')).not.toBeNull()
    expect(bubble.querySelector('[data-tour-gesture="swipe"]')).not.toBeNull()
    expect(screen.getByRole('img', { name: '1 of 5' })).toBeInTheDocument()
    // Seen: remembered at once, whatever happens next.
    expect(shownBefore('routeTour', OWNER)).toBe(true)
    // No card over the route while Murmi shows it.
    expect(container.querySelector('[data-route-card]')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Back to the star map' }))
    await waitFor(() => expect(where()).toBe('/map/math'))
    await waitFor(() => expect(container.querySelector('[data-cluster-scene]')).toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(where()).toBe('/map/math/cluster/geometry'))
    await act(async () => {})
    expect(tour(container)).toBeNull()
  })

  it('is per account: another student on this browser sees it', async () => {
    markShown('routeTour', 'someone-else')
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
  })

  it('shows, and goes, when storage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(tour(container)).toBeNull())
  })
})

describe('Next, Skip, Escape', () => {
  it('"Next" goes on, its focus handed to the next step’s button; each step said once', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    const status = () => tour(container)!.querySelector('[role="status"]')!.textContent
    expect(status()).toBe('Step 1 of 5: Follow the main route. Swipe or drag sideways. Left to right is the order I recommend.')
    // Not modal: focus stays where the scene put it until the student acts.
    expect(screen.getByRole('heading', { level: 1, name: 'Equations and algebra' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(step(container)).toBe('branch'))
    await waitFor(() => expect(placed(container)).not.toBeNull())
    expect(status()).toBe('Step 2 of 5: Side paths. Thin lines lead off the main route to more stars in this area.')
    expect(container.querySelectorAll('[data-route-tour] [role="status"]')).toHaveLength(1)
    await waitFor(() => expect(container.querySelector('[data-route-tour] [data-tour-next]')).toHaveFocus())
    expect(screen.getByRole('img', { name: '2 of 5' })).toBeInTheDocument()
  })

  it('"Skip" ends it, remembered, focus back on the scene’s title', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(tour(container)).toBeNull())
    expect(shownBefore('routeTour', OWNER)).toBe(true)
    expect(screen.getByRole('heading', { level: 1, name: 'Equations and algebra' })).toHaveFocus()
  })

  it('Escape skips it, and only it: a card the student opened stays; the header replays it from the start', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    // Not modal: the route behind stays usable.
    const star = container.querySelector<HTMLElement>('[data-cluster-route] [data-main]')!
    await user.click(star)
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(tour(container)).toBeNull())
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'How to read this map' }))
    await waitFor(() => expect(step(container)).toBe('main'))
    expect(container.querySelector('[data-route-card]')).toBeNull()
  })
})

describe("a newcomer's landing first: one Murmi at a time", () => {
  it('the landing bubble speaks first; its "Got it" hands over to the tour', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(container.querySelector('[data-cluster-landing]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(where()).toBe(`/map/math/cluster/geometry?star=${START}`))
    const landing = () => container.querySelector<HTMLElement>('[data-scene-landing]')
    await waitFor(() => expect(landing()).not.toBeNull())
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    await act(async () => {})
    expect(tour(container)).toBeNull()
    expect(shownBefore('routeTour', OWNER)).toBe(false)

    await user.click([...landing()!.querySelectorAll('button')].find((button) => button.textContent === 'Got it')!)
    expect(landing()).toBeNull()
    await waitFor(() => expect(placed(container)).not.toBeNull())
    expect(step(container)).toBe('main')
    // Never two at once.
    expect(landing()).toBeNull()
    expect(shownBefore('routeTour', OWNER)).toBe(true)
    // Its last step points at the recommended star.
    const seen = await walk(container, user)
    expect(seen[seen.length - 1]).toBe('start')
    expect(container.querySelector<HTMLElement>('[data-tour-ring="start"]')).not.toBeNull()
  })

  it('"Find my own star" goes to Ask: the tour waits for the next entry', async () => {
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(container.querySelector('[data-cluster-landing]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(container.querySelector('[data-scene-landing]')).not.toBeNull())
    const own = [...container.querySelectorAll<HTMLElement>('[data-scene-landing] button')].find((button) => button.textContent === 'Find my own star')
    expect(own).toBeDefined()
    fireEvent.click(own!)
    await waitFor(() => expect(container.querySelector('[data-scene-landing]')).toBeNull())
    await act(async () => {})
    expect(tour(container)).toBeNull()
    expect(shownBefore('routeTour', OWNER)).toBe(false)
  })
})

describe('motion', () => {
  function reduce(on: boolean) {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: on && query.includes('prefers-reduced-motion'),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
    )
  }

  it('moves the hand along the main line', async () => {
    reduce(false)
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    const gesture = container.querySelector<HTMLElement>('[data-tour-gesture="swipe"]')!
    expect(gesture.hasAttribute('data-still')).toBe(false)
    expect(gesture.querySelector('.route-tour-swipe')).not.toBeNull()
    expect(container.querySelector<HTMLElement>('[data-tour-ring]')!.style.transition).not.toBe('none')
  })

  it('under reduced motion, a still hand and arrows, and nothing slides', async () => {
    reduce(true)
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    const gesture = container.querySelector<HTMLElement>('[data-tour-gesture="swipe"]')!
    expect(gesture.hasAttribute('data-still')).toBe(true)
    expect(gesture.querySelector('.route-tour-swipe')).toBeNull()
    expect(gesture.querySelectorAll('svg')).toHaveLength(2)
    expect(container.querySelector<HTMLElement>('[data-tour-ring]')!.style.transition).toBe('none')
    // A tap's ring does not pulse either.
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(step(container)).toBe('chapter'))
    expect(container.querySelector('[data-tour-gesture="tap"]')!.hasAttribute('data-still')).toBe(true)
    expect(container.querySelector('.route-tour-tap-ring')).toBeNull()
  })
})

describe('the words', () => {
  const locales = { de, en, fr, it: it_ } as const

  it('are in all four languages, short: a title and one line', () => {
    for (const [language, bundle] of Object.entries(locales)) {
      const guide = bundle.clusterGuide as unknown as Record<string, unknown> & { tour: Record<string, { title: string; body: string }> }
      for (const id of TOUR_STEPS) {
        const { title, body } = guide.tour[id]
        expect(title, `${language} ${id}`).toBeTruthy()
        expect(title.length, `${language} ${id} title`).toBeLessThanOrEqual(32)
        expect(body, `${language} ${id}`).toBeTruthy()
        expect(body.length, `${language} ${id} body`).toBeLessThanOrEqual(110)
        if (language !== 'en') expect(body, `${language} ${id} translated`).not.toBe(en.clusterGuide.tour[id].body)
      }
      expect(guide.skip, language).toBeTruthy()
      expect(guide.tourAnnounce, language).toContain('{{title}}')
      expect(String(guide.tour.start.body), language).toContain('{{action}}')
    }
  })

  it('German says du and never ß', () => {
    const text = JSON.stringify(de.clusterGuide)
    expect(text).not.toContain('ß')
    expect(text).not.toMatch(/\b(Sie|Ihr|Ihnen)\b/)
  })

  it('are read in German on the route', async () => {
    await i18n.changeLanguage('de')
    const { container } = await openAt('/map/math/cluster/algebra')
    await waitFor(() => expect(placed(container)).not.toBeNull())
    expect(tour(container)!.querySelector('h2')!.textContent).toBe('Folge dem Hauptweg')
    expect(screen.getByRole('button', { name: 'Überspringen' })).toBeInTheDocument()
  })
})

describe('the design preview', () => {
  it('opens a cluster route fresh, the tour not seen yet', () => {
    for (const id of ['route-first', 'map-cluster-tour']) {
      const surface = SURFACES.find((candidate) => candidate.id === id)
      expect(surface, id).toMatchObject({ guide: 'fresh', fresh: true, aboutYou: 'later', signedIn: true, readyWhen: '[data-route-tour] [data-shown]' })
      expect(surface!.path(1000)).toMatch(/^\/map\/[^/]+\/cluster\/[^/]+$/)
    }
  })
})
