/**
 * The first landing (plan A of docs/research/user-onboarding-design.md):
 *
 *   - a newcomer (nothing lit, nothing in progress) arriving on the galaxy
 *     stays on the whole view, Murmi beside the region holding the
 *     recommended star (the rest of that flow: starmapClusterGuide747);
 *   - a student who has started something, or chose a region or star
 *     themself, opens as before;
 *   - a newcomer who takes more than one subject is asked which one school
 *     is on first (plan B), and lands on that galaxy's recommended star;
 *   - "Look around first" sends Murmi away for this tab and keeps the camera;
 *   - the first star lit is the only one lit: the reveal's signal; on the
 *     constellation sky too, where Murmi says the first star is lit, what a
 *     whole constellation becomes, and which star is next;
 *   - the landing's bubble stands over the carousel card's primary button;
 *   - on a phone the bubbles dock across the map, clear of its controls;
 *   - the design preview's newcomer sky is a true newcomer's sky.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoStarMapOverride } from '@/dev/preview/lighting'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { DEMO_KNOWLEDGE_POINT } from '@/dev/demo/sky/demoSky'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { firstLandingFor, isFirstLit, isNewcomer, startableSubjects } from '@/features/starmap/onboarding/firstLanding'
import { BUBBLE_EXIT_MS, dockedPlace, FirstLandingBubble } from '@/features/starmap/onboarding/FirstLandingBubble'
import { CarouselLandingBubble, carouselPrimarySpot, jumpFromCarousel, placeOverCard } from '@/features/starmap/onboarding/CarouselLanding'
import { useFirstLanding, type FirstLanding } from '@/features/starmap/onboarding/useFirstLanding'
import { REVEAL_FLIGHT_MS, REVEAL_HOLD_MS, useFirstReveal, type FirstReveal } from '@/features/starmap/onboarding/useFirstReveal'
import { FirstSubjectQuestion } from '@/features/starmap/onboarding/FirstSubjectQuestion'
import { framedView } from '@/features/starmap/view/layers'
import { FLARE_MS, FLARE_PEAK_MS } from '@/features/starmap/lighting/flare'
import { layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { resolveTarget, type LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

const KP = DEMO_KNOWLEDGE_POINT.unitId
const TOPIC = DEMO_KNOWLEDGE_POINT.topicId
/** Where a newcomer starts: mathematics' first star in course order (#9 point 8), "Integers". */
const START = 'numbers-1'
const START_TOPIC = 'numbers'

const demoMap = (size: 10 | 1000 = 1000): StarMap =>
  demoStarMapOverride(demoStarMap('math', size, i18n.getFixedT('en', 'starmap'), { language: 'en' }), size)
const newcomerMap = (size: 10 | 1000 = 1000, completed: readonly string[] = []) => asNewcomer(demoMap(size), completed)
const ALL_LESSONS = DEMO_KNOWLEDGE_POINT.lessons.map((lesson) => lesson.lessonId)
const ANSWER_KEY = 'stoa.starmap.firstLanding.subject'

beforeEach(() => {
  sessionStorage.clear()
})

/** The landing without plan B's question: as if mathematics was answered in this tab. */
const answeredMath = (ownerId = 'student-1') => sessionStorage.setItem(`${ANSWER_KEY}.${ownerId}`, 'math')

describe('who is new', () => {
  it('is a student with nothing lit and nothing in progress', () => {
    expect(isNewcomer(newcomerMap())).toBe(true)
    expect(isNewcomer(demoMap())).toBe(false)
    expect(isNewcomer({ stars: [] })).toBe(false)
  })

  it('lands a newcomer on the recommended star of the galaxy in focus, its nebula seen whole', () => {
    expect(firstLandingFor(newcomerMap(), { layer: 'map' })).toEqual({ layer: 'nebula', nebulaId: START_TOPIC, whole: { star: START } })
  })

  it('leaves a chosen nebula or star, and a student who has started, as they are', () => {
    expect(firstLandingFor(newcomerMap(), { layer: 'nebula', nebulaId: START_TOPIC })).toBeNull()
    expect(firstLandingFor(newcomerMap(), { layer: 'star', nebulaId: TOPIC, unitId: KP })).toBeNull()
    expect(firstLandingFor(demoMap(), { layer: 'map' })).toBeNull()
  })
})

