/*
 * 卡 137：星座区的公共接口。学科全景、星座近景、首页、收藏册都从这里取星座区与进度。
 *
 * 一个星座区 = 一个真实星座，知识点按星序一一落在连线星上（重组表 regroup-137.json，
 * 经 scripts/build-constellation-sky.mjs 生成进 constellationSky.data.ts）。
 * 星座区 id 同时是星图上的天区 id（star.nebulaId）与 /map/:subject/cluster/:clusterId 的 clusterId。
 *
 * 「下一步」（CONTEXT.md，ADR 0008 第五次修订）只在这里定：一个学科用 `nextStepOf`，一座星座用 `nextStarOf`
 * （或 `RegionProgress.nextUnitId`，同一颗）。各个画面只来问，不自己另挑。
 */
import { CONSTELLATIONS, REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { subjectOfNebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { needsFirst } from '@/features/starmap/routes/routeOrder'
import { normalSubjectId } from '@/lib/subjects'

/** 一个星座区。名字都是 i18n 键（带命名空间，可直接交给 t）。 */
export type ConstellationRegion = {
  /** 星座区 id，也是天区 id 与路由里的 clusterId。 */
  regionId: string
  /** 学科 id：math、english、physics、german。 */
  subjectId: string
  /** 分区 id：网格按它分组换行，星座列表按它分组。 */
  sector: string
  /** 分区名的 i18n 键。 */
  sectorNameKey: string
  /** IAU 星座缩写，如 Gem。 */
  constellation: string
  /** 星座区名的 i18n 键。 */
  nameKey: string
  /** 星座本名的 i18n 键。 */
  constellationNameKey: string
  /** 知识点 unitId，按星序：第 i 个落在星座第 i 颗连线星上，也是学习顺序。 */
  units: string[]
  /** 连线星比知识点多出的装饰星数，不算进度。 */
  spare: number
  /** 卡 140：学科内星座树的父星座，根为 null；also 是次要的推荐先学。 */
  parent: string | null
  also: readonly string[]
  level: number
}

const lineStars = new Map(CONSTELLATIONS.map((c) => [c.id, c.mag.length]))

const ALL: readonly ConstellationRegion[] = REGIONS_137.map(
  (r): ConstellationRegion => ({
    regionId: r.regionId,
    subjectId: r.subjectId,
    sector: r.sector,
    sectorNameKey: `starmap:regions137.sectors.${r.sector}`,
    constellation: r.constellation,
    nameKey: `starmap:regions137.regions.${r.regionId}`,
    constellationNameKey: `starmap:regions137.constellations.${r.constellation}`,
    units: [...r.units],
    spare: Math.max(0, (lineStars.get(r.constellation) ?? r.units.length) - r.star.filter((i) => i >= 0).length),
    parent: r.parent,
    also: r.also,
    level: r.level,
  }),
)
const byId = new Map(ALL.map((r) => [r.regionId, r]))
const byUnit = new Map(ALL.flatMap((r) => r.units.map((unitId) => [unitId, r] as const)))
const bySubject = new Map<string, readonly ConstellationRegion[]>()
for (const r of ALL) bySubject.set(r.subjectId, [...(bySubject.get(r.subjectId) ?? []), r])

const subjectKey = (subjectId: string) => normalSubjectId(subjectId) ?? subjectId

/** 全部 71 个星座区，按重组表顺序。 */
export function allRegions(): readonly ConstellationRegion[] {
  return ALL
}

/** 一个学科的星座区，按重组表顺序（即全景里的阅读顺序）；学科 id 认别名，如 Mathematik。未知学科为空数组。 */
export function regionsOf(subjectId: string): ConstellationRegion[] {
  return [...(bySubject.get(subjectKey(subjectId)) ?? [])]
}

/** 按 id 取星座区；旧星团 id 不认，见 route/clusters.ts 的 LEGACY_CLUSTER_REDIRECT。 */
export function regionById(regionId: string): ConstellationRegion | null {
  return byId.get(regionId) ?? null
}

/** 知识点所在的星座区；重组表之外的知识点为 null。 */
export function regionOfUnit(unitId: string): ConstellationRegion | null {
  return byUnit.get(unitId) ?? null
}

export type RegionState = 'done' | 'active' | 'started' | 'untouched'

export type RegionProgress = {
  region: ConstellationRegion
  /** 地图里属于本区的星中点亮了几颗、共几颗。 */
  lit: number
  total: number
  /** done 全部点亮；active 有学习中的星；started 有点亮但未完成且没有学习中；untouched 一颗都没动。 */
  state: RegionState
  /** 这座的下一颗（`nextStarOf`）；全部点亮为 null。 */
  nextUnitId: string | null
  /** 建议先学的星座区 id：没学完的父星座。只是建议，不影响下一颗（ADR 0004）；没有，或这座已全部点亮，为 null。 */
  learnFirst: string | null
}

/** 星所在的星座区：重组表里列着它的，表里没有时是它布局到的；都没有为 null。 */
function regionOfStar(star: Pick<Star, 'unitId' | 'nebulaId'>): ConstellationRegion | null {
  return byUnit.get(star.unitId) ?? byId.get(star.nebulaId) ?? null
}

/**
 * 这颗星是否属于这个区：重组表里列着它，或者表里没有它、它已经布局在这个区（nebulaId 是区 id），
 * 与 membersOf 同一条规则。演示知识点这类不在表里的星，靠后一条找到自己的区。
 */
export function inRegion(star: Pick<Star, 'unitId' | 'nebulaId'>, region: ConstellationRegion): boolean {
  return regionOfStar(star) === region
}

/**
 * 地图里属于本区的星：表里的按星序，表外落到本区的（star.nebulaId 为区 id）按 order 接在后面。
 * 进度按它计数；要列出这些星的地方也用它，不要用 region.units（那里没有表外的，数目会对不上，#874）。
 */
export function membersOf(map: Pick<StarMap, 'stars'>, region: ConstellationRegion): Star[] {
  const place = new Map(region.units.map((unitId, i) => [unitId, i]))
  const listed: Star[] = []
  const extra: Star[] = []
  for (const star of map.stars) {
    if (place.has(star.unitId)) listed.push(star)
    else if (star.nebulaId === region.regionId && !byUnit.has(star.unitId)) extra.push(star)
  }
  listed.sort((a, b) => place.get(a.unitId)! - place.get(b.unitId)!)
  extra.sort((a, b) => a.order - b.order || (a.unitId < b.unitId ? -1 : 1))
  return [...listed, ...extra]
}

/** 推荐标记还作数：在一颗没点亮的星上。 */
export function isRecommended(star: { state: string; recommendation?: unknown }): boolean {
  return star.state !== 'lit' && Boolean(star.recommendation)
}

/**
 * 一座星座里的下一颗：推荐的，没有就是学习中的，再没有就是第一颗没点亮的；几颗里取路线上最靠前的。
 * 前置未点亮的不跳过（ADR 0004：前置只是建议）；全部点亮为 null。members 按路线次序给（`membersOf`）。
 */
export function nextStarOf<S extends Pick<Star, 'state' | 'recommendation'>>(members: readonly S[]): S | null {
  return members.find(isRecommended) ?? members.find((s) => s.state === 'in_progress') ?? members.find((s) => s.state !== 'lit') ?? null
}

/** 「下一步」走的次序：照编号，轮到的那座在别的航线上还有前置时先走前置（`needsFirst`，#859）。 */
const byNeeds = new Map([...bySubject].map(([key, regions]) => [key, needsFirst(regions).map((id) => byId.get(id)!)]))
const stepPlace = new Map([...byNeeds.values()].flatMap((regions) => regions.map((region, i) => [region.regionId, i] as const)))

/** 同一学科的几座，按没有推荐标记时「下一步」走的次序：先学前置，其余照编号（#859）。 */
export function inStepOrder<P extends Pick<RegionProgress, 'region'>>(rows: readonly P[]): P[] {
  const place = (row: P) => stepPlace.get(row.region.regionId)!
  return [...rows].sort((a, b) => place(a) - place(b))
}

/** region 为 null：这颗星不在任何星座区里（没有星座区的学科）。 */
export type NextStep = { region: ConstellationRegion | null; star: Star }

/**
 * 一个学科的下一步：推荐标记所在的那座和它的下一颗；没有推荐标记时先学前置、其余照编号（`byNeeds`，#859），
 * 取第一座没学完的。
 * 全部点亮为 null。没有星座区的学科，在它全部的星里按同一条规则取。
 */
export function nextStepOf(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, subjectId: string): NextStep | null {
  const key = subjectKey(subjectId)
  const inSubject = (star: Star) => subjectKey(regionOfStar(star)?.subjectId ?? subjectOfNebula(map, star.nebulaId)) === key
  const recommended = map.stars.find((star) => isRecommended(star) && inSubject(star))
  if (recommended) {
    const region = regionOfStar(recommended)
    return { region, star: (region && nextStarOf(membersOf(map, region))) ?? recommended }
  }
  for (const region of byNeeds.get(key) ?? []) {
    const star = nextStarOf(membersOf(map, region))
    if (star) return { region, star }
  }
  const star = nextStarOf(map.stars.filter(inSubject))
  return star && { region: null, star }
}

function progressOf(map: Pick<StarMap, 'stars'>, region: ConstellationRegion): RegionProgress {
  const members = membersOf(map, region)
  const lit = members.filter((s) => s.state === 'lit').length
  const total = members.length
  const state: RegionState = total > 0 && lit === total ? 'done' : members.some((s) => s.state === 'in_progress') ? 'active' : lit > 0 ? 'started' : 'untouched'
  const parent = region.parent ? byId.get(region.parent) : undefined
  const learnFirst = parent && lit < total && membersOf(map, parent).some((s) => s.state !== 'lit') ? parent.regionId : null
  return { region, lit, total, state, nextUnitId: nextStarOf(members)?.unitId ?? null, learnFirst }
}

/**
 * 一个星座区在这张地图上的进度、状态与入口。地图可以是读模型原样（nebulaId 是主题）或已布局的
 * （nebulaId 是区 id），结果相同。未知区 id 抛错。
 */
export function regionProgress(map: Pick<StarMap, 'stars'>, regionId: string): RegionProgress {
  const region = byId.get(regionId)
  if (!region) throw new Error(`Unknown constellation region: ${regionId}`)
  return progressOf(map, region)
}

/** 一个学科全部星座区的进度，按重组表顺序。 */
export function subjectRegionProgress(map: Pick<StarMap, 'stars'>, subjectId: string): RegionProgress[] {
  return (bySubject.get(subjectKey(subjectId)) ?? []).map((region) => progressOf(map, region))
}

/** 学科切换的循环顺序（卡 137 拍板⑤）：首尾相接。 */
export const SUBJECT_CYCLE = ['math', 'english', 'physics', 'german'] as const

/**
 * 按 SUBJECT_CYCLE 取上一个（-1）或下一个（1）学科，首尾循环。
 * 给了 available（如 map.subjects 的 id）时只在其中循环：认得的按 SUBJECT_CYCLE 排，
 * 认不得的按 available 的顺序接在后面；返回 available 里的原样 id。
 * id 不在循环里时，1 取第一个，-1 取最后一个；循环为空时原样返回 id。
 */
export function nextSubject(id: string, dir: 1 | -1, available?: readonly string[]): string {
  const cycle: readonly string[] = SUBJECT_CYCLE
  const list =
    available && available.length > 0
      ? [
          ...cycle.flatMap((s) => available.filter((a) => subjectKey(a) === s).slice(0, 1)),
          ...available.filter((a, i) => !cycle.includes(subjectKey(a)) && available.indexOf(a) === i),
        ]
      : [...cycle]
  if (list.length === 0) return id
  const at = list.findIndex((s) => subjectKey(s) === subjectKey(id))
  if (at < 0) return dir === 1 ? list[0] : list[list.length - 1]
  return list[(at + dir + list.length) % list.length]
}
