/*
 * 卡 137：星座收藏册的数据。一个星座区的星全部点亮即「收集」。
 * 只算在修学科，与首页太阳的总数同一口径（takenOf）。
 * 卡 138：未选修的学科放在 others，收藏册照样列出，但不计入总数。
 */
import { SUBJECT_CYCLE, regionProgress, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { Galaxy, LearningState, StarMap } from '@/features/starmap/model/starMap'
import { clusterPath } from '@/features/starmap/view/layers'
import { homeStartOf, planetsOf, takenOf, type Planet } from '@/features/solarSystem/solarHome'

type Sky = Pick<StarMap, 'stars'>

export type SubjectCollection = {
  planet: Planet
  regions: RegionProgress[]
  done: number
}

export type Collection = {
  subjects: SubjectCollection[]
  /** 未选修、但有星座区的学科，按学科循环顺序。 */
  others: SubjectCollection[]
  /** 全部在修学科的星座区，按学科再按重组表顺序。 */
  regions: RegionProgress[]
  done: number
  total: number
  lit: number
}

const cycleAt = (subjectId: string) => (SUBJECT_CYCLE as readonly string[]).indexOf(subjectId)

function subjectsOf(sky: Sky, planets: readonly Planet[]): SubjectCollection[] {
  return planets
    .map((planet) => {
      // 地图里一颗星都没有的星座区不算，课程里没有它。
      const regions = subjectRegionProgress(sky, planet.subjectId).filter((r) => r.total > 0)
      return { planet, regions, done: regions.filter((r) => r.state === 'done').length }
    })
    .filter((subject) => subject.regions.length > 0)
    .sort((a, b) => cycleAt(a.regions[0].region.subjectId) - cycleAt(b.regions[0].region.subjectId))
}

/** 在修学科的收藏，按学科循环顺序（math → english → physics → german）；没有星座区的学科不列。 */
export function collectionOf(sky: Sky, galaxies: readonly Galaxy[]): Collection {
  const planets = planetsOf(galaxies)
  const subjects = subjectsOf(sky, takenOf(planets))
  const others = subjectsOf(sky, planets.filter((planet) => !planet.taken))
  const regions = subjects.flatMap((subject) => subject.regions)
  return {
    subjects,
    others,
    regions,
    done: regions.filter((r) => r.state === 'done').length,
    total: regions.length,
    lit: regions.reduce((sum, r) => sum + r.lit, 0),
  }
}

const left = (r: RegionProgress) => r.total - r.lit
const share = (r: RegionProgress) => (r.total > 0 ? r.lit / r.total : 0)

/** 快收集到了：已动过但没收完的，按还差几颗、再按完成比例排。 */
export function nearlyDone(regions: readonly RegionProgress[], count = 3): RegionProgress[] {
  return regions
    .filter((r) => r.state === 'active' || r.state === 'started')
    .sort((a, b) => left(a) - left(b) || share(b) - share(a))
    .slice(0, count)
}

/** 下一个要收的星座：快收集到了的第一个；一个都没动时取第一个有起点的。 */
export function nextToCollect(regions: readonly RegionProgress[]): RegionProgress | null {
  return nearlyDone(regions, 1)[0] ?? regions.find((r) => r.state !== 'done' && r.startUnitId) ?? regions.find((r) => r.state !== 'done') ?? null
}

/**
 * 收藏册空着（一个都没收集）时顶部那一个：已动过的星座里还差最少几颗的；
 * 差得一样多时按学习顺序（regions 本来的顺序：学科循环，再按重组表）。一个都没动过时为 null，
 * 交给推荐的起点（homeStartOf）。
 */
export function closestToCollect(regions: readonly RegionProgress[]): RegionProgress | null {
  let best: RegionProgress | null = null
  for (const r of regions) {
    if (r.state !== 'active' && r.state !== 'started') continue
    if (!best || left(r) < left(best)) best = r
  }
  return best
}

/** 首页的几枚徽章：已收集的在前，再接快收集到了的，不够时用未开始的补齐。 */
export function badgesOf(regions: readonly RegionProgress[], count = 5): RegionProgress[] {
  const done = regions.filter((r) => r.state === 'done')
  const near = nearlyDone(regions, regions.length)
  const rest = regions.filter((r) => r.state === 'untouched')
  return [...done.slice(-count), ...near, ...rest].slice(0, count)
}

/** 一个星座区每颗连线星的状态，按星序；表里有、地图里没有的星当作未开始。 */
export function starStates(sky: Sky, region: RegionProgress['region']): LearningState[] {
  const byId = new Map(sky.stars.map((star) => [star.unitId, star.state]))
  return region.units.map((unitId) => byId.get(unitId) ?? 'ready')
}

export type BadgeTarget = { to: string; blockedBy: string | null }

/**
 * 徽章点了去哪：收齐的进星座近景；没收齐的进近景并选中接着学的星；
 * 一颗没动、起点又卡在别的星座上时，进那个星座的起点。
 */
export function badgeTarget(sky: Sky, progress: RegionProgress): BadgeTarget {
  const { region } = progress
  if (progress.state === 'done') return { to: clusterPath(region.subjectId, region.regionId), blockedBy: null }
  if (progress.startBlockedBy && progress.state === 'untouched') {
    const first = regionProgress(sky, progress.startBlockedBy)
    return { to: clusterPath(first.region.subjectId, first.region.regionId, first.startUnitId ?? first.nextUnitId), blockedBy: progress.startBlockedBy }
  }
  const star = progress.state === 'untouched' ? (progress.startUnitId ?? progress.nextUnitId) : (progress.nextUnitId ?? progress.startUnitId)
  return { to: clusterPath(region.subjectId, region.regionId, star), blockedBy: null }
}

export type FirstTarget = { progress: RegionProgress; to: string; startName: string | null }

/**
 * 收藏册空着时顶部那一个星座：已动过的里还差最少几颗的（同样多按学习顺序）；
 * 一颗都没动时是推荐的起点（与首页同一套 homeStartOf），学科先取上次在星图上打开的，再按学科循环顺序。
 */
export function firstTargetOf(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, collection: Collection, lastSubject?: string): FirstTarget | null {
  const closest = closestToCollect(collection.regions)
  if (closest) return { progress: closest, to: badgeTarget(map, closest).to, startName: null }
  const taken = collection.subjects.map((s) => s.planet.subjectId)
  const order = lastSubject && taken.includes(lastSubject) ? [lastSubject, ...taken.filter((id) => id !== lastSubject)] : taken
  for (const subjectId of order) {
    const start = homeStartOf(map, subjectId)
    const progress = start ? collection.regions.find((r) => r.region.regionId === start.regionId) : undefined
    if (start && progress) return { progress, to: clusterPath(progress.region.subjectId, start.regionId, start.star.unitId), startName: start.star.name }
  }
  const next = nextToCollect(collection.regions)
  if (!next) return null
  const startName = next.state === 'untouched' && next.startUnitId ? (map.stars.find((s) => s.unitId === next.startUnitId)?.name ?? null) : null
  return { progress: next, to: badgeTarget(map, next).to, startName }
}