describe("the design preview's newcomer sky", () => {
  for (const size of [10, 1000] as const) {
    it(`has no evidence, and every star is ready to start (ADR 0004) (${size} stars)`, () => {
      const map = newcomerMap(size)
      for (const star of map.stars) {
        expect(star.state).toBe('ready')
        expect(star.reviewDue).toBe(0)
        expect(star.skills.every((skill) => !skill.lit)).toBe(true)
      }
      expect(map.subjects.every((galaxy) => galaxy.lit === 0)).toBe(true)
    })

    it(`recommends one ready star in each subject the student takes, where the course starts (${size} stars)`, () => {
      const map = newcomerMap(size)
      const recommended = map.stars.filter((star) => star.recommendation)
      const subjects = recommended.map((star) => subjectOfNebula(map, star.nebulaId))
      expect(new Set(subjects).size).toBe(subjects.length)
      expect(subjects.sort()).toEqual(map.subjects.filter((galaxy) => galaxy.enrolled).map((galaxy) => galaxy.subjectId).sort())
      expect(recommended.every((star) => star.state === 'ready')).toBe(true)
      // Not the demo knowledge point (sine and cosine is no first star): "Integers", first in course order.
      // Nothing lit yet: where to start, as the backend says it (#485).
      expect(map.stars.find((star) => star.unitId === START)?.recommendation).toEqual({ source: 'system', reason: 'start', relatedUnitId: null })
      expect(map.stars.find((star) => star.unitId === KP)?.recommendation).toBeNull()
    })
  }

  it('gives the same arrays for the same map, as the engine compares by identity', () => {
    const map = demoMap()
    expect(asNewcomer(map).stars).toBe(asNewcomer(map).stars)
  })
})

/** The sky as production lays out every sky (卡 136/137): constellation regions, every star with its route chapter. */
const asRegions = (map: StarMap): StarMap => {
  const sky = layoutConstellationSky(map, 'en', { seed: 116 })
  return { ...map, nebulae: sky.nebulae, stars: sky.stars, figures: sky.figures }
}

function Probe({ map, ownerId = 'student-1', out }: { map: StarMap; ownerId?: string; out: { current: FirstLanding | null; path: string; state: unknown; go?: NavigateFunction } }) {
  const location = useLocation()
  out.go = useNavigate()
  const [, , , topicId, unitId] = location.pathname.split('/')
  const target: LayerTarget = resolveTarget(map, topicId, unitId)
  out.current = useFirstLanding(map, target, ownerId)
  out.path = location.pathname
  out.state = location.state
  return null
}

const probe = () => ({ current: null as FirstLanding | null, path: '', state: null as unknown, go: undefined as NavigateFunction | undefined })

describe('on the whole view', () => {
  it('stands Murmi beside the region of the recommended star, the route staying on the galaxy', () => {
    answeredMath()
    const map = asRegions(newcomerMap())
    const out = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} out={out} />
      </MemoryRouter>,
    )
    expect(out.path).toBe('/map/math')
    expect(out.current?.cluster?.star.unitId).toBe(START)
    expect(out.current?.cluster?.clusterId).toBe(map.stars.find((star) => star.unitId === START)!.nebulaId)
  })

  it('leaves a region reached any other way as it is', () => {
    const map = asRegions(newcomerMap())
    const region = map.stars.find((star) => star.unitId === START)!.nebulaId
    const out = probe()
    render(
      <MemoryRouter initialEntries={[`/map/math/${region}`]}>
        <Probe map={map} out={out} />
      </MemoryRouter>,
    )
    expect(out.current?.cluster).toBeNull()
    expect(out.current?.asking).toBeNull()
  })

  it('sends Murmi away for this tab and this account', () => {
    answeredMath()
    answeredMath('student-2')
    const map = asRegions(newcomerMap())
    const out = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.dismiss())
    expect(out.current?.cluster).toBeNull()
    expect(out.path).toBe('/map/math')

    const later = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} out={later} />
      </MemoryRouter>,
    )
    expect(later.current?.cluster).toBeNull()

    const someoneElse = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} ownerId="student-2" out={someoneElse} />
      </MemoryRouter>,
    )
    expect(someoneElse.current?.cluster?.star.unitId).toBe(START)
  })
})

