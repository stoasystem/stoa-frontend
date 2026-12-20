/*
 * 卡 136/137：学科星图按真实星座布局。
 *
 *   - 天区 = 星座区（route/clusters.ts，来自重组表）：一个区一个真实星座，区里的知识点按星序
 *     一一落在连线星上，第 i 个知识点占星表第 i 颗；本学科没有的知识点留下空星，不可点。
 *     表外的知识点（后端新加的）先借界内暗星，再排在图形下方；表外的天区没有图形，星排成向日葵点阵。
 *   - 先用 layoutClusteredSky 得到天区、章节和 nebulaId，这些语义一律不变，只改坐标。
 *   - 星座只做等比缩放和平移，不旋转、不变形。同一学科的星座区按重组表的分区（sector）分组，
 *     按阅读顺序排进网格：一个分区放不进本行余下的格子就换行，分区开头的行上方留出分区标题的高度。
 *     每格装得下它的天区圆，天区圆互不相交；学科之间照旧沿带子排开。
 *
 * 纯函数，同样的输入得到同样的天空；不看学习状态。
 */
import { GALAXY_GAP } from '@/features/starmap/layout/layout'
import type { Nebula, Star, StarMap } from '@/features/starmap/model/starMap'
import { CLUSTER_TABLE, type ClusterDefinition } from '@/features/starmap/route/clusters'
import { layoutClusteredSky, type ClusteredSky, type ClusterRegion } from '@/features/starmap/route/clusteredSky'
import { CONSTELLATIONS, REGIONS_137, SECTORS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { SHORT_NAMES } from '@/features/starmap/constellation/shortNames.data'
import type { ConstellationData, ConstellationFigure, FigurePoint, RegionData } from '@/features/starmap/constellation/constellationTypes'
import type { SupportedLanguage } from '@/i18n/languages'
import { inRegion, SUBJECT_CYCLE, subjectRegionProgress } from '@/features/starmap/constellation/regions'
import { normalSubjectId } from '@/lib/subjects'

/** 以相邻两颗星的典型间距为 1 的调参。 */
export const CONSTELLATION_SKY = {
  /** 星座最长边 = size + perStar * 连线星数：星多的星座稍大，同一学科里大小相近。 */
  size: 4,
  perStar: 0.2,
  /** 连线星之间至少这么远，不够时整体放大，最多放大 maxGrow 倍。 */
  minGap: 0.62,
  maxGrow: 1.3,
  /** 一个星座下方留给星座区名、星座名与进度条的高度。 */
  labelRoom: 4.5,
  /** 左右相邻两格之间，容得下比星座宽的区名。 */
  gapX: 2.4,
  /** 上下相邻两格之间。 */
  gapY: 1.4,
  /** 分区开头的行上方留给分区标题的高度。 */
  sectorRoom: 1.6,
  /** 图形放不下的知识点排成的行：间距与每行最多几颗。 */
  looseStep: 1,
  looseRow: 6,
  /** 卡 137：竖屏固定两列（设计稿手机全景），竖向滚动。 */
  columns: 2,
} as const

const byConstellation = new Map(CONSTELLATIONS.map((c) => [c.id, c]))
const regionById = new Map(REGIONS_137.map((r) => [r.regionId, r]))

/** 星座区对应的星座数据，没有则 null。 */
export function constellationOf(regionId: string): ConstellationData | null {
  const id = regionById.get(regionId)?.constellation
  return id ? (byConstellation.get(id) ?? null) : null
}

/** 星座在当前语言的名字。 */
export function constellationName(id: string, language: SupportedLanguage): string | null {
  return byConstellation.get(id)?.names[language] ?? null
}

type Point = { x: number; y: number }
type LocalFigure = {
  regionId: string
  region: RegionData | null
  data: ConstellationData | null
  name: string
  points: FigurePoint[]
  segments: [number, number][]
  kinds: number[]
  tethers: [number, number][]
  /** 图形外框，不含标签，左上角在 (0, 0)。 */
  w: number
  h: number
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const byOrder = (a: Star, b: Star) => a.order - b.order || (a.unitId < b.unitId ? -1 : a.unitId > b.unitId ? 1 : 0)

function nearestGap(points: readonly Point[]): number {
  let best = Infinity
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) best = Math.min(best, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y))
  }
  return best
}

