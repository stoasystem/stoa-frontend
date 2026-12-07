/*
 * Murmi's guide on a cluster's learning route (#787), on the real map route
 * read through the real source: the first stage's route part, in
 * `MurmiBubble`, a step at a time -- the main line, a side path, a chapter,
 * an entrance from another cluster, the way back -- a step passed where the
 * route has no such element. Not by itself on entering a route: from the
 * stage on the map, or the header's "How to read this map". The student's own
 * actions, "Next", "Back", "Skip", Escape; each step said once; never beside
 * a newcomer's landing bubble; a still hand under reduced motion; the words
 * in all four languages.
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
import { stageOf } from '@/features/guide/guideModel'
import { writeGuideProgress } from '@/features/guide/guideProgress'
import { markShown } from '@/features/starmap/onboarding/shownOnce'
import { clustersOf } from '@/features/starmap/route/clusters'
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

const bubbleEl = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble]')
/** The step's bubble, once Murmi has arrived (jsdom lays out nothing: every box is at 0,0, so it arrives there). */
const placed = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-guide-bubble] [data-shown]')
/** The route step on screen, without its stage. */
const step = (container: HTMLElement) => bubbleEl(container)?.dataset.guideBubble?.replace(/^map\./, '')

/** The guide's first stage from where it reaches the route, as "How to read this map" starts it. */
async function startRoutePart(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'How to read this map' }))
}

/** Every step's id, walking with "Next" to the way back. */
async function walk(container: HTMLElement, user: ReturnType<typeof userEvent.setup>) {
  const seen: string[] = []
  await waitFor(() => expect(placed(container)).not.toBeNull())
  for (;;) {
    seen.push(step(container)!)
    if (seen[seen.length - 1] === 'leave') break
    await user.click(container.querySelector<HTMLElement>('[data-guide-bubble] [data-guide-next]')!)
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
  // The panorama's hint seen, and the guide started (#787): this is about the route.
  markShown('clusterHint', OWNER)
  writeGuideProgress(OWNER, { done: [], started: true, resume: null })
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
  it('the first stage’s route part: the main line, a side path, a chapter, an entrance, the way back', () => {
    expect(stageOf('map').steps.filter((one) => one.surface === 'route').map((one) => one.id)).toEqual(['main', 'branch', 'chapter', 'entrance', 'leave'])
  })

  it('walks a route with every element through all of them, each on that element; Next on the way back goes back, and Murmi asks', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math')
    fireEvent.click(container.querySelector('[data-nebula-link="algebra"]')!)
    await waitFor(() => expect(where()).toBe('/map/math/cluster/algebra'))
    const route = container.querySelector('[data-cluster-route]')!
    expect(route.querySelector('[data-unit]:not([data-main])')).not.toBeNull()
    expect(route.querySelector('[data-route-entrance]')).not.toBeNull()
    await startRoutePart(user)
    expect(await walk(container, user)).toEqual(['main', 'branch', 'chapter', 'entrance', 'leave'])
    // The last step points at the way back.
    expect(container.querySelector('[data-tour-ring="leave"]')).not.toBeNull()
    expect(screen.getByText('This button takes you back to all your clusters.')).toBeInTheDocument()
    await user.click(container.querySelector<HTMLElement>('[data-guide-bubble] [data-guide-next]')!)
    await waitFor(() => expect(where()).toBe('/map/math'))
    await waitFor(() => expect(container.querySelector('[data-guide-talk="ask"]')).not.toBeNull())
    expect(container.querySelector('[data-tour-ring]')).toBeNull()
  })

  it('passes the entrance on a route with none', async () => {
    // Physics' Mechanics and heat builds on no other cluster.
    const plain = clustersIn('physics').find((cluster) => !cluster.route.nodes.some((n) => n.kind === 'entrance'))
    expect(plain, 'a physics cluster with no entrance').toBeDefined()
    const user = userEvent.setup()
    const { container } = await openAt(`/map/physics/cluster/${plain!.clusterId}`, knowledgeBaseSky('physics'))
    expect(container.querySelector('[data-route-entrance]')).toBeNull()
    await startRoutePart(user)
    expect(await walk(container, user)).toEqual(['main', 'branch', 'chapter', 'leave'])
  })

  it('passes the side path on a route with none, and Back passes it too', async () => {
    // German's clusters of sentences and of reading are one main line each.
    const straight = clustersIn('german').find((cluster) => cluster.route.nodes.every((n) => n.kind !== 'star' || n.main))
    expect(straight, 'a German cluster with no side path').toBeDefined()
    const user = userEvent.setup()
    const { container } = await openAt(`/map/german/cluster/${straight!.clusterId}`, knowledgeBaseSky('german'))
    expect(container.querySelector('[data-cluster-route] [data-unit]:not([data-main])')).toBeNull()
    await startRoutePart(user)
    const seen = await walk(container, user)
    expect(seen).not.toContain('branch')
    expect(seen[0]).toBe('main')
    // Back from the step after the main line lands on the main line again, not on the missing side path.
    while (step(container) !== seen[1]) {
      await user.click(container.querySelector<HTMLElement>('[data-guide-bubble] [data-guide-back]')!)
      await waitFor(() => expect(placed(container)).not.toBeNull())
    }
    await user.click(container.querySelector<HTMLElement>('[data-guide-bubble] [data-guide-back]')!)
    await waitFor(() => expect(step(container)).toBe('main'))
  })
})