describe('plan B, the question', () => {
  it('asks a newcomer who takes more than one subject, the route staying on the galaxy', () => {
    const map = asRegions(newcomerMap())
    expect(startableSubjects(map).map((galaxy) => galaxy.subjectId)).toEqual(['math', 'physics'])
    const out = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} out={out} />
      </MemoryRouter>,
    )
    expect(out.current?.asking?.map((galaxy) => galaxy.subjectId)).toEqual(['math', 'physics'])
    expect(out.current?.cluster).toBeNull()
    expect(out.path).toBe('/map/math')
  })

  it("goes to the answer's recommended star, and remembers the answer for this tab", () => {
    const map = asRegions(newcomerMap())
    const out = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.choose('math'))
    expect(out.current?.asking).toBeNull()
    expect(out.current?.cluster?.star.unitId).toBe(START)
    expect(sessionStorage.getItem(`${ANSWER_KEY}.student-1`)).toBe('math')
  })

  it('lands "Not sure" on the galaxy in focus', () => {
    const map = asRegions(newcomerMap())
    const out = probe()
    render(
      <MemoryRouter initialEntries={['/map/math']}>
        <Probe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.choose(null))
    expect(out.current?.cluster?.star.unitId).toBe(START)
  })
})

describe('the first lighting', () => {
  it('lights the demo knowledge point once its lessons are done, and moves the recommendation on', () => {
    const map = newcomerMap(1000, ALL_LESSONS)
    const kp = map.stars.find((star) => star.unitId === KP)!
    expect(kp.state).toBe('lit')
    expect(kp.recommendation).toBeNull()
    const next = map.stars.filter((star) => star.recommendation && subjectOfNebula(map, star.nebulaId) === 'math')
    expect(next).toHaveLength(1)
    expect(next[0].state).toBe('ready')
    expect(map.summary.lit).toBe(1)
    expect(newcomerMap(1000, ALL_LESSONS.slice(0, 1)).stars.find((star) => star.unitId === KP)?.state).toBe('in_progress')
  })

  it("is the student's first when it is the only star lit in the sky", () => {
    expect(isFirstLit(newcomerMap(1000, ALL_LESSONS), KP)).toBe(true)
    expect(isFirstLit(demoMap(), KP)).toBe(false)
    expect(isNewcomer(newcomerMap(1000, ALL_LESSONS))).toBe(false)
  })
})

function RevealProbe({ map, out }: { map: StarMap; out: { current: FirstReveal | null; path: string; revealed: string[]; go?: NavigateFunction } }) {
  const location = useLocation()
  out.go = useNavigate()
  const [, , , topicId, unitId] = location.pathname.split('/')
  out.current = useFirstReveal(map, resolveTarget(map, topicId, unitId), (id) => out.revealed.push(id))
  out.path = location.pathname
  return null
}

describe('the question card', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fades before the answer goes, and takes one answer only', () => {
    vi.useFakeTimers()
    const answers: (string | null)[] = []
    render(
      <I18nextProvider i18n={i18n}>
        <FirstSubjectQuestion subjects={startableSubjects(newcomerMap())} onChoose={(id) => answers.push(id)} />
      </I18nextProvider>,
    )
    // Asking a newcomer: Murmi waves, and moves (#592).
    expect(document.querySelector('[data-first-question] [data-murmi]')).toHaveAttribute('data-murmi', 'waving')
    expect(document.querySelector('[data-first-question] [data-murmi]')).toHaveAttribute('data-murmi-animated')
    fireEvent.click(screen.getByRole('button', { name: 'Mathematics' }))
    fireEvent.click(screen.getByRole('button', { name: 'Physics' }))
    expect(answers).toEqual([])
    expect(document.querySelector('[data-first-question] [data-leaving]')).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(BUBBLE_EXIT_MS)
    })
    expect(answers).toEqual(['math'])
  })
})

describe('framing the reveal', () => {
  const viewport = { width: 1000, height: 800 }
  const bounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 }
  const stars = [
    { unitId: 'a', x: 0.2, y: 0.4 },
    { unitId: 'b', x: 0.6, y: 0.5 },
    { unitId: 'far', x: 0.95, y: 0.95 },
  ]

  it('centres the stars it frames, at a zoom inside its limits', () => {
    const view = framedView(['a', 'b'], stars, viewport, bounds, [0.5, 50])!
    expect(view.cx).toBeCloseTo(0.4)
    expect(view.cy).toBeCloseTo(0.45)
    expect(view.k).toBeGreaterThan(0.5)
    expect(view.k).toBeLessThan(50)
  })

  it('never goes further out than the galaxy, nor closer than its limit', () => {
    expect(framedView(['a', 'far'], stars, viewport, bounds, [3, 50])!.k).toBe(3)
    expect(framedView(['a'], stars, viewport, bounds, [0.5, 4])!.k).toBe(4)
    expect(framedView(['missing'], stars, viewport, bounds, [0.5, 4])).toBeNull()
  })
})

