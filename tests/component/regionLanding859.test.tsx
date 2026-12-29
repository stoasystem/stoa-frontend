/*
 * 什么时候播降落（#859）：从学科图第一次走进一座星座时；星卡等它结束。直接打开、换到另一座、再进来、
 * 那里正等着点亮一颗星，都不播。数学落在土星的地图上（planetMap/）；降落本身由 planetSurfaceLanding859 看着，这里用一块假地面。
 */
import { act, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import type { PlanetMapProps } from '@/features/starmap/planetMap/PlanetMap'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

let ground: PlanetMapProps | null = null
vi.mock('@/features/starmap/planetMap/PlanetMap', () => ({
  PlanetMap: (props: PlanetMapProps) => {
    ground = props
    return <div className="planet-surface">{props.children}</div>
  },
}))

const math = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
const EQUATIONS = 'math-linear-equations'
const FRACTIONS = 'math-fractions-decimals'
const MAP: LayerTarget = { layer: 'map' }
const into = (nebulaId: string): LayerTarget => ({ layer: 'nebula', nebulaId })
const unitId = regionMembers(math, EQUATIONS)[1].unitId
const star: LayerTarget = { layer: 'star', nebulaId: EQUATIONS, unitId }

function open(first: LayerTarget, waitingRegionId: string | null = null) {
  const scheduler = fakeClock()
  const page = (target: LayerTarget) => (
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <StarMapView map={math} target={target} waitingRegionId={waitingRegionId} onNavigate={() => {}} scheduler={scheduler} createRendererFor={() => recordingRenderer()} />
        </div>
      </MemoryRouter>
    </I18nextProvider>
  )
  const view = render(page(first))
  act(() => scheduler.advance(100))
  return { card: () => view.container.querySelector('[data-star-card]'), go: (target: LayerTarget) => view.rerender(page(target)), landed: () => act(() => ground!.onLanded!()) }
}

describe('降落接进星座页', () => {
  beforeEach(async () => {
    ground = null
    await i18n.changeLanguage('en')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900, toJSON: () => ({}) } as DOMRect)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('从学科图走进来就播；播完以后这片地面仍算降落过的，交通工具接着动', () => {
    const { go, landed } = open(MAP)
    expect(ground).toBeNull()
    go(into(EQUATIONS))
    expect(ground?.landing).toBe(true)
    landed()
    expect(ground?.landing).toBe(true)
  })

  it('直接开到一颗星：星卡等降落结束才出来', () => {
    const { card, go, landed } = open(MAP)
    go(star)
    expect(ground?.landing).toBe(true)
    expect(card()).toBeNull()
    landed()
    expect(card()).not.toBeNull()
  })

  it('打开的就是这座的地址：不播，星卡马上在', () => {
    const { card } = open(star)
    expect(ground?.landing).toBe(false)
    expect(card()).not.toBeNull()
  })

  it('同一座再进来不播，另一座第一次进来照播', () => {
    const { go, landed } = open(MAP)
    go(into(EQUATIONS))
    landed()
    go(MAP)
    go(into(EQUATIONS))
    expect(ground?.landing).toBe(false)
    go(MAP)
    go(into(FRACTIONS))
    expect(ground?.landing).toBe(true)
  })

  it('那里正等着点亮一颗星：不播', () => {
    const { go } = open(MAP, EQUATIONS)
    go(into(EQUATIONS))
    expect(ground?.landing).toBe(false)
  })
})
