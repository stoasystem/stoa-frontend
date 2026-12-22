import { describe, expect, it } from 'vitest'
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import { ORBIT, orbitLayout, type OrbitNode, type OrbitStage } from '@/features/starmap/fold/orbitLayout'

const node = (id: string, from: string | null = null, extra: Partial<OrbitNode> = {}): OrbitNode => ({
  id,
  x: 0,
  y: 0,
  from,
  band: 'view',
  r: 24,
  name: { width: 90, height: 20 },
  ...extra,
})
const stage = (extra: Partial<OrbitStage> = {}): OrbitStage => ({ width: 1000, height: 600, left: 76, right: 78, station: null, ...extra })
const ends = (d: string) => {
  const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number))
  return [points[0], points[points.length - 1]]
}
const boxOf = (n: OrbitNode, at: { x: number; y: number }) => ({ left: at.x - n.name.width / 2, right: at.x + n.name.width / 2, top: at.y - n.r, bottom: at.y + n.r + ORBIT.nameGap + n.name.height })

describe('the orbits over a subject', () => {
  it('puts what builds on a planet on a higher orbit, the fog over all in view, the horizon over everything', () => {
    const nodes = [node('a'), node('b', 'a'), node('c', 'b'), node('fog', null, { band: 'fog' }), node('beyond', null, { band: 'horizon' })]
    const { at } = orbitLayout(nodes, stage())
    const up = (id: string) => -at.get(id)!.y
    expect(up('b')).toBeGreaterThan(up('a'))
    expect(up('c')).toBeGreaterThan(up('b'))
    expect(up('fog')).toBeGreaterThan(up('c'))
    expect(up('beyond')).toBeGreaterThan(up('fog'))
  })

  it.each([1360, 900, 375])('keeps every planet and name apart and inside a stage %i wide, higher when it must', (width) => {
    const nodes = Array.from({ length: 14 }, (_, i) => node(`n${i}`, i % 3 === 2 ? `n${i - 1}` : null, { x: i }))
    const s = stage({ width, height: 420, ...(width < 768 ? { left: 10, right: 62 } : {}) })
    const { at, height, orbits } = orbitLayout(nodes, s)
    expect(height).toBeGreaterThanOrEqual(420)
    expect(orbits.length).toBeGreaterThan(1)
    const boxes = nodes.map((n) => ({ id: n.id, ...boxOf(n, at.get(n.id)!) }))
    for (const a of boxes) {
      expect(a.left).toBeGreaterThanOrEqual(s.left)
      expect(a.right).toBeLessThanOrEqual(width - s.right)
      expect(a.top).toBeGreaterThanOrEqual(0)
      expect(a.bottom).toBeLessThanOrEqual(height)
      for (const b of boxes) {
        if (a.id >= b.id) continue
        expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${a.id} over ${b.id}`).toBe(true)
      }
    }
  })

  it('flies from the Foundations station for what is folded away', () => {
    const nodes = [node('a', FOUNDATIONS)]
    const { routes, fly, height } = orbitLayout(nodes, stage({ station: { up: 45, r: 17, left: 17, right: 120 } }))
    const [from] = ends(routes.get('a')!)
    expect(Math.hypot(from[0] - 500, from[1] - (height - 28))).toBeLessThan(45)
    expect(fly(FOUNDATIONS, 'a')).toBe(routes.get('a'))
    // The station is the one place it can come from; with none drawn, it is the ground.
    expect(ends(orbitLayout(nodes, stage()).routes.get('a')!)[0][1]).toBe(600)
  })

  it('flies from the ground, or from the planet it builds on, and stops short of the one it reaches', () => {
    const nodes = [node('a'), node('b', 'a'), node('beyond', null, { band: 'horizon' })]
    const { at, routes, fly, height } = orbitLayout(nodes, stage())
    const [lift, land] = ends(routes.get('a')!)
    expect(lift[1]).toBe(height)
    expect(Math.hypot(land[0] - at.get('a')!.x, land[1] - at.get('a')!.y)).toBeGreaterThanOrEqual(24)
    const [from] = ends(routes.get('b')!)
    expect(Math.hypot(from[0] - at.get('a')!.x, from[1] - at.get('a')!.y)).toBeLessThan(60)
    // The horizon has no branch of its own; a lighthouse's route can still fly there.
    expect(routes.has('beyond')).toBe(false)
    expect(fly('b', 'beyond')).not.toBe('')
    expect(fly('a', 'b')).toBe(routes.get('b'))
  })
})
