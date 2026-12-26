/*
 * A subject's routes and the order along them (stoa-frontend#859): by the
 * course as it stands, no constellation has a number before one it needs.
 */
import { describe, expect, it } from 'vitest'
import { regionById, regionsOf, SUBJECT_CYCLE } from '@/features/starmap/constellation/regions'
import { PLANET } from '@/features/starmap/lighthouse/treeRoute'
import { ROUTE_BAR, routeBarHeight, routeBarRows, type RouteButton } from '@/features/starmap/routes/RouteBar'
import { allBefore, learningOrder, routesFrom, tableNeeds } from '@/features/starmap/routes/routeOrder'
import { orderConflicts, pathComesFrom, pathGoesOn, routesOf } from '@/features/starmap/routes/subjectRoutes'

const needs = (id: string) => tableNeeds(regionById(id)!)

describe('the routes of a subject', () => {
  it.each(SUBJECT_CYCLE)('%s: every constellation is on one route, and none is numbered before one it needs there', (subjectId) => {
    const routes = routesOf(subjectId)
    expect(routes.flatMap((route) => route.regionIds).sort()).toEqual(regionsOf(subjectId).map((region) => region.regionId).sort())
    let checked = 0
    for (const route of routes) {
      route.regionIds.forEach((id, i) => {
        for (const need of allBefore(id, needs)) {
          const at = route.regionIds.indexOf(need)
          if (at < 0) continue
          checked += 1
          expect(at, `${need} before ${id}`).toBeLessThan(i)
        }
      })
      expect(orderConflicts(route, needs)).toEqual([])
    }
    expect(checked).toBeGreaterThan(3)
  })

  it('are the sectors, in the course’s order; physics is one, and German’s vocabulary is with its words', () => {
    expect(routesOf('math').map((route) => [route.id, route.regionIds.length])).toEqual([['math-numbers', 8], ['math-algebra', 8], ['math-geometry', 10], ['math-data', 4]])
    expect(routesOf('english').map((route) => [route.id, route.regionIds.length])).toEqual([['english-language', 6], ['english-everyday', 6], ['english-out', 4], ['english-world', 4]])
    expect(routesOf('german').map((route) => [route.id, route.regionIds.length])).toEqual([['german-words', 3], ['german-sentences-spelling', 4], ['german-reading-literature', 4]])
    expect(routesOf('german')[0].regionIds).toEqual(['german-word-classes', 'german-verb-forms', 'german-vocabulary-language'])
    expect(routesOf('german')[0].nameKey).toBe('starmap:regions137.sectors.german-words')
    expect(routesOf('physics').map((route) => [route.id, route.nameKey, route.regionIds.length])).toEqual([['physics', null, 10]])
    expect(routesOf('chemistry')).toEqual([])
  })

  it('moves what the table gives too early behind what it needs', () => {
    expect(routesOf('english')[0].regionIds.slice(0, 3)).toEqual(['english-word-classes', 'english-sentences', 'english-verbs'])
    expect(routesOf('german')[1].regionIds.slice(-2)).toEqual(['german-sentence-parts', 'german-sentences'])
  })

  it('waits also for what is needed by way of another route', () => {
    const chain: Record<string, string[]> = { late: ['elsewhere'], elsewhere: ['early'], early: [] }
    expect(learningOrder(['late', 'early'], (id) => chain[id])).toEqual(['early', 'late'])
  })

  it('goes through a loop in the order given, and says what then stands the wrong way round', () => {
    const own = (regionId: string, also: string[]) => ({ regionId, subjectId: 'math', sector: 'math-data', sectorNameKey: 'x', parent: null, also })
    const loop = [own('a', ['b']), own('b', ['a']), own('c', ['b'])]
    const [route] = routesFrom(loop)
    expect(route.regionIds).toEqual(['a', 'b', 'c'])
    expect(orderConflicts(route, (id) => loop.find((one) => one.regionId === id)!.also)).toEqual([{ id: 'a', needs: 'b' }])
  })
})

describe('a lighthouse’s path over several routes', () => {
  const routeOf = (id: string) => id[0]
  const chain = (...ids: string[]) => ids.slice(1).map((to, i) => ({ from: ids[i], to }))

  it('goes on where it first leaves for what is not walked yet, else where it last left', () => {
    const steps = chain(PLANET, 'n1', 'a1', 'n2', 'g1')
    expect(pathGoesOn(steps, 'n', routeOf, () => false)).toBe('a')
    expect(pathGoesOn(steps, 'n', routeOf, (id) => ['n1', 'a1', 'n2'].includes(id))).toBe('g')
    expect(pathGoesOn(steps, 'n', routeOf, () => true)).toBe('g')
    expect(pathGoesOn(steps, 'g', routeOf, () => false)).toBeNull()
  })

  it('says which route comes first where that part is not walked yet', () => {
    const steps = chain(PLANET, 'g1', 'g2', 'a1', 'a2')
    expect(pathComesFrom(steps, 'a', routeOf, () => false)).toBe('g')
    expect(pathComesFrom(steps, 'a', routeOf, (id) => id === 'g1')).toBe('g')
    expect(pathComesFrom(steps, 'a', routeOf, (id) => ['g1', 'g2'].includes(id))).toBeNull()
    expect(pathComesFrom(steps, 'g', routeOf, () => false)).toBeNull()
  })

  it('on a way that leaves a route and comes back to it, begins where what is next is', () => {
    const steps = chain(PLANET, 'n1', 'a1', 'n2')
    expect(pathComesFrom(steps, 'n', routeOf, () => false)).toBeNull()
    expect(pathComesFrom(steps, 'a', routeOf, () => false)).toBe('n')
    expect(pathComesFrom(steps, 'n', routeOf, (id) => id === 'n1')).toBe('a')
    expect(pathComesFrom(steps, 'a', routeOf, (id) => id === 'n1')).toBeNull()
  })

  it('does not count the folded one it sets out from', () => {
    expect(pathGoesOn(chain('n1', 'a1', 'a2'), 'n', routeOf, () => false)).toBeNull()
  })
})

describe('the rows of the route buttons', () => {
  const button = (name: string): RouteButton => ({ id: name, name, next: false, lighthouse: false })
  const rows = (names: string[], width: number, on: string[] = []) =>
    routeBarRows(names.map(button), on.map((name) => ({ id: name, name, lighthouses: ['x'] })), (_, own) => `On to ${String(own.route)}`, { wide: width > 700, width, textWidth: (text) => text.length * 7 })

  it('stand on one line where they fit, else two to a line, and take their height from it', () => {
    const names = ['Numbers and operations', 'Algebra', 'Geometry', 'Data and probability']
    expect(rows(names, 1440).map((row) => row.lines)).toEqual([1])
    expect(rows(names, 390).map((row) => row.lines)).toEqual([2])
    expect(routeBarHeight(rows(names, 390))).toBe(2 * ROUTE_BAR.lines + ROUTE_BAR.edge + ROUTE_BAR.under)
  })

  it('leave the path a line of its own where there is no room beside them, and nothing for a single route', () => {
    const names = ['Algebra', 'Geometry']
    expect(rows(names, 1440, ['Algebra'])).toHaveLength(1)
    expect(rows(names, 390, ['Numbers and operations'])).toHaveLength(2)
    expect(rows(['Physics'], 1440)).toEqual([])
    expect(routeBarHeight([])).toBe(0)
  })
})
