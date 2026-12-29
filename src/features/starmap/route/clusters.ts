/*
 * Star clusters (#747, ADR 0007), since card 137 the constellation regions:
 * a subject drawn as one constellation per region of its knowledge points
 * (`constellation/constellationSky.data.ts`, from stoa-docs' regroup-137.json).
 * A region lists its knowledge points in star order; a knowledge point it
 * does not list goes to the region of a prerequisite in the same subject, else
 * to the first region of its topic, else to a cluster of its own under its
 * topic's id, so every subject works without an entry. On the map each
 * cluster is one nebula (`clusteredSky.ts`, laid out by the read model's
 * `placed()`), and a cluster chosen on the whole view opens its learning
 * route (`ClusterScene.tsx`).
 *
 * A table entry without `unitIds` groups whole topics, as the clusters before
 * card 137 did; tests still build such tables.
 */
import { layoutRoute, type RouteInput, type RouteLayout } from '@/features/starmap/route/routeLayout'
import { orderedNebulae, subjectOfNebula, type Prerequisite, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import type { SupportedLanguage } from '@/i18n/languages'

export type ClusterDefinition = {
  clusterId: string
  /** The topics its stars come from; a topic may feed several regions, the first one listed is the topic's own. */
  topicIds: readonly string[]
  /** 卡 137：星座区的知识点，按星序。有它时按知识点归区，topicIds 只用于由主题找区。 */
  unitIds?: readonly string[]
  names: Record<SupportedLanguage, string>
  /** A hand-made main line for this cluster's route, overriding the computed one. */
  mainline?: readonly string[]
}

/** 71 个星座区，即重组表的顺序；clusterId 就是 regionId。 */
export const CLUSTER_TABLE: readonly ClusterDefinition[] = REGIONS_137.map((region) => ({
  clusterId: region.regionId,
  topicIds: region.topics,
  unitIds: region.units,
  names: region.names,
}))

/**
 * 卡 137 之前的星团 id 到新星座区：旧星团路线上第一颗星所在的区。
 * german-sentences 与 german-reading 恰好仍是星座区 id，不必重定向；
 * math-solids、math-vectors、math-sequences、math-statistics、math-probability 在 #753 后仍是星座区 id，
 * math-conics 在 2026-12-22 拆细后又是星座区 id。拆细只加新 id，拆开的那座沿用旧 id，所以存下的灯塔和链接照样有效。
 */
export const LEGACY_CLUSTER_REDIRECT: Readonly<Record<string, string>> = {
  numbers: 'math-counting-to-1000',
  geometry: 'math-plane-shapes',
  algebra: 'math-linear-equations',
  data: 'math-data-chance',
  // #753 重分前的数学星座区：去它第一颗星现在所在的区。
  'math-integers': 'math-counting-to-1000',
  'math-counting': 'math-patterns-logic',
  'math-measures': 'math-quantities',
  'math-shapes': 'math-plane-shapes',
  'math-fractions': 'math-fractions-decimals',
  'math-number-systems': 'math-rational-powers',
  'math-equations': 'math-linear-equations',
  'math-plane-geometry': 'math-plane-shapes',
  'math-lines-circles': 'math-analytic-geometry',
  'math-functions': 'math-functions-basics',
  'physics-mechanics': 'physics-forces',
  'physics-electricity': 'physics-circuits-magnetism',
  'physics-waves': 'physics-waves-sound-light',
  'german-words': 'german-word-classes',
  'german-language': 'german-vocabulary-language',
  'english-grammar': 'english-verbs',
  'english-me': 'english-me-health',
  'english-out': 'english-daily-school',
  'english-world': 'english-nature-science',
}

/**
 * Where an old cluster link goes: the region holding `unitId` when it names
 * one of the subject's stars, else the old cluster's redirect; null when the
 * id is neither.
 */
export function redirectedClusterId(clusters: readonly Pick<StarCluster, 'clusterId' | 'stars'>[], clusterId: string, unitId?: string | null): string | null {
  const holding = unitId ? clusters.find((c) => c.stars.some((s) => s.unitId === unitId)) : undefined
  const moved = LEGACY_CLUSTER_REDIRECT[clusterId]
  if (!moved) return null
  return holding?.clusterId ?? (clusters.some((c) => c.clusterId === moved) ? moved : null)
}

/** The cluster a topic belongs to: the first table entry naming it, else the topic's own id. */
export function clusterIdOf(topicId: string, table: readonly ClusterDefinition[] = CLUSTER_TABLE): string {
  return table.find((d) => d.topicIds.includes(topicId))?.clusterId ?? topicId
}

/**
 * Each star's cluster: the region listing it; on a sky already gathered into
 * clusters its nebula when that is a cluster; else the region of its first
 * prerequisite that is listed and fed by the same topic; else its topic's.
 */
export function clusterAssignment(
  stars: readonly Pick<Star, 'unitId' | 'nebulaId'>[],
  prerequisites: readonly Prerequisite[],
  table: readonly ClusterDefinition[] = CLUSTER_TABLE,
): Map<string, string> {
  const listed = new Map(table.flatMap((d) => (d.unitIds ?? []).map((unitId) => [unitId, d] as const)))
  const ids = new Set(table.map((d) => d.clusterId))
  const out = new Map<string, string>()
  for (const star of stars) {
    const own = listed.get(star.unitId)
    if (own) {
      out.set(star.unitId, own.clusterId)
      continue
    }
    if (ids.has(star.nebulaId)) {
      out.set(star.unitId, star.nebulaId)
      continue
    }
    const via = prerequisites.find((p) => p.to === star.unitId && listed.get(p.from)?.topicIds.includes(star.nebulaId))
    out.set(star.unitId, via ? listed.get(via.from)!.clusterId : clusterIdOf(star.nebulaId, table))
  }
  return out
}

/** A region's main line: its listed stars that the sky has, in star order; a hand-made one wins. */
export function mainlineOf(definition: ClusterDefinition | null | undefined, members: readonly Pick<Star, 'unitId'>[]): readonly string[] | undefined {
  if (definition?.mainline) return definition.mainline
  if (!definition?.unitIds) return undefined
  const present = new Set(members.map((s) => s.unitId))
  return definition.unitIds.filter((unitId) => present.has(unitId))
}

/** layoutRoute, falling back to the computed main line where the star order goes against a prerequisite. */
export function layoutClusterRoute(input: RouteInput): RouteLayout {
  if (!input.mainline) return layoutRoute(input)
  try {
    return layoutRoute(input)
  } catch (error) {
    if (import.meta.env.DEV) console.warn(`Star order kept off the route: ${(error as Error).message}`)
    return layoutRoute({ ...input, mainline: undefined })
  }
}

export type StarCluster = {
  clusterId: string
  name: string
  topicIds: string[]
  /** The cluster's stars, in route order (column, then lane). */
  stars: Star[]
  lit: number
  total: number
  /** Where to go on: the recommended star, else the one in progress, else the first ready one with nothing unlit before it. */
  next: Star | null
  route: RouteLayout
}

/** The clusters of the subject in focus: the table's in its order, any other in the order of its first nebula. */
export function clustersOf(
  map: Pick<StarMap, 'subject' | 'nebulae' | 'stars' | 'prerequisites'>,
  language: SupportedLanguage,
  table: readonly ClusterDefinition[] = CLUSTER_TABLE,
): StarCluster[] {
  const subjectId = map.subject.subjectId
  const nebulae = orderedNebulae(map).filter((n) => subjectOfNebula(map, n.topicId) === subjectId)
  const assigned = clusterAssignment(map.stars, map.prerequisites, table)
  const groups: { definition: ClusterDefinition | null; clusterId: string; name: string; topicIds: string[] }[] = []
  for (const nebula of nebulae) {
    const own = map.stars.filter((s) => s.nebulaId === nebula.topicId).sort((a, b) => a.order - b.order || (a.unitId < b.unitId ? -1 : 1))
    for (const clusterId of new Set(own.length > 0 ? own.map((s) => assigned.get(s.unitId)!) : [clusterIdOf(nebula.topicId, table)])) {
      const definition = table.find((d) => d.clusterId === clusterId) ?? null
      const group = groups.find((g) => g.clusterId === clusterId)
      if (!group) groups.push({ definition, clusterId, name: definition?.names[language] ?? nebula.name, topicIds: [nebula.topicId] })
      else if (!group.topicIds.includes(nebula.topicId)) group.topicIds.push(nebula.topicId)
    }
  }
  // The table's clusters come in the table's order, whatever order the backend gives their topics;
  // a cluster the table does not name keeps the place of its first topic.
  const slots = groups.flatMap((g, i) => (g.definition ? [i] : []))
  const inTableOrder = slots.map((i) => groups[i]).sort((a, b) => table.indexOf(a.definition!) - table.indexOf(b.definition!))
  slots.forEach((slot, i) => (groups[slot] = inTableOrder[i]))

  const ownTopics = new Set(nebulae.map((n) => n.topicId))
  const clusterOf = new Map<string, string>()
  for (const star of map.stars) if (ownTopics.has(star.nebulaId)) clusterOf.set(star.unitId, assigned.get(star.unitId)!)

  return groups.map(({ definition, clusterId, name, topicIds }) => {
    const members = map.stars.filter((s) => clusterOf.get(s.unitId) === clusterId)
    const route = layoutClusterRoute({ stars: members, prerequisites: map.prerequisites, clusterOf, mainline: mainlineOf(definition, members) })
    const place = new Map(route.nodes.map((n, i) => [n.id, i]))
    const stars = [...members].sort((a, b) => place.get(a.unitId)! - place.get(b.unitId)!)
    return {
      clusterId,
      name,
      topicIds,
      stars,
      lit: stars.filter((s) => s.state === 'lit').length,
      total: stars.length,
      next: nextStar(stars),
      route,
    }
  })
}

/** The star to go on with, among stars in route order. */
export function nextStar(stars: readonly Star[]): Star | null {
  return (
    stars.find((s) => s.recommendation !== null && s.state !== 'lit')
    ?? stars.find((s) => s.state === 'in_progress')
    ?? stars.find((s) => s.state === 'ready' && s.unlitPrerequisiteIds.length === 0)
    ?? stars.find((s) => s.state !== 'lit')
    ?? null
  )
}

/** The cluster a star is in. */
export function clusterOfStar(clusters: readonly StarCluster[], unitId: string): StarCluster | undefined {
  return clusters.find((c) => c.stars.some((s) => s.unitId === unitId))
}
