/*
 * Selecting a zone in the learning network (#830, ADR 0008 decision 8):
 * which lines its route lights or draws, whose names always show, the
 * nebula opening for endpoints, edge labels, the card keeping off the route,
 * the flowing light on math <-> physics lines and reduced motion.
 *
 * The sweep selects every selectable zone of the real fixture (#828), one
 * after the other as a student would, on a wide screen and a phone, for
 * several school years, and checks the two things the ticket asks: every
 * star of the route on screen has its name, and the card covers no part of
 * the route.
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/learningNetwork828.json'
import { layoutNetwork, type NetworkLayout } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone, ZoneDependency } from '@/features/learningNetwork/layout/networkInput'
import {
  cameraForSelection,
  cardCost,
  overlaps,
  pointIn,
  routeScene,
  segmentHits,
  usableRect,
  type Dock,
} from '@/features/learningNetwork/route/routeScene'
import { lineKey, routeOf, selectableIds } from '@/features/learningNetwork/route/selectionRoute'
import { boundsOf, fitCamera, type Camera, type Viewport } from '@/features/learningNetwork/view/camera'
import { LearningNetworkView } from '@/features/learningNetwork/view/LearningNetworkView'
import i18n from '@/i18n'

const zones = fixture.zones as NetworkZone[]
const zoneDependencies = fixture.zoneDependencies as ZoneDependency[]
const starSchoolYears = fixture.starSchoolYears as Record<string, number | null>

function fixtureLayout(studentYear: number | null): NetworkLayout {
  return layoutNetwork({ zones, zoneDependencies, starSchoolYears, studentYear, litUnitIds: [] })
}

function zone(zoneId: string, subjectId: string, from: number, to: number): NetworkZone {
  const names = { de: zoneId, en: zoneId, fr: zoneId, it: zoneId }
  return { zoneId, subjectId, names, unitIds: [`${zoneId}-1`], years: { from, to } }
}

/** A small network with a math -> physics relation and an endpoint under the nebula. */
function crossLayout(): NetworkLayout {
  return layoutNetwork({
    zones: [zone('m-a', 'math', 8, 8), zone('m-b', 'math', 8, 9), zone('m-far', 'math', 12, 12), zone('p-wave', 'physics', 9, 10)],
    zoneDependencies: [
      { from: 'm-a', to: 'm-b' },
      { from: 'm-b', to: 'p-wave' },
      { from: 'm-b', to: 'm-far' },
    ],
    studentYear: 8,
    litUnitIds: [],
  })
}

const nameOf = (layout: NetworkLayout) => (id: string) => layout.nodes.find((node) => node.id === id)?.names.en ?? `Foundations (${id})`

