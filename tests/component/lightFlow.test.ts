/*
 * The light along a route (src/motion/lightFlow.ts): the whole route once, then
 * only the hand-over to the stop at hand; done once there is none; stopped, it
 * comes in to the nearest stop at the speed it has; gone long enough, it starts over.
 */
import { describe, expect, it, vi } from 'vitest'
import { createLightFlow, drawRouteArrows, LIGHT_ROLES, measurePath, pathAt, pathBetween, type LightRoute } from '@/motion'

const FRAME = 1000 / 60
/** Four stops, the third leg with a corner. */
const legs: LightRoute['legs'] = [
  [{ x: 0, y: 0 }, { x: 100, y: 0 }],
  [{ x: 110, y: 0 }, { x: 200, y: 0 }],
  [{ x: 200, y: 10 }, { x: 200, y: 60 }, { x: 0, y: 60 }, { x: 0, y: 110 }],
]

function run(current: number) {
  const light = createLightFlow('guide')
  light.lay({ legs, current })
  let now = 0
  let going = true
  const trips: string[] = []
  let from = -1
  const step = (wanted: boolean, leave = false) => {
    now += FRAME
    going = light.step(now, wanted, leave)
    const { at, phase } = light.state
    if (phase === 'travel' && from < 0) from = at
    if (phase === 'catch' && from >= 0) {
      trips.push(`${from}>${at}`)
      from = -1
    }
  }
  return {
    light,
    trips,
    step,
    get going() {
      return going
    },
    for(ms: number, wanted = true, leave = false) {
      for (let t = 0; t < ms; t += FRAME) step(wanted, leave)
    },
    until(done: () => boolean, wanted = true) {
      for (let i = 0; i < 2000 && !done(); i += 1) step(wanted)
      expect(done()).toBe(true)
    },
    wait(ms: number) {
      now += ms
    },
  }
}

