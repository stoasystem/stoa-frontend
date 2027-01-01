/**
 * The primary tier's home and the docked ways to ask (#903, ADR 0009): which
 * planets it shows, what Murmi says and where its one button goes, each state
 * without a next step, a newcomer's first steps; Ask's dock with three
 * buttons; and the secondary tier as it was.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { demoStarMapOverride } from '@/dev/preview/lighting'
import { PHONE_COMPOSER_BOTTOM } from '@/features/ask/askLayout'
import { continueWay } from '@/features/solarSystem/continueWay'
import { SUN_REACH, columnsOf, juniorMinHeight, placeJunior } from '@/features/solarSystem/juniorLayout'
import { juniorPlanets } from '@/features/solarSystem/juniorPlanets'
import { CONSTELLATIONS_PATH, continueTarget, planetsOf, takenOf } from '@/features/solarSystem/solarHome'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import type { Star, StarMap } from '@/features/starmap/model/starMap'
import { shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { MapHomePage } from '@/pages/map/MapPages'
import { updateStudentProfile } from '@/services/student/studentApi'
import { writeTier } from '@/lib/tierMemory'
import { useAskStore } from '@/store/askStore'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import type { StudentProfile } from '@/types/student'
import { GRADES } from '../fakes/profileChoices'
import { studentProfile, withProfileRead } from '../fakes/studentProfile'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/components/notifications/NotificationCenter', () => ({ NotificationCenter: () => null }))
vi.mock('@/services/student/studentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/student/studentApi')>()),
  updateStudentProfile: vi.fn(),
}))

const OWNER = 'student-1'
const words = en.solarSystem.junior
const demoMap = (): StarMap => demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000)
const allLit = (map: StarMap, over: Partial<Star> = {}): StarMap => ({
  ...map,
  stars: map.stars.map((star) => ({ ...star, state: 'lit' as const, recommendation: null, reviewDue: 0, ...over })),
})

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
  sessionStorage.clear()
  vi.mocked(updateStudentProfile).mockReset()
  useAuthStore.setState({
    user: { id: OWNER, name: 'Ada Muster', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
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
  localStorage.clear()
  sessionStorage.clear()
})

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}
const where = () => screen.getByTestId('where').textContent

/** `/`, as the student gets it; `profile: null` is one never answered. */
function open(source: StarMap | StarMapSource, profile: Partial<StudentProfile> | null = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: profile === null ? false : undefined }, mutations: { retry: false } } })
  if (profile) withProfileRead(client, studentProfile({ grade: 'grade_4_primary', interfaceMode: 'simple', ...profile }))
  const page = (sky: StarMapSource) => (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <StarMapSourceContext.Provider value={sky}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<MapHomePage />} />
              <Route path="*" element={null} />
            </Routes>
            <Where />
          </MemoryRouter>
        </StarMapSourceContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>
  )
  const asSource = (sky: StarMap | StarMapSource): StarMapSource => ('read' in sky ? sky : { read: () => sky, demo: false })
  const view = render(page(asSource(source)))
  return { client, sky: (next: StarMap | StarMapSource) => view.rerender(page(asSource(next))) }
}

const says = () => document.querySelector<HTMLElement>('[data-murmi-says]')!
const subjects = () => [...document.querySelectorAll<HTMLElement>('[data-solar-planet]')].map((link) => link.dataset.solarPlanet)

