/*
 * The learning network's read-only page (#829, ADR 0008): the switch, the
 * profile's grade as a HarmoS year, reading the knowledge map (with and
 * without the backend's zones), the camera, and the drawing itself over the
 * real fixture of the layout (#828).
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import { layoutNetwork, type NetworkLayout } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone, ZoneDependency } from '@/features/learningNetwork/layout/networkInput'
import { networkSourceOf, type NetworkKnowledgeMap } from '@/features/learningNetwork/networkSource'
import { networkShown, networkSwitchOn } from '@/features/learningNetwork/networkSwitch'
import { rootGapZoneIds } from '@/features/learningNetwork/rootGaps'
import { SCHOOL_YEAR, schoolYearOf } from '@/features/learningNetwork/schoolYear'
import { fitCamera, panBy, project, unproject, zoomAt, type Camera } from '@/features/learningNetwork/view/camera'
import { LearningNetworkView } from '@/features/learningNetwork/view/LearningNetworkView'
import { fitName } from '@/features/learningNetwork/view/names'
import i18n from '@/i18n'
import type { KnowledgeMapResponse, KnowledgeMapStar } from '@/types/practice'

const zones = fixture.zones as NetworkZone[]
const zoneDependencies = fixture.zoneDependencies as ZoneDependency[]
const years = fixture.starSchoolYears as Record<string, number | null>

const sky = vi.hoisted(() => ({ current: { data: undefined as unknown, isPending: false, isError: false, refetch: () => {} } }))
const profile = vi.hoisted(() => ({ current: { data: { grade: 'grade_7_secondary' } as unknown, isPending: false } }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/practice/useKnowledgeMapQuery')>()),
  useKnowledgeMapQuery: () => sky.current,
}))
vi.mock('@/hooks/student/useStudentProfileQuery', () => ({ useStudentProfileQuery: () => profile.current }))

function star(unitId: string, state: KnowledgeMapStar['state'], schoolYear?: number | null): KnowledgeMapStar & { schoolYear?: number | null } {
  return {
    unitId,
    name: unitId,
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
    ...(schoolYear === undefined ? {} : { schoolYear }),
  }
}

/** Today's response: no zones, no school years (stoa-backend#758, #760 not merged). */
function todaysSky(stars: KnowledgeMapStar[] = []): KnowledgeMapResponse {
  return {
    subjectId: 'math',
    galaxies: [
      { subjectId: 'math', name: 'Mathematics', lit: 0, total: 0, enrolled: true },
      { subjectId: 'physics', name: 'Physics', lit: 0, total: 0, enrolled: true },
    ],
    nebulae: [],
    stars,
    prerequisites: [],
    summary: { lit: 0, total: 0, streakDays: 0, score: 0 },
  }
}

/** The response once both backend PRs are in: the fixture's zones and years, the student's lit stars. */
function networkSky(lit: string[] = []): NetworkKnowledgeMap {
  const unitIds = zones.flatMap((zone) => zone.unitIds)
  return {
    ...todaysSky(unitIds.map((unitId) => star(unitId, lit.includes(unitId) ? 'lit' : 'ready', years[unitId] ?? null))),
    zones: fixture.zones,
    zoneDependencies: fixture.zoneDependencies,
  }
}

describe('the switch (#829)', () => {
  it('is on only for network=1, so the star map stays the default', () => {
    expect(networkSwitchOn(new URLSearchParams('network=1'))).toBe(true)
    for (const search of ['', 'network=0', 'network=true', 'networks=1']) {
      expect(networkSwitchOn(new URLSearchParams(search))).toBe(false)
    }
  })

  it('shows the network on a subject’s own map only: a constellation, nebula or star stays the star map’s view', () => {
    const on = new URLSearchParams('network=1')
    expect(networkShown({ subjectId: 'math' }, on)).toBe(true)
    expect(networkShown({ subjectId: 'math' }, new URLSearchParams())).toBe(false)
    expect(networkShown({}, on)).toBe(false)
    expect(networkShown({ subjectId: 'math', clusterId: 'math-functions' }, on)).toBe(false)
    expect(networkShown({ subjectId: 'math', topicId: 't' }, on)).toBe(false)
    expect(networkShown({ subjectId: 'math', topicId: 't', unitId: 'u' }, on)).toBe(false)
  })
})

