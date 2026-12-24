/*
 * 卡 136/137：学科星图按真实星座布局。
 *
 *   - 天区 = 星座区（route/clusters.ts，来自重组表）：区里的知识点按学习顺序排成一条路线，
 *     表外的知识点（后端新加的）接在最后；表外的天区没有路线，星排成向日葵点阵。真实星座只留名字，
 *     图形在收藏册的徽章里（2026-12-22）。
 *   - 先用 layoutClusteredSky 得到天区、章节和 nebulaId，这些语义一律不变，只改坐标。
 *   - 同一学科的星座区按重组表的分区（sector）分组，
 *     按阅读顺序排进网格：一个分区放不进本行余下的格子就换行（分区标题卡 138 补起不再画，也不留它的高度）。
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
  /** 一个天区至少这么宽。 */
  size: 4,
  /** 学习路线：一行最多几颗（手机上再多，名字就写到别的星旁边去了），矮屏上三行排不开时一行几颗，左右、上下的间距，隔一颗下沉多少，至少多高。 */
  route: { row: 3, compactRow: 4, stepX: 2, stepY: 1.3, wave: 0.35, least: 1.6 },
  /** 一个星座下方留给星座区名、星座名与进度条的高度。 */
  labelRoom: 4.5,
  /** 左右相邻两格之间，容得下比星座宽的区名。 */
  gapX: 2.4,
  /** 上下相邻两格之间。 */
  gapY: 1.4,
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

/** 每行几颗：放得下就一行，否则折行，行与行差不多长。 */
const perRow = (n: number, most: number = CONSTELLATION_SKY.route.row) => Math.ceil(n / Math.ceil(n / most))

/** 路线上第 i 颗（从 0 起）的位置，单位是星间距；row 是每行几颗。 */
function routeSpot(i: number, row: number): Point {
  const { stepX, stepY, wave } = CONSTELLATION_SKY.route
  const col = i % row
  return { x: col * stepX, y: Math.floor(i / row) * stepY + (col % 2) * wave }
}

/**
 * 一个星座区的学习路线，左上角在 (0, 0)，单位是星间距。
 *
 * 2026-12-22 产品负责人：星座里先学哪颗看不出来。知识点不再迁就真实星座的图形，也不再画装饰星：
 * 按学习顺序排，相邻两颗连线；每一行都从左到右，一行放不下就回到左端起下一行（#872）。
 */
function layoutFigure(regionId: string, name: string, units: readonly string[] | undefined, members: readonly Star[]): LocalFigure {
  const c = CONSTELLATION_SKY
  const region = regionById.get(regionId) ?? null
  const data = constellationOf(regionId)
  const points: FigurePoint[] = []
  const segments: [number, number][] = []
  if (!data) {
    // 没有星座：向日葵点阵，间距 1。
    ;[...members].sort(byOrder).forEach((unit, i) => {
      const r = Math.sqrt(i + 0.5) * 0.62
      points.push({ x: Math.cos(i * GOLDEN_ANGLE) * r, y: Math.sin(i * GOLDEN_ANGLE) * r, mag: 4, unitId: unit.unitId, kind: 'loose' })
    })
  } else {
    // 次序即 RegionShell 的 regionMembers：表里的在前，表外的按 order 接在后面。
    const place = new Map((units ?? []).map((unitId, i) => [unitId, i]))
    const inOrder = [...members].sort((a, b) => (place.get(a.unitId) ?? Infinity) - (place.get(b.unitId) ?? Infinity) || byOrder(a, b))
    const row = perRow(inOrder.length)
    inOrder.forEach((star, i) => {
      points.push({ ...routeSpot(i, row), mag: 3, unitId: star.unitId, kind: 'line' })
      if (i > 0) segments.push([i - 1, i])
    })
  }
  const x0 = Math.min(...points.map((p) => p.x))
  const y0 = Math.min(...points.map((p) => p.y))
  const right = Math.max(...points.map((p) => p.x))
  const low = Math.max(...points.map((p) => p.y))
  // 至少一个小星座那么大，星居中；否则一两颗星的天区没有尺寸，对准它时会无限放大。
  const w = Math.max(c.size, right - x0)
  const h = Math.max(data ? c.route.least : c.size, low - y0)
  for (const p of points) {
    p.x += (w - (right - x0)) / 2 - x0
    p.y += (h - (low - y0)) / 2 - y0
  }
  return { regionId, region, data, name, points, segments, kinds: segments.map(() => 0), tethers: [], w, h }
}

