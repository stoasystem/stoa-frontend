/*
 * A star lighting up in its own place (product owner, 2026-12-24): the ring runs full from where it really was, closes
 * into the core, the core grows into the lit star, and only then does the line that leads to it turn gold.
 *
 *   - One clock and a pure function of it (`igniteAt`), so nothing jumps where the star's state changes under it.
 *   - A leg of the learning route is gold when the star it leads INTO is lit, whatever the one before. From a lit star
 *     towards one in progress it is gold as far as that star has got, and lighting up goes on from there.
 *   - The map keeps the light along the route away until it is over, and says nothing of it under reduced motion.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { presentHeld, progressBefore } from '@/features/starmap/lighting/useLightingStage'
import { orderedStars, type StarMap } from '@/features/starmap/model/starMap'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { createCanvas2DRenderer } from '@/features/starmap/render/canvas2d'
import { STATE_GLYPH } from '@/features/starmap/render/glyph'
import { starReach } from '@/features/starmap/render/constellation137'
import { drawFigures, legIsGold } from '@/features/starmap/render/constellations'
import { FLAT_INK, withAlpha } from '@/features/starmap/render/flatInk'
import { drawIgnition, drawIgnitionGlow, ignitionReach } from '@/features/starmap/render/ignition'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, type SceneData, type SceneFrame } from '@/features/starmap/render/types'
import { IGNITE_ROLES, igniteAt, igniteMs } from '@/motion'
import { fakeCanvas, fakeClock, recordingRenderer, THEME } from './starmapHarness'

const SPEC = IGNITE_ROLES.star

describe('the pace of a star lighting up', () => {
  it('ring, then into the core, then the star, then the line; the light is fullest where the star changes', () => {
    expect(igniteAt('star', -100, 0.4)).toMatchObject({ ring: 0.4, fold: 0, core: 1, shape: 0, glow: 0, line: 0 })
    const full = igniteAt('star', SPEC.ring[1], 0.4)
    expect(full.ring).toBe(1)
    expect(full.shape).toBe(0)
    const peak = igniteAt('star', SPEC.peak, 0.4)
    expect(peak).toMatchObject({ ring: 1, fold: 1, shape: 0, line: 0 })
    for (let ms = 0; ms <= 1500; ms += 10) expect(igniteAt('star', ms).glow).toBeLessThanOrEqual(peak.glow)
    expect(igniteAt('star', SPEC.shape[1]).shape).toBe(1)
    expect(igniteAt('star', SPEC.line[0]).line).toBe(0)
    expect(igniteAt('star', SPEC.line[0]).shape).toBeGreaterThan(0.9)
    expect(igniteAt('star', igniteMs('star'))).toMatchObject({ shape: 1, glow: 0, line: 1 })
  })

  it('never jumps: every part moves a little from one frame to the next, and only one way', () => {
    let last = igniteAt('star', 0, 0)
    for (let ms = 8; ms <= igniteMs('star'); ms += 8) {
      const now = igniteAt('star', ms, 0)
      for (const part of ['ring', 'fold', 'core', 'shape', 'line'] as const) {
        expect(now[part], `${part} at ${ms}`).toBeGreaterThanOrEqual(last[part])
        expect(now[part] - last[part], `${part} at ${ms}`).toBeLessThan(0.08)
      }
      expect(Math.abs(now.glow - last.glow)).toBeLessThan(0.08)
      last = now
    }
  })

  it('is over in a little more than a second', () => {
    expect(igniteMs('star')).toBeGreaterThan(1000)
    expect(igniteMs('star')).toBeLessThanOrEqual(1500)
  })
})

/** A context that notes every path filled or stroked: how far it reaches from (0, 0), and the call's own colour. */
function recorder() {
  const drawn: { kind: 'fill' | 'stroke'; reach: number; colour: unknown; alpha: number }[] = []
  const radial: number[] = []
  let reach = 0
  const state: Record<string, unknown> = {}
  const calls: Record<string, (...args: number[]) => unknown> = {
    beginPath: () => (reach = 0),
    lineTo: (x, y) => (reach = Math.max(reach, Math.hypot(x, y))),
    moveTo: (x, y) => (reach = Math.max(reach, Math.hypot(x, y))),
    arc: (x, y, r) => (reach = Math.max(reach, Math.hypot(x, y) + r)),
    fill: () => drawn.push({ kind: 'fill', reach, colour: state.fillStyle, alpha: Number(state.globalAlpha) }),
    stroke: () => drawn.push({ kind: 'stroke', reach, colour: state.strokeStyle, alpha: Number(state.globalAlpha) }),
    createRadialGradient: (_x, _y, _r, _x1, _y1, r1) => (radial.push(r1), { addColorStop: () => {} }),
  }
  const ctx = new Proxy(state, {
    get: (target, key: string) => (key in target ? target[key] : (calls[key] ?? (() => {}))),
    set: (target, key: string, value) => ((target[key] = value), true),
  }) as unknown as CanvasRenderingContext2D
  return { ctx, drawn, radial }
}

