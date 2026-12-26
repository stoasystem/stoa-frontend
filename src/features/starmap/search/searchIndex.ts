/*
 * 卡 138 D：星图搜索的纯函数。数据只取已加载的星图：四科的星座区名、星座本地名与拉丁名、知识点名。
 * 匹配不分大小写、不分变音符：Übung、Uebung、ubung 相同，ß 与 ss 相同。
 */
import { CONSTELLATIONS } from '@/features/starmap/constellation/constellationSky.data'
import { regionById, regionOfUnit, type ConstellationRegion } from '@/features/starmap/constellation/regions'
import { starLook, subjectOfNebula, type StarLook, type StarMap } from '@/features/starmap/model/starMap'
import { routeProgress } from '@/features/starmap/routes/subjectRoutes'
import { clusterPath } from '@/features/starmap/view/layers'
import { normalSubjectId } from '@/lib/subjects'

export type JumpTarget = { subjectId: string; regionId: string; unitId?: string }

export type SearchStatus = { kind: 'count'; lit: number; total: number } | { kind: 'look'; look: StarLook }

export type SearchEntry = {
  kind: 'region' | 'unit'
  /** 星座区 id 或知识点 unitId，列表里的唯一键。 */
  id: string
  /** 星图里该学科的原样 id，交给 onJump。 */
  subjectId: string
  subjectName: string
  regionId: string
  unitId?: string
  name: string
  /** 星座本地名。 */
  constellation: string
  /** 知识点在星座里的星序，从 1 起；星座区与表外的星为 null。 */
  ordinal: number | null
  status: SearchStatus
  started: boolean
  /** 自然顺序：一条航线接一条，按编号（#859）。 */
  order: number
  /** 折叠后的名字与全部可搜文字。 */
  foldedName: string
  haystack: string
}