describe('the planets', () => {
  const star = (nebulaId: string, schoolYear: number | null) => ({ unitId: `${nebulaId}-${schoolYear}`, nebulaId, schoolYear }) as Star
  const galaxy = (subjectId: string, enrolled = false) => ({ subjectId, name: subjectId, lit: 0, total: 1, enrolled })
  const sky = (enrolled: string[] = []) => ({
    subject: { subjectId: 'math', name: 'math' },
    subjects: ['math', 'english', 'physics'].map((id) => galaxy(id, enrolled.includes(id))),
    nebulae: ['math', 'english', 'physics'].map((id, order) => ({ topicId: `t-${id}`, name: id, order, subjectId: id })),
    // HarmoS years: mathematics from year 1 of primary school (3), English from year 3 (5), physics from lower secondary (9).
    stars: [star('t-math', 3), star('t-math', 12), star('t-english', 5), star('t-physics', 9)],
  })
  const shown = (year: number | null, enrolled?: string[]) => {
    const map = sky(enrolled)
    return juniorPlanets(planetsOf(map.subjects), map, year).map((planet) => planet.subjectId).sort()
  }

  it('are the subjects with something at or below the year group, told by the stars', () => {
    expect(shown(3)).toEqual(['math'])
    expect(shown(5)).toEqual(['english', 'math'])
    expect(shown(9)).toEqual(['english', 'math', 'physics'])
  })

  it('are also the ones the student ticked', () => {
    expect(shown(3, ['physics'])).toEqual(['math', 'physics'])
  })

  it('are all of them when no year is known: the student\'s, or a subject\'s stars\'', () => {
    expect(shown(null)).toEqual(['english', 'math', 'physics'])
    const map = sky()
    map.stars = map.stars.map((one) => ({ ...one, schoolYear: null }))
    expect(juniorPlanets(planetsOf(map.subjects), map, 3)).toHaveLength(3)
  })

  it('say no counts and no cards due, only the name; the link\'s own name still tells the progress', () => {
    open(demoMap())
    const links = document.querySelectorAll<HTMLElement>('[data-solar-planet]')
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link.textContent).toBe(link.querySelector('h2')!.textContent)
      expect(link).toHaveAccessibleName(/\d+ of \d+ lit/)
    }
    expect(document.querySelector('[data-solar-due], [data-solar-progress], [data-solar-total]')).toBeNull()
  })

  it.each([
    [1440, 530], [1024, 420], [768, 560], [640, 300], [390, 470], [360, 300], [320, 200],
  ])('never meet each other, the sun or the edge at %i x %i, one to six of them', (width, tall) => {
    const bodies: PlanetBody[] = ['earth', 'mars', 'jupiter', 'saturn', 'moon', 'moon']
    for (let count = 1; count <= bodies.length; count++) {
      const height = Math.max(tall, juniorMinHeight(count, width))
      const { planets, sun } = placeJunior(bodies.slice(0, count), width, height)
      const columns = columnsOf(count)
      planets.forEach((planet, index) => {
        expect(planet.x - planet.ring / 2).toBeGreaterThanOrEqual(0)
        expect(planet.x + planet.ring / 2).toBeLessThanOrEqual(width)
        expect(planet.y - planet.ring / 2).toBeGreaterThanOrEqual(0)
        expect(planet.y + planet.ring / 2).toBeLessThanOrEqual(height)
        expect(Math.hypot(planet.x - sun.x, planet.y - sun.y)).toBeGreaterThan(planet.ring / 2 + sun.size * SUN_REACH)
        const above = planets.slice(0, index).filter((_, at) => columns[at] === columns[index]).pop()
        // The one above, with its name under it.
        if (above) expect(planet.y - planet.ring / 2).toBeGreaterThanOrEqual(above.y + above.ring / 2 + 32)
      })
    }
  })
})

