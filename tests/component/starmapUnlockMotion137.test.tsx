/*
 * 卡 137 补：星图不再写学习顺序的序号，也没有底部的学习顺序条；先后由动效说。
 *
 *   - 点亮一颗星后，它解锁的星（先修因此全部点亮）随后亮起来，金线从它描过去；每次点亮只播一次。
 *   - 平时对准一个星座时，只有眼下该去的那一颗慢慢呼吸：学习中的在先，否则推荐的，否则起点。
 *   - 减少动态效果：不播，呼吸画成静态的环。
 *   - 星卡眉题、「先学 / 学完解锁」的行里都不写序号。
 */
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { drawUnlockLines, unlockLooks, unlockMs, unlockPhase } from '@/features/starmap/render/constellation137'
import { STATE_WAITING, type SceneFrame, type StarMapRenderer } from '@/features/starmap/render/types'
import { orderedStars, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { regionMembers } from '@/features/starmap/components/RegionShell'
import { restingNext } from '@/features/starmap/constellation/regions'
import { unlockedBy } from '@/features/starmap/lighting/unlocked'
import { presentHeld } from '@/features/starmap/lighting/useLightingStage'
import { StarCardEyebrow, StarCardRelations } from '@/features/starmap/components/StarCard'
import { ATTN } from '@/lib/attention'
import { fakeCanvas, fakeClock, THEME, type CanvasCounter } from './starmapHarness'

beforeEach(async () => {
  vi.stubGlobal('Path2D', class {})
  await i18n.changeLanguage('en')
})
afterEach(() => vi.unstubAllGlobals())

const mathMap = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })

/**
 * 一颗星 P 与它在同一星座里解锁的星 S：之前 P 学习中、S 等它；之后 P 点亮、S 先修全亮。
 * S 的其余先修都算已点亮。
 */
function lightingPair(map: StarMap) {
  const byId = new Map(map.stars.map((s) => [s.unitId, s]))
  const edge = map.prerequisites.find(({ from, to }) => {
    const a = byId.get(from)
    const b = byId.get(to)
    return a && b && a.nebulaId === b.nebulaId && b.unitId !== a.unitId && !map.prerequisites.some((p) => p.to === a.unitId && p.from === b.unitId)
  })!
  const others = new Set(map.prerequisites.filter((p) => p.to === edge.to && p.from !== edge.from).map((p) => p.from))
  const make = (lit: boolean): StarMap => ({
    ...map,
    stars: map.stars.map((star) => {
      if (star.unitId === edge.from) return { ...star, state: lit ? 'lit' : 'in_progress', recommendation: null }
      if (star.unitId === edge.to) return { ...star, state: 'ready', progress: 0, recommendation: null, unlitPrerequisiteIds: lit ? [] : [edge.from] }
      if (others.has(star.unitId)) return { ...star, state: 'lit' }
      return star
    }),
  })
  return { from: edge.from, to: edge.to, before: make(false), after: make(true) }
}

function engineOn(map: StarMap, reducedMotion: boolean) {
  const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
  const real = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
  let frame: SceneFrame | null = null
  const renderer: StarMapRenderer = {
    ...real,
    draw: (next) => {
      frame = next
      real.draw(next)
    },
  }
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  engine.setViewport(1440, 900, 1, { top: 76, bottom: 110 })
  engine.setData(map, { layer: 'map' })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  settle()
  return { engine, clock, settle, frame: () => frame! }
}

const indexOf = (map: StarMap, unitId: string) => orderedStars(map).findIndex((s) => s.unitId === unitId)

describe('which stars a lighting unlocks', () => {
  it('a star not lit, ready, all its prerequisites lit now, one of them the star just lit', () => {
    const { from, to, after } = lightingPair(mathMap())
    const unlocked = unlockedBy(after, new Set([from]))
    expect(unlocked.get(to)).toBe(from)
    for (const [unitId] of unlocked) {
      const star = after.stars.find((s) => s.unitId === unitId)!
      expect(star.state).toBe('ready')
      expect(star.unlitPrerequisiteIds).toEqual([])
    }
  })

  it('not a star still waiting on another prerequisite, nor one already started, nor without a lighting', () => {
    const { from, to, after } = lightingPair(mathMap())
    const still = { ...after, stars: after.stars.map((s) => (s.unitId === to ? { ...s, unlitPrerequisiteIds: ['elsewhere'] } : s)) }
    expect(unlockedBy(still, new Set([from])).has(to)).toBe(false)
    const started = { ...after, stars: after.stars.map((s) => (s.unitId === to ? { ...s, state: 'in_progress' as const } : s)) }
    expect(unlockedBy(started, new Set([from])).has(to)).toBe(false)
    expect(unlockedBy(after, new Set()).size).toBe(0)
  })

  it('while the lit point waits for its moment, the stars it unlocks are drawn waiting on it too', () => {
    const { from, to, after } = lightingPair(mathMap())
    const held = presentHeld(after, new Set([from]))
    expect(held.stars.find((s) => s.unitId === from)!.state).toBe('in_progress')
    expect(held.stars.find((s) => s.unitId === to)!.unlitPrerequisiteIds).toEqual([from])
    // Revealed: the map as it is.
    expect(presentHeld(after, new Set()).stars.find((s) => s.unitId === to)!.unlitPrerequisiteIds).toEqual([])
  })
})

