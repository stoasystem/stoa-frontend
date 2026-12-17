/*
 * Switching to the learning network (#835, ADR 0008): the network is the
 * default, `?network=0` keeps the old map for the trial, a backend without
 * zones falls back to the old map, and the flows that used to land on a star
 * land on that star's constellation zone.
 */
import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import {
  isNewcomer,
  LANDING_HALF_HEIGHT,
  LANDING_HALF_WIDTH,
  landingBounds,
  landingStar,
  sameBounds,
  zoneLanding,
  zoneOfStar,
  type LandingStar,
} from '@/features/learningNetwork/landing/zoneLanding'
import { layoutNetwork } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone, ZoneDependency } from '@/features/learningNetwork/layout/networkInput'
import { networkAskedFor, networkSwitchOn } from '@/features/learningNetwork/networkSwitch'
import i18n from '@/i18n'
import type { KnowledgeMapStar } from '@/types/practice'

const zones = fixture.zones as NetworkZone[]
const zoneDependencies = fixture.zoneDependencies as ZoneDependency[]
const years = fixture.starSchoolYears as Record<string, number | null>
/** grade_7_secondary, as the page's profile below. */
const STUDENT_YEAR = 9
const layout = layoutNetwork({ zones, zoneDependencies, starSchoolYears: years, studentYear: STUDENT_YEAR, litUnitIds: [] })

const mathZone = (pick: (zone: NetworkZone) => boolean) => {
  const zone = zones.find((candidate) => candidate.subjectId === 'math' && candidate.unitIds.length > 0 && pick(candidate))
  if (!zone) throw new Error('fixture has no such math zone')
  return zone
}
const viewZone = mathZone((zone) => layout.nodes.some((node) => node.id === zone.zoneId && node.band === 'view' && !node.folded))
const otherViewZone = mathZone(
  (zone) => zone.zoneId !== viewZone.zoneId && layout.nodes.some((node) => node.id === zone.zoneId && node.band === 'view' && !node.folded),
)
const physicsZone = zones.find((zone) => zone.subjectId === 'physics' && zone.unitIds.length > 0)!

function landing(unitId: string, state: LandingStar['state'] = 'ready', recommendation: unknown = null): LandingStar {
  return { unitId, state, recommendation }
}
const everyStar = (state: LandingStar['state'] = 'ready') => zones.flatMap((zone) => zone.unitIds).map((unitId) => landing(unitId, state))

describe('the switch', () => {
  it('shows the network unless network=0', () => {
    expect(networkSwitchOn(new URLSearchParams(''))).toBe(true)
    expect(networkSwitchOn(new URLSearchParams('network=1'))).toBe(true)
    expect(networkSwitchOn(new URLSearchParams('network=0'))).toBe(false)
  })

  it('tells an explicit network=1 from the default', () => {
    expect(networkAskedFor(new URLSearchParams('network=1'))).toBe(true)
    expect(networkAskedFor(new URLSearchParams(''))).toBe(false)
    expect(networkAskedFor(new URLSearchParams('network=0'))).toBe(false)
  })
})