describe('the engine framing the reveal (#467 audit)', () => {
  it('frames the star just lit and the next one, both on screen, closer than the galaxy', () => {
    const map = newcomerMap(1000, ALL_LESSONS)
    const next = map.stars.find((star) => star.recommendation && subjectOfNebula(map, star.nebulaId) === 'math')!
    const engine = (target: LayerTarget) => {
      const clock = fakeClock()
      const e = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: false, scheduler: clock, now: clock.now, galaxy: true })
      e.setViewport(1280, 800, 1, { top: 108, bottom: 164 })
      e.setData(map, target)
      clock.advance(20)
      return e
    }
    const framed = engine({ layer: 'map', fly: true, frame: [KP, next.unitId], flightMs: REVEAL_FLIGHT_MS })
    const galaxy = engine({ layer: 'map' })
    for (const unitId of [KP, next.unitId]) {
      const spot = framed.starOnScreen(unitId)!
      expect(spot.x).toBeGreaterThan(0)
      expect(spot.x).toBeLessThan(1280)
      expect(spot.y).toBeGreaterThan(108)
      expect(spot.y).toBeLessThan(800 - 164)
    }
    expect(framed.zoom.starPx).toBeGreaterThan(galaxy.zoom.starPx)
  })
})

describe('the reveal', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pulls back to the galaxy once the first flare is over, Murmi beside the next star', () => {
    vi.useFakeTimers()
    const map = newcomerMap(1000, ALL_LESSONS)
    const out = { current: null as FirstReveal | null, path: '', revealed: [] as string[] }
    render(
      <MemoryRouter initialEntries={[`/map/math/${TOPIC}`]}>
        <RevealProbe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.onReveal(KP))
    expect(out.revealed).toEqual([KP])
    expect(out.current?.target).toBeNull()
    act(() => {
      vi.advanceTimersByTime(FLARE_MS - FLARE_PEAK_MS + REVEAL_HOLD_MS)
    })
    const next = map.stars.find((star) => star.recommendation && subjectOfNebula(map, star.nebulaId) === 'math')!
    expect(out.path).toBe('/map/math')
    // Framed: the star just lit and the next one, flown out to slowly.
    expect(out.current?.target).toEqual({ layer: 'map', fly: true, frame: [KP, next.unitId], flightMs: REVEAL_FLIGHT_MS })
    expect(out.current?.star?.unitId).toBe(next.unitId)
    expect(out.current?.next).toBe(`/map/math/${next.nebulaId}/${next.unitId}`)
  })

  it('leaves a student who has gone elsewhere while the flare played where they are (#467 audit)', () => {
    vi.useFakeTimers()
    const map = newcomerMap(1000, ALL_LESSONS)
    const other = map.stars.find((star) => star.nebulaId === TOPIC && star.unitId !== KP)!
    const out = { current: null as FirstReveal | null, path: '', revealed: [] as string[], go: undefined as NavigateFunction | undefined }
    render(
      <MemoryRouter initialEntries={[`/map/math/${TOPIC}`]}>
        <RevealProbe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.onReveal(KP))
    act(() => {
      void out.go!(`/map/math/${TOPIC}/${other.unitId}`)
    })
    act(() => {
      vi.advanceTimersByTime(FLARE_MS - FLARE_PEAK_MS + REVEAL_HOLD_MS)
    })
    expect(out.path).toBe(`/map/math/${TOPIC}/${other.unitId}`)
    expect(out.current?.target).toBeNull()
    expect(out.current?.star).toBeNull()
  })

  it('does nothing for a star that is not the first lit', () => {
    vi.useFakeTimers()
    const map = demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000, ALL_LESSONS)
    const out = { current: null as FirstReveal | null, path: '', revealed: [] as string[] }
    render(
      <MemoryRouter initialEntries={[`/map/math/${TOPIC}`]}>
        <RevealProbe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.onReveal(KP))
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(out.path).toBe(`/map/math/${TOPIC}`)
    expect(out.current?.star).toBeNull()
  })
})