/** 一个星座区的星座图，左上角在 (0, 0)，单位是星间距。 */
function layoutFigure(regionId: string, name: string, units: readonly string[] | undefined, members: readonly Star[]): LocalFigure {
  const c = CONSTELLATION_SKY
  const region = regionById.get(regionId) ?? null
  const data = constellationOf(regionId)
  const points: FigurePoint[] = []
  const segments: [number, number][] = []
  const tethers: [number, number][] = []
  const kinds: number[] = []
  const present = new Set(members.map((s) => s.unitId))
  const listed = new Set(units ?? [])
  const extras = members.filter((s) => !listed.has(s.unitId)).sort(byOrder)
  if (!data) {
    // 没有星座：向日葵点阵，间距 1。
    ;[...members].sort(byOrder).forEach((unit, i) => {
      const r = Math.sqrt(i + 0.5) * 0.62
      points.push({ x: Math.cos(i * GOLDEN_ANGLE) * r, y: Math.sin(i * GOLDEN_ANGLE) * r, mag: 4, unitId: unit.unitId, kind: 'loose' })
    })
  } else {
    const lineCount = data.mag.length
    // 卡 140：知识点按方案占指定的星，其余连线星是装饰星；孤星落在界内暗星的位置，不连线。
    const starOf = region?.star
    const at = new Map<number, string>()
    const lone: string[] = []
    ;(units ?? []).forEach((unitId, i) => {
      const k = starOf ? starOf[i] : i
      if (k >= 0 && k < lineCount) at.set(k, unitId)
      else lone.push(unitId)
    })
    for (let i = 0; i < lineCount; i += 1) {
      const unitId = at.get(i)
      points.push({ x: data.stars[i * 2], y: data.stars[i * 2 + 1], mag: data.mag[i], unitId: unitId && present.has(unitId) ? unitId : null, kind: 'line' })
    }
    lone.forEach((unitId, j) => {
      const l = region?.lone ?? []
      if (j * 3 + 2 >= l.length || !present.has(unitId)) return
      points.push({ x: l[j * 3], y: l[j * 3 + 1], mag: l[j * 3 + 2], unitId, kind: 'field' })
    })
    const fieldFrom = points.length
    const borrowed = Math.min(data.fieldMag.length, extras.length)
    for (let i = 0; i < borrowed; i += 1) points.push({ x: data.field[i * 2], y: data.field[i * 2 + 1], mag: data.fieldMag[i], unitId: extras[i].unitId, kind: 'field' })
    if (region?.seq) {
      const add = (flat: readonly number[], kind: number) => {
        for (let k = 0; k + 1 < flat.length; k += 2) {
          segments.push([flat[k], flat[k + 1]])
          kinds.push(kind)
        }
      }
      add(region.seq, 0)
      add(region.shape, 1)
      add(region.deco, 2)
    } else {
      for (const line of data.lines) for (let k = 1; k < line.length; k += 1) segments.push([line[k - 1], line[k]])
    }
    // 借来的暗星挂到最近的连线星。
    for (let f = fieldFrom; f < points.length; f += 1) {
      let best = 0
      for (let l = 1; l < lineCount; l += 1) {
        if (Math.hypot(points[l].x - points[f].x, points[l].y - points[f].y) < Math.hypot(points[best].x - points[f].x, points[best].y - points[f].y)) best = l
      }
      tethers.push([f, best])
    }
  }
  // 等比缩放：大小随连线星数，星挤时再放大。
  const x0 = Math.min(...points.map((p) => p.x))
  const y0 = Math.min(...points.map((p) => p.y))
  const extent = Math.max(1e-6, Math.max(...points.map((p) => p.x)) - x0, Math.max(...points.map((p) => p.y)) - y0)
  let k = data ? (c.size + c.perStar * data.mag.length) / extent : 1
  const gap = nearestGap(points) * k
  if (data && gap < c.minGap && points.length > 1) k *= Math.min(c.maxGrow, c.minGap / Math.max(gap, 1e-6))
  for (const p of points) {
    p.x = (p.x - x0) * k
    p.y = (p.y - y0) * k
  }
  let w = Math.max(0, ...points.map((p) => p.x))
  let h = Math.max(0, ...points.map((p) => p.y))
  // 图形放不下的知识点，排在图形下方。
  const rest = (data ? extras : []).filter((unit) => !points.some((p) => p.unitId === unit.unitId))
  if (rest.length > 0) {
    const top = h + c.looseStep
    const perRow = Math.max(1, Math.min(c.looseRow, Math.floor(w / c.looseStep) + 1))
    rest.forEach((unit, i) => {
      points.push({ x: (i % perRow) * c.looseStep, y: top + Math.floor(i / perRow) * c.looseStep, mag: 5, unitId: unit.unitId, kind: 'loose' })
    })
    w = Math.max(w, ...points.map((p) => p.x))
    h = Math.max(h, ...points.map((p) => p.y))
  }
  if (!data) {
    // 表外天区至少一个小星座那么大，星居中；否则一两颗星的天区没有尺寸，对准它时会无限放大。
    const side = c.size
    const dx = Math.max(0, side - w) / 2
    const dy = Math.max(0, side - h) / 2
    for (const p of points) {
      p.x += dx
      p.y += dy
    }
    w = Math.max(w, side)
    h = Math.max(h, side)
  }
  return { regionId, region, data, name, points, segments, kinds, tethers, w, h }
}

