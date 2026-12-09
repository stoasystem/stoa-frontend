/*
 * 卡 136：学科星图按真实星座布局。
 *
 *   - 主题 = 一个真实星座（TOPIC_CONSTELLATION）。知识点按学习顺序（unit.order）先占连线星，
 *     再按亮度借界内暗星；暗星也用完时排在图形下方的行里。mapping 里没有的主题没有图形，
 *     星排成一小团向日葵点阵。
 *   - 天区 = 星团（route/clusters.ts）：先用 layoutClusteredSky 得到天区、章节和 nebulaId，
 *     这些语义一律不变，只改坐标。星的 nebulaId 仍是天区 id，路由契约不动。
 *   - 星座只做等比缩放和平移，不旋转、不变形；同一天区的星座按列排开互不重叠，
 *     天区之间按外接圆留白，学科之间照旧沿带子排开。
 *
 * 纯函数，同样的输入得到同样的天空；不看学习状态。
 */
import { GALAXY_GAP, galaxyOrder } from '@/features/starmap/layout/layout'
import { orderedNebulae, type Nebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { discRadius } from '@/features/starmap/view/geometry'
import { CLUSTER_TABLE, clusterIdOf, type ClusterDefinition } from '@/features/starmap/route/clusters'
import { layoutClusteredSky, gridOf, type ClusteredSky, type ClusterRegion } from '@/features/starmap/route/clusteredSky'
import { CONSTELLATIONS, TOPIC_CONSTELLATION } from '@/features/starmap/constellation/constellationSky.data'
import type { ConstellationData, ConstellationFigure, FigurePoint } from '@/features/starmap/constellation/constellationTypes'
import type { SupportedLanguage } from '@/i18n/languages'

/** 以相邻两颗星的典型间距为 1 的调参。 */
export const CONSTELLATION_SKY = {
  /** 星座最长边 = size * sqrt(知识点数 + 1)。 */
  size: 1.7,
  /** 知识点星之间至少这么远，不够时整体放大，最多放大 maxGrow 倍。 */
  minGap: 0.62,
  maxGrow: 1.9,
  /** 一个星座下方留给主题名与星座名的高度。 */
  labelRoom: 1.5,
  /** 同一天区里两个星座之间。 */
  figureGap: 1.1,
  /** 图形放不下的知识点排成的行：间距与每行最多几颗。 */
  looseStep: 1,
  looseRow: 6,
  /** 天区外接圆之间的留白，占最大半径的比例。 */
  regionGap: 0.3,
  /** 天区网格的宽高倾向：列数 = ceil(sqrt(天区数 * aspect))。布局不知道屏幕方向，取 1 让手机与桌面都放得下。 */
  aspect: 1,
} as const

const byConstellation = new Map(CONSTELLATIONS.map((c) => [c.id, c]))

/** 主题对应的星座数据，没有则 null。 */
export function constellationOf(topicId: string): ConstellationData | null {
  const id = TOPIC_CONSTELLATION[topicId]
  return id ? (byConstellation.get(id) ?? null) : null
}

/** 星座在当前语言的名字。 */
export function constellationName(id: string, language: SupportedLanguage): string | null {
  return byConstellation.get(id)?.names[language] ?? null
}

type Point = { x: number; y: number }
type LocalFigure = {
  topicId: string
  data: ConstellationData | null
  topicName: string
  points: FigurePoint[]
  segments: [number, number][]
  tethers: [number, number][]
  /** 图形外框，不含标签。 */
  w: number
  h: number
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

function nearestGap(points: readonly Point[]): number {
  let best = Infinity
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) best = Math.min(best, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y))
  }
  return best
}

