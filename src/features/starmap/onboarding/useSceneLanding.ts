/*
 * 卡 137：新同学首次落地时点开推荐星所在的星座区（`useFirstLanding` 的 openCluster），
 * 星图飞到那颗星并打开星卡，Murmi 在星旁说从这里开始。原先这句话在路线图里说。
 * 「先看看」或 Esc 让 Murmi 走开，星卡留着。
 */
import { useState } from 'react'
import { isNewcomer } from '@/features/starmap/onboarding/firstLanding'
import { sceneLandingStar } from '@/features/starmap/onboarding/useFirstLanding'
import type { Star, StarMap } from '@/features/starmap/model/starMap'

export function useSceneLanding(map: StarMap, unitId: string | null, state: unknown): { star: Star | null; dismiss: () => void } {
  const [gone, setGone] = useState<string | null>(null)
  const carried = unitId !== null && sceneLandingStar(state) === unitId && isNewcomer(map) ? unitId : null
  const star = carried && gone !== carried ? (map.stars.find((s) => s.unitId === carried) ?? null) : null
  return { star, dismiss: () => setGone(carried) }
}