/**
 * 按分区排进网格：分区按给定顺序，放不进本行余下的格子就换行（本行为空时照排并折行）。
 * 返回每项的行列，以及哪些行是某个分区的开头。
 */
export function sectorGrid(sectors: readonly (string | null)[], cols: number): { at: { row: number; col: number }[]; sectorRows: Set<number>; rows: number } {
  const at: { row: number; col: number }[] = []
  const sectorRows = new Set<number>()
  let row = 0
  let col = 0
  let i = 0
  while (i < sectors.length) {
    let run = 1
    while (i + run < sectors.length && sectors[i + run] === sectors[i]) run += 1
    if (col > 0 && col + run > cols) {
      row += 1
      col = 0
    }
    sectorRows.add(row)
    for (let j = 0; j < run; j += 1) {
      if (col === cols) {
        row += 1
        col = 0
      }
      at.push({ row, col })
      col += 1
    }
    i += run
  }
  return { at, sectorRows, rows: sectors.length === 0 ? 0 : row + 1 }
}

/**
 * 一个学科的网格：格子一样大，宽取最宽的星座，高取最高的星座加标签；分区开头的行上方加 sectorRoom。
 * 格心相对网格左上角。
 */
function gridOfFigures(figures: readonly LocalFigure[], cols: number) {
  const c = CONSTELLATION_SKY
  const { at, sectorRows, rows } = sectorGrid(
    figures.map((f) => f.region?.sector ?? null),
    cols,
  )
  const cellW = Math.max(0, ...figures.map((f) => f.w))
  const cellH = Math.max(0, ...figures.map((f) => f.h)) + c.labelRoom
  const room = (row: number) => (sectorRows.has(row) ? c.sectorRoom : 0)
  const top: number[] = []
  let y = 0
  for (let row = 0; row < rows; row += 1) {
    top.push(y + room(row))
    y += room(row) + cellH + c.gapY
  }
  const centres = figures.map((_, i) => ({ x: c.gapX / 2 + at[i].col * (cellW + c.gapX) + cellW / 2, y: c.gapY / 2 + top[at[i].row] + cellH / 2 }))
  return { centres, w: cols * (cellW + c.gapX), h: y, cellW, cellH }
}

const columnsFor = (n: number, aspect: number) => Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * aspect))))

export type ConstellationSky = ClusteredSky & {
  /** 每个星座区的星座图，坐标与星同一套。 */
  figures: ConstellationFigure[]
}

/**
 * 输出与 layoutClusteredSky 兼容（nebulae 是星座区、星的 nebulaId 是区 id、routeChapterId 照旧），
 * 只是坐标换成星座；另给出 figures，星多了 topicId。
 */