describe('the route of a selected zone', () => {
  const layout = fixtureLayout(9)

  it('lights the up path along the skeleton only, never along an anchor', () => {
    for (const id of selectableIds(layout)) {
      const route = routeOf(layout, id)!
      const skeleton = new Set(layout.skeleton.filter((edge) => edge.kind === 'dependency').map((edge) => lineKey(edge.from, edge.to)))
      for (const line of route.upSkeleton) expect(skeleton.has(lineKey(line.from, line.to))).toBe(true)
      for (const lit of route.upTrunks) {
        const trunk = layout.trunks.find((candidate) => candidate.foldId === lit.foldId && candidate.targetSubjectId === lit.targetSubjectId)
        expect(trunk).toBeDefined()
        for (const to of lit.branchTo) expect([id, ...route.up]).toContain(to)
      }
    }
  })

  it('draws one line per relation: nothing twice, a skeleton relation lit rather than redrawn', () => {
    for (const id of selectableIds(layout)) {
      const route = routeOf(layout, id)!
      const keys = [...route.upSkeleton, ...route.upExtra, ...route.down].map((line) => lineKey(line.from, line.to))
      expect(new Set(keys).size).toBe(keys.length)
      const skeleton = new Set(layout.skeleton.map((edge) => lineKey(edge.from, edge.to)))
      for (const line of route.down) expect(line.onSkeleton).toBe(skeleton.has(lineKey(line.from, line.to)))
    }
  })

  it('goes to every first-hop endpoint', () => {
    const route = routeOf(layout, 'math-functions')!
    const direct = layout.relations.filter((relation) => relation.from === 'math-functions').map((relation) => relation.to)
    expect(direct.length).toBeGreaterThan(0)
    for (const to of direct) {
      const node = layout.nodes.find((candidate) => candidate.id === to)!
      expect(route.endpoints).toContain(node.folded ? `root:${node.subjectId}` : to)
    }
    expect(route.named).toEqual(expect.arrayContaining(['math-functions', ...route.up, ...route.endpoints]))
  })

  it('still draws a relation the layout broke to undo a loop, when its zone is selected', () => {
    const relation = layout.relations.find((candidate) => candidate.from === 'math-number-systems' && candidate.to === 'math-equations')!
    expect(relation.broken).toBe(true)
    const into = routeOf(layout, 'math-equations')!
    expect(into.upExtra.map((line) => line.from)).toContain('math-number-systems')
    expect(into.up).toContain('math-number-systems')
    const out = routeOf(layout, 'math-number-systems')!
    expect(out.down.find((line) => line.to === 'math-equations')?.broken).toBe(true)
  })

  it('marks math <-> physics lines as crossing subjects and opens the nebula for an endpoint under it', () => {
    const small = crossLayout()
    expect(small.nodes.find((node) => node.id === 'm-far')!.band).toBe('cloud')
    const route = routeOf(small, 'm-b')!
    expect(route.down.find((line) => line.to === 'p-wave')?.crossSubject).toBe(true)
    expect(route.down.find((line) => line.to === 'm-a')).toBeUndefined()
    expect(route.throughCloud).toEqual(['m-far'])
    expect(route.named).toContain('m-far')
  })

  it('selects nothing that is folded or under the nebula', () => {
    for (const node of layout.nodes.filter((candidate) => candidate.folded)) expect(routeOf(layout, node.id)).toBeNull()
    expect(selectableIds(layout).every((id) => layout.nodes.find((node) => node.id === id)!.band !== 'cloud')).toBe(true)
  })
})

describe('the geometry helpers', () => {
  it('tells a segment crossing a rectangle from one passing by', () => {
    const rect = { x: 10, y: 10, width: 20, height: 20 }
    expect(segmentHits({ a: { x: 0, y: 0 }, b: { x: 40, y: 40 } }, rect)).toBe(true)
    expect(segmentHits({ a: { x: 0, y: 0 }, b: { x: 40, y: 0 } }, rect)).toBe(false)
    expect(segmentHits({ a: { x: 15, y: 15 }, b: { x: 16, y: 16 } }, rect)).toBe(true)
  })
})

const VIEWPORTS: Record<string, Viewport> = {
  wide: { width: 1024, height: 712 },
  laptop: { width: 1280, height: 744 },
  phone: { width: 375, height: 700 },
}

function firstCamera(layout: NetworkLayout, subjectId: string, viewport: Viewport): Camera {
  const lane = layout.nodes.filter((node) => node.subjectId === subjectId && node.band !== 'cloud' && !node.folded)
  const seen = lane.length > 0 ? lane : layout.nodes
  return fitCamera(boundsOf(seen.map((node) => node.position))!, viewport, { top: 32, right: 64, bottom: 96, left: 32 })
}

describe('the sweep: every selectable zone, one after the other', () => {
  for (const studentYear of [null, 7, 9, 11]) {
    for (const [screen, viewport] of Object.entries(VIEWPORTS)) {
      it(`names every route star on screen and keeps the card off the route (${screen}, year ${studentYear})`, () => {
        const layout = fixtureLayout(studentYear)
        const phone = viewport.width < 640
        const budget = phone ? layout.names.phone : layout.names.wide
        const glyphIds = layout.nodes.filter((node) => !node.folded && node.band !== 'cloud').map((node) => node.id)
        const problems: string[] = []
        for (const subjectId of ['math', 'physics', 'english']) {
          let camera = firstCamera(layout, subjectId, viewport)
          let dock: Dock | null = null
          for (const id of selectableIds(layout)) {
            const route = routeOf(layout, id)!
            const input = { layout, route, viewport, nameOf: nameOf(layout), budget, glyphIds }
            camera = cameraForSelection({ ...input, camera })
            const scene = routeScene({ ...input, camera, previousDock: dock })
            dock = scene.card.dock
            const area = usableRect(viewport)
            for (const [named, point] of scene.points) {
              if (!pointIn(point, area)) continue
              const name = scene.names.find((candidate) => candidate.id === named)
              if (!name) problems.push(`${id}: ${named} has no name`)
              else if (!pointIn({ x: name.rect.x, y: name.rect.y }, { x: 0, y: 0, width: viewport.width, height: viewport.height })) {
                problems.push(`${id}: ${named}'s name is off screen`)
              }
            }
            if (cardCost(scene.card.rect, scene, viewport) > 0) problems.push(`${id}: the card covers the route`)
            const routeNames = scene.names.filter((name) => name.route)
            for (const [index, a] of routeNames.entries()) {
              for (const b of routeNames.slice(index + 1)) if (overlaps(a.rect, b.rect)) problems.push(`${id}: ${a.id} and ${b.id} overlap`)
            }
          }
        }
        expect(problems).toEqual([])
      })
    }
  }
})

