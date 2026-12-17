/*
 * Entering a node of the learning network (#831, ADR 0008 decisions 1 and 5):
 * a zone opens the star map's own constellation view of it (the user,
 * 2026-12-17; the backend's zones are the map's constellation regions, one
 * for one), and coming back -- by the browser's back or by a link -- puts the
 * camera back with the zone still selected. A horizon chapter shows its card.
 */
import { isRootZone } from '@/features/learningNetwork/rootFold'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import { cameraOf, enteredZoneOf, networkHref, networkStateOf } from '@/features/learningNetwork/enter/zoneAddress'
import { zoneSceneHref } from '@/features/learningNetwork/enter/useNetworkEntry'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { useNetworkReturnStore } from '@/store/networkReturnStore'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import { networkSourceOf, type NetworkKnowledgeMap } from '@/features/learningNetwork/networkSource'
import i18n from '@/i18n'
import type { KnowledgeMapStar } from '@/types/practice'

const zones = fixture.zones as NetworkZone[]
const years = fixture.starSchoolYears as Record<string, number | null>

const sky = vi.hoisted(() => ({ current: { data: undefined as unknown, isPending: false, isError: false, refetch: () => {} } }))
const profile = vi.hoisted(() => ({ current: { data: { grade: 'grade_secondary_ii' } as unknown, isPending: false } }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/practice/useKnowledgeMapQuery')>()),
  useKnowledgeMapQuery: () => sky.current,
}))
vi.mock('@/hooks/student/useStudentProfileQuery', () => ({ useStudentProfileQuery: () => profile.current }))

function star(unitId: string, state: KnowledgeMapStar['state'], extra: Partial<KnowledgeMapStar> = {}): KnowledgeMapStar & { schoolYear: number | null } {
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

function networkSky(): NetworkKnowledgeMap {
  const unitIds = zones.flatMap((zone) => zone.unitIds)
  return {
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: 0, enrolled: true }],
    nebulae: [],
    stars: unitIds.map((unitId, index) => star(unitId, index % 3 === 0 ? 'lit' : 'ready')),
    prerequisites: [],
    summary: { lit: 0, total: 0, streakDays: 0, score: 0 },
    zones: fixture.zones,
    zoneDependencies: fixture.zoneDependencies,
    horizonChapters: [FOURIER, { chapterId: '', subjectId: 'math' }, 'nonsense'],
  }
}

describe('the zone’s address (#831)', () => {
  it('opens the zone’s constellation view keeping the network’s parameters, and drops zone= on the network', () => {
    expect(zoneSceneHref('math', 'math-functions', new URLSearchParams('network=1&x=2&zone=old'))).toBe('/map/math/cluster/math-functions?network=1&x=2')
    expect(zoneSceneHref('math', 'math-functions', new URLSearchParams())).toBe('/map/math/cluster/math-functions')
    expect(networkHref('/map/math', new URLSearchParams('network=1&zone=math-functions'))).toBe('/map/math?network=1')
    expect(networkHref('/map/math', new URLSearchParams('zone=a'))).toBe('/map/math')
    expect(enteredZoneOf(new URLSearchParams('network=1&zone=math-functions'))).toBe('math-functions')
    expect(enteredZoneOf(new URLSearchParams('network=1&zone='))).toBeNull()
  })

  it('reads a camera and the selected zone back from history only when they are ones', () => {
    expect(cameraOf({ x: 1, y: -2, scale: 0.5 })).toEqual({ x: 1, y: -2, scale: 0.5 })
    for (const value of [null, 'x', { x: 1, y: 2 }, { x: 1, y: 2, scale: 0 }, { x: Number.NaN, y: 2, scale: 1 }, { x: '1', y: 2, scale: 1 }]) {
      expect(cameraOf(value)).toBeNull()
    }
    expect(networkStateOf({ networkCamera: { x: 0, y: 0, scale: 1 }, selectedZone: 'z' })).toEqual({ networkCamera: { x: 0, y: 0, scale: 1 }, selectedZone: 'z' })
    expect(networkStateOf({ selectedZone: 3 })).toEqual({ networkCamera: null, selectedZone: null })
    expect(networkStateOf(undefined)).toEqual({ networkCamera: null, selectedZone: null })
  })
})