/** 一个主题的星座图，左上角在 (0, 0)，单位是星间距。 */
function layoutFigure(topicId: string, topicName: string, members: readonly Star[]): LocalFigure {
  const c = CONSTELLATION_SKY
  const units = [...members].sort((a, b) => a.order - b.order || (a.unitId < b.unitId ? -1 : a.unitId > b.unitId ? 1 : 0))
  const data = constellationOf(topicId)
  const points: FigurePoint[] = []
  const segments: [number, number][] = []
  const tethers: [number, number][] = []
  if (!data) {
    // 没有星座：向日葵点阵，间距 1。
    units.forEach((unit, i) => {
      const r = Math.sqrt(i + 0.5) * 0.62
      points.push({ x: Math.cos(i * GOLDEN_ANGLE) * r, y: Math.sin(i * GOLDEN_ANGLE) * r, mag: 4, unitId: unit.unitId, kind: 'loose' })
    })
  } else {
    const lineCount = data.mag.length
    const fieldCount = data.fieldMag.length
    for (let i = 0; i < lineCount; i += 1) points.push({ x: data.stars[i * 2], y: data.stars[i * 2 + 1], mag: data.mag[i], unitId: null, kind: 'line' })
    const used = Math.min(fieldCount, Math.max(0, units.length - lineCount))
    for (let i = 0; i < used; i += 1) points.push({ x: data.field[i * 2], y: data.field[i * 2 + 1], mag: data.fieldMag[i], unitId: null, kind: 'field' })
    units.slice(0, lineCount + used).forEach((unit, i) => (points[i].unitId = unit.unitId))
    for (const line of data.lines) for (let k = 1; k < line.length; k += 1) segments.push([line[k - 1], line[k]])
    // 借星挂到最近的连线星。
    for (let f = lineCount; f < points.length; f += 1) {
      let best = 0
      for (let l = 1; l < lineCount; l += 1) {
        if (Math.hypot(points[l].x - points[f].x, points[l].y - points[f].y) < Math.hypot(points[best].x - points[f].x, points[best].y - points[f].y)) best = l
      }
      tethers.push([f, best])
    }
  }
  // 等比缩放：大小随知识点数，知识点挤时再放大。
  let x0 = Math.min(...points.map((p) => p.x))
  let y0 = Math.min(...points.map((p) => p.y))
  const extent = Math.max(1e-6, Math.max(...points.map((p) => p.x)) - x0, Math.max(...points.map((p) => p.y)) - y0)
  let k = data ? (c.size * Math.sqrt(units.length + 1)) / extent : 1
  const occupied = points.filter((p) => p.unitId !== null)
  const gap = nearestGap(occupied) * k
  if (gap < c.minGap && occupied.length > 1) k *= Math.min(c.maxGrow, c.minGap / Math.max(gap, 1e-6))
  for (const p of points) {
    p.x = (p.x - x0) * k
    p.y = (p.y - y0) * k
  }
  let w = Math.max(0, ...points.map((p) => p.x))
  let h = Math.max(0, ...points.map((p) => p.y))
  // 图形放不下的知识点，排在图形下方。
  const rest = units.filter((unit) => !points.some((p) => p.unitId === unit.unitId))
  if (rest.length > 0) {
    const top = h + c.looseStep
    const perRow = Math.max(1, Math.min(c.looseRow, Math.floor(w / c.looseStep) + 1))
    rest.forEach((unit, i) => {
      points.push({ x: (i % perRow) * c.looseStep, y: top + Math.floor(i / perRow) * c.looseStep, mag: 5, unitId: unit.unitId, kind: 'loose' })
    })
    w = Math.max(w, ...points.map((p) => p.x))
    h = Math.max(h, ...points.map((p) => p.y))
  }
  x0 = 0
  y0 = 0
  return { topicId, data, topicName, points, segments, tethers, w: w - x0, h: h - y0 }
}

type Region = {
  id: string
  figures: { figure: LocalFigure; x: number; y: number }[]
  /** 外接圆，圆心为原点，单位同上。 */
  r: number
}

/** 一个天区：星座按列排，列高取总面积的平方根与最高的星座中较大者。 */
function layoutRegion(id: string, figures: readonly LocalFigure[]): Region {
  const c = CONSTELLATION_SKY
  const cellH = (f: LocalFigure) => f.h + c.labelRoom
  const area = figures.reduce((sum, f) => sum + (f.w + c.figureGap) * (cellH(f) + c.figureGap), 0)
  const height = Math.max(Math.sqrt(area) * 0.8, ...figures.map(cellH))
  const placed: Region['figures'] = []
  let colX = 0
  let colW = 0
  let y = 0
  for (const figure of figures) {
    if (y > 0 && y + cellH(figure) > height + 1e-9) {
      colX += colW + c.figureGap
      colW = 0
      y = 0
    }
    placed.push({ figure, x: colX, y })
    y += cellH(figure) + c.figureGap
    colW = Math.max(colW, figure.w)
  }
  // 每列竖直居中。
  const columns = new Map<number, Region['figures']>()
  for (const p of placed) columns.set(p.x, [...(columns.get(p.x) ?? []), p])
  for (const column of columns.values()) {
    const used = column.reduce((sum, p) => sum + cellH(p.figure) + c.figureGap, -c.figureGap)
    for (const p of column) p.y += (height - used) / 2
  }
  const width = colX + colW
  let r = 0
  for (const p of placed) {
    p.x -= width / 2
    p.y -= height / 2
    for (const point of p.figure.points) r = Math.max(r, Math.hypot(p.x + point.x, p.y + point.y))
    r = Math.max(r, Math.hypot(p.x + p.figure.w, p.y + cellH(p.figure)), Math.hypot(p.x, p.y + cellH(p.figure)))
  }
  return { id, figures: placed, r }
}