describe('the profile grade as a HarmoS year', () => {
  it('copies the backend SCHOOL_YEAR table', () => {
    // knowledge_map_service.SCHOOL_YEAR: GRADE_LEVEL_HARMOS_YEARS, secondary I as 9, secondary II as 12.
    expect(SCHOOL_YEAR).toEqual({
      grade_1_primary: 3,
      grade_2_primary: 4,
      grade_3_primary: 5,
      grade_4_primary: 6,
      grade_5_primary: 7,
      grade_6_primary: 8,
      grade_7_secondary: 9,
      grade_8_secondary: 10,
      grade_9_secondary: 11,
      grade_secondary_i: 9,
      grade_secondary_ii: 12,
    })
  })

  it('gives null for no grade, old free text or an unknown code', () => {
    expect(schoolYearOf(' grade_3_primary ')).toBe(5)
    for (const grade of ['', null, undefined, 'Grade 6', 'sek1', 'toString', 'grade_10_secondary']) {
      expect(schoolYearOf(grade)).toBeNull()
    }
  })
})

describe('reading the knowledge map', () => {
  it('says which fields are missing on a backend without the zones', () => {
    expect(networkSourceOf(todaysSky())).toEqual({ kind: 'missing', fields: ['zones', 'zoneDependencies'] })
    expect(networkSourceOf({ ...todaysSky(), zones: [] })).toEqual({ kind: 'missing', fields: ['zoneDependencies'] })
  })

  it('is empty when the fields hold no usable zone', () => {
    expect(networkSourceOf({ ...todaysSky(), zones: [{ subjectId: 'math' }, null, 'x'], zoneDependencies: [] })).toEqual({ kind: 'empty' })
  })

  it('reads zones, dependencies, school years and lit stars, skipping malformed entries', () => {
    const lit = zones[0].unitIds.slice(0, 2)
    const source = networkSourceOf({
      ...networkSky(lit),
      zoneDependencies: [...fixture.zoneDependencies, { from: 1, to: 'x' }, 'junk'],
    })
    if (source.kind !== 'ready') throw new Error(source.kind)
    expect(source.zones).toHaveLength(41)
    expect(source.zoneDependencies).toHaveLength(81)
    expect(source.litUnitIds).toEqual(lit)
    expect(Object.keys(source.starSchoolYears).length).toBe(Object.values(years).filter((year) => typeof year === 'number').length)
    expect(source.subjectNames.get('math')).toBe('Mathematics')
  })

  it('still lays out without school years: the zones’ years stand in', () => {
    const stars = networkSky().stars.map((withYear) => {
      const copy = { ...withYear } as KnowledgeMapStar & { schoolYear?: number | null }
      delete copy.schoolYear
      return copy
    })
    const source = networkSourceOf({ ...networkSky(), stars })
    if (source.kind !== 'ready') throw new Error(source.kind)
    expect(source.starSchoolYears).toEqual({})
    expect(() => layoutNetwork({ ...source, studentYear: 9 })).not.toThrow()
  })

  it('gives zones with missing names a name in every language', () => {
    const source = networkSourceOf({
      ...todaysSky(),
      zones: [{ zoneId: 'z', subjectId: 'math', names: { en: 'Zed' }, unitIds: ['a', 3], years: { from: 3 } }],
      zoneDependencies: [],
    })
    if (source.kind !== 'ready') throw new Error(source.kind)
    expect(source.zones[0]).toEqual({ zoneId: 'z', subjectId: 'math', names: { de: 'Zed', en: 'Zed', fr: 'Zed', it: 'Zed' }, unitIds: ['a'], years: null })
  })
})

describe('the root-fold seam', () => {
  it('names no gap without evidence', () => {
    expect(rootGapZoneIds({ zones, stars: [], studentYear: 9 })).toEqual([])
  })
})

