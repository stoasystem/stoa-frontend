/**
 * A new student's main path on the home (`/`, the solar system), the same
 * entry as everyone's:
 *
 *   - steps 1 and 2: the language and "About you" are asked on the home, the
 *     planets waiting behind them; "About you" asks which subject to start
 *     with once two or more are ticked (it took the place of plan B's
 *     separate question), and "Later" still points somewhere;
 *   - step 3: the planets fade in, Murmi says what the galaxy is, the planet
 *     to start with calls with the start beacon; over on a planet chosen or
 *     Murmi sent away, once per account;
 *   - step 8: back after the first star lit, the sun's count grows once and
 *     one line over "Continue learning", gone on a click or after 8 s;
 *   - a star map reached before the cards are done sends the student to the
 *     home for them, and back to that address after: the map never asks.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { demoStarMapOverride } from '@/dev/preview/lighting'
import { SolarSystemHome } from '@/features/solarSystem/SolarSystemHome'
import { planetsOf, startSubjectOf } from '@/features/solarSystem/solarHome'
import { BRIGHTER_MS } from '@/features/solarSystem/useHomeFirstRun'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { AboutYou } from '@/features/starmap/onboarding/AboutYou'
import { firstRunAsks, firstRunFrom } from '@/features/starmap/onboarding/firstRunGate'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { putAboutYouOff } from '@/features/starmap/onboarding/useAboutYou'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { updateStudentProfile } from '@/services/student/studentApi'
import { studentQueryKeys } from '@/services/student/studentQueryKeys'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import type { StudentProfile } from '@/types/student'
import { GRADES } from '../fakes/profileChoices'

/** A bubble's way home is a spring's (`src/motion`): it is over well within this. */
const BUBBLE_HOME_MS = 500

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/components/notifications/NotificationCenter', () => ({ NotificationCenter: () => null }))
vi.mock('@/services/student/studentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/studentApi')>()),
  updateStudentProfile: vi.fn(),
}))

const OWNER = 'student-1'
const demoMap = (): StarMap => demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000)
const newcomerMap = (): StarMap => asNewcomer(demoMap())

function profile(over: Partial<StudentProfile> = {}): StudentProfile {
  return {
    id: 'p-1',
    userId: OWNER,
    name: 'Ada',
    email: 'ada@example.com',
    grade: 'grade_9_secondary',
    primarySubjects: [],
    preferredAnswerLanguage: 'en',
    guardianStatus: 'not_linked',
    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-09-01T09:00:00Z',
    choices: { grade: GRADES },
    ...over,
  }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  vi.mocked(updateStudentProfile).mockReset()
  useAuthStore.setState({
    user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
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
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname}</output>
}

/** `/` (the home) and `/map/:subjectId` (the map), over `map`, with the profile already read. */
function open(map: StarMap, p: StudentProfile, at = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } })
  client.setQueryData(studentQueryKeys.profile(), p)
  const source: StarMapSource = { read: () => map, demo: false }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <StarMapSourceContext.Provider value={source}>
          <MemoryRouter initialEntries={[at]}>
            <Routes>
              <Route path="/" element={<SolarSystemHome />} />
              <Route path="/map/:subjectId" element={<StarMapRoute />} />
              <Route path="*" element={null} />
            </Routes>
            <Where />
          </MemoryRouter>
        </StarMapSourceContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  return { ...view, client }
}

const home = () => document.querySelector('[data-solar-home]')
const where = () => screen.getByTestId('where').textContent

