/**
 * A subject's star map in the primary tier (#904, ADR 0009): five
 * constellations and Murmi's one button; the whole map one press away and
 * back; a star's address, the reviews due and a star just lit are still there;
 * and the secondary tier's page as it was.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { regionById, regionsInOrder } from '@/features/starmap/constellation/regions'
import { MapExtrasProvider } from '@/features/starmap/fold/mapExtras'
import { LightingEventsProvider } from '@/features/starmap/lighting/readModelLighting'
import { onceKey } from '@/features/starmap/onboarding/shownOnce'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { ringReach } from '@/features/starmap/regionPlanet/regionPlanetArt'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { getKnowledgeMap, getKnowledgeMapStars, getReviewSummary } from '@/services/practice/practiceApi'
import { getStudentProfile } from '@/services/student/studentApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import type { StudentProfile } from '@/types/student'
import { studentProfile, withProfileRead } from '../fakes/studentProfile'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/student/studentApi', async (original) => ({
  ...(await original<typeof import('@/services/student/studentApi')>()),
  getStudentProfile: vi.fn(),
}))
vi.mock('@/services/practice/practiceApi', async (original) => ({
  ...(await original<typeof import('@/services/practice/practiceApi')>()),
  getReviewSummary: vi.fn(),
  getKnowledgeMap: vi.fn(),
  getKnowledgeMapStars: vi.fn(),
  acknowledgeLitUnits: vi.fn(() => new Promise(() => {})),
}))

const OWNER = 'student-junior-map'
const words = en.junior
const PLACES = regionsInOrder('math').map((region) => region.regionId)
const LEARNED = PLACES.slice(0, 3)
const NEXT = PLACES[3]
/** Not among the five. */
const FAR = PLACES[12]
const unitsOf = (regionId: string) => regionById(regionId)!.units

type Sky = { learned?: string[]; next?: string | null; waiting?: string; due?: string; wrong?: string; over?: Partial<KnowledgeMapResponse> }

function skyOf({ learned = LEARNED, next = NEXT, waiting, due, wrong, over }: Sky = {}): KnowledgeMapResponse {
  const map = demoClusterMap('en')
  const units = new Set(learned.flatMap(unitsOf))
  const stars = map.stars.map((star) => {
    const lit = units.has(star.unitId) || star.unitId === waiting
    return {
      ...star,
      state: lit ? 'lit' : 'ready',
      progress: lit ? 1 : 0,
      unlitPrerequisiteIds: [],
      reviewDue: star.unitId === due ? 4 : 0,
      ...(wrong ? { schoolYear: 4, wrongAnswers: star.unitId === wrong ? 2 : 0 } : {}),
      recommendation: next && star.unitId === unitsOf(next)[0] ? { source: 'system', reason: 'grade', relatedUnitId: null } : null,
      ...(lit ? { litAt: '2026-12-20T10:00:00Z', litAtSource: 'observed' } : {}),
    }
  })
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: map.subjects,
    nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: 'math' })),
    stars,
    prerequisites: [],
    summary: { ...map.summary, lit: units.size },
    ...(waiting ? { unacknowledgedLit: [waiting] } : {}),
    ...over,
  } as unknown as KnowledgeMapResponse
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  for (const hint of ['clusterHint', 'firstLanding', 'firstReveal'] as const) localStorage.setItem(onceKey(hint as never, OWNER), '1')
  // The page, less the path's header and Murmi's part, which are as high as they are in a browser.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const head = this.querySelector('.junior-subject') !== null && this.querySelector('[data-junior-says]') === null
    const height = this.matches('[data-junior-says]') ? 260 : head ? 90 : 836
    return { x: 0, y: 0, left: 0, top: 0, width: 1440, height, right: 1440, bottom: height, toJSON: () => ({}) } as DOMRect
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1440)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(836)
  vi.mocked(getStudentProfile).mockReset()
  vi.mocked(getReviewSummary).mockResolvedValue({ dueCount: 0, scheduledCount: 0, nextDueAt: '' })
  vi.mocked(getKnowledgeMapStars).mockResolvedValue({ subjectId: 'math', focus: unitsOf(NEXT)[0], stars: [] })
  useAuthStore.setState({ user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never, accessToken: 'token', isAuthenticated: true })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
})

