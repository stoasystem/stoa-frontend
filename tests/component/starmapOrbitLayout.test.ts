import { describe, expect, it } from 'vitest'
import { regionById, regionsInOrder } from '@/features/starmap/constellation/regions'
import { foldTree } from '@/features/starmap/fold/foldTree'
import { ORBIT, orbitLayout, type OrbitNode, type OrbitStage } from '@/features/starmap/fold/orbitLayout'
import { tableNeeds } from '@/features/starmap/routes/routeOrder'

const node = (id: string, from: string | null = null, extra: Partial<OrbitNode> = {}): OrbitNode => ({
  id,
  from,
  band: 'view',
  r: 24,
  name: { width: 90, height: 20 },
  ...extra,
})
const stage = (extra: Partial<OrbitStage> = {}): OrbitStage => ({ width: 1000, height: 600, left: 76, right: 78, station: null, ...extra })
const boxOf = (n: OrbitNode, at: { x: number; y: number }) => ({ left: at.x - n.name.width / 2, right: at.x + n.name.width / 2, top: at.y - n.r, bottom: at.y + n.r + ORBIT.nameGap + n.name.height })

/** Which of the two is read first: the lower one, or on the same orbit the one further left. */
const isBefore = (a: { x: number; y: number }, b: { x: number; y: number }, orbit: (p: { x: number; y: number }) => number) => orbit(a) < orbit(b) || (orbit(a) === orbit(b) && a.x < b.x)
/** Which of the drawn orbits a planet stands on, from the ground up. */
const orbitOf = (orbits: readonly string[], width: number) => (p: { x: number; y: number }) => {
  const heights = orbits.map((d) => {
    const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number))
    const at = (p.x / width) * (points.length - 1)
    const [a, b] = [points[Math.floor(at)], points[Math.ceil(at)]]
    return a[1] + (b[1] - a[1]) * (at - Math.floor(at))
  })
  return heights.reduce((best, y, i) => (Math.abs(y - p.y) < Math.abs(heights[best] - p.y) ? i : best), 0)
}