describe('step 2: "About you", which one to start with', () => {
  const galaxies = [
    { subjectId: 'math', name: 'Mathematics', enrolled: true },
    { subjectId: 'physics', name: 'Physics', enrolled: true },
    { subjectId: 'chemistry', name: 'Chemistry', enrolled: false },
  ]
  const show = (ticked: readonly string[] | null = null) => {
    const onSave = vi.fn()
    const onLater = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <AboutYou grades={GRADES} galaxies={galaxies} ticked={ticked} saving={false} failed={false} onSave={onSave} onLater={onLater} />
      </I18nextProvider>,
    )
    return { onSave, onLater }
  }
  const startGroup = () => screen.queryByRole('group', { name: en.aboutYou.startWith })

  it('asks once two subjects are ticked, the first ticked (in the sky\'s order) chosen to begin with', () => {
    show()
    const group = startGroup()!
    expect(within(group).getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['math', 'physics'])
    expect(within(group).getByRole('radio', { name: 'Mathematics' })).toBeChecked()
  })

  it('is not there with one subject ticked, and follows the ticks', async () => {
    const user = userEvent.setup()
    show(['math'])
    expect(startGroup()).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Chemistry' }))
    expect(within(startGroup()!).getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['math', 'chemistry'])
    await user.click(screen.getByRole('checkbox', { name: 'Mathematics' }))
    expect(startGroup()).toBeNull()
  })

  it('saves the subject chosen first among the subjects', async () => {
    const user = userEvent.setup()
    const { onSave } = show()
    await user.selectOptions(screen.getByRole('combobox', { name: en.aboutYou.grade }), 'Year 9 (lower secondary)')
    await user.click(within(startGroup()!).getByRole('radio', { name: 'Physics' }))
    await user.click(screen.getByRole('button', { name: en.aboutYou.done }))
    expect(onSave).toHaveBeenCalledWith({ grade: 'grade_9_secondary', subjects: ['physics', 'math'] })
  })

  it('falls back to the first ticked when the one chosen is unticked', async () => {
    const user = userEvent.setup()
    const { onSave } = show()
    await user.selectOptions(screen.getByRole('combobox', { name: en.aboutYou.grade }), 'Year 9 (lower secondary)')
    await user.click(within(startGroup()!).getByRole('radio', { name: 'Physics' }))
    await user.click(screen.getByRole('checkbox', { name: 'Chemistry' }))
    await user.click(screen.getByRole('checkbox', { name: 'Physics' }))
    expect(within(startGroup()!).getByRole('radio', { name: 'Mathematics' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: en.aboutYou.done }))
    expect(onSave).toHaveBeenCalledWith({ grade: 'grade_9_secondary', subjects: ['math', 'chemistry'] })
  })

  it('has its question in four languages', () => {
    for (const locale of [de, en, fr, it_]) expect(locale.aboutYou.startWith).toBeTruthy()
    expect(fr.aboutYou.startWith.endsWith(`${String.fromCharCode(0xa0)}?`), 'French keeps its question mark on the line').toBe(true)
  })
})

describe('the planet to start with', () => {
  const map = newcomerMap()
  const planets = planetsOf(map.subjects)

  it('is the one "About you" saved first, when it has somewhere to start', () => {
    expect(startSubjectOf(map, planets, ['physics', 'math'])).toBe('physics')
  })

  it('after "Later" (nothing saved), the first subject taken in the sky\'s order', () => {
    expect(map.subjects[0].subjectId).toBe('math')
    expect(startSubjectOf(map, planets, null)).toBe('math')
    // A subject named that is not a planet, or has nowhere to start, is passed over.
    expect(startSubjectOf(map, planets, ['history'])).toBe('math')
  })
})

describe('steps 1 and 2 on the home', () => {
  it('asks the language before the planets, the planets waiting behind the card', async () => {
    open(newcomerMap(), profile({ preferredAnswerLanguage: null }))
    await waitFor(() => expect(document.querySelector('[data-language-first]')).not.toBeNull())
    expect(home()).toHaveAttribute('data-solar-first-run', 'veiled')
    expect(document.querySelector('[data-galaxy-reveal]')).toBeNull()
  })

  it('asks "About you" next; "Later" shows the galaxy, the planets fading in, the first subject taken to start with', async () => {
    const user = userEvent.setup()
    open(newcomerMap(), profile({ grade: '' }))
    const about = await screen.findByRole('region', { name: en.aboutYou.title })
    expect(home()).toHaveAttribute('data-solar-first-run', 'veiled')
    await user.click(within(about).getByRole('button', { name: en.aboutYou.later }))
    await waitFor(() => expect(home()).toHaveAttribute('data-solar-first-run', 'reveal'))
    expect(screen.queryByRole('region', { name: en.aboutYou.title })).toBeNull()
    expect(document.querySelector('[data-galaxy-reveal]')).not.toBeNull()
    expect(document.querySelector('[data-solar-recommended]')).toHaveAttribute('data-solar-planet', 'math')
  })

  it('draws a student who has answered everything as before: no veil, no fade', () => {
    open(demoMap(), profile())
    expect(home()).not.toHaveAttribute('data-solar-first-run')
  })
})

