/*
 * 卡 137：`/map/:subjectId/cluster/:clusterId` 不再是一张路线图，而是同一张星图对准这个星座区。
 * 这里把地址换成星图的选择：区本身是第 2 级，带 `?star=` 时是那颗星的第 3 级。
 * 旧星团 id（卡 137 之前的 13 个星团）换到新的星座区，带着 ?star= 与导航状态。
 */
import type { StarMap } from '@/features/starmap/model/starMap'
import { clustersOf, redirectedClusterId } from '@/features/starmap/route/clusters'
import { clusterPath, pathForTarget, type LayerTarget } from '@/features/starmap/view/layers'
import type { SupportedLanguage } from '@/i18n/languages'

export type ClusterFocus =
  /** 这张天空有这个区：对准它。 */
  | { kind: 'focus'; regionId: string; target: LayerTarget }
  /** 要换个地址：旧星团 id 换到新区，或者天空里没有这个区时回学科全景。 */
  | { kind: 'redirect'; to: string }

export function clusterFocus(map: StarMap, clusterId: string, star: string | null, language: SupportedLanguage): ClusterFocus {
  const subjectId = map.subject.subjectId
  const has = map.nebulae.some((n) => n.topicId === clusterId) && map.stars.some((s) => s.nebulaId === clusterId)
  if (has) {
    const named = star ? map.stars.find((s) => s.unitId === star && s.nebulaId === clusterId) : undefined
    const target: LayerTarget = named ? { layer: 'star', nebulaId: clusterId, unitId: named.unitId } : { layer: 'nebula', nebulaId: clusterId }
    return { kind: 'focus', regionId: clusterId, target }
  }
  const moved = redirectedClusterId(clustersOf(map, language), clusterId, star)
  if (moved) return { kind: 'redirect', to: clusterPath(subjectId, moved, star) }
  return { kind: 'redirect', to: pathForTarget(subjectId, { layer: 'map' }) }
}