describe('the first reveal on a constellation sky (2026-12)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pulls back once the first flare is over, Murmi beside the next star, on the sky as production lays it out', () => {
    vi.useFakeTimers()
    const map = asRegions(newcomerMap(1000, ALL_LESSONS))
    const lit = map.stars.find((star) => star.unitId === KP)!
    const out = { current: null as FirstReveal | null, path: '', revealed: [] as string[] }
    render(
      <MemoryRouter initialEntries={[`/map/math/${lit.nebulaId}/${KP}`]}>
        <RevealProbe map={map} out={out} />
      </MemoryRouter>,
    )
    act(() => out.current?.onReveal(KP))
    act(() => {
      vi.advanceTimersByTime(FLARE_MS - FLARE_PEAK_MS + REVEAL_HOLD_MS)
    })
    const next = map.stars.find((star) => star.recommendation && subjectOfNebula(map, star.nebulaId) === 'math')!
    expect(next.unitId).not.toBe(KP)
    expect(out.path).toBe('/map/math')
    expect(out.current?.target).toEqual({ layer: 'map', fly: true, frame: [KP, next.unitId], flightMs: REVEAL_FLIGHT_MS })
    expect(out.current?.star?.unitId).toBe(next.unitId)
    // The next star's own route: its constellation region, as production names it.
    expect(out.current?.next).toBe(`/map/math/${next.nebulaId}/${next.unitId}`)
  })

  it('frames the star just lit and the next one, both on screen, on the constellation sky', () => {
    const map = asRegions(newcomerMap(1000, ALL_LESSONS))
    const next = map.stars.find((star) => star.recommendation && subjectOfNebula(map, star.nebulaId) === 'math')!
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion: false, scheduler: clock, now: clock.now, galaxy: true })
    engine.setViewport(1280, 800, 1, { top: 108, bottom: 164 })
    engine.setData(map, { layer: 'map', fly: true, frame: [KP, next.unitId], flightMs: REVEAL_FLIGHT_MS })
    for (let i = 0; i < 30; i += 1) clock.advance(100)
    for (const unitId of [KP, next.unitId]) {
      const spot = engine.starOnScreen(unitId)!
      expect(spot, unitId).not.toBeNull()
      expect(spot.x).toBeGreaterThan(0)
      expect(spot.x).toBeLessThan(1280)
      expect(spot.y).toBeGreaterThan(108)
      expect(spot.y).toBeLessThan(800 - 164)
    }
    engine.destroy()
  })

  it('says the first star is lit, what a whole constellation becomes, and which star is next, in all four languages', async () => {
    const map = asRegions(newcomerMap(1000, ALL_LESSONS))
    const next = map.stars.find((star) => star.recommendation && subjectOfNebula(map, star.nebulaId) === 'math')!
    const expected = {
      en: ['Your first star is lit!', `When a whole constellation is lit, it goes into your collection. Next: ${next.name}`],
      de: ['Dein erster Stern leuchtet!', `Wenn ein ganzes Sternbild leuchtet, kommt es in deine Sammlung. Als Nächstes: ${next.name}`],
      fr: ['Ta première étoile brille !', `Quand toute une constellation brille, elle rejoint ta collection. Ensuite : ${next.name}`],
      it: ['La tua prima stella è accesa!', `Quando un’intera costellazione è accesa, entra nella tua collezione. Prossima: ${next.name}`],
    } as const
    for (const [lang, [title, body]] of Object.entries(expected)) {
      await i18n.changeLanguage(lang)
      const view = render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <FirstLandingBubble star={next} next={`/map/math/${next.nebulaId}/${next.unitId}`} avoid={[KP]} locate={() => null} onDismiss={() => {}} scheduler={fakeClock()} />
          </MemoryRouter>
        </I18nextProvider>,
      )
      const bubble = document.querySelector('[data-first-landing]')!
      expect(bubble.querySelector('h2')?.textContent, lang).toBe(title)
      expect(bubble.textContent, lang).toContain(body)
      expect(bubble.querySelector('a')?.getAttribute('href'), lang).toBe(`/map/math/${next.nebulaId}/${next.unitId}`)
      view.unmount()
    }
    await i18n.changeLanguage('en')
  })
})

