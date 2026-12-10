/**
 * The solar system home (card 136): `/` for a student past the first landing.
 * Which home `/` shows, which planets it draws, where "Continue" leads, and
 * that a newcomer still gets the star map with its first landing.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { demoStarMapOverride } from '@/dev/preview/lighting'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import { NOT_ENROLLED_DIM } from '@/features/starmap/view/sky'
import { CONSTELLATIONS_PATH, MOON_ORBIT, continueTarget, homeKind, planetsOf, reviewDueBySubject, reviewTarget, takenOf } from '@/features/solarSystem/solarHome'
import { SolarSystemHome } from '@/features/solarSystem/SolarSystemHome'
import i18n from '@/i18n'
import { MapHomePage } from '@/pages/map/MapPages'
import { studentQueryKeys } from '@/services/student/studentQueryKeys'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import type { StudentProfile } from '@/types/student'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/components/notifications/NotificationCenter', () => ({ NotificationCenter: () => null }))

const demoMap = (): StarMap => demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000)
const galaxy = (subjectId: string, enrolled = true) => ({ subjectId, name: subjectId, lit: 1, total: 4, enrolled })
const ok = { status: 'success' as const, asks: false }

beforeEach(async () => {
  await i18n.changeLanguage('en')
  useAuthStore.setState({
    user: { id: 'student-1', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
  useStarMapStore.setState({ lastSubjects: {} })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 1440, height: 836, right: 1440, bottom: 836, toJSON: () => ({}),
  } as DOMRect)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('the planets', () => {
  it('are the subjects offered, inner to outer: Earth, Mars, Jupiter, Saturn, then a moon for each subject without a planet', () => {
    const planets = planetsOf([galaxy('math'), galaxy('chemistry'), galaxy('english'), galaxy('physics'), galaxy('german'), galaxy('biology')])
    expect(planets.map((planet) => [planet.subjectId, planet.body, planet.orbit])).toEqual([
      ['english', 'earth', 0],
      ['german', 'mars', 1],
      ['physics', 'jupiter', 2],
      ['math', 'saturn', 3],
      ['chemistry', 'moon', MOON_ORBIT],
      ['biology', 'moon', MOON_ORBIT + 1],
    ])
  })

  it('are every subject the switcher lists, taken or not, so each can be reached from /', () => {
    const planets = planetsOf([galaxy('math'), galaxy('chemistry'), galaxy('history', false)])
    expect(planets.map((planet) => [planet.subjectId, planet.body, planet.taken])).toEqual([
      ['math', 'saturn', true],
      ['chemistry', 'moon', true],
      ['history', 'moon', false],
    ])
  })

  it('draw a subject the student does not take on its own orbit, marked not taken (production: math and physics taken of four)', () => {
    const planets = planetsOf([galaxy('math'), galaxy('english', false), galaxy('physics'), galaxy('german', false)])
    expect(planets.map((planet) => [planet.body, planet.orbit, planet.taken])).toEqual([
      ['earth', 0, false],
      ['mars', 1, false],
      ['jupiter', 2, true],
      ['saturn', 3, true],
    ])
    expect(takenOf(planets).map((planet) => planet.subjectId)).toEqual(['physics', 'math'])
  })

  it('are every subject offered, all taken, when the student takes none', () => {
    const planets = planetsOf([galaxy('math', false), galaxy('physics', false)])
    expect(planets.map((planet) => [planet.body, planet.taken])).toEqual([['jupiter', true], ['saturn', true]])
  })
})

describe('which home / shows', () => {
  const map = demoMap()

  it('is the solar system for a student who has started, once the profile asks nothing', () => {
    expect(homeKind({ student: true, status: 'success', map, profile: ok })).toBe('galaxy')
    // A profile that cannot be read asks nothing, as the first landing has it.
    expect(homeKind({ student: true, status: 'success', map, profile: { status: 'error', asks: false } })).toBe('galaxy')
  })

  it('is the star map while the first landing is still for the student', () => {
    expect(homeKind({ student: true, status: 'success', map: asNewcomer(map), profile: ok })).toBe('starmap')
    expect(homeKind({ student: true, status: 'success', map, profile: { status: 'success', asks: true } })).toBe('starmap')
  })

  it('is the star map for what the map handles itself: an error, an empty sky, anyone not a student', () => {
    expect(homeKind({ student: true, status: 'error', map, profile: ok })).toBe('starmap')
    expect(homeKind({ student: true, status: 'success', map: { stars: [], subjects: [] }, profile: ok })).toBe('starmap')
    expect(homeKind({ student: false, status: 'success', map, profile: ok })).toBe('starmap')
  })

  it('waits while the sky or the profile is on its way', () => {
    expect(homeKind({ student: true, status: 'pending', map, profile: ok })).toBe('pending')
    expect(homeKind({ student: true, status: 'success', map, profile: { status: 'pending', asks: false } })).toBe('pending')
  })
})

describe('"Continue"', () => {
  const map = demoMap()
  const planets = planetsOf(map.subjects)

  it('leads to the recommended star of the subject last opened', () => {
    const next = continueTarget(map, planets, 'physics')
    expect(next?.subjectId).toBe('physics')
    expect(next?.star.recommendation).not.toBeNull()
  })

  it('without one, to the subject of a star in progress', () => {
    const next = continueTarget(map, planets, undefined)
    expect(next).not.toBeNull()
    expect(map.stars.some((star) => star.state === 'in_progress')).toBe(true)
  })
})

describe('reviews due', () => {
  const map = demoMap()
  const planets = planetsOf(map.subjects)

  it('lead to the drawn star with the most cards due, and count per subject', () => {
    const target = reviewTarget(map, planets)
    expect(target).not.toBeNull()
    const most = Math.max(...map.stars.map((star) => star.reviewDue))
    expect(target!.star.reviewDue).toBe(most)
    const due = reviewDueBySubject(map)
    expect([...due.values()].reduce((sum, count) => sum + count, 0)).toBe(map.stars.reduce((sum, star) => sum + star.reviewDue, 0))
  })

  it('lead nowhere when none is due', () => {
    const none = { ...map, stars: map.stars.map((star) => ({ ...star, reviewDue: 0 })) }
    expect(reviewTarget(none, planets)).toBeNull()
    expect(reviewDueBySubject(none).size).toBe(0)
  })
})

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname}</output>
}

function withSky(map: StarMap, node: ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })) {
  const source: StarMapSource = { read: () => map, demo: false }
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <StarMapSourceContext.Provider value={source}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={node} />
              <Route path="*" element={<Where />} />
            </Routes>
          </MemoryRouter>
        </StarMapSourceContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

describe('on screen', () => {
  it('names each planet as a link with its subject and how much of it is lit, and opens its sky', () => {
    const map = demoMap()
    withSky(map, <SolarSystemHome />)
    const planets = planetsOf(map.subjects)
    const links = document.querySelectorAll('[data-solar-planet]')
    expect(links).toHaveLength(planets.length)
    const math = planets.find((planet) => planet.subjectId === 'math')!
    // With cards due, the name says how many too.
    const due = reviewDueBySubject(map).get('math') ?? 0
    const lit = `${math.name}, ${math.lit} of ${math.total} lit`
    const link = screen.getByRole('link', { name: due > 0 ? `${lit}. ${due} cards due for review` : lit })
    expect(link.getAttribute('href')).toBe('/map/math')
    expect(link.querySelector('[data-planet="saturn"]')).not.toBeNull()
    fireEvent.click(link)
    expect(screen.getByTestId('where').textContent).toBe('/map/math')
  })

  it('draws every subject, and stays, for a student who takes one: the others dimmed, named not taken, still opening their sky', () => {
    const map = demoMap()
    const one = { ...map, subjects: map.subjects.map((candidate) => ({ ...candidate, enrolled: candidate.subjectId === 'math' })) }
    withSky(one, <SolarSystemHome />)
    expect(document.querySelectorAll('[data-solar-planet]')).toHaveLength(map.subjects.length)
    expect(document.querySelectorAll('[data-solar-taken="true"]')).toHaveLength(1)
    expect(document.querySelector('[data-solar-home]')).not.toBeNull()
    expect(screen.queryByTestId('where')).toBeNull()
    const physics = document.querySelector<HTMLElement>('[data-solar-planet="physics"]')!
    expect(physics.getAttribute('data-solar-taken')).toBe('false')
    expect(physics.style.getPropertyValue('--solar-dim')).toBe(String(NOT_ENROLLED_DIM))
    expect(physics.getAttribute('aria-label')).toContain('Not taking this subject')
    expect(physics.getAttribute('href')).toBe('/map/physics')
    expect(document.querySelector<HTMLElement>('[data-solar-planet="math"]')!.style.getPropertyValue('--solar-dim')).toBe('')
  })

  it('leads "Continue" and the review only into a subject taken, and the sun counts those', () => {
    useStarMapStore.setState({ lastSubjects: { 'student-1': 'physics' } })
    const map = demoMap()
    const physicsStar = map.stars.find((star) => subjectOfNebula(map, star.nebulaId) === 'physics')!
    const mathStar = map.stars.find((star) => subjectOfNebula(map, star.nebulaId) === 'math')!
    const due = (unitId: string) => (unitId === physicsStar.unitId ? 9 : unitId === mathStar.unitId ? 2 : 0)
    const one = {
      ...map,
      subjects: map.subjects.map((candidate) => ({ ...candidate, enrolled: candidate.subjectId === 'math' })),
      stars: map.stars.map((star) => ({ ...star, reviewDue: due(star.unitId) })),
    }
    withSky(one, <SolarSystemHome />)
    const card = document.querySelector('[data-solar-continue]')!
    expect(card.querySelector('[data-planet="saturn"]')).not.toBeNull()
    expect(card.querySelector('[data-planet="jupiter"]')).toBeNull()
    expect(document.querySelector('[data-solar-review]')!.getAttribute('href')).toBe(`/review/${encodeURIComponent(mathStar.unitId)}`)
    // The planet not taken still shows its own cards due.
    expect(document.querySelector('[data-solar-planet="physics"] [data-solar-due="9"]')).not.toBeNull()
    const math = one.subjects.find((candidate) => candidate.subjectId === 'math')!
    expect(document.querySelector('[data-solar-total]')!.textContent).toBe(`${math.lit} of ${math.total} lit`)
  })

  it('makes the sun and the sky\'s title one link, to the collection of constellations on /me', () => {
    const map = demoMap()
    withSky({ ...map, summary: { ...map.summary, streakDays: 3 } }, <SolarSystemHome />)
    const total = document.querySelector('[data-solar-total]')!.textContent
    const sun = screen.getByRole('link', { name: `My sky, ${total}` })
    expect(sun.getAttribute('href')).toBe(CONSTELLATIONS_PATH)
    expect(CONSTELLATIONS_PATH).toBe('/me#sternbilder')
    expect(sun.querySelector('[data-solar-sun] [data-planet="sun"]')).not.toBeNull()
    expect(sun.querySelector('h1#solar-title')).not.toBeNull()
    expect(sun.getAttribute('aria-describedby')).toBe('solar-streak')
    fireEvent.click(sun)
    expect(screen.getByTestId('where').textContent).toBe('/me')
  })

  it('has one gold button, to the star last practised', () => {
    useStarMapStore.setState({ lastSubjects: { 'student-1': 'math' } })
    withSky(demoMap(), <SolarSystemHome />)
    const buttons = document.querySelectorAll('.solar-primary')
    expect(buttons).toHaveLength(1)
    expect(buttons[0].getAttribute('href')).toMatch(/^\/(chapter|map)\//)
  })
})

describe('on screen, the day\'s other ways in', () => {
  const withDue = (map: StarMap, unitId: string, count: number): StarMap => ({
    ...map,
    stars: map.stars.map((star) => ({ ...star, reviewDue: star.unitId === unitId ? count : 0 })),
  })

  it('a review link under "Continue", not gold, to the review of the star with cards due', () => {
    const map = demoMap()
    const star = map.stars.find((candidate) => candidate.state === 'lit')!
    withSky(withDue(map, star.unitId, 7), <SolarSystemHome />)
    const link = document.querySelector('[data-solar-review]')!
    expect(link.getAttribute('href')).toBe(`/review/${encodeURIComponent(star.unitId)}`)
    expect(link.textContent).toContain('7 cards due')
    expect(link.classList.contains('solar-primary')).toBe(false)
    expect(document.querySelectorAll('.solar-primary')).toHaveLength(1)
    expect(document.querySelectorAll('[data-solar-due="7"]')).toHaveLength(1)
    // The planet's count says what it counts (card 136, Fable N7).
    expect(document.querySelector('[data-solar-due="7"]')!.textContent).toBe('7 due')
  })

  it('no review link and no dot when nothing is due', () => {
    const map = demoMap()
    withSky({ ...map, stars: map.stars.map((star) => ({ ...star, reviewDue: 0 })) }, <SolarSystemHome />)
    expect(document.querySelector('[data-solar-review]')).toBeNull()
    expect(document.querySelector('[data-solar-due]')).toBeNull()
  })

  it('the streak beside the sky\'s count, and none at zero', () => {
    const map = demoMap()
    const { unmount } = withSky({ ...map, summary: { ...map.summary, streakDays: 4 } }, <SolarSystemHome />)
    expect(document.querySelector('[data-solar-streak]')?.textContent).toContain('4-day streak')
    unmount()
    withSky({ ...map, summary: { ...map.summary, streakDays: 0 } }, <SolarSystemHome />)
    expect(document.querySelector('[data-solar-streak]')).toBeNull()
  })

  it('a subject without a planet as a moon that opens its sky', () => {
    const map = demoMap()
    const fifth = { ...map, subjects: [...map.subjects, { subjectId: 'chemistry', name: 'Chemistry', lit: 0, total: 3, enrolled: true }] }
    withSky(fifth, <SolarSystemHome />)
    const moon = document.querySelector('[data-solar-planet="chemistry"]')!
    expect(moon.getAttribute('data-planet-body')).toBe('moon')
    expect(moon.getAttribute('href')).toBe('/map/chemistry')
    expect(moon.textContent).toContain('Moon')
  })
})

describe('/', () => {
  const profile = (preferredAnswerLanguage: StudentProfile['preferredAnswerLanguage']) =>
    ({ id: 'p', userId: 'student-1', name: 'Ada', email: 'ada@example.com', grade: '', primarySubjects: [], preferredAnswerLanguage }) as unknown as StudentProfile
  const clientWith = (value: StudentProfile) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
    client.setQueryData(studentQueryKeys.profile(), value)
    return client
  }

  it('shows a student who has started the solar system, with the question composer kept', async () => {
    withSky(demoMap(), <MapHomePage />, clientWith(profile('en')))
    await act(async () => {})
    expect(document.querySelector('[data-solar-home]')).not.toBeNull()
    expect(document.querySelector('[data-starmap-route]')).toBeNull()
    expect(screen.getByRole('textbox', { name: i18n.t('chat:ask.composerLabel') })).toBeTruthy()
  })

  it('keeps the star map for a newcomer, where the first landing plays', async () => {
    withSky(asNewcomer(demoMap()), <MapHomePage />, clientWith(profile('en')))
    await act(async () => {})
    expect(document.querySelector('[data-solar-home]')).toBeNull()
    expect(document.querySelector('[data-starmap-route]')).not.toBeNull()
  })

  it('keeps the star map for a student the language card still asks', async () => {
    withSky(demoMap(), <MapHomePage />, clientWith(profile(null)))
    await act(async () => {})
    expect(document.querySelector('[data-solar-home]')).toBeNull()
    expect(document.querySelector('[data-starmap-route]')).not.toBeNull()
  })
})
