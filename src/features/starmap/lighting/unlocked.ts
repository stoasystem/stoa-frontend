/*
 * 卡 137 补：点亮一颗星「解锁」了哪些星。星图不再写学习顺序的序号，先后由动效说：
 * 一颗星点亮后，先修因此全部点亮的星接着亮起来，连线从点亮的星描向它（engine 的 celebrate，
 * render/constellation137.ts 的 drawUnlocks）。
 *
 * 解锁 = 这颗星还没点亮、是 ready、先修现在都已点亮（unlitPrerequisiteIds 为空），且有一条先修
 * 正是刚点亮的星。学习中的星不算：它早就开始了，没有「亮起来」这一下。
 */
import type { StarMap } from '@/features/starmap/model/starMap'

/** 刚点亮 `lit` 之后解锁的星：unitId → 解锁它的那颗刚点亮的星（先修里的第一颗）。按地图星序。 */
export function unlockedBy(map: Pick<StarMap, 'stars' | 'prerequisites'>, lit: ReadonlySet<string>): Map<string, string> {
  const unlocked = new Map<string, string>()
  if (lit.size === 0) return unlocked
  const from = new Map<string, string>()
  for (const { from: a, to: b } of map.prerequisites) if (lit.has(a) && !from.has(b)) from.set(b, a)
  for (const star of map.stars) {
    const by = from.get(star.unitId)
    if (by === undefined || lit.has(star.unitId)) continue
    if (star.state === 'ready' && star.unlitPrerequisiteIds.length === 0) unlocked.set(star.unitId, by)
  }
  return unlocked
}