const COURSES = ['math', 'physics', 'german', 'english'].flatMap((subjectId) => [1280, 390].map((width) => [subjectId, width] as const))
/** A whole course as laid out, and the middle of the room it has. */
function courseOf(subjectId: string, width: number) {
  const ids = regionsInOrder(subjectId).map((region) => region.regionId)
  const needs = (id: string) => tableNeeds(regionById(id)!)
  const tree = foldTree(ids.map((id) => ({ id, parent: needs(id)[0] ?? null })), () => 'view', false)
  const s = stage({ width, ...(width < 768 ? { left: 10, right: 62 } : {}) })
  const { at, orbits } = orbitLayout(tree.nodes.map((n) => node(n.id, n.from, { needs: needs(n.id) })), s)
  const on = orbitOf(orbits, width)
  /** Where the planets of each orbit stand across, the lowest orbit first. */
  const across = orbits.map((_, i) => ids.map((id) => at.get(id)!).filter((p) => on(p) === i).map((p) => p.x).sort((a, b) => a - b))
  return { ids, needs, at, on, across, middle: (s.left + width - s.right) / 2 }
}
const meanOf = (xs: readonly number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length

describe('the orbits over a subject', () => {
  it('climbs in the order given, and puts what builds on a planet on a higher orbit, the horizon over everything', () => {
    const nodes = [node('a'), node('b', 'a'), node('fog', null, { band: 'fog' }), node('c', 'b'), node('beyond', null, { band: 'horizon' })]
    const { at, orbits } = orbitLayout(nodes, stage())
    const on = orbitOf(orbits, 1000)
    // `fog` builds on nothing: beside `b`, to its right. The school year moves nothing.
    expect(['a', 'b', 'fog', 'c', 'beyond'].map((id) => on(at.get(id)!))).toEqual([0, 1, 1, 2, 3])
    expect(at.get('fog')!.x).toBeGreaterThan(at.get('b')!.x)
  })

  it('stands over everything it builds on, not only what it hangs from', () => {
    const nodes = [node('a'), node('b'), node('late', 'a', { needs: ['a', 'b'] })]
    const { at } = orbitLayout(nodes, stage())
    expect(at.get('late')!.y).toBeLessThan(at.get('a')!.y)
    expect(at.get('late')!.y).toBeLessThan(at.get('b')!.y)
  })

  it.each(COURSES)(
    '%s, %i wide: is read in the order it is learnt, and every prerequisite is on a lower orbit',
    (subjectId, width) => {
      const { ids, needs, at, on } = courseOf(subjectId, width)
      ids.forEach((id, i) => {
        for (const later of ids.slice(i + 1)) expect(isBefore(at.get(id)!, at.get(later)!, on), `${id} before ${later}`).toBe(true)
        for (const need of needs(id)) expect(at.get(id)!.y, `${need} under ${id}`).toBeLessThan(at.get(need)!.y)
      })
    },
  )

  it.each(COURSES)('%s, %i wide: every orbit is spread about the middle, and the climb is no slope (2026-12-29)', (subjectId, width) => {
    const { across, middle } = courseOf(subjectId, width)
    expect(across.some((orbit) => orbit.length > 2)).toBe(subjectId !== 'physics')
    for (const orbit of across) if (orbit.length > 2) expect(Math.abs(meanOf(orbit) - middle)).toBeLessThan(1)
    // The line drawn through the middles of the orbits: how far across it goes from the lowest to the highest.
    const half = (across.length - 1) / 2
    const lean = across.reduce((sum, orbit, i) => sum + (i - half) * meanOf(orbit), 0) / across.reduce((sum, _, i) => sum + (i - half) ** 2, 0)
    expect(Math.abs(lean * (across.length - 1))).toBeLessThan(ORBIT.swing)
  })

  it.each(COURSES)('%s, %i wide: orbits of one or two stand now left, now right of the middle, so they make no pole', (subjectId, width) => {
    const { across, middle } = courseOf(subjectId, width)
    const off = across.filter((orbit) => orbit.length < 3).map((orbit) => meanOf(orbit) - middle)
    off.forEach((by, i) => {
      expect(Math.abs(by)).toBeGreaterThan(0)
      expect(Math.abs(by)).toBeLessThanOrEqual(ORBIT.swing)
      // More than a planet's width between one and the next.
      if (i > 0) expect(Math.abs(by - off[i - 1])).toBeGreaterThan(48)
      if (i > 0) expect(Math.sign(by)).toBe(-Math.sign(off[i - 1]))
    })
  })

  it('keeps a few together in the middle, one alone right in it', () => {
    const middle = (76 + 1440 - 78) / 2
    const { at } = orbitLayout([node('a'), node('b', 'a')], stage({ width: 1440 }))
    for (const { x } of at.values()) expect(Math.abs(x - middle)).toBeLessThanOrEqual(ORBIT.swing)
    expect(orbitLayout([node('a')], stage({ width: 1440 })).at.get('a')!.x).toBe(middle)
    const three = orbitLayout([node('a'), node('b'), node('c')], stage({ width: 1440 })).at
    expect(['a', 'b', 'c'].map((id) => three.get(id)!.x)).toEqual([middle - ORBIT.step, middle, middle + ORBIT.step])
  })

  it('puts a horizon chapter across from what it builds on', () => {
    for (const under of ['a', 'b', 'c']) {
      const { at } = orbitLayout([node('a'), node('b'), node('c'), node('beyond', null, { band: 'horizon', needs: [under] })], stage())
      expect(at.get('beyond')!.x).toBeCloseTo(at.get(under)!.x)
    }
  })

  it.each([1360, 900, 375])('keeps every planet and name apart and inside a stage %i wide, higher when it must', (width) => {
    const nodes = Array.from({ length: 14 }, (_, i) => node(`n${i}`, i % 3 === 2 ? `n${i - 1}` : null))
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

  it('keeps a horizon chapter over what it builds on also where the stage is low, and lets it join the highest orbit where it can (#870)', () => {
    const nodes = (zone: string) => [node('a'), node('b', 'a'), node('c', 'b'), node('beyond', null, { band: 'horizon', needs: [zone] })]
    const low = stage({ height: 260 })
    expect(orbitLayout(nodes('c'), low).orbits).toHaveLength(4)
    expect(orbitLayout(nodes('b'), low).orbits).toHaveLength(3)
  })

  it('scrolled all the way up, no planet stands under the title and the way back in the top corners, and the middle stays in use', () => {
    const row = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => node(id))
    const middle = [node('a'), node('b', 'a'), node('c', 'b')]
    const corners = { left: 120, right: 300, depth: 128 }
    const low = stage({ height: 100 })
    const { at } = orbitLayout(row, { ...low, corners })
    const boxes = row.map((n) => boxOf(n, at.get(n.id)!))
    const inCorner = boxes.filter((box) => box.left < corners.left || box.right > low.width - corners.right)
    expect(inCorner.length).toBeGreaterThan(0)
    for (const box of inCorner) expect(box.top).toBeGreaterThanOrEqual(corners.depth)
    // Nothing near the corners: no room is taken for them.
    expect(orbitLayout(middle, { ...low, corners }).height).toBe(orbitLayout(middle, low).height)
  })

  it('has a place for every planet before the stage is measured: the tree is drawn at once (#859)', () => {
    const { at, height, orbits } = orbitLayout([node('a'), node('b', 'a'), node('c')], stage({ width: 0, height: 0 }))
    for (const { x, y } of at.values()) expect([x, y].every(Number.isFinite)).toBe(true)
    expect(Number.isFinite(height)).toBe(true)
    expect(orbits.join()).not.toContain('NaN')
  })
})