export function layoutConstellationSky(
  map: Pick<StarMap, 'nebulae' | 'stars' | 'prerequisites' | 'subjects' | 'subject'>,
  language: SupportedLanguage,
  { table = CLUSTER_TABLE, seed = 116 }: { table?: readonly ClusterDefinition[]; seed?: number } = {},
): ConstellationSky {
  const base = layoutClusteredSky(map, language, { table, seed })
  const subjectOf = new Map(base.nebulae.map((n) => [n.topicId, n.subjectId ?? map.subject.subjectId]))
  const membersOf = new Map<string, Star[]>()
  for (const star of base.stars) membersOf.set(star.nebulaId, [...(membersOf.get(star.nebulaId) ?? []), star])

  const figuresOf = new Map<string, LocalFigure[]>()
  for (const nebula of base.nebulae) {
    const definition = table.find((d) => d.clusterId === nebula.topicId)
    const figure = layoutFigure(nebula.topicId, nebula.name, definition?.unitIds, membersOf.get(nebula.topicId) ?? [])
    const subjectId = subjectOf.get(nebula.topicId)!
    figuresOf.set(subjectId, [...(figuresOf.get(subjectId) ?? []), figure])
  }
  const subjects = [...map.subjects.map((s) => s.subjectId).filter((id) => figuresOf.has(id)), ...[...figuresOf.keys()].filter((id) => !map.subjects.some((s) => s.subjectId === id))]
  const galaxies = subjects.map((subjectId) => {
    const own = figuresOf.get(subjectId)!
    return { own, ...gridOfFigures(own, Math.min(own.length, CONSTELLATION_SKY.columns)) }
  })
  const tallest = Math.max(1e-9, ...galaxies.map((g) => g.h))
  const gap = GALAXY_GAP * tallest
  const k = 1 / (galaxies.reduce((sum, g) => sum + g.w + gap, 0) || 1)

  const sectorNames = new Map(SECTORS_137.map((s) => [s.id, s.names[language]]))
  const placedAt = new Map<string, Point>()
  const regionMap = new Map<string, ClusterRegion>()
  const figures: ConstellationFigure[] = []
  let cursor = gap / 2
  for (const galaxy of galaxies) {
    galaxy.own.forEach((figure, i) => {
      const cx = cursor + galaxy.centres[i].x
      const cy = galaxy.centres[i].y - galaxy.h / 2
      regionMap.set(figure.regionId, { x: cx * k, y: 0.5 + cy * k, r: (Math.hypot(galaxy.cellW, galaxy.cellH) / 2) * k })
      const ox = cx - figure.w / 2
      const oy = cy - (figure.h + CONSTELLATION_SKY.labelRoom) / 2
      const at = (px: number, py: number) => ({ x: (ox + px) * k, y: 0.5 + (oy + py) * k })
      const points = figure.points.map((p) => ({ ...p, ...at(p.x, p.y) }))
      for (const p of points) if (p.unitId) placedAt.set(p.unitId, { x: p.x, y: p.y })
      const a = at(0, 0)
      const b = at(figure.w, figure.h)
      figures.push({
        topicId: figure.regionId,
        nebulaId: figure.regionId,
        sector: figure.region?.sector ?? null,
        sectorName: figure.region ? (sectorNames.get(figure.region.sector) ?? null) : null,
        constellationId: figure.data?.id ?? null,
        latin: figure.data?.la ?? null,
        name: figure.data?.names[language] ?? null,
        topicName: SHORT_NAMES[figure.regionId]?.[language] ?? figure.name,
        points,
        segments: figure.segments,
        kinds: figure.kinds.length === figure.segments.length ? figure.kinds : undefined,
        tethers: figure.tethers,
        box: { x0: a.x, y0: a.y, x1: b.x, y1: b.y },
      })
    })
    cursor += galaxy.w + gap
  }

  const stars = base.stars.map((star, i) => ({
    ...star,
    topicId: map.stars[i].nebulaId,
    ...(placedAt.get(star.unitId) ?? { x: star.x, y: star.y }),
    ...withShort(star.unitId, language),
  }))
  const nebulae: Nebula[] = base.nebulae.map((nebula) => ({ ...nebula, ...withShort(nebula.topicId, language) }))
  return { ...base, nebulae, stars, regions: regionMap, unit: k, figures }
}