describe('the star while it changes', () => {
  const BOX = 40
  const at = (ms: number, from = 0.5) => {
    const pen = recorder()
    drawIgnition(pen.ctx, 0, 0, BOX, igniteAt('star', ms, from), false, 1, THEME, FLAT_INK)
    return pen.drawn
  }

  it('one shape at a time: once the ring is in, a single gold body, no ring left behind', () => {
    const body = at(SPEC.peak)
    expect(body.filter((one) => one.kind === 'stroke')).toEqual([])
    expect(body.filter((one) => one.colour === THEME.lit)).toHaveLength(1)
  })

  it('the ring closes in on the core, and the core opens to the lit star’s own points', () => {
    const outer = (ms: number) => Math.max(...at(ms).map((one) => one.reach))
    expect(outer(SPEC.fold[0] + 200)).toBeLessThan(outer(SPEC.fold[0]))
    expect(outer(SPEC.peak)).toBeCloseTo(STATE_GLYPH.inProgress.core * BOX * SPEC.swell)
    expect(outer(SPEC.shape[1] - 1)).toBeCloseTo(STATE_GLYPH.lit.tip * BOX, 1)
  })

  it('lines and names follow its edge without a jump, from the ring’s reach to the lit star’s', () => {
    expect(ignitionReach(igniteAt('star', 0), BOX)).toBe(starReach(BOX, STATE_IN_PROGRESS, false))
    expect(ignitionReach(igniteAt('star', SPEC.shape[1]), BOX)).toBeCloseTo(starReach(BOX, STATE_LIT, false))
  })

  it('on a very small star the light still shows; when it has gone nothing is drawn', () => {
    const small = recorder()
    drawIgnitionGlow(small.ctx, 0, 0, 6, igniteAt('star', SPEC.peak), 1, THEME)
    expect(small.radial[0]).toBeGreaterThanOrEqual(24)
    const over = recorder()
    drawIgnitionGlow(over.ctx, 0, 0, 40, igniteAt('star', igniteMs('star')), 1, THEME)
    expect(over.drawn).toEqual([])
  })
})

