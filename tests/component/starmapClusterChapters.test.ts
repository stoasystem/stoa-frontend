/*
 * Chapters of a star cluster's route (#747): a column range each, cut from
 * the route as laid out, so no star moves. The automatic cut of the
 * mathematics regions on the real knowledge base (card 137), a table's names,
 * and the fallback when an entry does not fit its route.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap } from '@/dev/demo/clusters/demoClusterMap'
import { AUTO_CHAPTER_MAIN_STARS, CHAPTER_TABLE, chaptersOf, type RouteChapter } from '@/features/starmap/route/chapters'
import { clustersOf } from '@/features/starmap/route/clusters'
import { layoutRoute, type RouteLayout } from '@/features/starmap/route/routeLayout'

afterEach(() => {
  vi.restoreAllMocks()
})

function expectCover(chapters: RouteChapter[], route: RouteLayout) {
  const stars = route.nodes.filter((n) => n.kind === 'star')
  // Every star in exactly one chapter.
  const all = chapters.flatMap((c) => c.stars)
  expect([...all].sort()).toEqual(stars.map((n) => n.unitId).sort())
  // Contiguous, from the first column to the last.
  expect(chapters[0].fromCol).toBe(0)
  chapters.forEach((c, i) => {
    expect(c.number).toBe(i + 1)
    expect(c.toCol).toBeGreaterThanOrEqual(c.fromCol)
    if (i > 0) expect(c.fromCol).toBe(chapters[i - 1].toCol + 1)
  })
  expect(chapters[chapters.length - 1].toCol).toBe(route.columns - 1)
  // A star's chapter is the one whose columns hold it.
  for (const n of stars) {
    const c = chapters.find((chapter) => chapter.stars.includes(n.id))!
    expect(n.col).toBeGreaterThanOrEqual(c.fromCol)
    expect(n.col).toBeLessThanOrEqual(c.toCol)
  }
}

// Card 137: the regions hold 2 to 14 stars and are all cut automatically; the table keeps its form for a region that wants named chapters.
describe('the chapters of mathematics', () => {
  const clusters = clustersOf(demoClusterMap('en'), 'en')

  it('cuts every region automatically, every star in one', () => {
    expect(CHAPTER_TABLE).toEqual({})
    for (const cluster of clusters) {
      const chapters = chaptersOf(cluster.route, cluster.clusterId, 'en')
      expect(chapters.every((c) => c.name === null)).toBe(true)
      expect(chapters.length).toBe(Math.max(1, Math.floor((cluster.route.mainline.length - 2) / AUTO_CHAPTER_MAIN_STARS) + 1))
      expectCover(chapters, cluster.route)
    }
  })

  it('names chapters from a table in the language asked for', () => {
    const plane = clusters.find((c) => c.clusterId === 'math-plane-geometry')!
    const second = plane.route.mainline[4]
    const table = {
      'math-plane-geometry': [
        { chapterId: 'lines', start: plane.route.mainline[0], names: { de: 'Linien', en: 'Lines', fr: 'Droites', it: 'Rette' } },
        { chapterId: 'triangles', start: second, names: { de: 'Dreiecke', en: 'Triangles', fr: 'Triangles', it: 'Triangoli' } },
      ],
    }
    expect(chaptersOf(plane.route, 'math-plane-geometry', 'en', table).map((c) => c.name)).toEqual(['Lines', 'Triangles'])
    expect(chaptersOf(plane.route, 'math-plane-geometry', 'de', table)[1].name).toBe('Dreiecke')
    expectCover(chaptersOf(plane.route, 'math-plane-geometry', 'en', table), plane.route)
  })
})

describe('a cluster the table does not cut', () => {
  // A main line of ten, with a side star beside every other one.
  const ids = Array.from({ length: 10 }, (_, i) => `m${i}`)
  const sides = ids.filter((_, i) => i % 2 === 0).map((id) => `${id}-side`)
  const route = layoutRoute({
    stars: [...ids, ...sides].map((unitId, i) => ({ unitId, order: i })),
    prerequisites: [...ids.slice(1).map((to, i) => ({ from: ids[i], to })), ...sides.map((to) => ({ from: to.replace('-side', ''), to }))],
    clusterOf: new Map(),
  })

  it(`is cut every ${AUTO_CHAPTER_MAIN_STARS} main-line stars, the names left to the caller`, () => {
    const chapters = chaptersOf(route, 'logik', 'en')
    expect(chapters.map((c) => c.name)).toEqual([null, null, null])
    expect(chapters.map((c) => [c.fromCol, c.toCol])).toEqual([
      [0, 3],
      [4, 7],
      [8, route.columns - 1],
    ])
    expectCover(chapters, route)
  })

  it('folds a last chapter of one main-line star into the one before', () => {
    const nine = layoutRoute({ stars: ids.slice(0, 9).map((unitId, i) => ({ unitId, order: i })), prerequisites: ids.slice(1, 9).map((to, i) => ({ from: ids[i], to })), clusterOf: new Map() })
    expect(chaptersOf(nine, 'logik', 'en').map((c) => [c.fromCol, c.toCol])).toEqual([
      [0, 3],
      [4, 8],
    ])
  })

  it('is cut automatically, with a warning, when its entry starts a chapter off the main line', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const bad = { logik: [{ chapterId: 'x', start: 'm0-side', names: { de: 'X', en: 'X', fr: 'X', it: 'X' } }] }
    const chapters = chaptersOf(route, 'logik', 'en', bad)
    expect(chapters.map((c) => c.name)).toEqual([null, null, null])
    expect(warn).toHaveBeenCalled()
    expectCover(chapters, route)
  })
})