describe('the camera', () => {
  const viewport = { width: 800, height: 600 }
  const camera: Camera = { x: 100, y: 200, scale: 0.5 }

  it('flips y: a higher world point is higher on screen', () => {
    expect(project(camera, viewport, { x: 100, y: 200 })).toEqual({ x: 400, y: 300 })
    expect(project(camera, viewport, { x: 100, y: 300 }).y).toBeLessThan(300)
    const point = { x: 37, y: -12 }
    const back = unproject(camera, viewport, project(camera, viewport, point))
    expect(back.x).toBeCloseTo(point.x)
    expect(back.y).toBeCloseTo(point.y)
  })

  it('zooms about the anchor: the world point under it stays put', () => {
    const anchor = { x: 120, y: 450 }
    const before = unproject(camera, viewport, anchor)
    const after = project(zoomAt(camera, viewport, 1.25, anchor), viewport, before)
    expect(after.x).toBeCloseTo(anchor.x)
    expect(after.y).toBeCloseTo(anchor.y)
  })

  it('pans by screen pixels', () => {
    const moved = panBy(camera, 30, -20)
    const p = project(moved, viewport, { x: 100, y: 200 })
    expect(p).toEqual({ x: 430, y: 280 })
  })

  it('fits the bounds inside the viewport less the insets', () => {
    const insets = { top: 20, right: 60, bottom: 100, left: 20 }
    const bounds = { minX: -500, maxX: 500, minY: -100, maxY: 1900 }
    const fitted = fitCamera(bounds, viewport, insets)
    const low = project(fitted, viewport, { x: bounds.minX, y: bounds.minY })
    const high = project(fitted, viewport, { x: bounds.maxX, y: bounds.maxY })
    expect(low.y).toBeLessThanOrEqual(viewport.height - insets.bottom)
    expect(high.y).toBeGreaterThanOrEqual(insets.top)
    expect(low.x).toBeGreaterThanOrEqual(insets.left)
    expect(high.x).toBeLessThanOrEqual(viewport.width - insets.right)
  })
})

describe('names', () => {
  it('are cut to their column, never below six characters', () => {
    expect(fitName('Numbers, arithmetic and logic', 1000)).toBe('Numbers, arithmetic and logic')
    expect(fitName('Numbers, arithmetic and logic', 20)).toBe('Numbe…')
    expect(fitName('Numbers, arithmetic and logic', 60)).toBe('Numbers…')
    expect(fitName('Numbers, arithmetic and logic', 100)).toBe('Numbers, arit…')
  })
})

