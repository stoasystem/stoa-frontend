/**
 * The camera of a landing and its plans (`landing/camera.ts`): where everything
 * is at any moment, as pure functions of the clocks.
 */
import { describe, expect, it } from 'vitest'
import { atHome, atSubject, camera, planHurry, planIn, planOut, type Clocks, type Place } from '@/features/solarSystem/landing/camera'
import { LANDS } from '@/features/solarSystem/landing/lands'
import { SUBJECT_PLANET } from '@/features/solarSystem/subjectPlanet'
import { LANDING_ROLES, type FilmPlan } from '@/motion'

const wide: Place = { width: 1440, height: 900, phone: false, start: { x: 1100, y: 500, r: 36 }, horizon: { cx: 720, cy: 4000, r: 3180, rise: 64 }, roll: 14 }
const phone: Place = { width: 390, height: 844, phone: true, start: { x: 290, y: 470, r: 18 }, horizon: { cx: 195, cy: 2800, r: 2030, rise: 50 }, roll: 14 }
const modes = Object.entries(LANDING_ROLES)
const end = (plan: FilmPlan<Clocks>) => plan.clocks(plan.length)
const moments = (plan: FilmPlan<Clocks>) => Array.from({ length: Math.ceil(plan.length / 16) + 1 }, (_, i) => plan.clocks(Math.min(plan.length, i * 16)))

describe.each([['wide', wide], ['on a phone', phone]])('the camera, %s', (_, place) => {
  it.each(modes)('starts with the planet as the home has it, and ends with the one of the page (%s)', (_name, times) => {
    const first = camera(place, times, atHome)
    expect(first).toMatchObject({ cx: place.start.x, grown: 1, down: 0, up: 0, roll: 0 })
    expect(first.cy).toBeCloseTo(place.start.y)
    const last = camera(place, times, atSubject(times))
    expect(last.size).toBeCloseTo(1, 10)
    expect([last.cx, last.cy, last.top]).toEqual([expect.closeTo(place.horizon.cx), expect.closeTo(place.horizon.cy), expect.closeTo(place.horizon.cy - place.horizon.r)])
    expect(last.up).toBe(1)
    expect(last.roll).toBe(place.roll)
  })

  it.each(modes)('never jumps: neither its place nor its size, from one frame to the next (%s)', (_name, times) => {
    const poses = moments(planIn(times, atHome, true)).map((clocks) => camera(place, times, clocks))
    for (let i = 1; i < poses.length; i += 1) {
      expect(Math.abs(poses[i].top - poses[i - 1].top)).toBeLessThan(place.height * 0.13)
      expect(poses[i].size / poses[i - 1].size).toBeGreaterThan(0.999)
      expect(poses[i].size / poses[i - 1].size).toBeLessThan(1.5)
    }
  })
})

describe('the plans', () => {
  it('wait on the ground, the view level and no sky, while the page is not there', () => {
    const times = LANDING_ROLES.full
    const held = camera(wide, times, end(planIn(times, atHome, false)))
    expect(held.size).toBeCloseTo(1, 10)
    expect(held.up).toBe(0)
    expect(held.sky).toBeLessThan(times.light)
    const on = end(planIn(times, { ...held, skySince: 1 }, true))
    expect(on).toMatchObject({ tilt: times.end, sky: times.end })
  })

  it('go back from wherever they are, without a jump, to the home', () => {
    const times = LANDING_ROLES.full
    for (const at of [200, 500, 900, 1500]) {
      const now = planIn(times, atHome, true).clocks(at)
      const back = planOut(times, now, true, { speed: 1.7, from: 1 })
      expect(back.clocks(0)).toMatchObject({ tilt: now.tilt, sky: now.sky })
      const clocks = moments(back)
      for (let i = 1; i < clocks.length; i += 1) expect(Math.abs(clocks[i].fly - clocks[i - 1].fly)).toBeLessThan(40)
      expect(end(back)).toMatchObject({ fly: 0, tilt: 0, sky: 0 })
    }
  })

  it('stay on the ground on the way back while the home is not there', () => {
    const times = LANDING_ROLES.back
    expect(end(planOut(times, atSubject(times), false))).toMatchObject({ fly: times.fly, tilt: 0 })
  })

  it('run out at once in a hurry, either way', () => {
    const times = LANDING_ROLES.full
    const now = planIn(times, atHome, true).clocks(300)
    const on = planHurry(times, now, 1, true)
    expect(on.length).toBeLessThan(200)
    expect(camera(wide, times, end(on))).toMatchObject({ up: 1, sky: times.end })
    expect(end(planHurry(times, now, 0, true))).toMatchObject({ fly: 0, tilt: 0, sky: 0 })
  })

  it('take less time from the second time on', () => {
    const length = (mode: keyof typeof LANDING_ROLES) => planIn(LANDING_ROLES[mode], atHome, true).length
    expect(length('short')).toBeLessThan(length('full') / 2)
  })
})

it('has a ground for the planet of every subject that has one', () => {
  for (const body of Object.values(SUBJECT_PLANET)) expect(LANDS).toHaveProperty(body)
})