describe('the first-lit bubble', () => {
  const nextStar = () => newcomerMap(1000, ALL_LESSONS).stars.find((star) => star.recommendation && star.state === 'ready')!

  it('leads to the next star, and goes on "Got it" or Escape, handing focus to its star', () => {
    const star = nextStar()
    const clock = fakeClock()
    let dismissed = 0
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-stage tabIndex={-1}>
            <a href="#star" data-unit={star.unitId}>
              {star.name}
            </a>
            <FirstLandingBubble star={star} next="/next" locate={() => ({ x: 100, y: 100, size: 20 })} onDismiss={() => (dismissed += 1)} scheduler={clock} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    // jsdom lays nothing out: give the layer a size, and let the bubble find its star.
    const layer = document.querySelector<HTMLElement>('[data-first-landing]')!
    Object.defineProperty(layer, 'clientWidth', { value: 1024 })
    Object.defineProperty(layer, 'clientHeight', { value: 700 })
    act(() => clock.advance(500))
    expect(layer.querySelector('[data-shown]')).not.toBeNull()
    // Still since it was placed: the bubble stops asking for frames (#330 M4).
    expect(clock.pending).toBe(0)
    expect(screen.getByRole('status').textContent).toBe('Your first star is lit!')
    expect(screen.getByRole('link', { name: 'Show me the next star' }).getAttribute('href')).toBe('/next')
    expect(screen.getByRole('button', { name: 'Got it' })).toBeTruthy()

    vi.useFakeTimers()
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(layer.querySelector('[data-leaving]')).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(BUBBLE_EXIT_MS)
    })
    expect(dismissed).toBe(1)
    expect(document.activeElement?.getAttribute('data-unit')).toBe(star.unitId)
    vi.useRealTimers()
  })

  it('arrives only once its star has stopped moving: never mid-flight', () => {
    const clock = fakeClock()
    let x = 0
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <FirstLandingBubble star={nextStar()} next="/next" locate={() => ({ x: (x += 5), y: 100, size: 20 })} onDismiss={() => {}} scheduler={clock} />
        </MemoryRouter>
      </I18nextProvider>,
    )
    const layer = document.querySelector<HTMLElement>('[data-first-landing]')!
    Object.defineProperty(layer, 'clientWidth', { value: 1024 })
    Object.defineProperty(layer, 'clientHeight', { value: 700 })
    act(() => clock.advance(300))
    expect(layer.querySelector('[data-shown]')).toBeNull()
    expect(layer.querySelector('aside')!.style.visibility).toBe('hidden')
  })

  it('docks above the controls along the bottom on a phone, and under the top ones when that would cover the star', () => {
    const layer = { width: 375, height: 767 }
    const controls = [
      { x0: 16, y0: 40, x1: 359, y1: 132 }, // switcher and the way back
      { x0: 308, y0: 573, x1: 360, y1: 671 }, // zoom
      { x0: 315, y0: 420, x1: 359, y1: 464 }, // Ask's button on the edge
    ]
    const high = dockedPlace({ x: 280, y: 300, size: 20 }, { height: 150 }, layer, controls)
    expect(high).toMatchObject({ side: 'docked-bottom', x: 16, y: 573 - 16 - 150 })
    expect(16 + high.width).toBeLessThanOrEqual(315)

    const low = dockedPlace({ x: 280, y: 480, size: 20 }, { height: 150 }, layer, controls)
    expect(low).toMatchObject({ side: 'docked-top', x: 16, y: 132 + 16 })

    // The carousel's card (2026-12): across the map from just under 60% down, the bubble stands on it.
    const card = { x0: 16, y0: 440, x1: 359, y1: 700 }
    expect(dockedPlace({ x: 187, y: 200, size: 20 }, { height: 150 }, layer, [...controls, card])).toMatchObject({ side: 'docked-bottom', y: 440 - 16 - 150 })
  })
})