describe('the student’s own actions', () => {
  it('moving the route sideways by hand moves the main line’s step on; the guide’s own scroll does not', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await startRoutePart(user)
    await waitFor(() => expect(step(container)).toBe('main'))
    const roll = container.querySelector<HTMLElement>('.route-scroller')!
    // A scroll nobody made (the guide bringing something into view).
    roll.scrollLeft += 200
    fireEvent.scroll(roll)
    expect(step(container)).toBe('main')
    fireEvent.wheel(roll, { deltaX: 120 })
    roll.scrollLeft += 120
    fireEvent.scroll(roll)
    await waitFor(() => expect(step(container)).toBe('branch'))
  })

  it('a side star tapped on the side path’s step opens its card and moves on; a chapter tapped on the chapter’s', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await startRoutePart(user)
    await waitFor(() => expect(step(container)).toBe('main'))
    await user.click(container.querySelector<HTMLElement>('[data-guide-bubble] [data-guide-next]')!)
    await waitFor(() => expect(step(container)).toBe('branch'))
    await user.click(container.querySelector<HTMLElement>('[data-cluster-route] [data-unit]:not([data-main])')!)
    await waitFor(() => expect(step(container)).toBe('chapter'))
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    await user.click(container.querySelector<HTMLElement>('[data-chapter-header]')!)
    await waitFor(() => expect(step(container)).toBe('entrance'))
  })
})

describe('Next, Back, Skip, Escape', () => {
  it('"Next" goes on, its focus handed to the next step’s button; each step said once', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await startRoutePart(user)
    await waitFor(() => expect(placed(container)).not.toBeNull())
    const status = () => bubbleEl(container)!.querySelector('[role="status"]')!.textContent
    expect(status()).toBe('Step 6 of 10: Follow the main route. Swipe or drag sideways. Left to right is the order I recommend.')
    expect(bubbleEl(container)!.querySelector('[data-tour-gesture="swipe"]')).not.toBeNull()
    expect(bubbleEl(container)!.querySelector('.starmap-first-landing')).not.toBeNull()
    // No card over the route while Murmi shows it.
    expect(container.querySelector('[data-route-card]')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(step(container)).toBe('branch'))
    await waitFor(() => expect(placed(container)).not.toBeNull())
    expect(status()).toBe('Step 7 of 10: Side paths. Thin lines lead to more stars. Tap a side star to open it.')
    expect(container.querySelectorAll('[data-guide-bubble] [role="status"]')).toHaveLength(1)
    await waitFor(() => expect(container.querySelector('[data-guide-bubble] [data-guide-next]')).toHaveFocus())
    expect(screen.getByRole('img', { name: '7 of 10' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(step(container)).toBe('main'))
  })

  it('"Skip" ends the stage, focus back on the scene’s title', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await startRoutePart(user)
    await waitFor(() => expect(placed(container)).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(bubbleEl(container)).toBeNull())
    expect(screen.getByRole('heading', { level: 1, name: 'Equations and algebra' })).toHaveFocus()
  })

  it('Escape skips it, and only it: a card the student opened stays; the header replays it from the main line', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await startRoutePart(user)
    await waitFor(() => expect(placed(container)).not.toBeNull())
    // Not modal: the route behind stays usable.
    const star = container.querySelector<HTMLElement>('[data-cluster-route] [data-main]')!
    await user.click(star)
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(bubbleEl(container)).toBeNull())
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    await startRoutePart(user)
    await waitFor(() => expect(step(container)).toBe('main'))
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
    await startRoutePart(user)
    await waitFor(() => expect(placed(container)).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(bubbleEl(container)).toBeNull())
  })
})

