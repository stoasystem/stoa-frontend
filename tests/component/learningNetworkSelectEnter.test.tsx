/*
 * Selecting, then entering, on the learning-network page (#830 + #831 + #832
 * together). The first tap on a zone selects it: its route and its card. It
 * is entered from there -- the card's "enter" button, a second tap on the
 * selected zone, or Enter -- and never by the first tap. A horizon chapter is
 * selected like a zone, its card in the zone card's place, and never entered.
 * A root gap and a zone of an opened root fold are selected with their route.
 * Entering opens the star map's constellation view of the zone.
 * Every pointer goes through the one tap hook (`view/useZoneTap.ts`).
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import i18n from '@/i18n'
import { useNetworkReturnStore } from '@/store/networkReturnStore'
import type { KnowledgeMapStar } from '@/types/practice'

const zones = fixture.zones as NetworkZone[]
const years = fixture.starSchoolYears as Record<string, number | null>
const zoneOf = (id: string) => zones.find((zone) => zone.zoneId === id)!

const sky = vi.hoisted(() => ({ current: { data: undefined as unknown, isPending: false, isError: false, refetch: () => {} } }))
const profile = vi.hoisted(() => ({ current: { data: { grade: 'grade_7_secondary' } as unknown, isPending: false } }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/practice/useKnowledgeMapQuery')>()),
  useKnowledgeMapQuery: () => sky.current,
}))
vi.mock('@/hooks/student/useStudentProfileQuery', () => ({ useStudentProfileQuery: () => profile.current }))

type MapStar = KnowledgeMapStar & { schoolYear?: number | null; wrongAnswers?: unknown }

function star(unitId: string, state: KnowledgeMapStar['state'], extra: Partial<MapStar> = {}): MapStar {
  return {
    unitId,
    name: `Star ${unitId}`,
    nebulaId: 'n',
    order: 0,
    state,
    unlitPrerequisiteIds: [],
    progress: 0,
    unmetExercises: 0,
    reviewDue: 0,
    recommendation: null,
    x: 0,
    y: 0,
    skills: [],
    chapter: { lessonCount: 0, lessonsDone: 0, nextLesson: null },
    schoolYear: years[unitId] ?? null,
    ...extra,
  }
}

const FOURIER = {
  chapterId: 'horizon-fourier',
  subjectId: 'math',
  names: { de: 'Fourier-Analyse', en: 'Fourier analysis', fr: 'Analyse de Fourier', it: 'Analisi di Fourier' },
  zoneIds: ['math-functions', 'math-sequences'],
}

/** A year-9 student with a wrong answer in fractions (a root gap), and one horizon chapter. */
function networkSky() {
  const gapStar = zoneOf('math-fractions').unitIds[0]
  const unitIds = zones.flatMap((zone) => zone.unitIds)
  return {
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: 0, enrolled: true }],
    nebulae: [],
    stars: unitIds.map((unitId, index) => star(unitId, index % 3 === 0 && (years[unitId] ?? 0) >= 9 ? 'lit' : 'ready', unitId === gapStar ? { wrongAnswers: 2 } : {})),
    prerequisites: [],
    summary: { lit: 0, total: 0, streakDays: 0, score: 0 },
    zones: fixture.zones,
    zoneDependencies: fixture.zoneDependencies,
    horizonChapters: [FOURIER],
  }
}

function Where() {
  const location = useLocation()
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>
}

/** The constellation view, as far as this test needs it: the browser's back. */
function SceneStub() {
  const navigate = useNavigate()
  return <button type="button" data-testid="browser-back" onClick={() => navigate(-1)}>back</button>
}