describe('createLightFlow', () => {
  it('runs the whole route once, then only hands over to the stop at hand', () => {
    const r = run(2)
    r.for(20_000)
    expect(r.trips.slice(0, 3)).toEqual(['0>1', '1>2', '2>3'])
    expect(r.trips.length).toBeGreaterThan(4)
    expect(new Set(r.trips.slice(3))).toEqual(new Set(['1>2']))
  })

  it('hands over from the first to the second when nothing is learned yet', () => {
    const r = run(0)
    r.for(15_000)
    expect(new Set(r.trips.slice(3))).toEqual(new Set(['0>1']))
  })

  it('with every stop done, runs once and asks for no more frames', () => {
    const r = run(-1)
    r.for(20_000)
    expect(r.trips).toEqual(['0>1', '1>2', '2>3'])
    expect(r.light.finished).toBe(true)
    expect(r.going).toBe(false)
    // Still looked at a minute later (nothing asked for frames meanwhile): it does not start again.
    r.wait(60_000)
    r.for(3000)
    expect(r.trips).toHaveLength(3)
  })

  it('sets off slowly, is fastest early on the way and slows into the stop', () => {
    const r = run(2)
    r.until(() => r.light.state.phase === 'travel')
    const speeds: number[] = []
    while (r.light.state.phase === 'travel') {
      speeds.push(r.light.state.v)
      r.step(true)
    }
    const top = speeds.indexOf(Math.max(...speeds))
    expect(top).toBeGreaterThan(0)
    expect(top).toBeLessThan(speeds.length / 2)
    expect(speeds[speeds.length - 1]).toBeLessThan(Math.max(...speeds) * 0.25)
  })

  it.each([
    ['before halfway, back to the stop it left', 0.12, 0],
    ['past halfway, on to the next', 0.6, 1],
  ])('stopped %s, without a jump', (_, x, stop) => {
    const r = run(2)
    r.until(() => r.light.state.phase === 'travel' && r.light.state.x > x)
    // Slow it down first where it would be too fast to turn back.
    const before = r.light.state
    r.step(false)
    const after = r.light.state
    expect(Math.abs(after.x - before.x)).toBeLessThan(0.15)
    let last = after.x
    while (r.light.state.phase === 'travel') {
      r.step(false)
      if (r.light.state.phase !== 'travel') break
      expect(Math.abs(r.light.state.x - last)).toBeLessThan(0.15)
      last = r.light.state.x
    }
    expect(r.light.state.phase).toBe('catch')
    if (before.v < LIGHT_ROLES.guide.pastTurning || stop === 1) expect(r.light.state.at).toBe(stop)
    r.for(4000, false)
    expect(r.light.state.phase).toBe('rest')
    expect(r.going).toBe(false)
  })

  it('turns back while it is still slow', () => {
    const r = run(2)
    r.until(() => r.light.state.phase === 'travel')
    expect(r.light.state.v).toBeLessThan(LIGHT_ROLES.guide.pastTurning)
    r.for(1500, false)
    expect(r.light.state).toMatchObject({ at: 0, phase: 'rest' })
  })

  it('wanted again soon, goes on from where it stopped; after a long while, over from the start', () => {
    const soon = run(2)
    soon.until(() => soon.light.state.at === 1 && soon.light.state.phase === 'travel' && soon.light.state.x > 0.6)
    soon.for(3000, false)
    expect(soon.light.state.at).toBe(2)
    soon.for(3000)
    expect(soon.trips.slice(0, 3)).toEqual(['0>1', '1>2', '2>3'])

    const late = run(2)
    late.for(20_000)
    const done = late.trips.length
    late.for(1500, false)
    late.wait(LIGHT_ROLES.guide.away + 1)
    late.for(6000)
    expect(late.trips.slice(done + 1).join() + late.trips[done]).toContain('0>1')
    expect(late.trips.slice(done)).toEqual(expect.arrayContaining(['0>1', '1>2', '2>3']))
  })

  it('fades as its route leaves', () => {
    const r = run(2)
    r.for(1200)
    expect(r.light.state.shown).toBeGreaterThan(0.95)
    const start = r.light.state.shown
    r.step(false, true)
    expect(r.light.state.shown).toBeGreaterThan(start * 0.6)
    r.for(1500, false, true)
    expect(r.light.state.shown).toBeLessThan(0.01)
  })

  it('draws only a route laid for this frame', () => {
    const r = run(2)
    r.for(900)
    const fill = vi.fn()
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, key) => (key === 'fill' || key === 'stroke' ? fill : key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : key in target ? target[key as string] : () => {}),
      set: (target, key, value) => Reflect.set(target, key, value),
    }) as unknown as CanvasRenderingContext2D
    const ink = { core: '#fff', glow: '#cde' }
    r.light.draw(ctx, { ink })
    expect(fill).toHaveBeenCalled()
    fill.mockClear()
    r.light.draw(ctx, { ink })
    expect(fill).not.toHaveBeenCalled()
  })
})

describe('the still version', () => {
  it('puts one arrow in the middle of each leg, pointing on', () => {
    const tips: { x: number; y: number }[][] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, key) =>
        key === 'beginPath' ? () => tips.push([]) : key === 'moveTo' || key === 'lineTo' ? (x: number, y: number) => tips[tips.length - 1].push({ x, y }) : key in target ? target[key as string] : () => {},
      set: (target, key, value) => Reflect.set(target, key, value),
    }) as unknown as CanvasRenderingContext2D
    drawRouteArrows(ctx, legs, () => '#fff')
    expect(tips).toHaveLength(3)
    // The first points right, the third, in the gap between two rows, left.
    expect(tips[0][1].x).toBeGreaterThan(tips[0][0].x)
    expect(tips[0][1].x).toBeCloseTo(51.6)
    expect(tips[2][1].x).toBeLessThan(tips[2][0].x)
    expect(tips[2][1].y).toBeCloseTo(60)
  })
})

describe('path', () => {
  it('measures, finds a point along it and cuts a piece out, corners kept', () => {
    const path = measurePath(legs[2])
    expect(path.total).toBe(300)
    expect(pathAt(path, 150)).toEqual({ x: 100, y: 60, ux: -1, uy: 0 })
    expect(pathBetween(path, 25, 275)).toEqual([{ x: 200, y: 35 }, { x: 200, y: 60 }, { x: 0, y: 60 }, { x: 0, y: 85 }])
  })
})