/** 不分大小写、不分变音符；ä/ö/ü 与 ae/oe/ue 相同，ß 与 ss 相同；标点当空格。 */
export function foldText(text: string): string {
  return text
    .replace(/[ßẞ]/g, 'ss')
    .replace(/[œŒ]/g, 'oe')
    .replace(/[æÆ]/g, 'ae')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/([aou])e/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const latinOf = new Map(CONSTELLATIONS.map((c) => [c.id, c.la]))
const subjectKey = (id: string) => normalSubjectId(id) ?? id

type Translate = (key: string) => string

/** 星图里四科的星座区与知识点，名字按 t 的当前语言。 */
export function buildSearchIndex(map: Pick<StarMap, 'stars' | 'subjects' | 'subject' | 'nebulae'>, t: Translate): SearchEntry[] {
  const galaxies = map.subjects.length > 0 ? map.subjects : [{ subjectId: map.subject.subjectId, name: map.subject.name }]
  const galaxyOf = new Map(galaxies.map((g) => [subjectKey(g.subjectId), g]))
  const entries: SearchEntry[] = []
  const regionInfo = new Map<string, { region: ConstellationRegion; constellation: string; subjectId: string; subjectName: string }>()
  // 卡 143：短名也能搜到。
  const nebulaShort = new Map(map.nebulae.flatMap((n) => (n.shortName ? [[n.topicId, n.shortName] as const] : [])))
  let order = 0
  for (const galaxy of galaxies) {
    for (const progress of routeProgress(map, galaxy.subjectId).flatMap(({ rows }) => rows)) {
      const { region } = progress
      const name = t(region.nameKey)
      const constellation = t(region.constellationNameKey)
      const latin = latinOf.get(region.constellation) ?? ''
      regionInfo.set(region.regionId, { region, constellation, subjectId: galaxy.subjectId, subjectName: galaxy.name })
      entries.push({
        kind: 'region',
        id: region.regionId,
        subjectId: galaxy.subjectId,
        subjectName: galaxy.name,
        regionId: region.regionId,
        name,
        constellation,
        ordinal: null,
        status: { kind: 'count', lit: progress.lit, total: progress.total },
        started: progress.state !== 'untouched',
        order: order++,
        foldedName: foldText(name),
        haystack: foldText([name, nebulaShort.get(region.regionId) ?? '', constellation, latin].join(' ')),
      })
    }
  }
  const nebulaOf = new Map(map.nebulae.map((n) => [n.topicId, n]))
  for (const star of map.stars) {
    const region = regionOfUnit(star.unitId) ?? regionById(star.nebulaId)
    let info: { constellation: string; subjectId: string; subjectName: string } | undefined = region ? regionInfo.get(region.regionId) : undefined
    // 重组表之外的知识点：跳到它所在的天区，星座名写天区名。
    if (!region) {
      const nebula = nebulaOf.get(star.nebulaId)
      const galaxy = galaxyOf.get(subjectKey(nebula?.subjectId ?? map.subject.subjectId))
      if (galaxy) info = { constellation: nebula?.name ?? '', subjectId: galaxy.subjectId, subjectName: galaxy.name }
    }
    if (!info) continue
    const at = region ? region.units.indexOf(star.unitId) : -1
    const look = starLook(star)
    entries.push({
      kind: 'unit',
      id: star.unitId,
      subjectId: info.subjectId,
      subjectName: info.subjectName,
      regionId: region?.regionId ?? star.nebulaId,
      unitId: star.unitId,
      name: star.name,
      constellation: info.constellation,
      ordinal: at >= 0 ? at + 1 : null,
      status: { kind: 'look', look },
      started: look === 'lit' || look === 'in_progress',
      order: 0,
      foldedName: foldText(star.name),
      haystack: foldText([star.name, star.shortName ?? ''].join(' ')),
    })
  }
  // 知识点的自然顺序：所在星座区的先后，再按星序。
  const regionOrder = new Map(entries.filter((e) => e.kind === 'region').map((e) => [e.regionId, e.order]))
  for (const entry of entries) {
    if (entry.kind === 'unit') entry.order = (regionOrder.get(entry.regionId) ?? order) * 1000 + (entry.ordinal ?? 999)
  }
  return entries
}

/** 名字与查询的贴合程度，越小越前：等于、开头、某个词开头、包含、只在星座名里。 */
function matchRank(entry: SearchEntry, query: string, tokens: string[]): number {
  const name = entry.foldedName
  if (name === query) return 0
  if (name.startsWith(query)) return 1
  const words = name.split(' ')
  if (tokens.every((token) => words.some((word) => word.startsWith(token)))) return 2
  if (tokens.every((token) => name.includes(token))) return 3
  return 4
}

/**
 * 按查询筛出并排好：星座在前、知识点在后；同类里当前学科优先，已开始的在前，再按贴合程度与自然顺序。
 * 查询的每个词都要出现在名字或星座名里。空查询为空数组。
 */
export function searchEntries(entries: readonly SearchEntry[], query: string, currentSubjectId: string): SearchEntry[] {
  const folded = foldText(query)
  if (!folded) return []
  const tokens = folded.split(' ')
  const current = subjectKey(currentSubjectId)
  return entries
    .filter((entry) => tokens.every((token) => entry.haystack.includes(token)))
    .map((entry) => ({ entry, rank: matchRank(entry, folded, tokens) }))
    .sort(
      (a, b) =>
        (a.entry.kind === b.entry.kind ? 0 : a.entry.kind === 'region' ? -1 : 1) ||
        Number(subjectKey(b.entry.subjectId) === current) - Number(subjectKey(a.entry.subjectId) === current) ||
        Number(b.entry.started) - Number(a.entry.started) ||
        a.rank - b.rank ||
        a.entry.order - b.entry.order,
    )
    .map(({ entry }) => entry)
}

/** 选中一条要跳去哪里：星座只带 regionId，知识点带 unitId。 */
export function jumpTargetOf(entry: SearchEntry): JumpTarget {
  return entry.kind === 'unit' && entry.unitId ? { subjectId: entry.subjectId, regionId: entry.regionId, unitId: entry.unitId } : { subjectId: entry.subjectId, regionId: entry.regionId }
}

/** 卡 139：一个跳转目标的地址：那座星座，带星时选中那颗星。search 是页面现有的查询串。星图里只给区时由页面转转盘，不走这里。 */
export function jumpRoute(map: Pick<StarMap, 'subjects' | 'nebulae' | 'subject'>, { subjectId, regionId, unitId }: JumpTarget, search: string): { to: string; state: { fromSky: true } } {
  const subject = map.subjects.some((s) => s.subjectId === subjectId) ? subjectId : subjectOfNebula(map, regionId)
  const rest = new URLSearchParams(search)
  rest.delete('star')
  const query = rest.toString()
  return { to: clusterPath(subject, regionId, unitId) + (query ? `${unitId ? '&' : '?'}${query}` : ''), state: { fromSky: true } }
}

/**
 * 搜索框空着时给的两个例子（空状态，不是导览）：当前学科的一个星座、一个知识点，都取真实数据。
 * 星座取已开始的第一个，没有就取第一个；知识点取另一个星座里的第一颗（学习中的优先），
 * 没有别的星座时就取同一个星座里的。当前学科没有星座时为空数组。
 */
export function searchExamples(entries: readonly SearchEntry[], currentSubjectId: string): SearchEntry[] {
  const current = subjectKey(currentSubjectId)
  const own = entries.filter((entry) => subjectKey(entry.subjectId) === current).sort((a, b) => a.order - b.order)
  const regions = own.filter((entry) => entry.kind === 'region')
  const region = regions.find((entry) => entry.started) ?? regions[0]
  if (!region) return []
  const units = own.filter((entry) => entry.kind === 'unit')
  const elsewhere = units.filter((entry) => entry.regionId !== region.regionId)
  const pool = elsewhere.length > 0 ? elsewhere : units
  const unit = pool.find((entry) => entry.status.kind === 'look' && entry.status.look === 'in_progress') ?? pool[0]
  return unit ? [region, unit] : [region]
}