describe('select first, then enter (#830, #831, #832)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 800, left: 0, top: 0 } as DOMRect)
    sky.current = { data: networkSky(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: 'grade_7_secondary' }, isPending: false }
    useNetworkReturnStore.setState({ returns: {} })
  })
  afterEach(() => vi.restoreAllMocks())

  async function page() {
    await i18n.changeLanguage('en')
    const { LearningNetworkRoute } = await import('@/features/learningNetwork/LearningNetworkRoute')
    const rendered = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/map/math?network=1']}>
          <Where />
          <Routes>
            <Route path="/map/:subjectId" element={<LearningNetworkRoute subjectId="math" />} />
            <Route path="/map/:subjectId/cluster/:clusterId" element={<SceneStub />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )
    await act(async () => {})
    return rendered
  }

  const where = () => screen.getByTestId('where').textContent
  const NETWORK = '/map/math?network=1'
  /** A zone entered: the star map's constellation view of it, the network's parameters kept. */
  const scene = (id: string) => `/map/math/cluster/${id}?network=1`

  /** A tap as the frame sees it: down and up in place, on the node's own button. */
  function tap(element: Element) {
    act(() => {
      fireEvent.pointerDown(element, { pointerId: 1, clientX: 10, clientY: 10 })
      fireEvent.pointerUp(element, { pointerId: 1, clientX: 10, clientY: 10 })
    })
  }
  const node = (container: HTMLElement, id: string) => container.querySelector(`[data-network-node="${id}"]`)!
  const related = new Set(fixture.zoneDependencies.flatMap((dependency) => [dependency.from, dependency.to]))
  /** A zone in view (not a root gap) with dependencies, so it has a route, and with a button on screen. */
  function aViewZone(container: HTMLElement): string {
    const ids = [...container.querySelectorAll('[data-band="view"] [data-zone][data-zone-band="view"]')].map((zone) => zone.getAttribute('data-zone')!)
    const id = ids.find((candidate) => related.has(candidate) && container.querySelector(`[data-network-node="${candidate}"]`))
    if (!id) throw new Error('no zone in view with a button')
    return id
  }

  it('selects on the first tap, and enters through the card', async () => {
    const { container } = await page()
    const id = aViewZone(container)
    tap(node(container, id))
    expect(where()).toBe(NETWORK)
    const card = container.querySelector('[data-zone-card]')!
    expect(card.textContent).toContain(zoneOf(id).names.en)
    expect(container.querySelector('[data-route-line]')).not.toBeNull()

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter' }))
    })
    expect(where()).toBe(scene(id))
    expect(container.querySelector('[data-learning-network-frame]')).toBeNull()
  })

  it('enters on a second tap on the selected zone, not on a tap on another', async () => {
    const { container } = await page()
    const ids = [...container.querySelectorAll('[data-band="view"] [data-zone][data-zone-band="view"]')]
      .map((zone) => zone.getAttribute('data-zone')!)
      .filter((candidate) => container.querySelector(`[data-network-node="${candidate}"]`))
    const [first, second] = ids
    tap(node(container, first))
    tap(node(container, second))
    // Another zone: a new selection, still on the network.
    expect(where()).toBe(NETWORK)
    expect(container.querySelector('[data-zone-card]')!.textContent).toContain(zoneOf(second).names.en)
    tap(node(container, second))
    expect(where()).toBe(scene(second))
  })

  it('enters on Enter: on a focused node, and on the frame while a zone is selected', async () => {
    const first = await page()
    const id = aViewZone(first.container)
    act(() => {
      fireEvent.keyDown(node(first.container, id), { key: 'Enter' })
    })
    expect(where()).toBe(scene(id))
    first.unmount()
    // Not back from that zone: a fresh network, nothing selected.
    useNetworkReturnStore.setState({ returns: {} })

    const second = await page()
    tap(node(second.container, id))
    expect(where()).toBe(NETWORK)
    act(() => {
      fireEvent.keyDown(second.container.querySelector('[data-learning-network-frame]')!, { key: 'Enter' })
    })
    expect(where()).toBe(scene(id))
  })

  it('shows a horizon chapter’s card in the zone card’s place, and never enters it', async () => {
    const { container } = await page()
    const horizon = node(container, 'horizon-fourier')
    tap(horizon)
    const card = container.querySelector('[data-horizon-card="horizon-fourier"]') as HTMLElement
    expect(card).not.toBeNull()
    // Docked by the route's scene, like the zone card.
    expect(card.style.left).not.toBe('')
    expect(container.querySelector('[data-zone-card]')).toBeNull()
    expect(where()).toBe(NETWORK)
    // A second tap, Enter on its node, Enter on the frame: still only the card.
    tap(node(container, 'horizon-fourier'))
    act(() => {
      fireEvent.keyDown(node(container, 'horizon-fourier'), { key: 'Enter' })
      fireEvent.keyDown(container.querySelector('[data-learning-network-frame]')!, { key: 'Enter' })
    })
    expect(where()).toBe(NETWORK)
    expect(container.querySelector('[data-horizon-card="horizon-fourier"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Enter' })).toBeNull()
    act(() => {
      fireEvent.keyDown(container.querySelector('[data-horizon-card]')!, { key: 'Escape' })
    })
    expect(container.querySelector('[data-horizon-card]')).toBeNull()
  })

  it('selects a root gap, and a zone of an opened root fold, with their route', async () => {
    const { container } = await page()
    tap(node(container, 'math-fractions'))
    expect(container.querySelector('[data-zone-card]')!.textContent).toContain(zoneOf('math-fractions').names.en)

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Show the foundations of Mathematics/ }))
    })
    const opened = container.querySelector('[data-band="root-open"] [data-zone="math-measures"]')!
    expect(opened).not.toBeNull()
    // Its own button, for the keys; a tap on the glyph selects it.
    expect(node(container, 'math-measures')).not.toBeNull()
    tap(opened)
    expect(container.querySelector('[data-zone-card]')!.textContent).toContain(zoneOf('math-measures').names.en)
    expect(where()).toBe(NETWORK)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter' }))
    })
    expect(where()).toBe(scene('math-measures'))
  })

  it('lets the selection go when its root fold closes', async () => {
    const { container } = await page()
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Show the foundations of Mathematics/ }))
    })
    tap(container.querySelector('[data-band="root-open"] [data-zone="math-measures"]')!)
    expect(container.querySelector('[data-zone-card]')).not.toBeNull()
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Hide the foundations of Mathematics/ }))
    })
    expect(container.querySelector('[data-zone-card]')).toBeNull()
  })

  it('comes back from a zone to the same camera, the zone still selected', async () => {
    const { container } = await page()
    const id = aViewZone(container)
    tap(node(container, id))
    const place = () => container.querySelector(`[data-band="view"] [data-zone="${id}"] g`)?.getAttribute('transform')
    const before = place()
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter' }))
    })
    expect(where()).toBe(scene(id))
    act(() => {
      fireEvent.click(screen.getByTestId('browser-back'))
    })
    expect(where()).toBe(NETWORK)
    expect(place()).toBe(before)
    expect(container.querySelector('[data-zone-card]')!.textContent).toContain(zoneOf(id).names.en)
  })

  it('pans, and does not select, when a drag starts on a node', async () => {
    const { container } = await page()
    const id = aViewZone(container)
    const place = () => container.querySelector(`[data-band="view"] [data-zone="${id}"] g`)?.getAttribute('transform')
    const before = place()
    act(() => {
      fireEvent.pointerDown(node(container, id), { pointerId: 1, clientX: 10, clientY: 10 })
      fireEvent.pointerMove(node(container, id), { pointerId: 1, clientX: 60, clientY: 40 })
      fireEvent.pointerUp(node(container, id), { pointerId: 1, clientX: 60, clientY: 40 })
    })
    expect(place()).not.toBe(before)
    expect(container.querySelector('[data-zone-card]')).toBeNull()
    expect(where()).toBe(NETWORK)
  })
})