describe("the landing's bubble over the carousel's card (2026-12)", () => {
  it('stands left of the primary button on a wide map, level with it, clear of the constellation', () => {
    const spot = { x: 560, y: 560, size: 0, left: 520, middle: 660 }
    expect(placeOverCard(spot, { width: 320, height: 96 }, { width: 1280, height: 800 }, false)).toEqual({ x: 520 - 12 - 320, y: 660 - 48, side: 'left' })
    // Kept above the map's bottom edge.
    expect(placeOverCard({ ...spot, middle: 780 }, { width: 320, height: 96 }, { width: 1280, height: 800 }, false).y).toBe(800 - 16 - 96)
    // Clear of the stars' legend in the corner; a legend it would cover sends it above the card.
    expect(placeOverCard({ ...spot, legend: { x0: 16, y0: 580, x1: 170, y1: 700 } }, { width: 320, height: 96 }, { width: 1280, height: 800 }, false).side).toBe('left')
    expect(placeOverCard({ ...spot, legend: { x0: 16, y0: 580, x1: 220, y1: 700 } }, { width: 320, height: 96 }, { width: 1280, height: 800 }, false)).toEqual({ x: 400, y: 560 - 12 - 96, side: 'above' })
  })

  it('stands just above the card, centred on its button, where there is no room beside it; across the map on a phone', () => {
    const spot = { x: 560, y: 560, size: 0 }
    // No room left of the button: above the card.
    expect(placeOverCard({ ...spot, left: 300, middle: 660 }, { width: 320, height: 96 }, { width: 1280, height: 800 }, false).side).toBe('above')
    expect(placeOverCard(spot, { width: 320, height: 96 }, { width: 1280, height: 800 }, false)).toEqual({ x: 400, y: 560 - 12 - 96, side: 'above' })
    // Kept inside the map near its edge.
    expect(placeOverCard({ ...spot, x: 40 }, { width: 320, height: 96 }, { width: 1280, height: 800 }, false).x).toBe(16)
    expect(placeOverCard({ x: 187, y: 480, size: 0 }, { width: 343, height: 150 }, { width: 375, height: 812 }, true)).toEqual({ x: 16, y: 480 - 12 - 150, width: 343, side: 'docked-bottom' })
  })

  it('points at the card’s primary button, in the stage’s coordinates, and only on its own constellation', () => {
    const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
    const view = render(
      <div data-starmap-stage>
        <div data-carousel-card data-carousel-region="numbers">
          <button type="button" data-carousel-primary="start">
            Start 01
          </button>
        </div>
      </div>,
    )
    vi.spyOn(view.container.querySelector<HTMLElement>('[data-starmap-stage]')!, 'getBoundingClientRect').mockReturnValue(rect(100, 50, 1280, 800))
    vi.spyOn(view.container.querySelector<HTMLElement>('[data-carousel-card]')!, 'getBoundingClientRect').mockReturnValue(rect(500, 610, 420, 220))
    vi.spyOn(view.container.querySelector<HTMLElement>('[data-carousel-primary]')!, 'getBoundingClientRect').mockReturnValue(rect(520, 760, 180, 48))
    expect(carouselPrimarySpot('numbers')).toEqual({ x: 520 + 90 - 100, y: 610 - 50, size: 0, left: 520 - 100, middle: 784 - 50, legend: null })
    expect(carouselPrimarySpot('shapes')).toBeNull()
    expect(jumpFromCarousel('numbers')).toEqual({ jump: { x: 610, y: 784 } })
    vi.restoreAllMocks()
  })

  it('says what a constellation is, and goes on "Look around first" or Escape', () => {
    const clock = fakeClock()
    let dismissed = 0
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <CarouselLandingBubble clusterId="numbers" locate={() => ({ x: 560, y: 560, size: 0 })} onFindOwn={() => {}} onDismiss={() => (dismissed += 1)} scheduler={clock} />
        </MemoryRouter>
      </I18nextProvider>,
    )
    const layer = document.querySelector<HTMLElement>('[data-cluster-landing]')!
    Object.defineProperty(layer, 'clientWidth', { value: 1280 })
    Object.defineProperty(layer, 'clientHeight', { value: 800 })
    act(() => clock.advance(500))
    expect(layer.querySelector('[data-shown]')).not.toBeNull()
    expect(layer.querySelector<HTMLElement>('aside')!.dataset.side).toBe('above')
    expect(screen.getByRole('status').textContent).toBe('Each constellation is a chapter, and its stars are what you’ll learn. Start with the first one.')
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Look around first' }))
    act(() => {
      vi.advanceTimersByTime(BUBBLE_EXIT_MS)
    })
    expect(dismissed).toBe(1)
    vi.useRealTimers()
  })

  it('has its line in all four languages, each in its own words', () => {
    const lines = (['en', 'de', 'fr', 'it'] as const).map((lang) => i18n.getFixedT(lang, 'starmap')('firstLanding.carousel'))
    expect(lines.every((line) => line !== 'firstLanding.carousel' && line.length < 120)).toBe(true)
    expect(new Set(lines).size).toBe(4)
  })
})