describe('what Murmi says', () => {
  it('names what "Continue learning" would open, with one button there, in place of the cards', () => {
    const map = demoMap()
    open(map)
    const next = continueTarget(map, takenOf(planetsOf(map.subjects)), undefined)!
    expect(within(says()).getByRole('heading', { level: 1 })).toHaveTextContent('Hi Ada!')
    const ways = within(says()).getAllByRole('link')
    expect(ways).toHaveLength(1)
    expect(ways[0]).toHaveAttribute('href', continueWay(next).to)
    expect(ways[0]).toHaveTextContent(words.goOn)
    expect(document.querySelector('[data-solar-continue], [data-solar-cards], [data-home-collection-link]')).toBeNull()
  })

  it('with nothing next points at the cards due', () => {
    const map = allLit(demoMap())
    const due = { ...map.stars[0], reviewDue: 2 }
    open({ ...map, stars: [due, ...map.stars.slice(1)] })
    expect(within(says()).getByRole('link', { name: words.repeat })).toHaveAttribute('href', `/review/${encodeURIComponent(due.unitId)}`)
  })

  it('with nothing next and nothing due points at the collection', () => {
    open(allLit(demoMap()))
    expect(says()).toHaveTextContent(words.look)
    expect(within(says()).getByRole('link', { name: words.album })).toHaveAttribute('href', CONSTELLATIONS_PATH)
  })

  it('leaves the collection behind the sun too', () => {
    open(demoMap())
    expect(screen.getByRole('link', { name: en.collection137.title })).toHaveAttribute('href', CONSTELLATIONS_PATH)
  })

  it('works with one subject', () => {
    const map = demoMap()
    open({ ...map, subjects: map.subjects.filter((galaxy) => galaxy.subjectId === 'math') })
    expect(subjects()).toEqual(['math'])
    expect(within(says()).getAllByRole('link')).toHaveLength(1)
  })
})

describe('a sky that is not there', () => {
  it('says so when it could not be read, tries again, and is the home once it is here', async () => {
    const retry = vi.fn()
    const map = demoMap()
    const view = open({ read: () => ({ ...map, subjects: [], stars: [] }), demo: false, status: 'error', retry })
    expect(screen.getByRole('alert')).toHaveTextContent(words.failed.title)
    await userEvent.click(screen.getByRole('button', { name: words.retry }))
    expect(retry).toHaveBeenCalledOnce()
    view.sky(map)
    expect(document.querySelector('[data-junior-home]')).not.toBeNull()
  })

  it('says so when there is nothing in it', () => {
    open({ ...demoMap(), subjects: [], stars: [] })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(words.empty.title)
  })
})

describe('a newcomer', () => {
  it('is asked "About you", then told what the galaxy is by the one Murmi, and starts from its button', async () => {
    vi.mocked(updateStudentProfile).mockImplementation(async (saved) => studentProfile({ interfaceMode: 'simple', choices: { grade: GRADES }, ...saved } as Partial<StudentProfile>))
    open(asNewcomer(demoMap()), { grade: '', choices: { grade: GRADES } })
    const card = document.querySelector<HTMLElement>('[data-about-you]')!
    expect(document.querySelector('[data-solar-home]')).toHaveAttribute('data-solar-first-run', 'veiled')
    await userEvent.selectOptions(within(card).getByRole('combobox'), 'grade_4_primary')
    await userEvent.click(within(card).getByRole('button', { name: en.aboutYou.done }))
    await waitFor(() => expect(document.querySelector('[data-about-you]')).toBeNull())

    expect(document.querySelector('[data-solar-home]')).toHaveAttribute('data-solar-first-run', 'reveal')
    expect(document.querySelectorAll('[data-murmi-says], [data-galaxy-reveal]')).toHaveLength(1)
    expect(says()).toHaveTextContent(en.solarSystem.reveal.title)
    expect(document.querySelector('[data-solar-recommended]')).not.toBeNull()
    expect(shownBefore('galaxyReveal', OWNER)).toBe(false)
    await userEvent.click(within(says()).getByRole('link', { name: words.start }))
    expect(shownBefore('galaxyReveal', OWNER)).toBe(true)
    expect(where()).not.toBe('/')
  })
})