describe('the unlock moment on the canvas', () => {
  // 卡 140：依赖只是推荐，不再有「等待中」的星；被解锁的星点亮前就不画成等待，所以解锁这一下不再播。
  it('plays no unlock moment once no star is drawn waiting (card 140: prerequisites do not lock)', () => {
    const { to, before, after } = lightingPair(mathMap())
    const s = engineOn(before, false)
    s.engine.focusRegion(after.stars.find((st) => st.unitId === to)!.nebulaId)
    s.settle()
    s.engine.setData(after, { layer: 'map' })
    s.clock.advance(16)
    expect(s.frame().attention?.unlocks ?? []).toEqual([])
    expect(unlockLooks(s.frame()).get(indexOf(after, to))).toBeUndefined()
    s.engine.destroy()
  })

  it('the light along the route waits while a star lights up, and goes on after it (#872)', () => {
    const { from, before, after } = lightingPair(mathMap())
    const s = engineOn(before, false)
    s.engine.focusRegion(after.stars.find((st) => st.unitId === from)!.nebulaId)
    s.settle()
    expect(s.frame().attention?.live).toContain('flow')
    s.engine.setData(after, { layer: 'map' })
    s.clock.advance(16)
    s.clock.advance(16)
    expect(s.frame().attention?.flashes.length).toBeGreaterThan(0)
    expect(s.frame().attention?.live).not.toContain('flow')
    s.settle()
    expect(s.frame().attention?.live).toContain('flow')
    s.engine.destroy()
  })

  it('times the moment from ATTN.unlock: line, then ignite', () => {
    expect(unlockPhase(0, true)).toEqual({ line: 0, ignite: -1 })
    expect(unlockPhase(ATTN.unlock.delay + ATTN.unlock.draw / 2, true).line).toBeCloseTo(0.5)
    expect(unlockPhase(ATTN.unlock.delay + ATTN.unlock.draw, true).ignite).toBe(0)
    expect(unlockPhase(ATTN.unlock.delay, false).ignite).toBe(0)
    expect(unlockMs(true)).toBe(ATTN.unlock.delay + ATTN.unlock.draw + ATTN.unlock.ignite)
  })

  it('with reduced motion plays nothing: no flash, no unlock, and the star is simply ready', () => {
    const { to, before, after } = lightingPair(mathMap())
    const s = engineOn(before, true)
    s.engine.setData(after, { layer: 'map' })
    s.clock.advance(16)
    expect(s.frame().attention?.still).toBe(true)
    expect(s.frame().attention?.unlocks ?? []).toEqual([])
    expect(s.frame().attention?.flashes ?? []).toEqual([])
    expect(unlockLooks(s.frame()).get(indexOf(after, to))).toBeUndefined()
    s.engine.destroy()
  })
})

describe('the one star that breathes', () => {
  const star = (over: Partial<Star>): Pick<Star, 'unitId' | 'state' | 'recommendation' | 'unlitPrerequisiteIds'> & { unitId: string } => ({
    unitId: 'x',
    state: 'ready',
    recommendation: null,
    unlitPrerequisiteIds: [],
    ...over,
  })

  it('in progress first, else the recommended one, else the first that can start', () => {
    const lit = star({ unitId: 'a', state: 'lit' })
    const waiting = star({ unitId: 'b', unlitPrerequisiteIds: ['a0'] })
    const ready = star({ unitId: 'c' })
    const recommended = star({ unitId: 'd', recommendation: { source: 'system' } })
    const going = star({ unitId: 'e', state: 'in_progress' })
    expect(restingNext([lit, waiting, ready, recommended, going])?.unitId).toBe('e')
    expect(restingNext([lit, waiting, ready, recommended])?.unitId).toBe('d')
    expect(restingNext([lit, waiting, ready])?.unitId).toBe('c')
    expect(restingNext([lit, waiting])).toBeNull()
    expect(restingNext([lit])).toBeNull()
  })

  it('only that star of the region in focus breathes; on the whole view none does', () => {
    const map = mathMap()
    const s = engineOn(map, false)
    expect(s.frame().attention?.breathe ?? -1).toBe(-1)
    const region = map.stars.find((st) => st.recommendation && st.nebulaId.startsWith('math-'))!.nebulaId
    s.engine.focusRegion(region)
    s.settle()
    const next = restingNext(regionMembers(map, region))!
    expect(s.frame().attention?.breathe).toBe(indexOf(map, next.unitId))
    expect(s.frame().attention?.live).toContain('breathe')
    s.engine.destroy()
  })

  it('with reduced motion it is still marked, held still (no frames asked for it)', () => {
    const map = mathMap()
    const s = engineOn(map, true)
    const region = map.stars.find((st) => st.recommendation && st.nebulaId.startsWith('math-'))!.nebulaId
    s.engine.focusRegion(region)
    s.settle()
    expect(s.frame().attention?.still).toBe(true)
    expect(s.frame().attention?.breathe).toBe(indexOf(map, restingNext(regionMembers(map, region))!.unitId))
    s.engine.destroy()
  })

  it('a star unlocked and not lit up yet is drawn waiting', () => {
    const looks = unlockLooks({ attention: { time: 0, still: false, flashes: [], draws: [], unlocks: [{ from: 1, star: 2, ms: 10 }] } })
    expect(looks.get(2)?.waiting).toBe(true)
    expect(STATE_WAITING).toBe(3)
  })
})