/** 横屏时的重排：宽高倾向、格与格之间的留白（占格子宽高的比例，下方含标签）、分区标题的高度（占格高的比例）。 */
export const LANDSCAPE_SKY = { aspect: 2.4, gapX: 0.7, gapY: 1.3, sectorRoom: 0.45, galaxyGap: 0.6 } as const

type Arrangeable = Pick<StarMap, 'nebulae' | 'stars' | 'figures'>
const arranged = new WeakMap<object, { figures: Arrangeable['figures']; stars: StarMap['stars']; moved: ConstellationFigure[] }>()

/**
 * 横屏的天空：每个星座区连同它的星座整体等比缩放、平移，按更宽的网格与同样的分区规则排开，
 * 让学科全景横向铺满；区内部的图形不变。竖屏用 layoutConstellationSky 的原样。
 * 同一份星数组只算一次，重排后的数组保持同一引用。
 */
export function landscapeConstellationSky<T extends Arrangeable>(map: T): T {
  if (!map.figures?.length || map.stars.length === 0) return map
  const known = arranged.get(map.stars)
  if (known && known.figures === map.figures) return { ...map, stars: known.stars, figures: known.moved }
  const subjectOf = new Map(map.nebulae.map((n) => [n.topicId, n.subjectId ?? '']))
  const sectorOf = new Map(map.figures.map((f) => [f.nebulaId, f.sector ?? null]))
  type Box = { id: string; subject: string; x0: number; y0: number; x1: number; y1: number }
  const boxes = new Map<string, Box>()
  const grow = (id: string, x0: number, y0: number, x1: number, y1: number) => {
    const box = boxes.get(id) ?? { id, subject: subjectOf.get(id) ?? '', x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    box.x0 = Math.min(box.x0, x0)
    box.y0 = Math.min(box.y0, y0)
    box.x1 = Math.max(box.x1, x1)
    box.y1 = Math.max(box.y1, y1)
    boxes.set(id, box)
  }
  for (const star of map.stars) grow(star.nebulaId, star.x, star.y, star.x, star.y)
  for (const figure of map.figures) if (boxes.has(figure.nebulaId)) grow(figure.nebulaId, figure.box.x0, figure.box.y0, figure.box.x1, figure.box.y1)
  // 天区按 nebulae 的顺序，即重组表的顺序。
  const rank = new Map(map.nebulae.map((n, i) => [n.topicId, i]))
  const all = [...boxes.values()].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity))
  const leftOf = (subject: string) => Math.min(...all.filter((b) => b.subject === subject).map((b) => b.x0))
  const subjects = [...new Set(all.map((b) => b.subject))].sort((a, b) => leftOf(a) - leftOf(b))
  const c = LANDSCAPE_SKY
  // 每个学科：格子取最大的天区，按分区规则排。
  const galaxies = subjects.map((subject) => {
    const own = all.filter((b) => b.subject === subject)
    const cellW = Math.max(1e-6, ...own.map((b) => b.x1 - b.x0))
    const cellH = Math.max(1e-6, ...own.map((b) => b.y1 - b.y0))
    const cols = columnsFor(own.length, c.aspect)
    const { at, sectorRows, rows } = sectorGrid(
      own.map((b) => sectorOf.get(b.id) ?? null),
      cols,
    )
    const stepX = cellW * (1 + c.gapX)
    const room = (row: number) => (sectorRows.has(row) ? cellH * c.sectorRoom : 0)
    const rowTop = Array.from({ length: rows }, (_, row) => Array.from({ length: row }, (_, r) => room(r) + cellH * (1 + c.gapY)).reduce((a, b) => a + b, 0))
    const w = cols * stepX - cellW * c.gapX
    const h = rows === 0 ? 0 : rowTop[rows - 1] + room(rows - 1) + cellH
    const centres = own.map((_, i) => ({ x: at[i].col * stepX + cellW / 2, y: rowTop[at[i].row] + room(at[i].row) + cellH / 2 }))
    return { own, centres, w, h }
  })
  // 学科之间：至少照旧，也不少于最宽学科的 galaxyGap，全景两侧不露出邻居。
  const tallest = Math.max(1e-9, ...galaxies.map((g) => g.h))
  const widest = Math.max(1e-9, ...galaxies.map((g) => g.w))
  const gap = Math.max(GALAXY_GAP * tallest, c.galaxyGap * widest)
  const k = 1 / (galaxies.reduce((sum, g) => sum + g.w + gap, 0) || 1)
  const to = new Map<string, { cx: number; cy: number; nx: number; ny: number }>()
  let cursor = gap / 2
  for (const g of galaxies) {
    g.own.forEach((b, i) => to.set(b.id, { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, nx: (cursor + g.centres[i].x) * k, ny: 0.5 + (g.centres[i].y - g.h / 2) * k }))
    cursor += g.w + gap
  }
  const move = (id: string, x: number, y: number) => {
    const t = to.get(id)
    return t ? { x: t.nx + (x - t.cx) * k, y: t.ny + (y - t.cy) * k } : { x, y }
  }
  const stars = map.stars.map((star) => ({ ...star, ...move(star.nebulaId, star.x, star.y) }))
  const moved = map.figures.map((figure) => {
    const a = move(figure.nebulaId, figure.box.x0, figure.box.y0)
    const b = move(figure.nebulaId, figure.box.x1, figure.box.y1)
    return { ...figure, points: figure.points.map((p) => ({ ...p, ...move(figure.nebulaId, p.x, p.y) })), box: { x0: a.x, y0: a.y, x1: b.x, y1: b.y } }
  })
  arranged.set(map.stars, { figures: map.figures, stars, moved })
  return { ...map, stars, figures: moved }
}