/**
 * 按分区排进网格：分区按给定顺序，放不进本行余下的格子就换行（本行为空时照排并折行）。
 * 返回每项的行列与行数。分区标题不再画在画布上（卡 138 补），行上方不再留它的高度。
 */
export function sectorGrid(sectors: readonly (string | null)[], cols: number): { at: { row: number; col: number }[]; rows: number } {
  const at: { row: number; col: number }[] = []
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
  return { at, rows: sectors.length === 0 ? 0 : row + 1 }
}

/**
 * 一个学科的网格：格子一样大，宽取最宽的星座，高取最高的星座加标签。
 * 格心相对网格左上角。
 */
function gridOfFigures(figures: readonly LocalFigure[], cols: number) {
  const c = CONSTELLATION_SKY
  const { at, rows } = sectorGrid(
    figures.map((f) => f.region?.sector ?? null),
    cols,
  )
  const cellW = Math.max(0, ...figures.map((f) => f.w))
  const cellH = Math.max(0, ...figures.map((f) => f.h)) + c.labelRoom
  const top: number[] = []
  let y = 0
  for (let row = 0; row < rows; row += 1) {
    top.push(y)
    y += cellH + c.gapY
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

const compacted = new WeakMap<object, { figures: Arrangeable['figures']; stars: StarMap['stars']; moved: ConstellationFigure[] }>()

/**
 * 矮屏（手机横放、最小的竖屏）的天空：三行以上的路线改成每行最多 `route.compactRow` 颗，少一行；
 * 每行仍从左到右、次序不变，图形的中心不动。两行以内的不变。
 */
export function compactConstellationSky<T extends Arrangeable>(map: T): T {
  if (!map.figures?.length || map.stars.length === 0) return map
  const known = compacted.get(map.stars)
  if (known && known.figures === map.figures) return { ...map, stars: known.stars, figures: known.moved }
  const { route, size } = CONSTELLATION_SKY
  const placedAt = new Map<string, Point>()
  const moved = map.figures.map((figure) => {
    const n = figure.points.length
    if (figure.segments.length !== n - 1 || n <= route.row * 2) return figure
    const row = perRow(n, route.compactRow)
    const unit = (figure.points[1].x - figure.points[0].x) / route.stepX
    const spots = figure.points.map((_, i) => routeSpot(i, row))
    const [w, h] = [Math.max(...spots.map((p) => p.x)), Math.max(...spots.map((p) => p.y))]
    const [cx, cy] = [(figure.box.x0 + figure.box.x1) / 2, (figure.box.y0 + figure.box.y1) / 2]
    const [halfW, halfH] = [Math.max(size, w) / 2, Math.max(route.least, h) / 2]
    const points = figure.points.map((p, i) => ({ ...p, x: cx + (spots[i].x - w / 2) * unit, y: cy + (spots[i].y - h / 2) * unit }))
    for (const p of points) if (p.unitId) placedAt.set(p.unitId, { x: p.x, y: p.y })
    return { ...figure, points, box: { x0: cx - halfW * unit, y0: cy - halfH * unit, x1: cx + halfW * unit, y1: cy + halfH * unit } }
  })
  const stars = map.stars.map((star) => ({ ...star, ...placedAt.get(star.unitId) }))
  compacted.set(map.stars, { figures: map.figures, stars, moved })
  return { ...map, stars, figures: moved }
}

/** 横屏时的重排：宽高倾向、格与格之间的留白（占格子宽高的比例，下方含标签）。 */
export const LANDSCAPE_SKY = { aspect: 2.4, gapX: 0.7, gapY: 1.3, galaxyGap: 0.6 } as const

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
    const { at, rows } = sectorGrid(
      own.map((b) => sectorOf.get(b.id) ?? null),
      cols,
    )
    const stepX = cellW * (1 + c.gapX)
    const stepY = cellH * (1 + c.gapY)
    const w = cols * stepX - cellW * c.gapX
    const h = rows === 0 ? 0 : (rows - 1) * stepY + cellH
    const centres = own.map((_, i) => ({ x: at[i].col * stepX + cellW / 2, y: at[i].row * stepY + cellH / 2 }))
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
 */
export const CAROUSEL_SKY = { cellAspect: 400 / 340, step: 2.4, subjectGap: 3 } as const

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
      const k = w < 1e-9 && h < 1e-9 ? 1 : Math.min(w > 1e-9 ? cellW / w : Infinity, h > 1e-9 ? cellH / h : Infinity)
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