describe('selecting in the page', () => {
  afterEach(() => vi.unstubAllGlobals())

  function renderView(layout: NetworkLayout, subjectId = 'math') {
    const zoneList = layout.nodes
      .filter((node) => node.kind === 'zone')
      .map((node) => ({ zoneId: node.id, subjectId: node.subjectId, names: node.names, unitIds: [], years: null }))
    return render(
      <I18nextProvider i18n={i18n}>
        <div style={{ width: 1024, height: 712 }}>
          <LearningNetworkView
            layout={layout}
            subjectId={subjectId}
            language="en"
            zones={zoneList}
            starStates={new Map()}
            subjectNames={new Map([['math', 'Mathematics'], ['physics', 'Physics']])}
          />
        </div>
      </I18nextProvider>,
    )
  }

  function withFrameSize() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1024, height: 712, right: 1024, bottom: 712, toJSON: () => ({}),
    } as DOMRect)
  }

  function tap(element: Element) {
    fireEvent.pointerDown(element, { pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerUp(element, { pointerId: 1, clientX: 10, clientY: 10 })
  }

  function reduceMotion(reduce: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  it('selects on a tap, shows the card and route, and lets go on Escape', async () => {
    withFrameSize()
    reduceMotion(false)
    const { container } = renderView(crossLayout())
    await act(async () => {})
    tap(container.querySelector('[data-band="view"] [data-zone="m-b"]')!)
    expect(container.querySelector('[data-zone-card]')?.textContent).toContain('m-b')
    expect(container.querySelector('[data-route-line="down"][data-route-to="p-wave"]')?.hasAttribute('data-cross-subject')).toBe(true)
    expect(container.querySelector('[data-through-cloud][data-zone="m-far"]')).not.toBeNull()
    expect(container.querySelector('[data-name-for="m-far"], [data-edge-label="m-far"]')).not.toBeNull()
    expect(container.querySelector('[data-route-flow="moving"] animate')).not.toBeNull()
    fireEvent.keyDown(container.querySelector('[data-learning-network-frame]')!, { key: 'Escape' })
    expect(container.querySelector('[data-zone-card]')).toBeNull()
    // The nebula closes again.
    expect(container.querySelector('[data-through-cloud]')).toBeNull()
  })

  it('holds the light still under reduced motion', async () => {
    withFrameSize()
    reduceMotion(true)
    const { container } = renderView(crossLayout())
    await act(async () => {})
    tap(container.querySelector('[data-band="view"] [data-zone="m-b"]')!)
    expect(container.querySelector('[data-route-flow="still"]')).not.toBeNull()
    expect(container.querySelector('animate')).toBeNull()
  })

  it('lets go when empty sky is tapped, and selects from the keyboard list', async () => {
    withFrameSize()
    reduceMotion(false)
    const { container, getByRole } = renderView(crossLayout())
    await act(async () => {})
    // The keyboard list's button (the node's own button, #831, is named "Enter m-a: …").
    fireEvent.click(getByRole('button', { name: /^m-a:/ }))
    expect(container.querySelector('[data-zone-card]')).not.toBeNull()
    tap(container.querySelector('[data-learning-network-svg]')!)
    expect(container.querySelector('[data-zone-card]')).toBeNull()
  })
})
