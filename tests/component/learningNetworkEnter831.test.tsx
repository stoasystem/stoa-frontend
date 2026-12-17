/*
 * Entering a node of the learning network (#831, ADR 0008 decisions 1 and 5):
 * the zone's address and the camera kept in history, the zone's stars as one
 * line in their learning order, the horizon chapter's card, and the round
 * trip network -> zone -> chapter -> back that must put the camera back.
 */
import { isRootZone } from '@/features/learningNetwork/rootFold'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import {
  cameraOf,
  enteredZoneOf,
  networkBackOf,
  networkHref,
  networkStateOf,
  zoneHref,
} from '@/features/learningNetwork/enter/zoneAddress'
import { zoneLine } from '@/features/learningNetwork/enter/zoneLineStars'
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
  it('adds zone= to the network’s address and takes it away, keeping the rest', () => {
    const search = new URLSearchParams('network=1&x=2')
    expect(zoneHref('/map/math', search, 'math-functions')).toBe('/map/math?network=1&x=2&zone=math-functions')
    expect(networkHref('/map/math', new URLSearchParams('network=1&zone=math-functions'))).toBe('/map/math?network=1')
    expect(networkHref('/map/math', new URLSearchParams('zone=a'))).toBe('/map/math')
    expect(enteredZoneOf(new URLSearchParams('network=1&zone=math-functions'))).toBe('math-functions')
    expect(enteredZoneOf(new URLSearchParams('network=1&zone='))).toBeNull()
  })

  it('reads a camera back from history only when it is one', () => {
    expect(cameraOf({ x: 1, y: -2, scale: 0.5 })).toEqual({ x: 1, y: -2, scale: 0.5 })
    for (const value of [null, 'x', { x: 1, y: 2 }, { x: 1, y: 2, scale: 0 }, { x: Number.NaN, y: 2, scale: 1 }, { x: '1', y: 2, scale: 1 }]) {
      expect(cameraOf(value)).toBeNull()
    }
    expect(networkStateOf({ networkCamera: { x: 0, y: 0, scale: 1 }, fromNetwork: true })).toEqual({ networkCamera: { x: 0, y: 0, scale: 1 }, fromNetwork: true })
    expect(networkStateOf(undefined)).toEqual({ networkCamera: null, fromNetwork: false })
  })

  it('sends the chapter’s back link only to a path inside the app', () => {
    const camera = { x: 0, y: 0, scale: 1 }
    expect(networkBackOf({ networkBack: { to: '/map/math?network=1&zone=z', name: 'Z', networkCamera: camera } })).toEqual({
      to: '/map/math?network=1&zone=z',
      name: 'Z',
      networkCamera: camera,
    })
    for (const to of ['https://evil.example/', '//evil.example/x', 'javascript:alert(1)', 3]) {
      expect(networkBackOf({ networkBack: { to, name: 'Z', networkCamera: camera } })).toBeNull()
    }
    expect(networkBackOf(null)).toBeNull()
    expect(networkBackOf({ networkCamera: camera })).toBeNull()
  })
})