export type ConstellationSky = ClusteredSky & {
  /** 每个主题的星座图，坐标与星同一套。 */
  figures: ConstellationFigure[]
}

/**
 * 输出与 layoutClusteredSky 兼容（nebulae 是天区、星的 nebulaId 是天区 id、routeChapterId 照旧），
 * 只是坐标换成星座；另给出 figures，星多了 topicId。
 */
export function layoutConstellationSky(
  map: Pick<StarMap, 'nebulae' | 'stars' | 'prerequisites' | 'subjects' | 'subject'>,
  language: SupportedLanguage,
  { table = CLUSTER_TABLE, seed = 116 }: { table?: readonly ClusterDefinition[]; seed?: number } = {},
): ConstellationSky {
  const base = layoutClusteredSky(map, language, { table, seed })
  const topicName = new Map(map.nebulae.map((n) => [n.topicId, n.name]))
  const subjectOfCluster = new Map(base.nebulae.map((n) => [n.topicId, n.subjectId ?? map.subject.subjectId]))
  const membersOf = new Map<string, Star[]>()
  for (const star of map.stars) membersOf.set(star.nebulaId, [...(membersOf.get(star.nebulaId) ?? []), star])

  // 每个天区里的主题，按主题顺序。
  const topicsOf = new Map<string, string[]>()
  for (const nebula of orderedNebulae(map)) {
    if (!membersOf.has(nebula.topicId)) continue
    const cluster = clusterIdOf(nebula.topicId, table)
    topicsOf.set(cluster, [...(topicsOf.get(cluster) ?? []), nebula.topicId])
  }
  const regions = new Map<string, Region>()
  for (const cluster of base.nebulae) {
    const figures = (topicsOf.get(cluster.topicId) ?? []).map((topicId) => layoutFigure(topicId, topicName.get(topicId) ?? topicId, membersOf.get(topicId)!))
    regions.set(cluster.topicId, layoutRegion(cluster.topicId, figures))
  }

  // 天区之间按前置关系挨着放，学科沿带子排开。
  const clusterOfUnit = new Map(base.stars.map((s) => [s.unitId, s.nebulaId]))
  const crossLinks = new Map<string, { a: string; b: string; count: number }>()
  for (const { from, to } of map.prerequisites) {
    const a = clusterOfUnit.get(from)
    const b = clusterOfUnit.get(to)
    if (!a || !b || a === b) continue
    const [first, second] = a < b ? [a, b] : [b, a]
    const key = `${first}\n${second}`
    const link = crossLinks.get(key) ?? { a: first, b: second, count: 0 }
    link.count += 1
    crossLinks.set(key, link)
  }
  const subjects = base.nebulae.map((n) => subjectOfCluster.get(n.topicId)!).filter((id, i, all) => all.indexOf(id) === i)
  const subjectOrder = [...map.subjects.map((s) => s.subjectId).filter((id) => subjects.includes(id)), ...subjects.filter((id) => !map.subjects.some((s) => s.subjectId === id))]
  const localsOf = subjectOrder.map((subjectId) => {
    const own = base.nebulae.filter((n) => subjectOfCluster.get(n.topicId) === subjectId).map((n) => n.topicId)
    return galaxyOrder(own, [...crossLinks.values()]).map((id) => regions.get(id)!)
  })
  const gapOf = (locals: readonly Region[]) => CONSTELLATION_SKY.regionGap * Math.max(...locals.map((l) => l.r))
  const arrange = (radius: (region: Region) => number) => {
    const galaxies = localsOf.map((locals) => ({ locals, ...gridOf(locals, radius, gapOf(locals), Math.max(1, Math.min(locals.length, Math.ceil(Math.sqrt(locals.length * CONSTELLATION_SKY.aspect))))) }))
    const tallest = Math.max(1e-9, ...galaxies.map((g) => g.h))
    const gap = GALAXY_GAP * tallest
    const length = galaxies.reduce((sum, g) => sum + g.w + gap, 0) || 1
    return { galaxies, gap, k: 1 / length }
  }
  // 引擎把天区圆画得比星略大（NEBULA_DISC），按最终比例给它留位置。
  let arranged = arrange((region) => region.r)
  for (let round = 0; round < 4; round += 1) {
    const k = arranged.k
    arranged = arrange((region) => Math.max(region.r, discRadius(region.r * k) / k))
  }
  const { galaxies, gap, k } = arranged

  const placedAt = new Map<string, Point>()
  const regionMap = new Map<string, ClusterRegion>()
  const figures: ConstellationFigure[] = []
  let cursor = gap / 2
  for (const galaxy of galaxies) {
    galaxy.locals.forEach((region, i) => {
      const cx = cursor + galaxy.centres[i].x
      const cy = galaxy.centres[i].y - galaxy.h / 2
      const disc = { x: cx * k, y: 0.5 + cy * k, r: region.r * k }
      regionMap.set(region.id, disc)
      for (const { figure, x, y } of region.figures) {
        const at = (px: number, py: number) => ({ x: (cx + x + px) * k, y: 0.5 + (cy + y + py) * k })
        const points = figure.points.map((p) => ({ ...p, ...at(p.x, p.y) }))
        for (const p of points) if (p.unitId) placedAt.set(p.unitId, { x: p.x, y: p.y })
        const a = at(0, 0)
        const b = at(figure.w, figure.h)
        figures.push({
          topicId: figure.topicId,
          nebulaId: region.id,
          constellationId: figure.data?.id ?? null,
          latin: figure.data?.la ?? null,
          name: figure.data?.names[language] ?? null,
          topicName: figure.topicName,
          points,
          segments: figure.segments,
          tethers: figure.tethers,
          box: { x0: a.x, y0: a.y, x1: b.x, y1: b.y },
        })
      }
    })
    cursor += galaxy.w + gap
  }

  const stars = base.stars.map((star, i) => ({ ...star, topicId: map.stars[i].nebulaId, ...(placedAt.get(star.unitId) ?? { x: star.x, y: star.y }) }))
  const nebulae: Nebula[] = base.nebulae
  return { ...base, nebulae, stars, regions: regionMap, unit: k, figures }
}