describe('zones are the star map’s constellation regions (#831)', () => {
  it('every zone is a region by id, and a zone with stars has the region’s stars in the region’s order', () => {
    const regions = new Map(REGIONS_137.map((region) => [region.regionId, region]))
    expect(zones).toHaveLength(REGIONS_137.length)
    for (const zone of zones) {
      const region = regions.get(zone.zoneId)
      expect(region, zone.zoneId).toBeDefined()
      if (zone.unitIds.length > 0) expect(zone.unitIds, zone.zoneId).toEqual(region!.units)
    }
  })
})

describe('horizon chapters from the knowledge map (provisional, #754)', () => {
  it('reads the well-formed ones and skips the rest', () => {
    const source = networkSourceOf(networkSky())
    if (source.kind !== 'ready') throw new Error(source.kind)
    expect(source.horizonChapters).toEqual([FOURIER])
    const without = networkSourceOf({ ...networkSky(), horizonChapters: undefined })
    expect(without.kind === 'ready' && without.horizonChapters).toEqual([])
  })
})

/** Where the router is, printed so the test can read it. */
function Where() {
  const location = useLocation()
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>
}

/** The constellation view, as far as this test needs it: the star map's way back to the subject's map, as a link, and the browser's back. */
function SceneStub() {
  const navigate = useNavigate()
  const { search } = useLocation()
  return (
    <>
      <Link to={`/map/math${search}`} data-testid="scene-map-link">Mathematics</Link>
      <button type="button" data-testid="browser-back" onClick={() => navigate(-1)}>back</button>
    </>
  )
}

