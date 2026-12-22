/* How the lighthouses' routes are flown between the planets (stoa-frontend#869), on the preview's own map: maths, year 9, with gaps. */
import { describe, expect, it } from 'vitest'
import type { OrbitNode, OrbitStage, Point } from '@/features/starmap/fold/orbitLayout'
import { clearOf, lighthousePaths, nameBoxOf } from '@/features/starmap/lighthouse/lighthousePaths'
import { PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import seen from '../fixtures/lighthouseStage869.json'

const pointsOf = (d: string): Point[] => d.slice(1).split('L').map((pair) => pair.split(' ').map(Number)).map(([x, y]) => ({ x, y }))
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

const [FORK, TRIG, SINE, VECTORS] = ['math-triangles-proof', 'math-circles-similarity-trig', 'math-trig-functions', 'math-vectors']
const TO_SINE: RouteStep[] = [{ from: '@foundations', to: FORK }, { from: FORK, to: TRIG }, { from: TRIG, to: SINE }]
const TO_VECTORS: RouteStep[] = [{ from: '@foundations', to: FORK }, { from: FORK, to: VECTORS }]

function flown(size: 'wide' | 'phone', steps: readonly RouteStep[]) {
  const nodes = seen[size].nodes as OrbitNode[]
  const at = new Map(seen[size].at as unknown as [string, Point][])
  return { steps, nodes, at, paths: lighthousePaths(steps, nodes, at, seen[size].stage as OrbitStage) }
}

describe('the lines of the lighthouses’ routes', () => {
  it.each([
    ['wide', 'one lighthouse', TO_SINE],
    ['wide', 'two', [...TO_SINE, ...TO_VECTORS]],
    ['phone', 'one lighthouse', TO_SINE],
    ['phone', 'two', [...TO_SINE, ...TO_VECTORS]],
  ] as const)('on %s, %s: a planet’s radius clear of every planet off the route, over none of their names', (size, _, route) => {
    const { steps, nodes, at, paths } = flown(size, route)
    const on = new Set(steps.flatMap((step) => [step.from, step.to]))
    const off = nodes.filter((node) => !on.has(node.id))
    expect(off.length).toBeGreaterThan(10)
    for (const [key, d] of paths) {
      const line = pointsOf(d)
      for (const node of off) {
        const c = at.get(node.id)!
        expect(Math.min(...line.map((p) => far(p, c))), `${key} by ${node.id}`).toBeGreaterThanOrEqual(clearOf(node))
        const box = nameBoxOf(node, c)
        expect(line.filter((p) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom), `${key} over the name of ${node.id}`).toEqual([])
      }
    }
  })

  it.each(['wide', 'phone'] as const)('on %s, comes in to each planet without swinging past and back', (size) => {
    const { steps, at, paths } = flown(size, [...TO_SINE, ...TO_VECTORS])
    for (const step of steps) {
      const line = pointsOf(paths.get(`${step.from}>${step.to}`)!)
      const goal = at.get(step.to)!
      // Over its last stretch it only ever comes nearer.
      const stretch = line.slice(-8).map((p) => far(p, goal))
      for (let i = 1; i < stretch.length; i += 1) expect(stretch[i], `${step.from}>${step.to}`).toBeLessThan(stretch[i - 1])
    }
  })

  it.each(['wide', 'phone'] as const)('on %s, flies a step two lighthouses share once, and keeps the lines apart from where they part', (size) => {
    const { nodes, at, paths } = flown(size, [...TO_SINE, ...TO_VECTORS])
    expect([...paths.keys()].sort()).toEqual([`@foundations>${FORK}`, `${TRIG}>${SINE}`, `${FORK}>${TRIG}`, `${FORK}>${VECTORS}`].sort())
    const fork = at.get(FORK)!
    const r = nodes.find((node) => node.id === FORK)!.r
    const [one, other] = [TRIG, VECTORS].map((to) => pointsOf(paths.get(`${FORK}>${to}`)!))
    for (const p of one.filter((point) => far(point, fork) > r + 24)) expect(Math.min(...other.map((q) => far(p, q)))).toBeGreaterThan(11)
  })

  it('lifts off from the ground when there is nothing to start from', () => {
    const node = { id: 'a', x: 0, y: 0, from: null, band: 'view' as const, r: 20, name: { width: 60, height: 20 } }
    const paths = lighthousePaths([{ from: PLANET, to: 'a' }], [node], new Map([['a', { x: 300, y: 200 }]]), { width: 600, height: 500, left: 10, right: 10, station: null })
    const line = pointsOf(paths.get(`${PLANET}>a`)!)
    expect(line[0].y).toBe(500)
    expect(far(line[line.length - 1], { x: 300, y: 200 })).toBeCloseTo(25, 0)
  })
})