describe('step 3: the galaxy shown', () => {
  it('Murmi says what the galaxy is; the planet to start with calls with the start beacon, and nothing else does', () => {
    open(newcomerMap(), profile({ primarySubjects: ['physics', 'math'] }))
    const bubble = screen.getByRole('complementary', { name: en.solarSystem.reveal.title })
    expect(bubble).toHaveTextContent(en.solarSystem.reveal.body)
    expect(`${en.solarSystem.reveal.title} ${en.solarSystem.reveal.body}`).toBe(
      'This is your galaxy. Each planet is a subject; the sun shows how many stars you’ve lit in total.',
    )
    const start = document.querySelector('[data-solar-recommended]')!
    expect(start).toHaveAttribute('data-solar-planet', 'physics')
    expect(start.querySelectorAll('[data-solar-beacon] .attn-beacon')).toHaveLength(2)
    expect(document.querySelectorAll('[data-solar-beacon]')).toHaveLength(1)
    // The beacon is the one call: no "last time here" ripple beside it.
    expect(document.querySelector('[data-solar-last-ring]')).toBeNull()
    // "Continue learning" starts where the galaxy points to.
    expect(document.querySelector('[data-solar-continue]')).toHaveTextContent('Physics')
  })

  it('is over when Murmi is sent away ("Got it", ✕ or Escape), for this account', () => {
    vi.useFakeTimers()
    open(newcomerMap(), profile())
    fireEvent.click(screen.getByRole('button', { name: en.clusterGuide.gotIt }))
    act(() => vi.advanceTimersByTime(BUBBLE_HOME_MS))
    expect(document.querySelector('[data-galaxy-reveal]')).toBeNull()
    expect(document.querySelector('[data-solar-beacon]')).toBeNull()
    // No subject opened yet: there was no "last time here".
    expect(document.querySelector('[data-solar-last-ring]')).toBeNull()
    expect(shownBefore('galaxyReveal', OWNER)).toBe(true)
    expect(shownBefore('galaxyReveal', 'student-2')).toBe(false)
  })

  it('goes on Escape too', () => {
    vi.useFakeTimers()
    open(newcomerMap(), profile())
    fireEvent.keyDown(window, { key: 'Escape' })
    act(() => vi.advanceTimersByTime(BUBBLE_HOME_MS))
    expect(document.querySelector('[data-galaxy-reveal]')).toBeNull()
  })

  it('is over when a planet is chosen, which opens its star map as always', async () => {
    open(newcomerMap(), profile())
    fireEvent.click(document.querySelector('[data-solar-planet="physics"]')!)
    expect(shownBefore('galaxyReveal', OWNER)).toBe(true)
    await waitFor(() => expect(where()).toBe('/map/physics'))
  })

  it('is shown once: not again once seen, and never to a student who has started', () => {
    markShown('galaxyReveal', OWNER)
    const first = open(newcomerMap(), profile())
    expect(document.querySelector('[data-galaxy-reveal]')).toBeNull()
    first.unmount()
    localStorage.clear()
    open(demoMap(), profile())
    expect(document.querySelector('[data-galaxy-reveal]')).toBeNull()
  })

  it('has its words in four languages', () => {
    for (const locale of [de, en, fr, it_]) {
      expect(locale.solarSystem.reveal.title).toBeTruthy()
      expect(locale.solarSystem.reveal.body).toBeTruthy()
      expect(locale.solarSystem.brighter).toBeTruthy()
    }
  })
})