describe('where the network lands', () => {
  const recommended = viewZone.unitIds[0]

  it('finds a star’s zone', () => {
    expect(zoneOfStar(zones, recommended)?.zoneId).toBe(viewZone.zoneId)
    expect(zoneOfStar(zones, 'no-such-star')).toBeNull()
  })

  it('reads a newcomer from the sky: nothing lit, nothing in progress', () => {
    expect(isNewcomer(everyStar())).toBe(true)
    expect(isNewcomer([...everyStar(), landing('x', 'in_progress')])).toBe(false)
    expect(isNewcomer([landing('x', 'locked')])).toBe(true)
    expect(isNewcomer([])).toBe(false)
  })

  it('lands a newcomer on the zone of this subject’s recommended star', () => {
    const stars = everyStar().map((star) => (star.unitId === recommended ? landing(recommended, 'ready', { source: 'system' }) : star))
    expect(landingStar({ stars, zones, subjectId: 'math' })).toEqual({ unitId: recommended, reason: 'first' })
    // Another subject's page does not land on a math star.
    expect(landingStar({ stars, zones, subjectId: 'physics' })).toBeNull()
  })

  it('lands on the first star lit, in its own subject only, until a second is lit', () => {
    const first = otherViewZone.unitIds[0]
    const stars = everyStar().map((star) => (star.unitId === first ? landing(first, 'lit') : star))
    expect(landingStar({ stars, zones, subjectId: 'math' })).toEqual({ unitId: first, reason: 'firstLit' })
    expect(landingStar({ stars, zones, subjectId: 'physics' })).toBeNull()
    const second = stars.map((star) => (star.unitId === otherViewZone.unitIds[1] || star.unitId === viewZone.unitIds[0] ? landing(star.unitId, 'lit') : star))
    expect(landingStar({ stars: second, zones, subjectId: 'math' })).toBeNull()
  })

  it('puts finding a star before the address, and the address before the sky', () => {
    const stars = everyStar().map((star) => (star.unitId === recommended ? landing(recommended, 'ready', { source: 'system' }) : star))
    const found = physicsZone.unitIds[0]
    const addressed = otherViewZone.unitIds[0]
    expect(landingStar({ stars, zones, subjectId: 'math', findUnitId: found, pathUnitId: addressed })).toEqual({ unitId: found, reason: 'find' })
    expect(landingStar({ stars, zones, subjectId: 'math', pathUnitId: addressed })).toEqual({ unitId: addressed, reason: 'path' })
    // A star in no zone is not a landing; the next rule applies.
    expect(landingStar({ stars, zones, subjectId: 'math', findUnitId: 'nowhere' })).toEqual({ unitId: recommended, reason: 'first' })
  })

  it('opens on the lane for a student past the start with nothing asked', () => {
    const stars = everyStar().map((star, index) => (index < 3 ? landing(star.unitId, 'lit') : star))
    expect(landingStar({ stars, zones, subjectId: 'math' })).toBeNull()
  })

  it('frames a window around the zone, or around the fold it is folded into', () => {
    const node = layout.nodes.find((candidate) => candidate.id === viewZone.zoneId)!
    expect(landingBounds(layout, viewZone.zoneId)).toEqual({
      minX: node.position.x - LANDING_HALF_WIDTH,
      maxX: node.position.x + LANDING_HALF_WIDTH,
      minY: node.position.y - LANDING_HALF_HEIGHT,
      maxY: node.position.y + LANDING_HALF_HEIGHT,
    })
    const folded = layout.nodes.find((candidate) => candidate.folded)
    expect(folded).toBeDefined()
    const fold = layout.folds.find((candidate) => candidate.zoneIds.includes(folded!.id))!
    const bounds = landingBounds(layout, folded!.id)!
    expect((bounds.minX + bounds.maxX) / 2).toBeCloseTo(fold.position.x)
    expect((bounds.minY + bounds.maxY) / 2).toBeCloseTo(fold.position.y)
    expect(landingBounds(layout, 'no-such-zone')).toBeNull()
  })

  it('puts it all together, and compares windows by value', () => {
    const found = zoneLanding({ layout, zones, stars: everyStar('lit'), subjectId: 'math', findUnitId: recommended })
    expect(found).toMatchObject({ reason: 'find', unitId: recommended, zoneId: viewZone.zoneId })
    expect(sameBounds(found!.bounds, { ...found!.bounds })).toBe(true)
    expect(sameBounds(found!.bounds, null)).toBe(false)
    expect(sameBounds(null, null)).toBe(true)
  })
})

// --- The page ---------------------------------------------------------------

const sky = vi.hoisted(() => ({ current: { data: undefined as unknown, isPending: false, isError: false, refetch: () => {} } }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/practice/useKnowledgeMapQuery')>()),
  useKnowledgeMapQuery: () => sky.current,
}))
vi.mock('@/hooks/student/useStudentProfileQuery', () => ({
  useStudentProfileQuery: () => ({ data: { grade: 'grade_7_secondary' }, isPending: false }),
}))

function knowledgeStar(unitId: string, state: KnowledgeMapStar['state'], recommendation: KnowledgeMapStar['recommendation'] = null) {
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
    recommendation,
    x: 0,
    y: 0,
    skills: [],
    chapter: { lessonCount: 0, lessonsDone: 0, nextLesson: null },
    schoolYear: years[unitId] ?? null,
  }
}

