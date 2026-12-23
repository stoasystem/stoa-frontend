/*
 * 卡 137：星座区的公共接口。学科全景、星座近景、首页、收藏册都从这里取星座区与进度。
 *
 * 一个星座区 = 一个真实星座，知识点按星序一一落在连线星上（重组表 regroup-137.json，
 * 经 scripts/build-constellation-sky.mjs 生成进 constellationSky.data.ts）。
 * 星座区 id 同时是星图上的天区 id（star.nebulaId）与 /map/:subject/cluster/:clusterId 的 clusterId。
 */
import { CONSTELLATIONS, REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import type { Star, StarMap } from '@/features/starmap/model/starMap'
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

/** 全部 70 个星座区，按重组表顺序。 */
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
  /**
   * 起点：按星序第一颗未点亮、且先修都已点亮（或没有先修）的星。
   * 全区都已点亮，或未点亮的星都还卡在别的星座区的先修上时为 null。
   */
  startUnitId: string | null
  /** 起点为 null 且不是全部点亮时，需要先去的星座区 id；顺着它可能还要再先去别处。 */
  startBlockedBy: string | null
  /** 接着学哪颗：推荐的、学习中的、起点、按星序第一颗未点亮的，依次取；全部点亮为 null。 */
  nextUnitId: string | null
}

/**
 * 这颗星是否属于这个区：重组表里列着它，或者表里没有它、它已经布局在这个区（nebulaId 是区 id），
 * 与 membersOf 同一条规则。演示知识点这类不在表里的星，靠后一条找到自己的区。
 */
export function inRegion(star: Pick<Star, 'unitId' | 'nebulaId'>, region: ConstellationRegion): boolean {
  return region.units.includes(star.unitId) || (star.nebulaId === region.regionId && !byUnit.has(star.unitId))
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

function progressOf(map: Pick<StarMap, 'stars'>, region: ConstellationRegion): RegionProgress {
  const members = membersOf(map, region)
  const lit = members.filter((s) => s.state === 'lit').length
  const total = members.length
  const unlit = members.filter((s) => s.state !== 'lit')
  const state: RegionState = total > 0 && lit === total ? 'done' : members.some((s) => s.state === 'in_progress') ? 'active' : lit > 0 ? 'started' : 'untouched'
  // 卡 140：依赖只是推荐，不锁。起点就是按序第一颗未点亮的；父星座没学完时给一个「推荐先学」。
  const parent = region.parent ? byId.get(region.parent) : undefined
  const parentDone = !parent || membersOf(map, parent).every((s) => s.state === 'lit')
  const blockedBy = parent && !parentDone && unlit.length > 0 ? parent.regionId : null
  const startUnitId = unlit[0]?.unitId ?? null
  const next =
    unlit.find((s) => s.recommendation !== null) ?? unlit.find((s) => s.state === 'in_progress') ?? (startUnitId ? unlit.find((s) => s.unitId === startUnitId) : undefined) ?? unlit[0] ?? null
  return { region, lit, total, state, startUnitId, startBlockedBy: blockedBy, nextUnitId: next?.unitId ?? null }
}

/**
 * 卡 137 补：星座里眼下该去的那一颗，画布上只有它慢慢呼吸（代替星序号、「从这里开始」与学习顺序条）。
 * members 按星序给（regionMembers）。学习中的在先（按星序第一颗），没有就是推荐的未点亮星，
 * 再没有就是先修都已点亮的第一颗未点亮星（起点）；全部点亮或都还卡在先修上为 null。
 */
export function restingNext<S extends Pick<Star, 'state' | 'recommendation' | 'unlitPrerequisiteIds'>>(members: readonly S[]): S | null {
  return (
    members.find((s) => s.state === 'in_progress') ??
    members.find((s) => s.state !== 'lit' && s.recommendation !== null) ??
    members.find((s) => s.state === 'ready' && s.unlitPrerequisiteIds.length === 0) ??
    null
  )
}

/**
 * 画布上发光的那一颗：`restingNext`；每颗都还有前置没学完、星座又没开始时是起点星
 * （先学别的星座只是推荐，不锁）。全点亮了为 null。
 * 画布与读屏用的是同一颗。
 */
export function glowingNext<S extends Pick<Star, 'unitId' | 'state' | 'recommendation' | 'unlitPrerequisiteIds'>>(members: readonly S[], progress: RegionProgress | null): S | null {
  return restingNext(members) ?? (progress?.state === 'untouched' ? (members.find((s) => s.unitId === progress.startUnitId) ?? null) : null)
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
