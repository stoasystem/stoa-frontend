/**
 * The solar system home (card 136): `/` for every student, a newcomer too
 * (the first cards and the galaxy shown to them are in homeFirstRun.test.tsx).
 * Which home `/` shows, which planets it draws, and where "Continue" leads.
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
import { CONSTELLATIONS_PATH, MOON_ORBIT, continueTarget, homeKind, homeStartOf, planetsOf, reviewDueBySubject, reviewTarget, takenOf } from '@/features/solarSystem/solarHome'
import { SolarSystemHome } from '@/features/solarSystem/SolarSystemHome'
import { TopBarSlotContext } from '@/layouts/topBarSlot'
import { placePhone, placeWide, slot } from '@/features/solarSystem/layout'
import { SOLAR_ORDER } from '@/features/solarSystem/subjectPlanet'
import { jumpRoute } from '@/features/starmap/search/searchIndex'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { MapHomePage } from '@/pages/map/MapPages'
import { studentQueryKeys } from '@/services/student/studentQueryKeys'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import type { StudentProfile } from '@/types/student'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/components/notifications/NotificationCenter', () => ({ NotificationCenter: () => null }))

const demoMap = (): StarMap => demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000)
const galaxy = (subjectId: string, enrolled = true) => ({ subjectId, name: subjectId, lit: 1, total: 4, enrolled })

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
  it('are the subjects offered, inner to outer: Earth, Mars, Jupiter, Saturn on orbits 1 to 4, then a moon for each subject without a planet', () => {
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

describe('the solar system order', () => {
  it('goes Earth, Mars, Jupiter, Saturn from the sun out, the moon outside them all; no Mercury or Venus', () => {
    expect(SOLAR_ORDER).toEqual(['earth', 'mars', 'jupiter', 'saturn'])
    expect(MOON_ORBIT).toBe(SOLAR_ORDER.length)
    const radii = [...SOLAR_ORDER.keys()].map((orbit) => slot(orbit).rx)
    // The subject planets keep the radii they had beside the decorative pair.
    expect(radii).toEqual([270, 390, 530, 650])
    expect(slot(MOON_ORBIT).rx).toBeGreaterThan(radii[radii.length - 1])
    expect(placeWide([0, 1, 2, 3], 1440, 836, 196)).not.toHaveProperty('decor')
    expect(placePhone([0, 1, 2, 3], 390, 700)).not.toHaveProperty('decor')
  })

  it('draws only the subject planets and their own orbits: no decorative planet, one orbit per planet', () => {
    withSky(demoMap(), <SolarSystemHome />)
    expect(document.querySelector('[data-solar-decor]')).toBeNull()
    expect(document.querySelector('[data-planet="mercury"], [data-planet="venus"]')).toBeNull()
  })
})

describe('the planets on a phone (card 139 follow-up)', () => {
  it('at 375 x 812 with the continue card (no collection card), five planets in one column, 16 from the edge, one step apart, no scrolling', () => {
    // 768 under the top bar; the continue card with its review row is 196 tall, 103 over the room it was set for.
    const layout = placePhone([0, 1, 2, 3, 4], 375, 768, 103, [42, 42, 42, 42, 42])
    expect(layout.column).toBe(true)
    expect(layout.height).toBe(768)
    for (const planet of layout.planets) expect(planet.x - planet.size / 2).toBeCloseTo(16)
    const steps = layout.planets.slice(1).map((planet, index) => planet.y - layout.planets[index].y)
    for (const step of steps) expect(step).toBeGreaterThanOrEqual(60)
  })
})

describe('the search on the home (card 139)', () => {
  it('is the star map\'s own search, opened with / too, and a knowledge point found goes to its star in its constellation', () => {
    const map = demoMap()
    withSky(map, <SolarSystemHome />)
    const button = document.querySelector<HTMLElement>('[data-solar-search] [data-starmap-search-button]')!
    expect(button).not.toBeNull()
    expect(button).toHaveAttribute('aria-keyshortcuts', '/')
    fireEvent.keyDown(document.body, { key: '/' })
    const input = document.querySelector<HTMLInputElement>('[data-starmap-search-input]')!
    expect(input).not.toBeNull()
    const star = map.stars.find((candidate) => candidate.name.length > 6)!
    fireEvent.change(input, { target: { value: star.name } })
    const hit = document.querySelector<HTMLElement>(`[data-search-result="unit"][data-search-id="${star.unitId}"]`)!
    expect(hit).not.toBeNull()
    fireEvent.click(hit)
    expect(screen.getByTestId('where').textContent).toMatch(new RegExp(`^/map/${subjectOfNebula(map, star.nebulaId)}/cluster/`))
  })

  it('in the app shell sits in the top bar\'s place left of the bell, as on the star map: no floating copy, / opens it, its panel opens in the home', () => {
    const slot = document.createElement('div')
    slot.setAttribute('data-top-bar-slot-test', '')
    document.body.appendChild(slot)
    try {
      withSky(demoMap(), <TopBarSlotContext.Provider value={slot}><SolarSystemHome /></TopBarSlotContext.Provider>)
      expect(document.querySelector('[data-solar-search]')).toBeNull()
      const button = slot.querySelector<HTMLElement>('[data-starmap-search-button]')!
      expect(button).not.toBeNull()
      expect(button).toHaveAttribute('data-search-place', 'topBar')
      expect(document.querySelectorAll('[data-starmap-search-button]')).toHaveLength(1)
      // 卡 140 减字：只有图标，名字在 aria-label 上，宽屏也一样。
      expect(button.textContent).toBe('')
      expect(button).toHaveAccessibleName('Search')
      fireEvent.keyDown(document.body, { key: '/' })
      const panel = document.querySelector<HTMLElement>('[data-starmap-search]')!
      expect(panel).not.toBeNull()
      expect(panel.closest('[data-solar-home]')).not.toBeNull()
      expect(slot.contains(panel)).toBe(false)
    } finally {
      slot.remove()
    }
  })

  it('works out the same address as the star map: a star opens its constellation on it, a constellation alone opens it', () => {
    const map = demoMap()
    expect(jumpRoute(map, { subjectId: 'math', regionId: 'r1', unitId: 'u1' }, '?points=1000&star=x')).toEqual({ to: '/map/math/cluster/r1?star=u1&points=1000', state: { fromSky: true } })
    expect(jumpRoute(map, { subjectId: 'math', regionId: 'r1' }, '?points=1000')).toEqual({ to: '/map/math/cluster/r1?points=1000', state: { fromSky: true } })
    expect(jumpRoute(map, { subjectId: 'math', regionId: 'r1' }, '').to).toBe('/map/math/cluster/r1')
  })
})

describe('which home / shows', () => {
  const map = demoMap()

  it('is the solar system for a student who has started', () => {
    expect(homeKind({ student: true, status: 'success', map })).toBe('galaxy')
  })

  it('is the solar system for a newcomer too: the first cards and the galaxy are shown there', () => {
    expect(homeKind({ student: true, status: 'success', map: asNewcomer(map) })).toBe('galaxy')
  })

  it('is the star map for what the map handles itself: an error, an empty sky, anyone not a student', () => {
    expect(homeKind({ student: true, status: 'error', map })).toBe('starmap')
    expect(homeKind({ student: true, status: 'success', map: { stars: [], subjects: [] } })).toBe('starmap')
    expect(homeKind({ student: false, status: 'success', map })).toBe('starmap')
  })

  it('waits while the sky is on its way, not for the profile', () => {
    expect(homeKind({ student: true, status: 'pending', map })).toBe('pending')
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

  it('writes under each planet its subject and "9 / 36" only: no planet name, no word "lit", no "Last time here"', () => {
    useStarMapStore.setState({ lastSubjects: { 'student-1': 'math' } })
    const map = demoMap()
    withSky(map, <SolarSystemHome />)
    for (const planet of planetsOf(map.subjects)) {
      const link = document.querySelector<HTMLElement>(`[data-solar-planet="${planet.subjectId}"]`)!
      const label = link.querySelector<HTMLElement>('.solar-label')!
      expect(label.querySelector('.solar-name')!.textContent).toBe(planet.name)
      const progress = label.querySelector<HTMLElement>('[data-solar-progress]')!
      expect(progress.querySelector('[data-fraction]')).not.toBeNull()
      expect(progress.textContent).toBe(`${planet.lit} / ${planet.total}`)
      expect(label.textContent).not.toMatch(/\b(Earth|Mars|Jupiter|Saturn|Moon|lit)\b/)
      // The link's name keeps the whole sentence.
      expect(link.getAttribute('aria-label')).toContain(`${planet.name}, ${planet.lit} of ${planet.total} lit`)
    }
    expect(screen.queryByText('Last time here')).toBeNull()
    // The planet last studied is still marked by its gold ring.
    expect(document.querySelector('[data-solar-planet="math"] [data-solar-last-ring]')).not.toBeNull()
    for (const locale of [de, en, fr, it_]) {
      expect(locale.solarSystem).not.toHaveProperty('lastHere')
      expect(locale.solarSystem).not.toHaveProperty('planet')
      expect(Object.keys(locale.solarSystem).some((key) => key.startsWith('dueShort'))).toBe(false)
    }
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

  it('makes the sun and the sky\'s title one link, to the collection of constellations on /me/album', () => {
    const map = demoMap()
    withSky({ ...map, summary: { ...map.summary, streakDays: 3 } }, <SolarSystemHome />)
    const total = document.querySelector('[data-solar-total]')!.textContent
    const sun = screen.getByRole('link', { name: `My sky, ${total}` })
    expect(sun.getAttribute('href')).toBe(CONSTELLATIONS_PATH)
    expect(CONSTELLATIONS_PATH).toBe('/me/album')
    expect(sun.querySelector('[data-solar-sun] [data-planet="sun"]')).not.toBeNull()
    expect(sun.querySelector('h1#solar-title')).not.toBeNull()
    expect(sun.getAttribute('aria-describedby')).toBe('solar-streak')
    fireEvent.click(sun)
    expect(screen.getByTestId('where').textContent).toBe('/me/album')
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
    // The planet's count is a badge on its top right, the number alone; its link's name says what it counts.
    const badge = document.querySelector<HTMLElement>('[data-solar-due="7"]')!
    expect(badge.textContent).toBe('7')
    expect(badge).toHaveAttribute('aria-hidden', 'true')
    expect(badge.classList.contains('solar-due-badge')).toBe(true)
    expect(badge.closest('.solar-planet-glyph')).not.toBeNull()
    expect(badge.closest('[data-solar-planet]')!.getAttribute('aria-label')).toContain('7 cards due for review')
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
    // 卡 137：一颗没开始的学科直接进起点星；已开始的进它的星空。
    expect(homeStartOf(fifth, 'chemistry')).toBeNull()
    expect(moon.getAttribute('href')).toBe('/map/chemistry')
    // Drawn as the moon, named only by its subject (no "Moon" under it).
    expect(moon.querySelector('[data-planet="moon"]')).not.toBeNull()
    expect(moon.textContent).not.toContain('Moon')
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

  it('shows a newcomer the solar system too, not the star map', async () => {
    withSky(asNewcomer(demoMap()), <MapHomePage />, clientWith(profile('en')))
    await act(async () => {})
    expect(document.querySelector('[data-solar-home]')).not.toBeNull()
    expect(document.querySelector('[data-starmap-route]')).toBeNull()
  })

  it('asks the language card on the solar system, the planets waiting behind it', async () => {
    withSky(demoMap(), <MapHomePage />, clientWith(profile(null)))
    await act(async () => {})
    expect(document.querySelector('[data-solar-home]')).toHaveAttribute('data-solar-first-run', 'veiled')
    expect(document.querySelector('[data-solar-home] [data-language-first]')).not.toBeNull()
    expect(document.querySelector('[data-starmap-route]')).toBeNull()
  })
})

describe('卡 137：首页动效与提醒', () => {
  const reduce = (on: boolean) =>
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) => ({ matches: on && query.includes('reduce'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
    )
  const lastMath = () => useStarMapStore.setState({ lastSubjects: { 'student-1': 'math' } })

  it('上次学到的行星有金色扩散环，所在轨道描金一段', () => {
    lastMath()
    withSky(demoMap(), <SolarSystemHome />)
    const math = document.querySelector('[data-solar-planet="math"]')!
    expect(math.querySelector('[data-solar-last-ring="ripple"]')).not.toBeNull()
    // The ring going out is a picture of its own, moved by the graphics card (#983).
    expect(math.querySelector('.solar-planet-glyph > svg.attn-ripple[data-solar-ripple]')).not.toBeNull()
    expect(document.querySelectorAll('[data-solar-last-ring]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-solar-orbit-last]')).toHaveLength(1)
  })

  it('行星按轨道槽各自摆动，太阳光芒层单独可转', () => {
    withSky(demoMap(), <SolarSystemHome />)
    const sways = [...document.querySelectorAll<HTMLElement>('[data-solar-sway]')]
    expect(sways).toHaveLength(document.querySelectorAll('[data-solar-planet]').length)
    // 摆动的是链接里面那层，链接本身不动：点击与自动化测试的「稳定」判断都落在不动的盒子上。
    for (const sway of sways) expect(sway.closest('[data-solar-planet]')).not.toBe(sway)
    const periods = new Set(sways.map((sway) => sway.closest<HTMLElement>('[data-solar-planet]')!.style.getPropertyValue('--solar-sway-period')))
    expect(periods.size).toBe(Math.min(4, sways.length))
    expect(document.querySelector('[data-solar-sun] .planet-sun-rays')).not.toBeNull()
  })

  it('减少动态效果时不摆动，上次学到改成静态金环', () => {
    reduce(true)
    lastMath()
    withSky(demoMap(), <SolarSystemHome />)
    expect(document.querySelector('[data-solar-sway]')).toBeNull()
    expect(document.querySelector('[data-solar-last-ring="still"]')).not.toBeNull()
    expect(document.querySelector('.attn-ripple')).toBeNull()
  })

  it('到期复习点闪三下，同一会话再回首页不再闪', () => {
    const map = demoMap()
    const star = map.stars.find((candidate) => candidate.state === 'lit')!
    const due = { ...map, stars: map.stars.map((candidate) => ({ ...candidate, reviewDue: candidate.unitId === star.unitId ? 3 : 0 })) }
    const first = withSky(due, <SolarSystemHome />)
    expect(document.querySelector('[data-solar-review] .attn-blink3')).not.toBeNull()
    expect(document.querySelector('[data-solar-due].attn-blink3')).not.toBeNull()
    first.unmount()
    withSky(due, <SolarSystemHome />)
    expect(document.querySelector('[data-solar-review]')).not.toBeNull()
    expect(document.querySelector('.attn-blink3')).toBeNull()
  })

  it('0 进度的学科写「从 <星座> 开始」，点行星直达起点星所在星座近景', () => {
    // 演示星空的知识点不在 41 个星座区里：没有星座区就不写起点，点行星进它的星空。
    const map = demoMap()
    const fresh: StarMap = {
      ...map,
      stars: map.stars.map((star) => (subjectOfNebula(map, star.nebulaId) === 'physics' ? { ...star, state: 'ready', progress: 0 } : star)),
    }
    expect(homeStartOf(fresh, 'physics')).toBeNull()
    expect(homeStartOf(map, 'math')).toBeNull()
    withSky(fresh, <SolarSystemHome />)
    const physics = document.querySelector('[data-solar-planet="physics"]')!
    expect(physics.querySelector('[data-solar-start]')).toBeNull()
    expect(physics.getAttribute('href')).toBe('/map/physics')
    // 真实星座区的情形见 collection137.test.tsx。
  })

  it('指针移上行星，它的轨道变金；页面隐藏时常驻动效暂停', () => {
    withSky(demoMap(), <SolarSystemHome />)
    const math = document.querySelector('[data-solar-planet="math"]')!
    expect(document.querySelector('[data-solar-orbit-hot]')).toBeNull()
    fireEvent.pointerEnter(math)
    expect(document.querySelectorAll('[data-solar-orbit-hot]')).toHaveLength(1)
    fireEvent.pointerLeave(math)
    expect(document.querySelector('[data-solar-orbit-hot]')).toBeNull()

    const home = document.querySelector('[data-solar-home]')!
    expect(home.hasAttribute('data-attn-paused')).toBe(false)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(home.hasAttribute('data-attn-paused')).toBe(true)
    hidden.mockReturnValue(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(home.hasAttribute('data-attn-paused')).toBe(false)
  })
})

describe("the planets over Murmi's bubble on a phone", () => {
  const rows = [43, 43, 43, 43]
  const foot = (layout: ReturnType<typeof placePhone>) => Math.max(...layout.planets.map((planet) => planet.y + planet.size / 2))

  it('end above it, each on the side it has without it', () => {
    const free = placePhone([1, 2, 3], 375, 623, 0, rows)
    const over = placePhone([1, 2, 3], 375, 623, 0, rows, 297)
    expect(foot(free)).toBeGreaterThan(623 - 297)
    expect(foot(over)).toBeLessThanOrEqual(623 - 297)
    expect(over.height).toBe(623)
    expect(over.planets.map((planet) => planet.x)).toEqual(free.planets.map((planet) => planet.x))
  })

  it('put the count beside the name only where two lines do not fit', () => {
    expect(placePhone([0, 1, 2, 3], 375, 623, 0, rows, 297).oneLine).toBe(false)
    const short = placePhone([0, 1, 2, 3], 360, 596, 0, [24, 24, 24, 24], 297)
    expect(short.oneLine).toBe(true)
    expect(short.height).toBe(596)
    expect(foot(short)).toBeLessThanOrEqual(596 - 297)
  })

  it('stand as ever while the bubble takes no more than the cards do', () => {
    expect(placePhone([0, 1, 2, 3], 390, 800, 0, rows, 150)).toEqual(placePhone([0, 1, 2, 3], 390, 800, 0, rows))
  })
})