/** 横屏时天区的重排：宽高倾向与天区之间的留白，占格子宽高的比例。 */
export const LANDSCAPE_SKY = { aspect: 2.4, gapX: 0.25, gapY: 0.45, galaxyGap: 0.35 } as const

type Arrangeable = Pick<StarMap, 'nebulae' | 'stars' | 'figures'>
const arranged = new WeakMap<object, { figures: Arrangeable['figures']; stars: StarMap['stars']; moved: ConstellationFigure[] }>()

/**
 * 横屏的天空：每个天区连同它的星座整体等比缩放、平移，按更宽的网格排开，
 * 让学科全景横向铺满；天区内部的图形不变。竖屏用 layoutConstellationSky 的原样。
 * 同一份星数组只算一次，重排后的数组保持同一引用。
 */
export function landscapeConstellationSky<T extends Arrangeable>(map: T): T {
  if (!map.figures?.length || map.stars.length === 0) return map
  const known = arranged.get(map.stars)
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
  const all = [...boxes.values()]
  const leftOf = (subject: string) => Math.min(...all.filter((b) => b.subject === subject).map((b) => b.x0))
  const subjects = [...new Set(all.map((b) => b.subject))].sort((a, b) => leftOf(a) - leftOf(b))
  const c = LANDSCAPE_SKY
  // 每个学科：格子取最大的天区，按原来的阅读顺序（先上后下、先左后右）排。
  const galaxies = subjects.map((subject) => {
    const own = all.filter((b) => b.subject === subject)
    const cellW = Math.max(1e-6, ...own.map((b) => b.x1 - b.x0))
    const cellH = Math.max(1e-6, ...own.map((b) => b.y1 - b.y0))
    own.sort((a, b) => Math.round(((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2) / cellH) || (a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2)
    const cols = Math.max(1, Math.min(own.length, Math.ceil(Math.sqrt(own.length * c.aspect))))
    const rows = Math.ceil(own.length / cols)
    const stepX = cellW * (1 + c.gapX)
    const stepY = cellH * (1 + c.gapY)
    const w = cols * stepX - cellW * c.gapX
    const h = rows * stepY - cellH * c.gapY
    const centres = own.map((_, i) => {
      const row = Math.floor(i / cols)
      const inRow = Math.min(cols, own.length - row * cols)
      const left = (w - (inRow * stepX - cellW * c.gapX)) / 2
      return { x: left + (i % cols) * stepX + cellW / 2, y: row * stepY + cellH / 2 }
    })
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