/** `profile: null`: not read yet, and never will be. */
async function open(sky: Sky | 'fails', { at = ['/map/math'], profile = {} }: { at?: string[]; profile?: Partial<StudentProfile> | null } = {}) {
  if (sky === 'fails') vi.mocked(getKnowledgeMap).mockRejectedValue(new Error('no'))
  else vi.mocked(getKnowledgeMap).mockResolvedValue(skyOf(sky))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  if (profile) withProfileRead(client, studentProfile({ grade: 'grade_4_primary', interfaceMode: 'simple', ...profile }))
  else vi.mocked(getStudentProfile).mockReturnValue(new Promise(() => {}))
  const page = <StarMapRoute />
  const router = createMemoryRouter(
    [
      { path: '/map/:subjectId', element: page },
      { path: '/map/:subjectId/cluster/:clusterId', element: page },
      { path: '/map/:subjectId/:topicId', element: page },
      { path: '/map/:subjectId/:topicId/:unitId', element: page },
      { path: '*', element: null },
    ],
    { initialEntries: at },
  )
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <LightingEventsProvider>
          <KnowledgeMapSourceProvider>
            <MapExtrasProvider>
              <RouterProvider router={router} />
            </MapExtrasProvider>
          </KnowledgeMapSourceProvider>
        </LightingEventsProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await waitFor(() => expect(getKnowledgeMap).toHaveBeenCalled())
  await act(async () => {})
  return { router, where: () => router.state.location.pathname + router.state.location.search }
}

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)
const path = () => $('[data-junior-map]')
const wholeMap = () => $('[data-starmap-stage]')
const stops = () => [...document.querySelectorAll<HTMLElement>('[data-junior-stop]')]
const press = (selector: string) => act(async () => void fireEvent.click($(selector)!))
const button = () => $('[data-junior-says] a')!

describe('the path', () => {
  it('is five constellations in order, each saying what it is, and one dot for each', async () => {
    await open({})
    await waitFor(() => expect(path()).not.toBeNull())
    expect(wholeMap()).toBeNull()
    expect(stops().map((stop) => stop.dataset.nebulaLink)).toEqual([PLACES[1], PLACES[2], NEXT, PLACES[4], PLACES[5]])
    // In words, for one who sees no colours or nothing: learned, here, still to come.
    expect(stops().map((stop) => stop.getAttribute('aria-label'))).toEqual([
      'Times & divide: learned',
      'Quantities: learned',
      `Shapes & position: you are here, 0 of ${unitsOf(NEXT).length} stars lit`,
      'Patterns & logic: still to come',
      'Fractions: still to come',
    ])
    expect(stops().map((stop) => stop.getAttribute('aria-current'))).toEqual([null, null, 'step', null, null])
    // And in shapes: a tick, a larger one, a dotted line to those to come.
    expect(stops().map((stop) => stop.querySelector('[data-junior-badge]')?.getAttribute('data-junior-badge') ?? null)).toEqual(['learned', 'learned', null, null, null])
    expect([...document.querySelectorAll('[data-junior-line]')].map((line) => line.getAttribute('data-junior-line'))).toEqual(['walked', 'walked', 'walked', 'ahead', 'ahead', 'ahead'])
    expect([...document.querySelectorAll('[data-junior-dot]')].map((dot) => dot.getAttribute('data-junior-dot'))).toEqual(['learned', 'learned', 'current', 'next', 'next'])
    expect(screen.getByText('2 of 5 planets learned')).toBeInTheDocument()
    // Each as on the whole map (`regionPlanets.test.tsx`): the planet of its own id.
    expect(stops().map((stop) => stop.querySelector('.junior-body svg')?.getAttribute('data-region-planet'))).toEqual(stops().map((stop) => stop.dataset.nebulaLink))
  })

  it('keeps a planet’s own rings inside the progress ring, and draws one without rings whole', async () => {
    // The fifth of the subject has a ring, the sixth has none; both still to come, so of one size.
    await open({})
    await waitFor(() => expect(stops()).toHaveLength(5))
    const [ringed, plain] = [PLACES[4], PLACES[5]].map((id) => Number.parseFloat($(`[data-nebula-link="${id}"] .junior-body svg`)!.getAttribute('width')!))
    expect(ringReach(PLACES[4])).toBeGreaterThan(ringReach(PLACES[5]))
    expect(ringed * ringReach(PLACES[4])).toBeLessThan(plain * 50)
    expect(ringed).toBeGreaterThan(plain * 0.75)
  })

  it('has nothing of the whole map’s tools, and no gold on what is not begun', async () => {
    await open({})
    await waitFor(() => expect(path()).not.toBeNull())
    for (const tool of ['[data-constellation-tree]', '[data-tree-to-carousel]', '[data-starmap-zoom]', '[data-lighthouse]']) expect($(tool)).toBeNull()
    expect(stops().map((stop) => stop.querySelector('.junior-ring-lit') !== null)).toEqual([true, true, false, false, false])
  })

  it('Murmi says what is next, and the button goes into that constellation', async () => {
    const { where } = await open({})
    await waitFor(() => expect(path()).not.toBeNull())
    expect($('[data-junior-says]')).toHaveTextContent('Next up: Shapes & position')
    expect($('[data-junior-says]')!.querySelectorAll('a, button')).toHaveLength(1)
    await press('[data-junior-says] a')
    expect(where()).toBe(`/map/math/cluster/${NEXT}`)
    await waitFor(() => expect(wholeMap()).not.toBeNull())
    expect(path()).toBeNull()
  })

  it('says so where something went wrong: on its planet, and by Murmi when it is next', async () => {
    await open({ wrong: unitsOf(PLACES[7])[0] })
    await waitFor(() => expect(stops()).toHaveLength(5))
    const again = $(`[data-nebula-link="${PLACES[7]}"]`)!
    expect(again).toHaveAccessibleName(/: practise this again$/)
    expect(again.querySelector('[data-junior-badge="again"]')).not.toBeNull()
    cleanup()
    await open({ wrong: unitsOf(NEXT)[0] })
    await waitFor(() => expect($('[data-junior-says]')).toHaveTextContent(words.tricky))
  })

  it('every one of the five opens, those to come too: nothing is locked', async () => {
    const { router, where } = await open({})
    await waitFor(() => expect(stops()).toHaveLength(5))
    for (const regionId of stops().map((stop) => stop.dataset.nebulaLink!)) {
      await press(`[data-nebula-link="${regionId}"]`)
      expect(where()).toBe(`/map/math/cluster/${regionId}`)
      await act(async () => void (await router.navigate(-1)))
      await waitFor(() => expect(path()).not.toBeNull())
    }
  })

  it('starts with the first one for a newcomer', async () => {
    await open({ learned: [], next: PLACES[0] })
    await waitFor(() => expect(stops().map((stop) => stop.dataset.juniorStop)).toEqual(['current', 'next', 'next']))
    expect(button()).toHaveTextContent('Let’s go')
    // The secondary tier's first landing stays out of the way.
    expect($('[data-first-landing]')).toBeNull()
  })

  it('with everything learned Murmi points to the whole sky', async () => {
    const { where } = await open({ learned: PLACES, next: null, over: {} })
    await waitFor(() => expect(stops().map((stop) => stop.dataset.juniorStop)).toEqual(Array(5).fill('learned')))
    expect($('[data-junior-says]')).toHaveTextContent(words.allLit)
    await press('[data-junior-says] a')
    expect(where()).toBe('/map/math?whole=1')
  })
})