function skyWith({ withZones, recommended }: { withZones: boolean; recommended?: string }) {
  const stars = zones
    .flatMap((zone) => zone.unitIds)
    .map((unitId) => knowledgeStar(unitId, 'ready', unitId === recommended ? { source: 'system' } : null))
  return {
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: stars.length, enrolled: true }],
    nebulae: [],
    stars,
    prerequisites: [],
    summary: { lit: 0, total: stars.length, streakDays: 0, score: 0 },
    ...(withZones ? { zones: fixture.zones, zoneDependencies: fixture.zoneDependencies } : {}),
  }
}

describe('the network page', () => {
  const WIDTH = 1200
  const HEIGHT = 800
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: WIDTH, height: HEIGHT, left: 0, top: 0 } as DOMRect)
  })
  afterEach(() => vi.restoreAllMocks())

  async function page(entry: string | { pathname: string; state: unknown }, fallback?: React.ReactNode) {
    await i18n.changeLanguage('en')
    const { LearningNetworkRoute } = await import('@/features/learningNetwork/LearningNetworkRoute')
    const element = <LearningNetworkRoute subjectId="math" fallback={fallback} />
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/map/:subjectId" element={element} />
            <Route path="/map/:subjectId/:topicId/:unitId" element={element} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    )
  }

  /** Where a zone in view is drawn on screen: its glyph's box, translated to its top left, is GLYPH wide. */
  function drawnAt(container: HTMLElement, zoneId: string) {
    const glyph = container.querySelector(`[data-zone="${zoneId}"] > g[transform]`)
    expect(glyph).not.toBeNull()
    const [, x, y] = /translate\(([-\d.]+),([-\d.]+)\)/.exec(glyph!.getAttribute('transform') ?? '') ?? []
    const half = Number(glyph!.querySelector('svg')?.getAttribute('width') ?? 0) / 2
    return { x: Number(x) + half, y: Number(y) + half }
  }

  // The view keeps 32/64/96/32 px free (top/right/bottom/left): a landing centres the zone in what is left.
  const CENTRE = { x: WIDTH / 2 + (32 - 64) / 2, y: HEIGHT / 2 + (32 - 96) / 2 }

  it('shows the fallback (the old map) while the backend sends no zones', async () => {
    sky.current = { data: skyWith({ withZones: false }), isPending: false, isError: false, refetch: () => {} }
    const { container, getByText } = await page('/map/math', <p>old map</p>)
    expect(getByText('old map')).toBeTruthy()
    expect(container.querySelector('[data-learning-network-missing]')).toBeNull()
  })

  it('says it is not ready when there is no fallback (network=1 asked for)', async () => {
    sky.current = { data: skyWith({ withZones: false }), isPending: false, isError: false, refetch: () => {} }
    const { container } = await page('/map/math?network=1')
    expect(container.querySelector('[data-learning-network-missing="fields"]')).not.toBeNull()
  })

  it('lands a newcomer on the recommended star’s zone', async () => {
    sky.current = { data: skyWith({ withZones: true, recommended: viewZone.unitIds[0] }), isPending: false, isError: false, refetch: () => {} }
    const { container } = await page('/map/math', <p>old map</p>)
    const at = drawnAt(container, viewZone.zoneId)
    expect(at.x).toBeCloseTo(CENTRE.x, 0)
    expect(at.y).toBeCloseTo(CENTRE.y, 0)
  })

  it('lands on the zone of a star Ask sent the student to find', async () => {
    sky.current = { data: skyWith({ withZones: true }), isPending: false, isError: false, refetch: () => {} }
    const unitId = otherViewZone.unitIds[0]
    const { container } = await page({ pathname: '/map/math', state: { findStar: { unitId } } })
    const at = drawnAt(container, otherViewZone.zoneId)
    expect(at.x).toBeCloseTo(CENTRE.x, 0)
    expect(at.y).toBeCloseTo(CENTRE.y, 0)
  })

  it('lands on the zone of a star in the address', async () => {
    sky.current = { data: skyWith({ withZones: true }), isPending: false, isError: false, refetch: () => {} }
    const { container } = await page(`/map/math/n/${encodeURIComponent(otherViewZone.unitIds[0])}`)
    const at = drawnAt(container, otherViewZone.zoneId)
    expect(at.x).toBeCloseTo(CENTRE.x, 0)
    expect(at.y).toBeCloseTo(CENTRE.y, 0)
  })
})
