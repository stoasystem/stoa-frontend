/*
 * Star clusters for every subject of the knowledge base (#747), since card 137
 * the constellation regions: 41 regions over mathematics, physics, German and
 * English. The table covers the knowledge base unit by unit, every region's
 * route runs in star order as one main line, and is cut into chapters
 * automatically.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoClusterMap, knowledgeBaseOf, type DemoClusterSubject } from '@/dev/demo/clusters/demoClusterMap'
import { KNOWLEDGE_BASE, KNOWLEDGE_BASE_TOPICS } from '@/dev/demo/clusters/knowledgeBase'
import { chaptersOf } from '@/features/starmap/route/chapters'
import { CLUSTER_TABLE, clustersOf } from '@/features/starmap/route/clusters'
import type { RouteStarNode } from '@/features/starmap/route/routeLayout'

afterEach(() => {
  vi.restoreAllMocks()
})

const SUBJECTS: readonly DemoClusterSubject[] = ['math', 'physics', 'german', 'english']
const subjectOfUnit = new Map(KNOWLEDGE_BASE.map((star) => [star.unitId, star.subjectId]))
const regionsOf = (subject: DemoClusterSubject) => CLUSTER_TABLE.filter((d) => d.clusterId.startsWith(`${subject}-`)).map((d) => d.clusterId)

describe('the cluster table', () => {
  it('puts every knowledge point of the knowledge base in exactly one region', () => {
    expect(CLUSTER_TABLE).toHaveLength(41)
    const listed = CLUSTER_TABLE.flatMap((d) => d.unitIds ?? [])
    expect(new Set(listed).size).toBe(listed.length)
    for (const star of KNOWLEDGE_BASE) expect(CLUSTER_TABLE.filter((d) => d.unitIds?.includes(star.unitId)), star.unitId).toHaveLength(1)
    // The table has 287 knowledge points; the knowledge base here lacks production's 19 overview units (`*-u1`...).
    expect(listed).toHaveLength(287)
    expect(listed.filter((unitId) => !subjectOfUnit.has(unitId)).every((unitId) => /-u\d$/.test(unitId))).toBe(true)
  })

  it('has region ids unique across subjects, none of them a topic id, and names only topics the knowledge base has', () => {
    const ids = CLUSTER_TABLE.map((d) => d.clusterId)
    expect(new Set(ids).size).toBe(ids.length)
    const topics = new Set(KNOWLEDGE_BASE.map((star) => star.topicId))
    for (const id of ids) expect(topics.has(id), id).toBe(false)
    for (const d of CLUSTER_TABLE) for (const topicId of d.topicIds) expect(topics.has(topicId), `${d.clusterId} ${topicId}`).toBe(true)
  })

  it('names every region in four languages', () => {
    for (const d of CLUSTER_TABLE) {
      expect(Object.keys(d.names).sort()).toEqual(['de', 'en', 'fr', 'it'])
      for (const name of Object.values(d.names)) expect(name.length, d.clusterId).toBeGreaterThan(0)
    }
  })

  it('knows the topics of physics, German and English by the backend’s names', () => {
    expect(KNOWLEDGE_BASE_TOPICS.map((t) => t.subjectId).filter((s, i, all) => all.indexOf(s) === i)).toEqual(['english', 'physics', 'german'])
    expect(SUBJECTS.map((s) => knowledgeBaseOf(s).length)).toEqual([98, 35, 52, 83])
    expect(SUBJECTS.map((s) => regionsOf(s).length)).toEqual([16, 6, 8, 11])
  })
})

describe.each(SUBJECTS)('the clusters of %s', (subject) => {
  const map = demoClusterMap('en', subject)
  const clusters = clustersOf(map, 'en')

  it('come in the table’s order, whatever the order of their topics, every star in one', () => {
    const reversed = { ...map, nebulae: map.nebulae.map((n) => ({ ...n, order: 100 - n.order })) }
    expect(clustersOf(reversed, 'en').map((c) => c.clusterId)).toEqual(regionsOf(subject))
    expect(clusters.map((c) => c.clusterId)).toEqual(regionsOf(subject))
    expect(clusters.reduce((sum, c) => sum + c.total, 0)).toBe(map.stars.length)
    for (const c of clusters) expect(c.route.cycleBreaks).toEqual([])
  })

  it('run in star order as one main line, with no fallback', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fresh = clustersOf(map, 'en')
    for (const cluster of fresh) {
      const definition = CLUSTER_TABLE.find((d) => d.clusterId === cluster.clusterId)!
      const present = new Set(cluster.stars.map((s) => s.unitId))
      expect(cluster.route.mainline, cluster.clusterId).toEqual(definition.unitIds!.filter((unitId) => present.has(unitId)))
      expect(cluster.stars.map((s) => s.unitId)).toEqual(cluster.route.mainline)
      expect(cluster.route.lanesUsed).toBe(0)
    }
    expect(warn).not.toHaveBeenCalled()
  })

  it('are each cut into automatic chapters, none empty, every star in one', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const cluster of clusters) {
      const chapters = chaptersOf(cluster.route, cluster.clusterId, 'en')
      expect(chapters.every((c) => c.name === null && c.stars.length > 0), cluster.clusterId).toBe(true)
      expect(chapters.flatMap((c) => c.stars).sort()).toEqual(cluster.stars.map((s) => s.unitId).sort())
      expect(chapters.length).toBeLessThanOrEqual(4)
    }
    expect(warn).not.toHaveBeenCalled()
  })

  it('lay their routes out without a fourth lane or a second star in a lane', () => {
    for (const cluster of clusters) {
      const stars = cluster.route.nodes.filter((n): n is RouteStarNode => n.kind === 'star')
      const taken = new Set(stars.map((n) => `${n.col}:${n.lane}`))
      expect(taken.size, cluster.clusterId).toBe(stars.length)
      const col = new Map(stars.map((n) => [n.unitId, n.col]))
      for (const { from, to } of map.prerequisites) if (col.has(from) && col.has(to)) expect(col.get(from)!, `${from} -> ${to}`).toBeLessThan(col.get(to)!)
    }
  })
})
