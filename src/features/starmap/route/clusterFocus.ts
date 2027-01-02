/*
 * 卡 137：`/map/:subjectId/cluster/:clusterId` 不再是一张路线图，而是同一张星图对准这个星座区。
 * 这里把地址换成星图的选择：区本身是第 2 级，带 `?star=` 时是那颗星的第 3 级。
 * 旧星团 id（卡 137 之前的 13 个星团）换到新的星座区，带着 ?star= 与导航状态。
 */
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { clusterPath, pathForTarget, type LayerTarget } from '@/features/starmap/view/layers'
import type { SupportedLanguage } from '@/i18n/languages'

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

export type ClusterFocus =
  /** 这张天空有这个区：对准它。 */
  | { kind: 'focus'; regionId: string; target: LayerTarget }
  /** 要换个地址：旧星团 id 换到新区，或者天空里没有这个区时回学科全景。 */
  | { kind: 'redirect'; to: string }

/**
 * Where an old cluster link goes: the region holding the star `?star=` names, when it is one of the subject's;
 * else the old cluster's region, when the sky has it; null when the id is not an old one.
 */
function redirected(map: StarMap, clusterId: string, unitId: string | null): string | null {
  const moved = LEGACY_CLUSTER_REDIRECT[clusterId]
  if (!moved) return null
  const subjectId = map.subject.subjectId
  const own = (regionId: string) => subjectOfNebula(map, regionId) === subjectId && map.stars.some((s) => s.nebulaId === regionId)
  const holding = unitId ? map.stars.find((s) => s.unitId === unitId && own(s.nebulaId)) : undefined
  return holding?.nebulaId ?? (own(moved) ? moved : null)
}

// `language` stays for the caller (StarMapRoute); the regions are found on the sky itself.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- see above
export function clusterFocus(map: StarMap, clusterId: string, star: string | null, _language: SupportedLanguage): ClusterFocus {
  const subjectId = map.subject.subjectId
  const has = map.nebulae.some((n) => n.topicId === clusterId) && map.stars.some((s) => s.nebulaId === clusterId)
  if (has) {
    const named = star ? map.stars.find((s) => s.unitId === star && s.nebulaId === clusterId) : undefined
    const target: LayerTarget = named ? { layer: 'star', nebulaId: clusterId, unitId: named.unitId } : { layer: 'nebula', nebulaId: clusterId }
    return { kind: 'focus', regionId: clusterId, target }
  }
  const moved = redirected(map, clusterId, star)
  if (moved) return { kind: 'redirect', to: clusterPath(subjectId, moved, star) }
  return { kind: 'redirect', to: pathForTarget(subjectId, { layer: 'map' }) }
}