describe("a newcomer's landing: one Murmi at a time", () => {
  it('with no guide on, the landing bubble speaks alone and nothing follows it', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(container.querySelector('[data-cluster-landing]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(where()).toBe(`/map/math/cluster/geometry?star=${START}`))
    const landing = () => container.querySelector<HTMLElement>('[data-scene-landing]')
    await waitFor(() => expect(landing()).not.toBeNull())
    expect(container.querySelector('[data-route-card]')).not.toBeNull()
    expect(bubbleEl(container)).toBeNull()
    await user.click([...landing()!.querySelectorAll('button')].find((button) => button.textContent === 'Got it')!)
    expect(landing()).toBeNull()
    await act(async () => {})
    expect(bubbleEl(container)).toBeNull()
  })

  it('with the guide’s route part on, the landing bubble waits', async () => {
    const user = userEvent.setup()
    const { container } = await openAt('/map/math', newcomerSky())
    await waitFor(() => expect(container.querySelector('[data-cluster-landing]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-nebula-link="geometry"]')!)
    await waitFor(() => expect(container.querySelector('[data-scene-landing]')).not.toBeNull())
    await startRoutePart(user)
    await waitFor(() => expect(step(container)).toBe('main'))
    expect(container.querySelector('[data-scene-landing]')).toBeNull()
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
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await startRoutePart(user)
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
    await startRoutePart(user)
    await waitFor(() => expect(placed(container)).not.toBeNull())
    const gesture = container.querySelector<HTMLElement>('[data-tour-gesture="swipe"]')!
    expect(gesture.hasAttribute('data-still')).toBe(true)
    expect(gesture.querySelector('.route-tour-swipe')).toBeNull()
    expect(gesture.querySelectorAll('svg')).toHaveLength(2)
    expect(container.querySelector<HTMLElement>('[data-tour-ring]')!.style.transition).toBe('none')
    // A tap's ring does not pulse either.
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(step(container)).toBe('branch'))
    expect(container.querySelector('[data-tour-gesture="tap"]')!.hasAttribute('data-still')).toBe(true)
    expect(container.querySelector('.route-tour-tap-ring')).toBeNull()
  })
})

describe('the words', () => {
  const locales = { de, en, fr, it: it_ } as const
  const ROUTE = ['main', 'branch', 'chapter', 'entrance', 'leave'] as const

  it('are in all four languages, short: a title and one line', () => {
    for (const [language, bundle] of Object.entries(locales)) {
      for (const id of ROUTE) {
        const { title, body } = bundle.guide.steps.map[id]
        expect(title, `${language} ${id}`).toBeTruthy()
        expect(title.length, `${language} ${id} title`).toBeLessThanOrEqual(32)
        expect(body, `${language} ${id}`).toBeTruthy()
        expect(body.length, `${language} ${id} body`).toBeLessThanOrEqual(110)
        if (language !== 'en') expect(body, `${language} ${id} translated`).not.toBe(en.guide.steps.map[id].body)
      }
      expect(bundle.guide.skip, language).toBeTruthy()
      expect(bundle.guide.announce, language).toContain('{{title}}')
      expect(bundle.guide.steps.practise.practise.body, language).toContain('{{action}}')
    }
  })

  it('German says du and never ß', () => {
    const text = JSON.stringify(de.guide)
    expect(text).not.toContain('ß')
    expect(text).not.toMatch(/\b(Sie|Ihr|Ihnen)\b/)
  })

  it('are read in German on the route', async () => {
    await i18n.changeLanguage('de')
    const user = userEvent.setup()
    const { container } = await openAt('/map/math/cluster/algebra')
    await user.click(await screen.findByRole('button', { name: 'So liest du diese Karte' }))
    await waitFor(() => expect(placed(container)).not.toBeNull())
    expect(bubbleEl(container)!.querySelector('h2')!.textContent).toBe('Folge dem Hauptweg')
    expect(screen.getByRole('button', { name: 'Überspringen' })).toBeInTheDocument()
  })
})

describe('the design preview', () => {
  it('opens a cluster route on the guide’s route part', () => {
    for (const id of ['guide-route', 'guide-route-numbers']) {
      const surface = SURFACES.find((candidate) => candidate.id === id)
      expect(surface, id).toMatchObject({ guideStage: 'map.main', fresh: true, aboutYou: 'later', signedIn: true, readyWhen: '[data-guide-bubble] [data-shown]' })
      expect(surface!.path(1000)).toMatch(/^\/map\/[^/]+\/cluster\/[^/]+$/)
    }
  })
})