describe('entering a node on the page (#831)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 800, left: 0, top: 0 } as DOMRect)
    sky.current = { data: networkSky(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: 'grade_secondary_ii' }, isPending: false }
    useNetworkReturnStore.setState({ returns: {} })
  })
  afterEach(() => vi.restoreAllMocks())

  async function page(entry = '/map/math?network=1') {
    await i18n.changeLanguage('en')
    const { LearningNetworkRoute } = await import('@/features/learningNetwork/LearningNetworkRoute')
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[entry]}>
          <Where />
          <Routes>
            <Route path="/map/:subjectId" element={<LearningNetworkRoute subjectId="math" />} />
            <Route path="/map/:subjectId/cluster/:clusterId" element={<SceneStub />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )
  }

  const where = () => screen.getByTestId('where').textContent
  const functions = zones.find((zone) => zone.zoneId === 'math-functions')!

  function placeOf(container: HTMLElement, zoneId: string) {
    return container.querySelector(`[data-zone="${zoneId}"] g`)?.getAttribute('transform')
  }

  /** Moves and zooms the camera, so putting it back is not the first view's fit by chance. */
  function moveCamera(container: HTMLElement) {
    const frame = container.querySelector('[data-learning-network-frame]') as HTMLElement
    act(() => {
      fireEvent.keyDown(frame, { key: 'ArrowLeft' })
      fireEvent.keyDown(frame, { key: 'ArrowUp' })
      // The zoom sits behind the star map's ± button in the status strip.
      fireEvent.click(screen.getByRole('button', { name: 'Zoom buttons' }))
    })
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    })
  }

  /** A tap as the frame sees it: down and up in place, on the node's own button. */
  function tap(element: Element) {
    act(() => {
      fireEvent.pointerDown(element, { pointerId: 1, clientX: 10, clientY: 10 })
      fireEvent.pointerUp(element, { pointerId: 1, clientX: 10, clientY: 10 })
    })
  }

  function enterFunctions(container: HTMLElement) {
    // Selected first, entered by the second tap.
    tap(container.querySelector('[data-network-node="math-functions"]')!)
    expect(container.querySelector('[data-zone-card]')).not.toBeNull()
    tap(container.querySelector('[data-network-node="math-functions"]')!)
  }

  it('enters a zone: the star map’s constellation view of it, the network’s parameters kept', async () => {
    const { container } = await page()
    enterFunctions(container)
    expect(where()).toBe('/map/math/cluster/math-functions?network=1')
    expect(container.querySelector('[data-learning-network-frame]')).toBeNull()
  })

  it('back by the browser: the camera put back and the zone still selected', async () => {
    const { container } = await page()
    moveCamera(container)
    const before = placeOf(container, 'math-functions')
    expect(before).toBeTruthy()
    enterFunctions(container)
    act(() => {
      fireEvent.click(screen.getByTestId('browser-back'))
    })
    expect(where()).toBe('/map/math?network=1')
    expect(placeOf(container, 'math-functions')).toBe(before)
    expect(container.querySelector('[data-zone-card]')).not.toBeNull()
    expect(screen.getByRole('heading', { name: functions.names.en })).toBeTruthy()
  })

  it('back by the constellation view’s link: the same, from the return kept for the tab, once', async () => {
    const { container } = await page()
    moveCamera(container)
    const before = placeOf(container, 'math-functions')
    enterFunctions(container)
    act(() => {
      fireEvent.click(screen.getByTestId('scene-map-link'))
    })
    expect(where()).toBe('/map/math?network=1')
    expect(placeOf(container, 'math-functions')).toBe(before)
    expect(container.querySelector('[data-zone-card]')).not.toBeNull()
    expect(useNetworkReturnStore.getState().returns).toEqual({})
  })

  it('opens a zone named in the address (a link from before) as its constellation view', async () => {
    await page('/map/math?network=1&zone=math-functions')
    expect(where()).toBe('/map/math/cluster/math-functions?network=1')
  })

  it('does not enter a horizon chapter: its card says its name, what it builds on, and offers the lighthouse', async () => {
    const { container } = await page()
    const node = container.querySelector('[data-network-node="horizon-fourier"]')!
    expect(node.getAttribute('data-network-node-kind')).toBe('horizon')
    expect(container.querySelector('[data-horizon="horizon-fourier"]')).not.toBeNull()
    act(() => {
      fireEvent.click(node)
    })
    expect(where()).toBe('/map/math?network=1')
    const card = container.querySelector('[data-horizon-card="horizon-fourier"]')!
    expect(screen.getByRole('heading', { name: 'Fourier analysis' })).toBeTruthy()
    const dependsOn = [...card.querySelectorAll('[data-horizon-depends] li')].map((item) => item.textContent)
    const names = FOURIER.zoneIds.map((id) => zones.find((zone) => zone.zoneId === id)!.names.en)
    expect(dependsOn.sort()).toEqual(names.sort())
    const lighthouse = screen.getByRole('button', { name: 'Set as lighthouse' }) as HTMLButtonElement
    expect(lighthouse.disabled).toBe(true)
    // No exercises, so nothing to open.
    expect(card.querySelector('a')).toBeNull()
    act(() => {
      fireEvent.keyDown(card, { key: 'Escape' })
    })
    expect(container.querySelector('[data-horizon-card]')).toBeNull()
  })

  it('gives a button to every node that can be opened, none to a folded root', async () => {
    const { container } = await page()
    const buttons = [...container.querySelectorAll('[data-network-node]')].map((button) => button.getAttribute('data-network-node'))
    expect(buttons.length).toBeGreaterThan(0)
    const source = networkSourceOf(networkSky())
    if (source.kind !== 'ready') throw new Error(source.kind)
    // grade_secondary_ii is HarmoS 12: zones whose main school year is below it are folded.
    const folded = zones.filter((zone) => isRootZone(zone, 12, source.starSchoolYears)).map((zone) => zone.zoneId)
    expect(folded.length).toBeGreaterThan(0)
    for (const id of folded) expect(buttons).not.toContain(id)
  })
})
