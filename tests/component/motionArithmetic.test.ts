/** The arithmetic of `src/motion`: the spring, the drag's rules and the shape between two rectangles. */
import { describe, expect, it } from 'vitest'
import { dismisses, offsetFor, pullFor, releaseSpeed, trackSample, type DragSample } from '@/motion/drag'
import { stepSpring } from '@/motion/progress'
import { MOTION_ROLES, type Spring } from '@/motion/roles'
import { growthAt, growthFrom, partsAt, presence } from '@/motion/shape'

const { sheet, surface } = MOTION_ROLES
const FRAME = 1000 / 60

function run(from: number, goal: number, spring: Spring, velocity = 0, frame = FRAME) {
  let state = { value: from, velocity, arrived: false }
  const values: number[] = []
  while (!state.arrived && values.length < 200) {
    state = stepSpring(state.value, state.velocity, goal, spring, frame)
    values.push(state.value)
  }
  return { values, ms: values.length * frame }
}

describe('the spring', () => {
  it('closes in about 200 ms and opens in about --motion-sheet, never past the goal', () => {
    for (const role of [sheet, surface]) {
      const close = run(1, 0, role.close)
      expect(close.ms).toBeGreaterThan(150)
      expect(close.ms).toBeLessThan(240)
      expect(Math.min(...close.values)).toBe(0)
      const open = run(0, 1, role.open)
      expect(open.ms).toBeGreaterThan(280)
      expect(open.ms).toBeLessThan(440)
      expect(Math.max(...open.values)).toBe(1)
    }
  })

  it('takes the same way at any frame rate', () => {
    const at = (frame: number) => {
      let state = { value: 0, velocity: 0, arrived: false }
      for (let ms = 0; ms < 96; ms += frame) state = stepSpring(state.value, state.velocity, 1, sheet.open, frame)
      return state.value
    }
    expect(at(8)).toBeCloseTo(at(48), 5)
  })

  it('turned round, first goes on with the speed it had', () => {
    const next = stepSpring(0.5, 0.004, 0, sheet.close, 4)
    expect(next.value).toBeGreaterThan(0.5)
    expect(next.velocity).toBeLessThan(0.004)
    expect(run(0.5, 0, sheet.close, 0.004).values.slice(-1)).toEqual([0])
  })

  it('is there at once when it is there already', () => {
    expect(stepSpring(1, 0.2, 1, sheet.open, 16)).toEqual({ value: 1, velocity: 0, arrived: true })
  })
})

describe('the drag', () => {
  const rules = sheet.drag

  it('follows the finger down to its origin, and gives less and less upwards', () => {
    expect(offsetFor(120, 500, rules.give)).toBe(120)
    expect(offsetFor(900, 500, rules.give)).toBe(500)
    const near = offsetFor(-40, 500, rules.give)
    const far = offsetFor(-400, 500, rules.give)
    expect(near).toBeGreaterThan(-40)
    expect(far).toBeLessThan(near)
    expect(far).toBeGreaterThan(-rules.give)
    expect(offsetFor(-400, 500, 0)).toBe(0)
  })

  it('caught anywhere, stays where it is', () => {
    for (const offset of [0, 37, 300, -5, -30]) {
      expect(offsetFor(pullFor(offset, rules.give), 500, rules.give)).toBeCloseTo(offset, 6)
    }
  })

  it('reads the speed of the last moments only, and none after a rest', () => {
    let samples: DragSample[] = [{ at: 0, offset: 0 }]
    for (const [at, offset] of [[50, 100], [200, 100], [240, 110], [270, 140]] as const) {
      samples = trackSample(samples, { at, offset }, rules.restMs)
    }
    expect(releaseSpeed(samples, 280, rules.restMs)).toBeCloseTo(40 / 70, 5)
    expect(releaseSpeed(samples, 270 + rules.restMs + 1, rules.restMs)).toBe(0)
    expect(releaseSpeed([{ at: 0, offset: 0 }], 10, rules.restMs)).toBe(0)
  })

  it('closes past a quarter of the height or on a flick down, and a flick up keeps it', () => {
    const at = (offset: number, speed: number, moved = 100) => dismisses({ offset, speed, moved, height: 600 }, rules)
    expect(at(150, 0)).toBe(false)
    expect(at(151, 0)).toBe(true)
    expect(at(40, 0.41)).toBe(true)
    expect(at(40, 0.4)).toBe(false)
    expect(at(300, -0.5)).toBe(false)
    // A jittery tap.
    expect(at(6, 2, 6)).toBe(false)
  })
})