describe('the zone’s line (#831)', () => {
  it('keeps the zone’s learning order, once each, and leaves out stars the map does not have', () => {
    const stars = [star('c', 'ready'), star('a', 'lit'), star('b', 'in_progress', { progress: 0.4, recommendation: { source: 'system' } })]
    const { stars: line, lit } = zoneLine({ unitIds: ['a', 'missing', 'b', 'a', 'c'] }, stars)
    expect(line.map((entry) => entry.unitId)).toEqual(['a', 'b', 'c'])
    expect(line.map((entry) => entry.progress)).toEqual([1, 0.4, 0])
    expect(line.map((entry) => entry.recommended)).toEqual([false, true, false])
    expect(lit).toBe(1)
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

/** The chapter page's way back, as `ChapterView`'s `WayBack` does it for a chapter opened from a zone. */
function ChapterStub() {
  const back = networkBackOf(useLocation().state)
  return back ? (
    <Link to={back.to} state={back.networkCamera ? { networkCamera: back.networkCamera } : undefined} data-testid="chapter-back">
      {back.name}
    </Link>
  ) : (
    <p>no way back</p>
  )
}

describe('entering a node on the page (#831)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 800, left: 0, top: 0 } as DOMRect)
    sky.current = { data: networkSky(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: 'grade_secondary_ii' }, isPending: false }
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
            <Route path="/chapter/:unitId" element={<ChapterStub />} />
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

  it('enters a zone: one line of its stars in its order, each opening its chapter', async () => {
    const { container } = await page()
    act(() => {
      fireEvent.click(container.querySelector('[data-network-node="math-functions"]')!)
    })
    expect(where()).toBe('/map/math?network=1&zone=math-functions')
    const line = container.querySelector('[data-zone-line="math-functions"]')!
    expect(line).not.toBeNull()
    expect(screen.getByRole('heading', { name: functions.names.en })).toBeTruthy()
    const links = [...line.querySelectorAll('[data-zone-line-star]')]
    expect(links.map((link) => link.getAttribute('data-zone-line-star'))).toEqual(functions.unitIds)
    expect(links.map((link) => link.getAttribute('href'))).toEqual(functions.unitIds.map((unitId) => `/chapter/${unitId}`))
    // One line: a single list, nothing beside it.
    expect(line.querySelectorAll('ol')).toHaveLength(1)
    // The network under it is out of the keys' and the screen reader's way.
    expect(container.querySelector('[data-learning-network-frame]')!.hasAttribute('inert')).toBe(true)
  })

  it('puts the camera back after network -> zone -> chapter -> back -> leave', async () => {
    const { container } = await page()
    const frame = () => container.querySelector('[data-learning-network-frame]') as HTMLElement
    act(() => {
      fireEvent.keyDown(frame(), { key: 'ArrowLeft' })
      fireEvent.keyDown(frame(), { key: 'ArrowUp' })
      // The zoom sits behind the star map's ± button in the status strip.
      fireEvent.click(screen.getByRole('button', { name: 'Zoom buttons' }))
    })
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    })
    const before = placeOf(container, 'math-functions')
    expect(before).toBeTruthy()

    act(() => {
      fireEvent.click(container.querySelector('[data-network-node="math-functions"]')!)
    })
    act(() => {
      fireEvent.click(container.querySelector(`[data-zone-line-star="${functions.unitIds[0]}"]`)!)
    })
    expect(where()).toBe(`/chapter/${functions.unitIds[0]}`)
    expect(screen.getByTestId('chapter-back').textContent).toBe(functions.names.en)

    act(() => {
      fireEvent.click(screen.getByTestId('chapter-back'))
    })
    expect(where()).toBe('/map/math?network=1&zone=math-functions')
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Back to the network' }))
    })
    expect(where()).toBe('/map/math?network=1')
    expect(container.querySelector('[data-zone-line]')).toBeNull()
    expect(placeOf(container, 'math-functions')).toBe(before)
  })

  it('leaves a zone entered here by one step back (Escape), the camera untouched', async () => {
    const { container } = await page()
    act(() => {
      fireEvent.keyDown(container.querySelector('[data-learning-network-frame]')!, { key: 'ArrowRight' })
    })
    const before = placeOf(container, 'math-functions')
    act(() => {
      fireEvent.click(container.querySelector('[data-network-node="math-functions"]')!)
    })
    act(() => {
      fireEvent.keyDown(container.querySelector('[data-zone-line]')!, { key: 'Escape' })
    })
    expect(where()).toBe('/map/math?network=1')
    expect(placeOf(container, 'math-functions')).toBe(before)
  })

  it('opens a shared zone address directly, and says so for a zone the map does not have', async () => {
    const shared = await page('/map/math?network=1&zone=math-functions')
    expect(shared.container.querySelector('[data-zone-line="math-functions"]')).not.toBeNull()
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Back to the network' }))
    })
    expect(where()).toBe('/map/math?network=1')
    shared.unmount()

    await page('/map/math?network=1&zone=no-such-zone')
    expect(screen.getByRole('heading', { name: 'Area not found' })).toBeTruthy()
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