describe('the whole sky', () => {
  it('is today’s star map, and the way back is to the path without a loop in the history', async () => {
    const { router, where } = await open({}, { at: ['/', '/map/math?points=10'] })
    await waitFor(() => expect(path()).not.toBeNull())
    await press('[data-junior-whole]')
    expect(where()).toBe('/map/math?points=10&whole=1')
    await waitFor(() => expect($('[data-constellation-tree]')).not.toBeNull())
    expect(path()).toBeNull()
    expect($('[data-junior-back]')).toHaveAccessibleName(words.backToPath)
    await press('[data-junior-back]')
    await waitFor(() => expect(path()).not.toBeNull())
    expect(where()).toBe('/map/math?points=10')
    // Back once more is where the student came from, not the whole sky again.
    await act(async () => void (await router.navigate(-1)))
    expect(where()).toBe('/')
  })

  it('the browser’s back and forward go between the two', async () => {
    const { router } = await open({})
    await waitFor(() => expect(path()).not.toBeNull())
    await press('[data-junior-whole]')
    await waitFor(() => expect(wholeMap()).not.toBeNull())
    await act(async () => void (await router.navigate(-1)))
    await waitFor(() => expect(path()).not.toBeNull())
    await act(async () => void (await router.navigate(1)))
    await waitFor(() => expect(wholeMap()).not.toBeNull())
    expect(path()).toBeNull()
  })

  it('stays on a reload, and its way back is a link even then', async () => {
    const { where } = await open({}, { at: ['/map/math?whole=1'] })
    await waitFor(() => expect($('[data-junior-back]')).not.toBeNull())
    expect(path()).toBeNull()
    await press('[data-junior-back]')
    expect(where()).toBe('/map/math')
    await waitFor(() => expect(path()).not.toBeNull())
  })
})