describe('the shape between two rectangles', () => {
  it('with only its top on the way lets the shadow below out early, and beside it at the very end, so no corner up there is square', () => {
    // As wide as its origin, over it: only the top has a way to go.
    const growth = growthFrom({
      surface: { left: 320, top: 80, width: 640, height: 698 },
      origin: { left: 320, top: 732, width: 640, height: 46 },
      viewport: { width: 1280, height: 800 },
      grows: 'rect',
      radius: 20,
      originRadius: 23,
    })!
    for (const progress of [0.3, 0.6, 0.9]) {
      const [top, right, bottom, left] = growthAt(growth, progress).clipPath.slice('inset('.length).split(' ').map(Number.parseFloat)
      expect([right, left].map(Math.abs)).toEqual([0, 0])
      // The top edge is where the motion has it, not ahead of it.
      expect(top).toBeCloseTo(652 * (1 - progress), 6)
      expect(bottom).toBeLessThan(-2)
    }
    expect(growthAt(growth, 0.6).clipPath).toMatch(/ -40px \S+ round/)
    expect(growthAt(growth, 1).clipPath).toBe('inset(-40px -40px -40px -40px round 60px 60px 60px 60px)')
  })

  const viewport = { width: 390, height: 844 }
  const box = { left: 0, top: 236, width: 390, height: 608 }
  const dock = { left: 12, top: 764, width: 366, height: 46 }
  const from = (origin: typeof dock | null, grows: 'edge' | 'rect' = 'edge') =>
    growthFrom({ surface: box, origin, viewport, grows, radius: 20, originRadius: 23 })

  it('starts as the origin and ends as the surface', () => {
    const growth = from(dock)!
    expect(growth.inset).toEqual({ top: 528, right: 12, bottom: 34, left: 12 })
    expect(growthAt(growth, 0).clipPath).toBe('inset(528px 12px 34px 12px round 23px 23px 23px 23px)')
    expect(growthAt(growth, 1).clipPath).toBe('inset(0px 0px 0px 0px round 20px 20px 0px 0px)')
  })

  it('keeps an edge surface’s top edge one to one with the finger, past open too', () => {
    const growth = from(dock)!
    expect(growthAt(growth, 0.75).clipPath).toMatch(/^inset\(132px /)
    expect(growthAt(growth, 1 + 30 / 528).top).toBeCloseTo(-30, 6)
  })

  it('carries a floating surface to an origin outside it', () => {
    const dialog = { left: 45, top: 300, width: 300, height: 200 }
    const button = { left: 20, top: 700, width: 100, height: 40 }
    const growth = growthFrom({ surface: dialog, origin: button, viewport, grows: 'rect', radius: 8, originRadius: 10 })!
    const start = growthAt(growth, 0)
    // The clipped piece, carried, lies exactly on the button.
    expect(dialog.left + growth.inset.left + start.carry.x).toBe(20)
    expect(dialog.top + growth.inset.top + start.carry.y).toBe(700)
    expect(dialog.width - growth.inset.left - growth.inset.right).toBe(100)
    const end = growthAt(growth, 1)
    expect(Math.abs(end.carry.x) + Math.abs(end.carry.y)).toBe(0)
    // Open, the clip leaves room for the surface's shadow.
    expect(end.clipPath).toMatch(/^inset\(-40px -40px -40px -40px /)
  })

  it('has no way from an origin that is gone, off the screen, or out of an edge surface’s reach', () => {
    expect(from(null)).toBeNull()
    expect(from({ ...dock, width: 0 })).toBeNull()
    expect(from({ ...dock, top: 900 })).toBeNull()
    expect(from({ ...dock, left: -400 })).toBeNull()
    expect(from({ left: 300, top: 10, width: 60, height: 40 })).toBeNull()
    expect(from({ left: 300, top: 10, width: 60, height: 40 }, 'rect')).not.toBeNull()
  })

  it('shows a header only once there is room for it, its ground before its words', () => {
    const parts = (risen: number) => partsAt(528 - risen, risen, 60)
    expect(parts(60).edge).toMatchObject({ ground: 0, words: 0 })
    expect(parts(102).edge.ground).toBe(1)
    expect(parts(102).edge.words).toBeLessThan(0.05)
    expect(parts(528)).toEqual({ edge: { y: 0, ground: 1, words: 1 }, end: 0, start: 0 })
  })

  it('gives way to the real origin only on the way home', () => {
    expect(presence(0, { anchored: true, homeward: false })).toBe(1)
    expect(presence(0, { anchored: true, homeward: true })).toBe(0)
    expect(presence(0.2, { anchored: true, homeward: true })).toBe(1)
    expect(presence(0, { anchored: false, homeward: false })).toBe(0)
  })
})