describe("Ask's dock", () => {
  const page = () => document.querySelector<HTMLElement>('[data-ask-page]')!
  const choice = (name: string) => document.querySelector<HTMLElement>(`[data-ask-docked] [data-composer-choice="${name}"]`)!

  it('is the ways to ask as buttons, with their height kept clear on the page', () => {
    open(demoMap())
    expect(choice('write')).toBeVisible()
    expect(['100px', `calc(${PHONE_COMPOSER_BOTTOM} + 78px)`]).toContain(page().style.getPropertyValue('--page-bottom-inset'))
  })

  it('opens the field and the latest conversations on "Write"', async () => {
    open(demoMap())
    await userEvent.click(choice('write'))
    expect(document.activeElement).toHaveAttribute('data-composer-field')
    expect(document.querySelector('[data-ask-recent]')).not.toBeNull()
  })

  it('takes the focus on "Write" and is highlighted when the examples are offered', () => {
    open(demoMap())
    act(() => useAskStore.getState().offerExamples(OWNER, ['One', 'Two']))
    expect(choice('write')).toHaveFocus()
    expect(document.querySelector('[data-ask-guide] [data-composer="choices"]')).not.toBeNull()
    fireEvent.keyDown(choice('write'), { key: 'Escape' })
    expect(document.querySelector('[data-ask-guide]')).toBeNull()
  })
})

describe('the tier', () => {
  it('while it is not known, draws neither home and neither dock', () => {
    useAuthStore.setState({ user: null })
    open(demoMap(), null)
    expect(document.querySelector('[data-solar-loading]')).not.toBeNull()
    expect(document.querySelector('[data-solar-home], [data-ask-docked]')).toBeNull()
    expect(document.querySelector('[data-composer-place]')).not.toBeNull()
  })

  it('nobody waits for: with the profile not answered, the full home and its composer are there on the first draw', () => {
    open(demoMap(), null)
    expect(document.querySelector('[data-solar-home="wide"]')).not.toBeNull()
    expect(document.querySelector('[data-ask-docked] [data-composer="docked"]')).not.toBeNull()
    expect(document.querySelector('[data-solar-loading]')).toBeNull()
  })

  it('remembered as the primary one, is that on the first draw too', () => {
    writeTier(OWNER, 'simple', false)
    open(demoMap(), null)
    expect(document.querySelector('[data-junior-home]')).not.toBeNull()
    expect(document.querySelector('[data-ask-docked] [data-composer-choice="write"]')).not.toBeNull()
  })

  it('once known, hands the focus a page change left on the page to the home\'s heading, and takes it from nowhere else', () => {
    for (const [arrived, tag] of [[true, 'H1'], [false, 'BODY']] as const) {
      const user = useAuthStore.getState().user
      useAuthStore.setState({ user: null })
      const { client } = open(demoMap(), null)
      const main = document.querySelector<HTMLElement>('main')!
      if (arrived) {
        main.setAttribute('tabindex', '-1')
        main.setAttribute('data-route-focus', '')
        main.focus()
      }
      act(() => {
        withProfileRead(client, studentProfile({ interfaceMode: 'simple' }))
        useAuthStore.setState({ user })
      })
      expect(document.querySelector('[data-junior-home]')).not.toBeNull()
      expect(document.activeElement?.tagName).toBe(tag)
      cleanup()
    }
  })

  it.each([['chose it', { interfaceMode: 'full' as const }], ['said nothing', { interfaceMode: undefined }]])(
    'leaves the full home as it was for a student who %s: the counts, the cards, the one-line composer',
    (_, profile) => {
      const map = demoMap()
      open(map, profile)
      expect(document.querySelector('[data-solar-home="wide"]')).not.toBeNull()
      expect(document.querySelector('[data-junior-home], [data-murmi-says], [data-composer-choices]')).toBeNull()
      expect(subjects()).toEqual(planetsOf(map.subjects).map((planet) => planet.subjectId))
      expect(document.querySelectorAll('[data-solar-progress]')).toHaveLength(map.subjects.length)
      expect(document.querySelector('[data-solar-total]')).not.toBeNull()
      expect(document.querySelector('[data-solar-continue-link]')).toHaveAttribute('href', continueWay(continueTarget(map, takenOf(planetsOf(map.subjects)), undefined)!).to)
      expect(document.querySelector('[data-ask-docked] [data-composer="docked"]')).toHaveStyle({ height: '46px' })
      expect(['68px', `calc(${PHONE_COMPOSER_BOTTOM} + 46px)`]).toContain(document.querySelector<HTMLElement>('[data-ask-page]')!.style.getPropertyValue('--page-bottom-inset'))
    },
  )
})