describe('a star that is not in the five', () => {
  it('opens at its own address, on the star map', async () => {
    const { where } = await open({}, { at: [`/map/math/${FAR}/${unitsOf(FAR)[0]}`] })
    await waitFor(() => expect(wholeMap()).not.toBeNull())
    expect(path()).toBeNull()
    expect(where()).toContain(FAR)
    cleanup()
    await open({}, { at: [`/map/math/cluster/${FAR}?star=${unitsOf(FAR)[0]}`] })
    await waitFor(() => expect(wholeMap()).not.toBeNull())
    expect(path()).toBeNull()
  })
})

describe('the reviews due', () => {
  it('are on the path, in few words, and go to the star with the most of them, in the five or not', async () => {
    vi.mocked(getReviewSummary).mockResolvedValue({ dueCount: 4, scheduledCount: 9, nextDueAt: '2026-12-20T10:00:00Z' })
    const { where } = await open({ learned: PLACES.slice(0, 5), next: PLACES[5], due: unitsOf(PLACES[0])[0] })
    await waitFor(() => expect($('[data-review-reminder-open]')).not.toBeNull())
    expect(path()).not.toBeNull()
    expect(stops().map((stop) => stop.dataset.nebulaLink)).not.toContain(PLACES[0])
    expect($('[data-review-reminder-open]')).toHaveTextContent('Practise 4 cards')
    await press('[data-review-reminder-open]')
    await waitFor(() => expect(where()).toContain(PLACES[0]))
    await waitFor(() => expect(wholeMap()).not.toBeNull())
  })
})

describe('a star just lit', () => {
  const dots = () => stops().map((stop) => stop.dataset.nebulaLink)
  it('has its moment on its constellation in the five', async () => {
    const unit = unitsOf(NEXT)[0]
    await open({ waiting: unit, next: null })
    await waitFor(() => expect($('[data-lighting]')).toHaveAttribute('data-lighting', 'playing'), { timeout: 4000 })
    expect(dots()).toContain(NEXT)
    // The light comes up behind its planet.
    await waitFor(() => expect(Number($('[data-junior-glow]')!.style.opacity)).toBeGreaterThan(0.3), { timeout: 4000 })
    await waitFor(() => expect($('[data-lighting-announcer]')).not.toBeEmptyDOMElement(), { timeout: 4000 })
  })

  it('brings its constellation into the five when it is not there, for the moment and after', async () => {
    const unit = unitsOf(PLACES[0])[0]
    await open({ learned: PLACES.slice(0, 5), next: PLACES[5], waiting: unit })
    await waitFor(() => expect(dots()).toEqual([PLACES[0], PLACES[4], PLACES[5], PLACES[6], PLACES[7]]))
    await waitFor(() => expect($('[data-lighting]')).toHaveAttribute('data-lighting', 'done'), { timeout: 9000 })
    expect(dots()).toEqual([PLACES[0], PLACES[4], PLACES[5], PLACES[6], PLACES[7]])
  }, 15000)
})

describe('with no sky to show', () => {
  it('Murmi says so, and the button tries again', async () => {
    await open('fails')
    await waitFor(() => expect($('[data-junior-no-sky="failed"]')).not.toBeNull())
    vi.mocked(getKnowledgeMap).mockResolvedValue(skyOf())
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: en.solarSystem.junior.retry })))
    await waitFor(() => expect(path()).not.toBeNull())
  })
})

describe('the secondary tier', () => {
  it.each([['chosen', { interfaceMode: 'full' as const }], ['by default', { interfaceMode: undefined, grade: 'grade_9_secondary' }]])('has its whole star map, nothing of the path (%s)', async (_, profile) => {
    await open({}, { profile })
    await waitFor(() => expect($('[data-constellation-tree]')).not.toBeNull())
    expect(path()).toBeNull()
    expect($('[data-junior-back]')).toBeNull()
    expect($('[data-junior-whole]')).toBeNull()
    expect($('[data-starmap-galaxy-link]')).toHaveAttribute('href', '/')
  })

  it('does not wait for the profile, and `?whole=1` means nothing to it', async () => {
    await open({}, { profile: null, at: ['/map/math?whole=1'] })
    await waitFor(() => expect($('[data-constellation-tree]')).not.toBeNull())
    expect($('[data-junior-back]')).toBeNull()
  })

  it('sees the server’s error page as before', async () => {
    await open('fails', { profile: { interfaceMode: 'full' } })
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect($('[data-junior-no-sky]')).toBeNull()
  })
})