describe('the drawing', () => {
  const rect = { x: 0, y: 0, left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800, toJSON: () => ({}) }
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect as DOMRect)
  })
  afterEach(() => vi.restoreAllMocks())

  function draw(layout: NetworkLayout, subjectId = 'math') {
    const source = networkSourceOf(networkSky(zones[0].unitIds.slice()))
    if (source.kind !== 'ready') throw new Error(source.kind)
    return render(
      <I18nextProvider i18n={i18n}>
        <LearningNetworkView
          layout={layout}
          subjectId={subjectId}
          language="en"
          zones={source.zones}
          starStates={source.starStates}
          subjectNames={source.subjectNames}
          // The zoom buttons live in the page's shell (the star map's status strip); a stand-in drives the same controls.
          shell={({ zoom }) => (
            <button type="button" onClick={zoom.zoomIn}>
              Zoom in
            </button>
          )}
        />
      </I18nextProvider>,
    )
  }

  const layoutAt = (studentYear: number | null) =>
    layoutNetwork({ zones, zoneDependencies, starSchoolYears: years, studentYear, litUnitIds: zones[0].unitIds })

  it('draws every lane, every fold, the view zones with glyphs and the cloud zones without names', async () => {
    await i18n.changeLanguage('en')
    const layout = layoutAt(9)
    const { container } = draw(layout)
    expect([...container.querySelectorAll('[data-lane]')].map((lane) => lane.getAttribute('data-lane'))).toEqual(layout.lanes.map((lane) => lane.subjectId))
    expect([...container.querySelectorAll('[data-fold]')].map((fold) => fold.getAttribute('data-fold'))).toEqual(layout.folds.map((fold) => fold.id))
    const view = layout.nodes.filter((node) => !node.folded && node.band !== 'cloud' && node.kind === 'zone')
    expect(container.querySelectorAll('[data-band="view"] [data-zone]')).toHaveLength(view.length)
    expect(container.querySelectorAll('[data-band="view"] [data-glyph-state]')).toHaveLength(view.length)
    const cloud = layout.nodes.filter((node) => node.band === 'cloud')
    expect(cloud.length).toBeGreaterThan(0)
    expect(container.querySelectorAll('[data-band="cloud"] [data-zone]')).toHaveLength(cloud.length)
    expect(container.querySelector('[data-band="cloud"] text')).toBeNull()
    // Folded zones are not drawn one by one.
    for (const node of layout.nodes.filter((candidate) => candidate.folded)) {
      expect(container.querySelector(`[data-zone="${node.id}"]`)).toBeNull()
    }
    // The skeleton's own lines and one polyline per trunk and branch.
    const lines = layout.skeleton.filter((edge) => edge.kind !== 'trunk')
    expect(container.querySelectorAll('[data-edge]')).toHaveLength(lines.length)
    expect(container.querySelectorAll('[data-trunk] polyline')).toHaveLength(layout.trunks.reduce((sum, trunk) => sum + 1 + trunk.branches.length, 0))
  })

  it('shows names only within the wide budget, and gold only for a zone all lit', async () => {
    await i18n.changeLanguage('en')
    const layout = layoutAt(9)
    const { container } = draw(layout)
    const labels = container.querySelectorAll('[data-band="view"] text')
    expect(labels.length).toBeLessThanOrEqual(30)
    const looks = [...container.querySelectorAll('[data-zone-look]')].map((zone) => [zone.getAttribute('data-zone'), zone.getAttribute('data-zone-look')])
    const litZone = zones[0].zoneId
    for (const [id, look] of looks) expect(look === 'lit').toBe(id === litZone)
  })

  it('moves the picture with the keys and the zoom buttons, without moving the world', async () => {
    await i18n.changeLanguage('en')
    const layout = layoutAt(9)
    const { container } = draw(layout)
    const zone = layout.nodes.find((node) => node.band === 'view' && node.subjectId === 'math')!
    const place = () => container.querySelector(`[data-zone="${zone.id}"] g`)!.getAttribute('transform')
    const frame = container.querySelector('[data-learning-network-frame]') as HTMLElement
    const start = place()
    act(() => {
      fireEvent.keyDown(frame, { key: 'ArrowLeft' })
    })
    const panned = place()
    expect(panned).not.toBe(start)
    const [x0] = start!.match(/[-\d.]+/g)!.map(Number)
    const [x1] = panned!.match(/[-\d.]+/g)!.map(Number)
    expect(x1 - x0).toBeCloseTo(80, 0)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    })
    expect(place()).not.toBe(panned)
    act(() => {
      fireEvent.keyDown(frame, { key: '0' })
    })
    expect(place()).toBe(start)
    expect(zone.position).toEqual(layoutAt(9).nodes.find((node) => node.id === zone.id)!.position)
  })

  it('lists the zones in view for a screen reader', async () => {
    await i18n.changeLanguage('en')
    const layout = layoutAt(9)
    draw(layout)
    const zone = layout.nodes.find((node) => node.band === 'view' && node.subjectId === 'math')!
    expect(screen.getByText(`${zone.names.en}: ${zone.litCount} of ${zone.starCount} stars lit`)).toBeTruthy()
  })
})

describe('the page', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 800, left: 0, top: 0 } as DOMRect)
  })
  afterEach(() => vi.restoreAllMocks())

  async function page() {
    await i18n.changeLanguage('en')
    const { LearningNetworkRoute } = await import('@/features/learningNetwork/LearningNetworkRoute')
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/map/math?network=1']}>
          <Routes>
            <Route path="/map/:subjectId" element={<LearningNetworkRoute subjectId="math" />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )
  }

  it('says the network is not ready, instead of crashing, on today’s backend', async () => {
    sky.current = { data: todaysSky([star('a', 'lit')]), isPending: false, isError: false, refetch: () => {} }
    const { container } = await page()
    expect(container.querySelector('[data-learning-network-missing="fields"]')).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'The learning network is not ready yet' })).toBeTruthy()
    expect(container.querySelector('[data-learning-network]')).toBeNull()
  })

  it('draws the network once the backend sends zones, banded by the profile’s year', async () => {
    sky.current = { data: networkSky(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: 'grade_7_secondary' }, isPending: false }
    const { container } = await page()
    expect(container.querySelector('[data-learning-network][data-subject="math"]')).not.toBeNull()
    const expected = layoutNetwork({ zones, zoneDependencies, starSchoolYears: years, studentYear: 9, litUnitIds: [] })
    expect(container.querySelectorAll('[data-fold]')).toHaveLength(expected.folds.length)
    expect(expected.folds.length).toBeGreaterThan(0)
  })

  it('folds nothing for a profile with no year', async () => {
    sky.current = { data: networkSky(), isPending: false, isError: false, refetch: () => {} }
    profile.current = { data: { grade: '' }, isPending: false }
    const { container } = await page()
    expect(container.querySelectorAll('[data-fold]')).toHaveLength(0)
  })
})