/**
 * 卡 138 A：转盘的天空。各学科按 SUBJECT_CYCLE 排成一条带子，学科里的星座区按重组表顺序（学习顺序）
 * 一座一格；每座按自己的外框等比缩放进同样大的格子（宽高比同正中星座框），不再共用最大天区的格子。
 * 相邻两座的格心相距 step 个格宽，学科之间多空 subjectGap 座，首尾相接处也一样，转到头时邻科不露出来。
 * 悬停时圈住整座的细环按星的外接圆画（`clusterAsDrawn`），斜长的星座外接圆比格子高；所以每座再按外接圆缩：
 * 半径不超过 ringShare 个半格高（引擎保证正中星座框至少这么多格高），细环就收在框里，压不到信息卡。
 */
export const CAROUSEL_SKY = { cellAspect: 400 / 340, step: 2.4, subjectGap: 3, ringShare: 1.12 } as const

const carouselArranged = new WeakMap<object, { figures: Arrangeable['figures']; stars: StarMap['stars']; moved: ConstellationFigure[] }>()

export function carouselConstellationSky<T extends Arrangeable>(map: T): T {
  if (!map.figures?.length || map.stars.length === 0) return map
  const known = carouselArranged.get(map.stars)
  if (known && known.figures === map.figures) return { ...map, stars: known.stars, figures: known.moved }
  const subjectOf = new Map(map.nebulae.map((n) => [n.topicId, n.subjectId ?? '']))
  type Box = { id: string; subject: string; x0: number; y0: number; x1: number; y1: number }
  const boxes = new Map<string, Box>()
  const grow = (id: string, x0: number, y0: number, x1: number, y1: number) => {
    const box = boxes.get(id) ?? { id, subject: subjectOf.get(id) ?? '', x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    box.x0 = Math.min(box.x0, x0)
    box.y0 = Math.min(box.y0, y0)
    box.x1 = Math.max(box.x1, x1)
    box.y1 = Math.max(box.y1, y1)
    boxes.set(id, box)
  }
  for (const star of map.stars) grow(star.nebulaId, star.x, star.y, star.x, star.y)
  for (const figure of map.figures) if (boxes.has(figure.nebulaId)) grow(figure.nebulaId, figure.box.x0, figure.box.y0, figure.box.x1, figure.box.y1)
  // 每座的星的外接圆（圆心在星的外框中心，同 clusterAsDrawn），量到整座外框中心：上下偏开多少也算进去（框只怕上下出界）。
  const ownStars = new Map<string, { x: number; y: number }[]>()
  for (const star of map.stars) ownStars.set(star.nebulaId, [...(ownStars.get(star.nebulaId) ?? []), star])
  const ringReach = (b: Box) => {
    const own = ownStars.get(b.id) ?? []
    if (own.length === 0) return 0
    const sx = (Math.min(...own.map((p) => p.x)) + Math.max(...own.map((p) => p.x))) / 2
    const sy = (Math.min(...own.map((p) => p.y)) + Math.max(...own.map((p) => p.y))) / 2
    const r = Math.max(...own.map((p) => Math.hypot(p.x - sx, p.y - sy)))
    return r + Math.abs(sy - (b.y0 + b.y1) / 2)
  }
  const rank = new Map(map.nebulae.map((n, i) => [n.topicId, i]))
  const all = [...boxes.values()].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity))
  const cycle: readonly string[] = SUBJECT_CYCLE
  const firstSeen = [...new Set(all.map((b) => b.subject))]
  const place = (subject: string) => {
    const at = cycle.indexOf(normalSubjectId(subject) ?? subject)
    return at >= 0 ? at : cycle.length + firstSeen.indexOf(subject)
  }
  const subjects = [...firstSeen].sort((a, b) => place(a) - place(b))
  const c = CAROUSEL_SKY
  const step = 1 / (all.length + c.subjectGap * subjects.length)
  const cellW = step / c.step
  const cellH = cellW / c.cellAspect
  const to = new Map<string, { cx: number; cy: number; nx: number; k: number }>()
  let j = 0
  subjects.forEach((subject, s) => {
    for (const b of all.filter((box) => box.subject === subject)) {
      const w = b.x1 - b.x0
      const h = b.y1 - b.y0
      const reach = ringReach(b)
      const k = w < 1e-9 && h < 1e-9 ? 1 : Math.min(w > 1e-9 ? cellW / w : Infinity, h > 1e-9 ? cellH / h : Infinity, reach > 1e-9 ? (c.ringShare * cellH) / 2 / reach : Infinity)
      to.set(b.id, { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, nx: (j + 0.5 + c.subjectGap * (s + 0.5)) * step, k })
      j += 1
    }
  })
  const move = (id: string, x: number, y: number) => {
    const t = to.get(id)
    return t ? { x: t.nx + (x - t.cx) * t.k, y: 0.5 + (y - t.cy) * t.k } : { x, y }
  }
  const stars = map.stars.map((star) => ({ ...star, ...move(star.nebulaId, star.x, star.y) }))
  const moved = map.figures.map((figure) => {
    const a = move(figure.nebulaId, figure.box.x0, figure.box.y0)
    const b = move(figure.nebulaId, figure.box.x1, figure.box.y1)
    return { ...figure, points: figure.points.map((p) => ({ ...p, ...move(figure.nebulaId, p.x, p.y) })), box: { x0: a.x, y0: a.y, x1: b.x, y1: b.y } }
  })
  carouselArranged.set(map.stars, { figures: map.figures, stars, moved })
  return { ...map, stars, figures: moved }
}

/**
 * 卡 138 A：进学科时转盘停在哪座：有学习中的星的那座，否则同卡 137 的起点星座
 * （放着推荐星且有起点的那座，否则按顺序第一个有起点的），都没有就第一座。没有星座区为 null。
 */
export function carouselHome(map: Pick<StarMap, 'stars'>, subjectId: string): string | null {
  const all = subjectRegionProgress(map, subjectId).filter((p) => p.total > 0)
  if (all.length === 0) return null
  const active = all.find((p) => p.state === 'active')
  if (active) return active.region.regionId
  const recommended = map.stars.filter((s) => s.recommendation)
  const withStart = all.filter((p) => p.startUnitId !== null)
  // A recommended star the regions table does not list (the demo knowledge point) counts in the region it is laid out in.
  const pick = withStart.find((p) => recommended.some((star) => inRegion(star, p.region))) ?? withStart[0] ?? all[0]
  return pick.region.regionId
}

/** 卡 143：有这一语的短名才带上 shortName。 */
function withShort(id: string, language: SupportedLanguage): { shortName?: string } {
  const short = SHORT_NAMES[id]?.[language]
  return short ? { shortName: short } : {}
}