describe('gold on the learning route (2026-12-24)', () => {
  it('is the leg into a lit star, whatever the star before it; never one into a star not learned', () => {
    const states = [STATE_READY, STATE_LIT, STATE_IN_PROGRESS, STATE_READY]
    expect([1, 2, 3].map((to) => legIsGold(states, to))).toEqual([true, false, false])
    expect(legIsGold(states, -1)).toBe(false)
  })

  /** Three stars in a row on a route, drawn for real: which legs carry gold, by where along x. */
  function goldOf(state: number[], ignitions?: { star: number; ms: number; from: number; started: boolean }[]) {
    const n = state.length
    const gold: [number, number][] = []
    const hue = (colour: string) => (/^(#|rgb)/.test(colour) ? withAlpha(colour, 1).replace(/,[^,]*$/, '') : colour)
    let xs: number[] = []
    const styles: Record<string, unknown> = {}
    const note = (style: unknown) => {
      if (xs.length === 0) return
      const span: [number, number] = [Math.min(...xs), Math.max(...xs)]
      if (typeof style === 'object' && (style as { hue: string }).hue === hue(FLAT_INK.lineWalked)) gold.push(span)
    }
    const ctx = new Proxy(styles, {
      get: (target, key: string) => {
        if (key in target) return target[key]
        if (key === 'beginPath') return () => (xs = [])
        if (key === 'moveTo' || key === 'lineTo') return (x: number) => xs.push(x)
        if (key === 'quadraticCurveTo') return (_a: number, _b: number, x: number) => xs.push(x)
        if (key === 'fill') return () => note(target.fillStyle)
        if (key === 'stroke') return () => note({ hue: hue(String(target.strokeStyle)) })
        if (key === 'createLinearGradient' || key === 'createRadialGradient')
          return () => {
            const ink = { hue: '', addColorStop: (_at: number, colour: string) => (ink.hue = colour.replace(/,[^,]*$/, '')) }
            return ink
          }
        return () => {}
      },
      set: (target, key: string, value) => ((target[key] = value), true),
    }) as unknown as CanvasRenderingContext2D
    const mapX = Float32Array.from({ length: n }, (_, i) => 100 + i * 200)
    const mapY = new Float32Array(n).fill(100)
    const figure = {
      nebula: 0, galaxy: 0, mapX, mapY, star: Int32Array.from({ length: n }, (_, i) => i), mag: new Float32Array(n), kind: new Uint8Array(n),
      segments: Uint16Array.from(Array.from({ length: n - 1 }, (_, i) => [i, i + 1]).flat()), segKind: new Uint8Array(n - 1), tethers: new Uint16Array(0),
      topicName: '', name: '', latin: '', x0: 100, y0: 100, x1: 100 + (n - 1) * 200, y1: 100,
    }
    const scene = { count: n, state: Uint8Array.from(state), progress: Float32Array.from(state, (s) => (s === STATE_IN_PROGRESS ? 0.5 : 0)), nebula: new Int16Array(n), figures: [figure], nebulae: [{}] } as unknown as SceneData
    const frame = {
      viewport: { width: 800, height: 600 }, x: mapX, y: mapY, scale: 1, ox: 0, oy: 0, starPx: 40, glyphSize: 40, sharpness: Float32Array.from([1]), starAlpha: new Float32Array(n).fill(1), galaxyShift: new Float32Array(1),
      attention: { time: 0, still: false, draws: [], live: [], ...(ignitions ? { ignitions } : {}) },
    } as unknown as SceneFrame
    drawFigures(ctx, scene, frame, FLAT_INK, () => 1, undefined, { box: 40, dpr: 1, reach: () => 12 })
    const share = (spans: [number, number][], leg: number) => {
      const [x0, x1] = [100 + leg * 200, 300 + leg * 200]
      let most = 0
      for (const [a, b] of spans) if (a >= x0 - 1 && b <= x1 + 1) most = Math.max(most, b - x0)
      return most
    }
    return Array.from({ length: n - 1 }, (_, leg) => share(gold, leg))
  }

  it('drawn: the leg into a lit star is gold with an unlearned star before it, and the leg out of it to an unlearned one is not', () => {
    const gold = goldOf([STATE_READY, STATE_LIT, STATE_READY])
    expect(gold[0]).toBeGreaterThan(150)
    expect(gold[1]).toBe(0)
  })

  it('drawn at rest: from a lit star towards one in progress, gold as far as that one has got; not from an unlit star', () => {
    const [half, further] = goldOf([STATE_LIT, STATE_IN_PROGRESS, STATE_IN_PROGRESS])
    expect(half).toBeGreaterThan(60)
    expect(half).toBeLessThan(140)
    expect(further).toBe(0)
  })

  const lighting = (previous: number, started: boolean) => (ms: number) => goldOf([previous, ms < SPEC.peak && started ? STATE_IN_PROGRESS : STATE_LIT, STATE_READY], [{ star: 1, ms, from: started ? 0.5 : 0, started }])[0]

  it('drawn while the star lights up with an unlit star before it: grey until it has its shape, then gold bit by bit from that star', () => {
    const at = lighting(STATE_READY, true)
    expect(at(SPEC.peak)).toBe(0)
    expect(at(SPEC.line[0])).toBe(0)
    const half = at((SPEC.line[0] + SPEC.line[1]) / 2)
    expect(half).toBeGreaterThan(60)
    expect(half).toBeLessThan(140)
    expect(at(SPEC.line[1])).toBeGreaterThan(150)
  })

  it('drawn while the star lights up with a lit star before it: the gold already there stays, and goes on to the end from where it was', () => {
    const at = lighting(STATE_LIT, true)
    const rest = goldOf([STATE_LIT, STATE_IN_PROGRESS, STATE_READY])[0]
    let last = 0
    for (let ms = 0; ms <= SPEC.line[1]; ms += 20) {
      const now = at(ms)
      if (ms <= SPEC.line[0]) expect(now, `at ${ms}`).toBeCloseTo(rest, 3) // through the moment it is told lit, too
      expect(now, `at ${ms}`).toBeGreaterThanOrEqual(last)
      if (last > 0) expect(now - last, `at ${ms}`).toBeLessThan(12)
      last = now
    }
    expect(last).toBeGreaterThan(150)
  })

  it('a star lit without having been started had no gold on its leg: it is filled from the lit star before', () => {
    const at = lighting(STATE_LIT, false)
    expect(at(SPEC.peak)).toBe(0)
    expect(at(SPEC.line[1])).toBeGreaterThan(150)
  })
})

describe('the map lighting a star up', () => {
  beforeEach(async () => {
    vi.stubGlobal('Path2D', class {})
    await i18n.changeLanguage('en')
  })
  afterEach(() => vi.unstubAllGlobals())

  /** A math constellation of at least three stars, its first two not lit (the second in progress), and the same with the second lit. */
  function sky() {
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
    const nebulaId = map.nebulae.map((n) => n.topicId).find((id) => map.stars.filter((s) => s.nebulaId === id).length >= 3 && id.startsWith('math-'))!
    const own = orderedStars(map).filter((s) => s.nebulaId === nebulaId)
    const make = (lit: string[]): StarMap => ({
      ...map,
      stars: map.stars.map((s) =>
        s.nebulaId !== nebulaId ? s : { ...s, recommendation: null, unlitPrerequisiteIds: [], state: lit.includes(s.unitId) ? ('lit' as const) : s.unitId === own[1].unitId ? ('in_progress' as const) : ('ready' as const), progress: lit.includes(s.unitId) ? 1 : s.unitId === own[1].unitId ? 0.6 : 0 },
      ),
    })
    return { nebulaId, own, unit: own[1].unitId, before: make([]), after: make([own[1].unitId]), make }
  }

  function engineOn(map: StarMap, nebulaId: string | null, reducedMotion = false) {
    const renderer = recordingRenderer()
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
    engine.setViewport(1440, 900, 1, { top: 76, bottom: 110 })
    engine.setData(map, { layer: 'map' })
    clock.advance(1000)
    if (nebulaId) engine.focusRegion(nebulaId)
    clock.advance(4000)
    return { engine, clock, attention: () => renderer.last().attention!, renderer }
  }

  it('starts from the progress it really had, and being told it is lit neither restarts nor doubles it', () => {
    const { nebulaId, unit, before, after } = sky()
    const s = engineOn(before, nebulaId)
    const start = s.clock.now() + 200
    s.engine.ignite(unit, start)
    s.clock.advance(100)
    expect(s.attention().ignitions).toHaveLength(1)
    expect(s.attention().ignitions![0].from).toBeCloseTo(0.6)
    expect(s.attention().ignitions![0].ms).toBeLessThan(0)
    expect(s.attention().live).not.toContain('flow') // the light along the route keeps away from the start
    s.clock.advance(100 + SPEC.peak)
    s.engine.setData(after, { layer: 'map' })
    s.clock.advance(17)
    expect(s.attention().ignitions).toHaveLength(1)
    expect(s.attention().ignitions![0].ms).toBeCloseTo(s.clock.now() - start, 0)
    expect(s.attention().ignitions![0].from).toBeCloseTo(0.6)
    s.clock.advance(igniteMs('star'))
    expect(s.attention().ignitions ?? []).toEqual([])
    s.clock.advance(4000)
    expect(s.attention().live).toContain('flow')
    s.engine.destroy()
  })

  it('plays a lighting through while paused (the tree covers the canvas, #983), and then holds still', () => {
    const { nebulaId, unit, before } = sky()
    const s = engineOn(before, nebulaId)
    s.engine.setPaused(true)
    s.engine.ignite(unit, s.clock.now())
    s.clock.advance(SPEC.peak)
    expect(s.attention().ignitions).toHaveLength(1)
    expect(s.attention().ignitions![0].ms).toBeGreaterThan(0)
    s.clock.advance(igniteMs('star'))
    expect(s.attention().ignitions ?? []).toEqual([])
    const count = s.renderer.frames.length
    s.clock.advance(3000)
    expect(s.renderer.frames.length).toBe(count)
    s.engine.destroy()
  })

  it('called off, the star is as it was; a star already lit, or reduced motion, plays nothing', () => {
    const { nebulaId, own, unit, before, make } = sky()
    const s = engineOn(before, nebulaId)
    s.engine.ignite(unit, s.clock.now())
    s.clock.advance(100)
    s.engine.ignite(unit, null)
    s.clock.advance(17)
    expect(s.attention().ignitions ?? []).toEqual([])
    s.engine.destroy()

    const lit = engineOn(make([own[0].unitId]), nebulaId)
    lit.engine.ignite(own[0].unitId, lit.clock.now())
    lit.clock.advance(17)
    expect(lit.attention().ignitions ?? []).toEqual([])
    lit.engine.destroy()

    const still = engineOn(before, nebulaId, true)
    still.engine.ignite(unit, still.clock.now())
    still.clock.advance(17)
    expect(still.attention().ignitions ?? []).toEqual([])
    still.engine.destroy()
  })

  it('a star lit elsewhere, with nobody timing it, turns gold at once with its count: from the brightest moment', () => {
    const { nebulaId, before, after } = sky()
    const s = engineOn(before, nebulaId)
    s.engine.setData(after, { layer: 'map' })
    s.clock.advance(17)
    expect(s.attention().ignitions![0].ms).toBeGreaterThanOrEqual(SPEC.peak)
    expect(s.attention().ignitions![0].ms).toBeLessThan(SPEC.peak + 40)
    expect(s.attention().ignitions![0].from).toBeCloseTo(0.6) // where the gold on its leg goes on from
    expect(s.attention().ignitions![0].started).toBe(true)
    s.engine.destroy()
  })

  it('the constellation learned whole is traced only after its last star has lit up', () => {
    const { nebulaId, own, unit, make } = sky()
    const others = own.filter((star) => star.unitId !== unit).map((star) => star.unitId)
    const s = engineOn(make(others), nebulaId)
    s.engine.ignite(unit, s.clock.now())
    s.clock.advance(SPEC.peak)
    s.engine.setData(make([...others, unit]), { layer: 'map' })
    s.clock.advance(17)
    expect(s.attention().draws).toHaveLength(1)
    expect(s.attention().draws[0].ms).toBeLessThan(0)
    s.clock.advance(igniteMs('star'))
    expect(s.attention().draws[0].ms).toBeGreaterThan(0)
    s.engine.destroy()
  })

  it('the halo of the star to learn next leaves the star just lit and comes up on the next with the line', () => {
    const { nebulaId, unit, before, after } = sky()
    const s = engineOn(before, nebulaId)
    const first = s.attention().breathe
    s.engine.ignite(unit, s.clock.now())
    s.clock.advance(SPEC.peak)
    expect(s.attention().breatheShare).toBeLessThan(0.05)
    s.engine.setData(after, { layer: 'map' })
    s.clock.advance(17)
    expect(s.attention().breathe).not.toBe(first)
    expect(s.attention().breatheShare).toBe(0)
    s.clock.advance(igniteMs('star'))
    expect(s.attention().breatheShare).toBe(1)
    s.engine.destroy()
  })

  it('the names already up stay up when the star is told lit: none comes in again from nothing', () => {
    const { nebulaId, own, before, after } = sky()
    const counter = { drawImage: 0, filterSets: 0, texts: [] }
    const renderer = createCanvas2DRenderer(fakeCanvas(counter), { createCanvas: (w, h) => fakeCanvas(counter, w, h) })!
    const clock = fakeClock()
    const engine = new StarMapEngine({ renderer, theme: THEME, reducedMotion: false, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
    engine.setViewport(1440, 900, 1, { top: 76, bottom: 110 })
    engine.setData(before, { layer: 'map' })
    clock.advance(1000)
    engine.focusRegion(nebulaId)
    clock.advance(4000)
    const other = orderedStars(before).findIndex((star) => star.unitId === own[0].unitId)
    const shown = () => renderer.stats.starNames?.find((box) => box.star === other)?.alpha ?? 0
    const full = shown()
    expect(full).toBeGreaterThan(0.9)
    engine.setData(after, { layer: 'map' })
    clock.advance(17)
    expect(shown()).toBeCloseTo(full, 2)
    engine.destroy()
  })

  it('on the overview, a header that gets shorter meanwhile slides the star over instead of hopping it', () => {
    const { nebulaId, unit, before, after } = sky()
    const jumpOf = (lighting: boolean) => {
      const s = engineOn(before, null)
      // The carousel stands on the constellation whose star is waiting (#908), as the page has it.
      s.engine.standOnWaiting(nebulaId, false)
      s.clock.advance(4000)
      const i = orderedStars(before).findIndex((star) => star.unitId === unit)
      const y = () => s.renderer.last().y[i]
      if (lighting) s.engine.ignite(unit, s.clock.now())
      s.clock.advance(SPEC.peak)
      if (lighting) s.engine.setData(after, { layer: 'map' })
      const from = y()
      s.engine.setViewport(1440, 900, 1, { top: 46, bottom: 110 })
      s.clock.advance(17)
      const first = Math.abs(y() - from)
      s.clock.advance(1000)
      const whole = Math.abs(y() - from)
      s.engine.destroy()
      return { first, whole }
    }
    const plain = jumpOf(false)
    expect(plain.whole).toBeGreaterThan(3) // this framing does follow the header
    const lit = jumpOf(true)
    expect(lit.whole).toBeCloseTo(plain.whole, 1)
    expect(lit.first).toBeLessThan(lit.whole / 4)
  })
})

describe('the ring starts from the real progress', () => {
  const star = (progress: number, lessonCount: number) => ({ progress, chapter: { lessonCount } }) as Parameters<typeof progressBefore>[0]
  it('as last drawn on this page; else all but the last lesson; a single lesson from empty', () => {
    expect(progressBefore(star(1, 4), 0.25)).toBe(0.25)
    expect(progressBefore(star(1, 4))).toBe(0.75)
    expect(progressBefore(star(1, 1))).toBe(0)
    expect(progressBefore(star(0.5, 4))).toBe(0.5)
    expect(progressBefore(star(1, 4), 0)).toBe(0) // not started, then lit
  })

  it('the star held for its moment is drawn with that progress', () => {
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
    const lit = map.stars.find((s) => s.state === 'lit')!
    const held = presentHeld(map, new Set([lit.unitId]), new Set(), () => 0.3).stars.find((s) => s.unitId === lit.unitId)!
    expect(held).toMatchObject({ state: 'in_progress', progress: 0.3 })
  })
})