describe('no ordinals in the star card', () => {
  function inRouter(node: React.ReactNode) {
    return render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>{node}</MemoryRouter>
      </I18nextProvider>,
    )
  }

  it('the card writes no step number: which star of the constellation, and its state, are for a screen reader', () => {
    const map = mathMap()
    const going = map.stars.find((s) => s.state === 'in_progress') ?? map.stars[0]
    const { container } = inRouter(<StarCardEyebrow map={map} star={going} />)
    const eyebrow = container.querySelector('[data-star-eyebrow]')!
    expect(eyebrow).toHaveClass('sr-only')
    expect(eyebrow.textContent).toMatch(/\d/)
    expect(eyebrow.textContent).toContain(i18n.t(`starmap:state.${going.state}`))
  })

  it('"Best learned first" and "Unlocks next" rows carry no number; another constellation keeps its name', () => {
    const map = mathMap()
    const { to } = lightingPair(map)
    const star = map.stars.find((s) => s.unitId === to)!
    const { container } = inRouter(<StarCardRelations map={map} star={star} />)
    const rows = [...container.querySelectorAll<HTMLElement>('[data-relation-star]')]
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const other = map.stars.find((s) => s.unitId === row.dataset.relationStar)!
      const tag = row.querySelector('[data-relation-tag]')
      if (other.nebulaId === star.nebulaId) expect(tag).toBeNull()
      else expect(tag?.textContent).toBeTruthy()
      expect(tag?.textContent ?? '').not.toMatch(/^\d+$/)
    }
    expect(screen.queryByText(/^\d{2}$/)).toBeNull()
  })
})

describe('the unlock line only between two stars on screen', () => {
  function strokes(x: number[], y: number[]) {
    let count = 0
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, key) => (key === 'stroke' ? () => (count += 1) : key in target ? target[key as string] : () => {}),
      set: (target, key, value) => {
        target[key as string] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D
    const frame = { x: Float32Array.from(x), y: Float32Array.from(y), attention: { time: 0, still: false, flashes: [], draws: [], unlocks: [{ from: 0, star: 1, ms: ATTN.unlock.delay + ATTN.unlock.draw / 2 }] } } as unknown as SceneFrame
    drawUnlockLines(ctx, {}, frame, { lit: '#fc0' } as never, 2, () => 4, { width: 800, height: 600 })
    return count
  }
  it('draws it when both ends are on screen, and not when the unlocked star is off it', () => {
    expect(strokes([100, 300], [100, 300])).toBe(1)
    expect(strokes([100, 1400], [100, 300])).toBe(0)
    expect(strokes([-20, 300], [100, 300])).toBe(0)
  })
})

describe('a new layout of the same size (#873)', () => {
  it('leaves the canvas its picture: setting the size, even to the same, would clear it', () => {
    const counter: CanvasCounter = { drawImage: 0, filterSets: 0, texts: [] }
    const canvas = fakeCanvas(counter)
    const set: string[] = []
    const size = { width: 1, height: 1 }
    for (const side of ['width', 'height'] as const)
      Object.defineProperty(canvas, side, { get: () => size[side], set: (value: number) => void (set.push(side), (size[side] = value)) })
    const renderer = createCanvas2DRenderer(canvas, { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
    const viewport = { width: 375, height: 768 }
    renderer.resize(viewport, 2)
    expect(size).toEqual({ width: 750, height: 1536 })
    set.length = 0
    renderer.resize({ ...viewport }, 2)
    expect(set).toEqual([])
    renderer.resize({ ...viewport, height: 600 }, 2)
    expect(set).toEqual(['height'])
  })
})