describe('step 8: back after the first star lit', () => {
  /** The newcomer's sky with the demo knowledge point lit: the first star. */
  const firstLit = (): StarMap => {
    const map = newcomerMap()
    const star = map.stars.find((candidate) => candidate.recommendation)!
    const subjectId = subjectOfNebula(map, star.nebulaId)
    return {
      ...map,
      stars: map.stars.map((candidate) => (candidate === star ? { ...candidate, state: 'lit' as const, progress: 1 } : candidate)),
      subjects: map.subjects.map((galaxy) => (galaxy.subjectId === subjectId ? { ...galaxy, lit: 1 } : galaxy)),
    }
  }

  it('the sun\'s count grows once, and one line over "Continue learning", for an account the galaxy was shown to', () => {
    markShown('galaxyReveal', OWNER)
    open(firstLit(), profile())
    const line = document.querySelector('[data-solar-continue] [data-galaxy-brighter]')!
    expect(line).toHaveTextContent('Your galaxy got a little brighter. Next time, pick up from ‘Continue learning’.')
    expect(document.querySelector('[data-solar-sun] [data-solar-ring-grow]')).not.toBeNull()
    expect(document.querySelector('[data-solar-total]')).toHaveClass('attn-pop')
    expect(shownBefore('galaxyBrighter', OWNER)).toBe(true)
    expect(document.querySelector('[data-galaxy-reveal]')).toBeNull()
  })

  it('goes after 8 s', () => {
    vi.useFakeTimers()
    markShown('galaxyReveal', OWNER)
    open(firstLit(), profile())
    expect(document.querySelector('[data-galaxy-brighter]')).not.toBeNull()
    act(() => vi.advanceTimersByTime(BRIGHTER_MS - 1))
    expect(document.querySelector('[data-galaxy-brighter]')).not.toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(document.querySelector('[data-galaxy-brighter]')).toBeNull()
    expect(document.querySelector('[data-solar-ring-grow]')).toBeNull()
  })

  it('goes on a click', () => {
    markShown('galaxyReveal', OWNER)
    open(firstLit(), profile())
    fireEvent.click(document.querySelector('[data-galaxy-brighter]')!)
    expect(document.querySelector('[data-galaxy-brighter]')).toBeNull()
  })

  it('is not there for a student the galaxy was never shown to, nor a second time', () => {
    const first = open(firstLit(), profile())
    expect(document.querySelector('[data-galaxy-brighter]')).toBeNull()
    first.unmount()
    markShown('galaxyReveal', OWNER)
    markShown('galaxyBrighter', OWNER)
    open(firstLit(), profile())
    expect(document.querySelector('[data-galaxy-brighter]')).toBeNull()
  })
})

describe('a star map reached before the cards are done', () => {
  it('asks nothing itself: the student is sent home for the cards, and back to the map after', async () => {
    const user = userEvent.setup()
    open(newcomerMap(), profile({ grade: '' }), '/map/math')
    const about = await screen.findByRole('region', { name: en.aboutYou.title })
    expect(where()).toBe('/')
    expect(document.querySelector('[data-starmap-route]')).toBeNull()
    await user.click(within(about).getByRole('button', { name: en.aboutYou.later }))
    await waitFor(() => expect(where()).toBe('/map/math'))
    await waitFor(() => expect(document.querySelector('[data-starmap-route]')).not.toBeNull())
    expect(document.querySelector('[data-about-you]')).toBeNull()
  })

  it('opens at once for a student with nothing left to answer', async () => {
    open(newcomerMap(), profile(), '/map/math')
    await waitFor(() => expect(document.querySelector('[data-starmap-route]')).not.toBeNull())
    expect(where()).toBe('/map/math')
  })

  it('reads who is still asked from the profile and this tab\'s "Later"', () => {
    expect(firstRunAsks(profile(), OWNER)).toBe(false)
    expect(firstRunAsks(profile({ preferredAnswerLanguage: null }), OWNER)).toBe(true)
    expect(firstRunAsks(profile({ grade: '' }), OWNER)).toBe(true)
    putAboutYouOff(OWNER)
    expect(firstRunAsks(profile({ grade: '' }), OWNER)).toBe(false)
  })

  it('goes back only to an address of the app', () => {
    expect(firstRunFrom({ firstRunFrom: '/map/math?star=x' })).toBe('/map/math?star=x')
    expect(firstRunFrom({ firstRunFrom: '//evil.example' })).toBeNull()
    expect(firstRunFrom({ firstRunFrom: 'https://evil.example' })).toBeNull()
    expect(firstRunFrom(null)).toBeNull()
  })
})
