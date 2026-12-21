/*
 * 卡 140 原型：第 1 级的学科星座树。一个学科的星座从学科行星长成一棵树（手机往上长；宽屏的舞台扁，
 * 同一套摆位转 90° 往右长），树枝是主依赖，
 * 从细暗到粗亮表示先后；次要依赖只在指到或选中一座时显示。依赖只是推荐，哪一座都能点开。
 * 平时只写推荐那一座的名字，其余指到或选中才写。
 * 树上每一座画成一颗星：星的大小随知识点数，外圈是进度，学完整颗点亮；点开才是星座图。
 *
 * 2026-12-17（用户：在这张图上展开、折叠、加灯塔，不另做页面）：
 *   - 折叠：低于学生学年、没有缺口证据的星座收进行星旁的一个「根基」（`fold/constellationFold.ts`），
 *     点开才画回原位；它们空出的行让给余下的星座（`fold/foldTree.ts`），余下的都写名字。
 *   - 迷雾：高出学年两年以上的星座留在原位，暗着、不写名字，铺一层星图自己的星云画法；
 *     选中或指到才写名字。通向它们（或收进根基的）的线照样能画。
 *   - 灯塔（#834）：最多两座，沿树枝从学生走到的地方画到灯塔；Murmi 的面板在右下角。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { readTheme } from '@/features/starmap/components/StarMapView'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { inRegion, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { foldConstellations, prerequisiteFarAhead, type ConstellationBand } from '@/features/starmap/fold/constellationFold'
import { FOUNDATIONS, foldTree, type PlacedNode } from '@/features/starmap/fold/foldTree'
import { useMapExtras } from '@/features/starmap/fold/mapExtras'
import { guideSeen, LighthousePanel, Sparkle, type CornerSlot, type LighthouseTarget } from '@/features/starmap/lighthouse/LighthousePanel'
import { lighthouseSteps, PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import { shortNameOf, type StarMap } from '@/features/starmap/model/starMap'
import { CLOUD_REACH, paintNebulaCloud } from '@/features/starmap/render/galaxy'
import type { SceneData, StarMapTheme } from '@/features/starmap/render/types'
import { GALAXY_COLOURS, type Rgb } from '@/features/starmap/view/semanticZoom'
import type { SupportedLanguage } from '@/i18n/languages'
import { normalSubjectId } from '@/lib/subjects'
import { cn } from '@/lib/utils'

/** 布局参数，CSS px。 */
export const TREE = {
  wide: { figure: 64, planet: 48, maxWidth: 0, foot: 24, head: 64 },
  phone: { figure: 46, planet: 28, maxWidth: 480, foot: 6, head: 28 },
  /** 根离行星多远（以行为单位）。 */
  rootRise: 0.7,
  /** 树枝分成几段过渡，线宽与不透明度从先到后。 */
  steps: 8,
  width: [0.6, 3.4] as const,
  alpha: [0.2, 0.95] as const,
  alsoDash: '2 5',
  /** A branch whose prerequisite is more than two years above (ADR 0008 point 4). */
  farDash: '6 6',
  flowSeconds: 2.4,
  ring: 6,
  /** 树枝两端离星中心多远，占节点边长的比例。 */
  reach: 0.42,
  /** 星核半径占节点边长的比例，随知识点数在两端之间取。 */
  core: [0.1, 0.2] as const,
  coreUnits: [2, 14] as const,
  /** 进度圈半径与光晕半径，占节点边长的比例。 */
  orbit: 0.36,
  halo: 0.48,
  /** 离左右边多近时，名字改为贴边对齐，占树宽的比例。 */
  edge: 0.3,
  /** 有根基时根离行星多远（行），根基本身在多远。 */
  foldRise: 1.35,
  foundationsAt: 0.6,
  /** 星的边长不超过列宽的这个比例，名字不超过一行（宽屏）或一列（手机）宽。 */
  figureShare: 0.62,
  figureMin: 34,
  nameMax: 168,
  /** 迷雾里的星座多暗。 */
  fogOpacity: 0.42,
  /** 选中一座时，不在它路线上的星座、枝条多暗。 */
  pickFade: 0.18,
  /** 卡 143：名字估宽（每字 px）、左右内边距、各样子的高、离星的距离；放不下时按优先级让位。 */
  name: { charPx: 7, padPx: 16, lineH: { next: 24, active: 26, done: 38, open: 22, later: 22 }, gapPx: 8 },
  /** The bar for the one picked, at the tree's top: its height (min-h-11), and on wide its inset and widest. */
  openBar: { h: 44, wideInset: 24, wideMax: 340, phoneInset: 12 },
} as const

/** 卡 143：树上名字的样子；顺序也是放不下时谁先留。 */
type TreeLook = 'next' | 'active' | 'done' | 'open' | 'later'
const LOOK_RANK: Record<TreeLook, number> = { next: 0, active: 1, done: 2, open: 3, later: 4 }

function treeLook(p: RegionProgress, next: boolean): TreeLook {
  if (next) return 'next'
  if (p.state === 'done') return 'done'
  if (p.state === 'active' || p.state === 'started') return 'active'
  return p.startBlockedBy ? 'later' : 'open'
}

type NameBox = { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: NameBox, b: NameBox) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** 树上的一座：一颗星。 */
function TreeStar({ p, size }: { p: RegionProgress; size: number }) {
  const [lo, hi] = TREE.coreUnits
  const k = Math.min(1, Math.max(0, (p.total - lo) / (hi - lo)))
  const core = size * (TREE.core[0] + (TREE.core[1] - TREE.core[0]) * k)
  const orbit = size * TREE.orbit
  const share = p.lit / Math.max(1, p.total)
  const len = 2 * Math.PI * orbit
  const m = size / 2
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="starmap-tree-star block overflow-visible" data-state={p.state}>
      <circle cx={m} cy={m} r={size * TREE.halo} className="starmap-tree-star-halo" />
      <circle cx={m} cy={m} r={orbit} className="starmap-tree-star-track" />
      {share > 0 && (
        <circle cx={m} cy={m} r={orbit} className="starmap-tree-star-fill" strokeDasharray={`${len * share} ${len}`} transform={`rotate(-90 ${m} ${m})`} />
      )}
      <circle cx={m} cy={m} r={core} className="starmap-tree-star-core" />
    </svg>
  )
}

/**
 * 设计稿手工摆位：x 以列宽为单位、相对中线；y 以行为单位，0 是根。w 是整棵树的列数，ys 是行高倍数。
 * 键是星座区 id 去掉学科前缀。
 */
export const TREE_POSITIONS: Readonly<Record<string, { w: number; ys: number; at: Readonly<Record<string, readonly [number, number]>> }>> = {
  math: {
    w: 4.7,
    ys: 1,
    at: {
      integers: [0, 0], counting: [-1.9, 0.85], fractions: [-0.95, 1.05], shapes: [0.75, 1.05], measures: [1.8, 0.85],
      'number-systems': [-1.45, 2.05], equations: [-1.0, 3.05], 'plane-geometry': [1.05, 2.75],
      'lines-circles': [0.55, 3.9], solids: [1.8, 3.75], functions: [-1.45, 4.15], sequences: [-1.1, 5.35],
      statistics: [-0.25, 4.7], probability: [0, 5.85], conics: [0.6, 5.0], vectors: [1.5, 4.85],
    },
  },
  english: {
    w: 4.9,
    ys: 1.7,
    at: {
      verbs: [0.1, 0], food: [-1.15, -0.1], culture: [-2.0, 0.05], 'word-classes': [1.6, -0.05], 'me-health': [1.95, 0.85],
      'daily-school': [-1.7, 0.9], 'nature-science': [-0.8, 1.15], travel: [1.0, 0.6], sentences: [0.2, 1.95],
      leisure: [1.0, 2.4], sounds: [-0.6, 2.55],
    },
  },
  german: {
    w: 5.3,
    ys: 2.1,
    at: {
      'word-classes': [0, 0], 'letters-sounds': [-1.2, -0.05], 'vocabulary-language': [1.2, -0.05], reading: [-2.2, 0.25],
      literature: [2.2, 0.25], 'spelling-rules': [-0.8, 1.0], 'verb-forms': [0.8, 1.0], sentences: [0, 1.9],
    },
  },
  physics: {
    w: 2.5,
    ys: 1.6,
    at: {
      forces: [0, 0], 'motion-energy': [0, 1.0], heat: [-0.7, 1.9], 'waves-sound-light': [0.65, 1.85],
      'circuits-magnetism': [0.7, 2.9], 'fields-modern': [-0.35, 3.3],
    },
  },
}

export type TreeNode = { id: string; parent: string | null; x: number; y: number }

/** 没有手工摆位时的整齐树：叶子依次占一列，父节点在子节点正中；x 相对中线，y 是深度。 */
export function treeLayout(regions: readonly { regionId: string; parent: string | null }[]): { nodes: TreeNode[]; w: number; ys: number } {
  const ids = new Set(regions.map((r) => r.regionId))
  const children = new Map<string | null, string[]>()
  for (const r of regions) {
    const parent = r.parent && ids.has(r.parent) ? r.parent : null
    children.set(parent, [...(children.get(parent) ?? []), r.regionId])
  }
  const nodes: TreeNode[] = []
  let next = 0
  const place = (id: string, parent: string | null, depth: number): number => {
    const at = (children.get(id) ?? []).map((kid) => place(kid, id, depth + 1))
    const x = at.length > 0 ? (at[0] + at[at.length - 1]) / 2 : next++
    nodes.push({ id, parent, x, y: depth })
    return x
  }
  for (const root of children.get(null) ?? []) place(root, null, 0)
  const mid = (Math.max(1, next) - 1) / 2
  return { nodes: nodes.map((n) => ({ ...n, x: n.x - mid })), w: Math.max(1, next), ys: 1 }
}

/** 一个学科的树：有手工摆位且每座都摆了就用它，否则用整齐树。 */
export function subjectTree(subjectId: string, regions: readonly { regionId: string; parent: string | null }[]): { nodes: TreeNode[]; w: number; ys: number } {
  const hand = TREE_POSITIONS[subjectId]
  const short = (id: string) => id.slice(subjectId.length + 1)
  if (!hand || regions.some((r) => !hand.at[short(r.regionId)])) return treeLayout(regions)
  const ids = new Set(regions.map((r) => r.regionId))
  return {
    nodes: regions.map((r) => ({ id: r.regionId, parent: r.parent && ids.has(r.parent) ? r.parent : null, x: hand.at[short(r.regionId)][0], y: hand.at[short(r.regionId)][1] })),
    w: hand.w,
    ys: hand.ys,
  }
}

type Point = { x: number; y: number }

function Branch({ from, to, gold, flow, dim, dashed }: { from: Point; to: Point; gold: boolean; flow: boolean; dim?: boolean; dashed?: boolean }) {
  const at = (t: number): Point => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
  return (
    <g
      className={gold ? 'starmap-tree-branch-lit' : 'starmap-tree-branch'}
      strokeLinecap="round"
      opacity={dim ? TREE.fogOpacity : undefined}
      // A prerequisite far above (ADR 0008 point 4): the dependency stays, dashed, along one pattern over the whole branch.
      strokeDasharray={dashed ? TREE.farDash : undefined}
    >
      {Array.from({ length: TREE.steps }, (_, i) => {
        const a = at(i / TREE.steps)
        const b = at((i + 1) / TREE.steps)
        const mid = (i + 0.5) / TREE.steps
        const along = Math.hypot(a.x - from.x, a.y - from.y)
        return (
          <line
            key={i}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            strokeWidth={TREE.width[0] + (TREE.width[1] - TREE.width[0]) * mid}
            opacity={TREE.alpha[0] + (TREE.alpha[1] - TREE.alpha[0]) * mid}
            strokeDashoffset={dashed ? -along : undefined}
          />
        )
      })}
      {flow && (
        <circle r={TREE.width[1]} className="starmap-tree-flow">
          <animateMotion dur={`${TREE.flowSeconds}s`} repeatCount="indefinite" path={`M${from.x} ${from.y}L${to.x} ${to.y}`} />
        </circle>
      )}
    </g>
  )
}

/** 一段灯塔路线：走过的金色实线，没走过的冰蓝虚线加流动光点（减弱动效下不动）。 */
function RouteStepLine({ from, to, walked, flow }: { from: Point; to: Point; walked: boolean; flow: boolean }) {
  return (
    <g data-lighthouse-step={walked ? 'walked' : 'ahead'} strokeLinecap="round">
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className={walked ? 'starmap-tree-route-walked' : 'starmap-tree-route'} />
      {!walked && flow && (
        <circle r={TREE.width[1] * 0.8} className="starmap-tree-route-flow">
          <animateMotion dur={`${TREE.flowSeconds * 1.5}s`} repeatCount="indefinite" path={`M${from.x} ${from.y}L${to.x} ${to.y}`} />
        </circle>
      )}
    </g>
  )
}

/** 根基：收起来的星座画成一圈小星，外面一道虚线环。 */
function FoundationsGlyph({ size, count }: { size: number; count: number }) {
  const m = size / 2
  const dots = Math.min(7, Math.max(3, count))
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="starmap-tree-foundations block overflow-visible">
      <circle cx={m} cy={m} r={size * TREE.halo} className="starmap-tree-foundations-halo" />
      <circle cx={m} cy={m} r={size * TREE.orbit} className="starmap-tree-foundations-ring" />
      {Array.from({ length: dots }, (_, i) => {
        const a = (i / dots) * Math.PI * 2 - Math.PI / 2
        return <circle key={i} cx={m + Math.cos(a) * size * 0.19} cy={m + Math.sin(a) * size * 0.19} r={size * 0.055} className="starmap-tree-foundations-dot" />
      })}
    </svg>
  )
}

/** 地平线章节：没有星，画成一道冰蓝虚线环，中间一颗四芒。 */
function HorizonGlyph({ size }: { size: number }) {
  const m = size / 2
  return (
    <span aria-hidden="true" className="relative block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 overflow-visible">
        <circle cx={m} cy={m} r={size * TREE.orbit} className="starmap-tree-horizon-ring" />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        <Sparkle size={size * 0.38} />
      </span>
    </span>
  )
}

const NO_COLOUR: Rgb = [201, 199, 192]
const FOG_TILE = 512

/** 迷雾：把迷雾里的星座当作一团星云的星，用星图自己的星云画法画一次。没有 2D 画布（测试）就不画。 */
function useFog(points: readonly Point[], subjectId: string, theme: StarMapTheme | null): { href: string; centre: Point; size: number } | null {
  const key = points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';')
  return useMemo(() => {
    if (!theme || points.length === 0 || typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return null
    const canvas = document.createElement('canvas')
    canvas.width = FOG_TILE
    canvas.height = FOG_TILE
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
    const r = Math.max(60, ...points.map((p) => Math.hypot(p.x - centre.x, p.y - centre.y))) + 50
    const colour = (GALAXY_COLOURS as Record<string, { base: Rgb }>)[normalSubjectId(subjectId) ?? subjectId]?.base ?? NO_COLOUR
    const scene = {
      count: points.length,
      nebula: points.map(() => 0),
      mapX: xs,
      mapY: ys,
      state: points.map(() => 3),
      nebulae: [{ x: centre.x, y: centre.y, r, colour }],
    } as unknown as SceneData
    paintNebulaCloud(ctx, FOG_TILE, scene, 0, theme, (width, height) => {
      const brush = document.createElement('canvas')
      brush.width = width
      brush.height = height
      return brush
    })
    return { href: canvas.toDataURL(), centre, size: 2 * r * CLOUD_REACH }
  }, [key, subjectId, theme])
}

export function ConstellationTree({
  map,
  subjectId,
  subjectName,
  homeId,
  wide,
  width,
  top,
  bottom,
  reducedMotion,
  onOpen,
  corner,
}: {
  map: StarMap
  subjectId: string
  subjectName: string
  /** 推荐接着学的那一座。 */
  homeId: string | null
  wide: boolean
  width: number
  /** 树占的竖向范围，舞台 CSS px。 */
  top: number
  bottom: number
  reducedMotion: boolean
  onOpen: (regionId: string) => void
  /** The map's corner column, for Murmi's lighthouse button. */
  corner?: CornerSlot
}) {
  const { t, i18n } = useTranslation('starmap')
  const language = (['de', 'en', 'fr', 'it'].includes(i18n.language) ? i18n.language : 'en') as SupportedLanguage
  const extras = useMapExtras()
  const progress = useMemo(() => subjectRegionProgress(map, subjectId).filter((p) => p.total > 0), [map, subjectId])
  const layout = useMemo(() => subjectTree(progress[0]?.region.subjectId ?? subjectId, progress.map((p) => p.region)), [progress, subjectId])
  const folds = useMemo(
    () => foldConstellations(progress.map((p) => ({ regionId: p.region.regionId, stars: map.stars.filter((star) => inRegion(star, p.region)) })), extras.studentYear),
    [progress, map.stars, extras.studentYear],
  )
  const bandOf = (id: string): ConstellationBand => folds.get(id)?.band ?? 'view'
  const treeIds = useMemo(() => new Set(layout.nodes.map((n) => n.id)), [layout])
  const subjectKey = normalSubjectId(subjectId) ?? subjectId
  const horizons = useMemo(
    () => extras.horizonChapters.filter((h) => (normalSubjectId(h.subjectId) ?? h.subjectId) === subjectKey && h.zoneIds.some((id) => treeIds.has(id))),
    [extras.horizonChapters, subjectKey, treeIds],
  )
  const [foundationsOpen, setFoundationsOpen] = useState(false)
  const placed = useMemo(
    () => foldTree(layout.nodes, (id) => folds.get(id)?.band ?? 'view', foundationsOpen, horizons.map((h) => ({ id: h.chapterId, zoneIds: h.zoneIds }))),
    [layout, folds, foundationsOpen, horizons],
  )
  const [hover, setHover] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const related = hover ?? picked
  const c = wide ? TREE.wide : TREE.phone
  const height = Math.max(0, bottom - top)
  const byId = new Map(progress.map((p) => [p.region.regionId, p]))
  const nodeOf = new Map(placed.nodes.map((n) => [n.id, n]))
  // The page's home may sit in Foundations (below the student's year, folded away): the tree's next one is then
  // picked among the constellations it draws, the way carouselHome picks -- in progress first, then the one with a
  // recommended star, then the first with somewhere to start.
  const home = ((): string | null => {
    const drawnHere = (id: string) => ['view', 'gap'].includes(nodeOf.get(id)?.band ?? '')
    if (homeId && drawnHere(homeId)) return homeId
    const open = progress.filter((p) => drawnHere(p.region.regionId) && p.state !== 'done')
    const withStart = open.filter((p) => p.startUnitId !== null)
    const recommended = map.stars.filter((star) => star.recommendation)
    const pick =
      open.find((p) => p.state === 'active') ??
      withStart.find((p) => recommended.some((star) => inRegion(star, p.region))) ??
      withStart[0]
    return pick?.region.regionId ?? null
  })()
  const hasFoundations = placed.folded > 0
  const rise = hasFoundations ? TREE.foldRise : TREE.rootRise
  // across 是树的横向（列），along 是生长方向（行）：手机上是宽与高，宽屏对调。
  const across = wide ? height : Math.min(width, c.maxWidth)
  const along = wide ? width : height
  const colRaw = (across - c.figure - (wide ? TREE.ring * 4 : 0)) / Math.max(1, layout.w - 1)
  const figure = Math.round(Math.max(TREE.figureMin, Math.min(c.figure, colRaw * TREE.figureShare)))
  const col = (across - figure - (wide ? TREE.ring * 4 : 0)) / Math.max(1, layout.w - 1)
  const tallest = placed.tallest * layout.ys
  const ground = c.foot + c.planet
  const row = (along - ground - c.head - figure / 2) / (tallest + rise)
  const toPoint = (a: number, b: number): Point => (wide ? { x: b, y: height / 2 + a } : { x: width / 2 + a, y: height - b })
  const centre = (n: PlacedNode): Point => toPoint(n.x * col, ground + (n.y * layout.ys + rise) * row)
  const planet: Point = wide ? { x: c.foot + c.planet / 2, y: height / 2 } : { x: width / 2, y: height - c.foot - c.planet / 2 }
  const foundations = toPoint(0, ground + TREE.foundationsAt * row)
  const half = figure / 2
  // 一个 id 画在哪：画着的星座；收进根基的画在根基；行星。
  const pointOf = (id: string): Point | null => {
    if (id === PLANET) return planet
    if (id === FOUNDATIONS) return foundations
    const n = nodeOf.get(id)
    if (n) return centre(n)
    return hasFoundations && bandOf(id) === 'folded' ? foundations : null
  }
  const reachOf = (id: string) => (id === PLANET ? c.planet / 2 + TREE.ring : figure * TREE.reach)
  // 树枝两端各退到星座图外。
  const branch = (from: Point, to: Point, fromReach: number, toReach = figure * TREE.reach): [Point, Point] => {
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const ux = (to.x - from.x) / d
    const uy = (to.y - from.y) / d
    const a = Math.min(fromReach, d * 0.4)
    const b = Math.min(toReach, d * 0.4)
    return [{ x: from.x + ux * a, y: from.y + uy * a }, { x: to.x - ux * b, y: to.y - uy * b }]
  }
  const done = (p: RegionProgress | undefined) => p?.state === 'done'
  const relatedRegion = related ? byId.get(related) : undefined
  const horizonById = new Map(horizons.map((h) => [h.chapterId, h]))
  const nebulaOf = (id: string) => map.nebulae.find((n) => n.topicId === id)
  const name = (id: string) => horizonById.get(id)?.names[language] ?? nebulaOf(id)?.name ?? t(byId.get(id)?.region.nameKey ?? id)
  const short = (id: string) => {
    const nebula = nebulaOf(id)
    return nebula ? shortNameOf(nebula) : name(id)
  }

  // 灯塔：资料里的（或刚存的），只认这张图上有的。
  const [held, setHeld] = useState<string[] | null>(null)
  const lighthouses = (held ?? [...extras.lighthouses]).filter((id) => treeIds.has(id) || horizonById.has(id))
  const parentOf = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n.parent])), [layout])
  const reached = (id: string) => done(byId.get(id)) || bandOf(id) === 'folded'
  const horizonZones = new Map(horizons.map((h) => [h.chapterId, h.zoneIds]))
  const routes: { id: string; steps: RouteStep[] }[] = lighthouses.map((id) => ({ id, steps: lighthouseSteps(id, parentOf, reached, horizonZones) }))
  const onRoute = new Set(routes.flatMap((r) => r.steps.map((s) => s.to)))
  // The constellation picked shows the way there from what is already reached, drawn like a lighthouse route.
  const pickedRoute: RouteStep[] = picked && !lighthouses.includes(picked) ? lighthouseSteps(picked, parentOf, reached, horizonZones) : []
  // What stays bright while one is picked: it, the way there, and the branch it grows on down to the planet. The rest fades.
  const onPicked = ((): Set<string> | null => {
    if (!picked) return null
    const keep = new Set<string>([picked, PLANET])
    for (const step of routes.find((r) => r.id === picked)?.steps ?? pickedRoute) keep.add(step.from).add(step.to)
    for (const id of [...keep]) {
      let at = parentOf.get(id) ?? null
      while (at !== null && !keep.has(at)) {
        keep.add(at)
        at = parentOf.get(at) ?? null
      }
    }
    if ([...keep].some((id) => id === FOUNDATIONS || (treeIds.has(id) && bandOf(id) === 'folded'))) keep.add(FOUNDATIONS)
    return keep
  })()
  const faded = (id: string) => onPicked !== null && !onPicked.has(id)
  const fadeOf = (id: string) => (faded(id) ? TREE.pickFade : undefined)
  const targets = useMemo(() => {
    const out = new Map<string, LighthouseTarget>()
    for (const n of layout.nodes) out.set(n.id, { name: name(n.id), kind: 'zone', subjectName })
    for (const h of horizons) out.set(h.chapterId, { name: h.names[language], kind: 'horizon', subjectName })
    return out
  }, [layout, horizons, language, subjectName, map.nebulae])
  // Opens by itself once, for a student with no lighthouse, when the profile (which says whether lighthouses exist) has come.
  const [panelOpen, setPanelOpen] = useState(false)
  const offered = useRef(false)
  const offer = extras.provided && extras.lighthouses.length === 0
  useEffect(() => {
    if (!extras.provided || offered.current) return
    offered.current = true
    if (offer && !guideSeen()) setPanelOpen(true)
  }, [extras.provided, offer])

  const frame = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useState<StarMapTheme | null>(null)
  useEffect(() => {
    if (frame.current) setTheme(readTheme(frame.current))
  }, [])
  const fogPoints = placed.nodes.filter((n) => n.band === 'fog' || n.band === 'horizon').map(centre)
  const fog = useFog(fogPoints, subjectId, theme)

  // 卡 143：每座都写短名；名字互相压到或压到别的星时，按 next、学习中、集齐、可学、推荐先学别处的顺序留，指到或选中的、下一步那座总写。
  const edgeOf = (at: Point) => (at.x < width * TREE.edge ? 'start' : at.x > width * (1 - TREE.edge) ? 'end' : undefined)
  const shown = new Set<string>()
  // While one is picked, its bar sits at the top: a name it would cover makes way (the bar names the one picked).
  const underBar = new Set<string>()
  {
    const N = TREE.name
    const B = TREE.openBar
    const nameBox = (n: PlacedNode, look: TreeLook): NameBox => {
      const at = centre(n)
      const w = short(n.id).length * N.charPx + N.padPx
      const h = N.lineH[look]
      const edge = edgeOf(at)
      const x0 = edge === 'start' ? at.x - half : edge === 'end' ? at.x + half - w : at.x - w / 2
      return { x0, y0: at.y - half - N.gapPx - h, x1: x0 + w, y1: at.y - half - N.gapPx }
    }
    const bar: NameBox | null =
      picked && byId.has(picked)
        ? wide
          ? { x0: B.wideInset, y0: 0, x1: B.wideInset + Math.min(B.wideMax, width - 2 * B.wideInset), y1: B.h + N.gapPx }
          : { x0: B.phoneInset, y0: 0, x1: width - B.phoneInset, y1: B.h + N.gapPx }
        : null
    if (bar) {
      for (const n of placed.nodes) {
        const p = byId.get(n.id)
        if (overlaps(bar, nameBox(n, p ? treeLook(p, n.id === home && p.state !== 'done') : 'later'))) underBar.add(n.id)
      }
    }
    // Fog and horizon stay unnamed (a lighthouse or the one picked is named below anyway); the rest compete as card 143 says.
    const drawn = placed.nodes.filter((n) => n.band !== 'fog' && n.band !== 'horizon')
    const discs: NameBox[] = placed.nodes.map((n) => {
      const at = centre(n)
      return { x0: at.x - half, y0: at.y - half, x1: at.x + half, y1: at.y + half }
    })
    const order = drawn
      .map((n) => ({ n, p: byId.get(n.id) }))
      .filter((e): e is { n: PlacedNode; p: RegionProgress } => Boolean(e.p))
      .map((e) => ({ ...e, look: treeLook(e.p, e.n.id === home && e.p.state !== 'done') }))
      .sort((a, b) => Number(b.n.id === related) - Number(a.n.id === related) || LOOK_RANK[a.look] - LOOK_RANK[b.look])
    const taken: NameBox[] = bar ? [bar] : []
    for (const { n, look } of order) {
      if (underBar.has(n.id)) continue
      const box = nameBox(n, look)
      const clear = !taken.some((b) => overlaps(b, box)) && !discs.some((d) => overlaps(d, box))
      // The next one is always named, on a phone too (card 140's rule, kept by the user on 2026-12-20): names around it make way.
      if (clear || n.id === related || look === 'next') {
        shown.add(n.id)
        taken.push(box)
      }
    }
  }
  // First click picks (names it, draws its route, offers to enter); a second click on it enters.
  const choose = (id: string) => {
    if (horizonById.has(id)) {
      setPicked(picked === id ? null : id)
      return
    }
    if (picked === id) onOpen(id)
    else setPicked(id)
  }
  const open = picked ? byId.get(picked) : undefined
  // Esc, or a click on empty sky, lets the pick go and the whole tree comes back.
  useEffect(() => {
    if (!picked) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPicked(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked])
  return (
    <div
      ref={frame}
      data-starmap-overlay
      data-constellation-tree
      className="starmap-tree pointer-events-auto absolute inset-x-0 isolate"
      style={{ top, height }}
      onClick={(event) => {
        if (picked && !(event.target as Element).closest('button, a, [role="dialog"]')) setPicked(null)
      }}
    >
      {fog && (
        // Clipped to the tree: the fog reaches past it, and an overflow would let a focus scroll the stage sideways.
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            alt=""
            data-tree-fog
            src={fog.href}
            className="absolute max-w-none opacity-35"
            style={{ left: fog.centre.x - fog.size / 2, top: fog.centre.y - fog.size / 2, width: fog.size, height: fog.size }}
          />
        </div>
      )}
      <svg aria-hidden="true" width={width} height={height} className="absolute inset-0 overflow-visible">
        {hasFoundations && (() => {
          const [from, to] = branch(planet, foundations, c.planet / 2 + TREE.ring)
          return (
            <g key={FOUNDATIONS} opacity={fadeOf(FOUNDATIONS)}>
              <Branch from={from} to={to} gold flow={false} />
            </g>
          )
        })()}
        {placed.nodes.map((n) => {
          if (n.band === 'horizon') return null
          const p = byId.get(n.id)
          const parent = n.from && n.from !== FOUNDATIONS ? nodeOf.get(n.from) : undefined
          const start = n.from === FOUNDATIONS ? foundations : parent ? centre(parent) : planet
          const [from, to] = branch(start, centre(n), n.from ? figure * TREE.reach : c.planet / 2 + TREE.ring)
          const parentLit = n.from === FOUNDATIONS || !parent || (byId.get(parent.id)?.lit ?? 0) > 0 || parent.band === 'folded'
          const gold = ((p?.lit ?? 0) > 0 || n.band === 'folded') && parentLit
          const fade = faded(n.id) || faded(n.from ?? PLANET) ? TREE.pickFade : undefined
          const dashed = parent !== undefined && prerequisiteFarAhead(folds.get(parent.id)?.mainYear, folds.get(n.id)?.mainYear)
          return (
            <g key={n.id} opacity={fade} data-tree-branch={n.id} data-tree-from={parent?.id} data-tree-far={dashed || undefined}>
              <Branch from={from} to={to} gold={gold} dim={n.band === 'fog'} dashed={dashed} flow={!reducedMotion && n.id === home && !done(p)} />
            </g>
          )
        })}
        {relatedRegion?.region.also.map((id) => {
          const from = pointOf(id)
          const to = pointOf(relatedRegion.region.regionId)
          if (!from || !to) return null
          return <line key={id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="starmap-tree-also" strokeDasharray={TREE.alsoDash} />
        })}
        {routes.flatMap((route) =>
          route.steps.map((step) => {
            const a = pointOf(step.from)
            const b = pointOf(step.to)
            if (!a || !b || (a.x === b.x && a.y === b.y)) return null
            const [from, to] = branch(a, b, reachOf(step.from), figure * TREE.reach)
            return (
              <g key={`${route.id}:${step.from}>${step.to}`} opacity={picked && picked !== route.id ? TREE.pickFade : undefined}>
                <RouteStepLine from={from} to={to} walked={reached(step.to)} flow={!reducedMotion} />
              </g>
            )
          }),
        )}
        {pickedRoute.map((step) => {
          const a = pointOf(step.from)
          const b = pointOf(step.to)
          if (!a || !b || (a.x === b.x && a.y === b.y)) return null
          const [from, to] = branch(a, b, reachOf(step.from), figure * TREE.reach)
          return <RouteStepLine key={`picked:${step.from}>${step.to}`} from={from} to={to} walked={reached(step.to)} flow={!reducedMotion} />
        })}
      </svg>
      {pickedRoute.length > 0 && <span hidden data-picked-route={pickedRoute.map((s) => s.to).join(' ')} />}
      <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: planet.x, top: planet.y }}>
        <PlanetGlyph body={subjectPlanet(subjectId, subjectName)} size={`${c.planet}px`} label={subjectName} />
      </span>
      {hasFoundations && (
        <div className="absolute z-10" data-tree-faded={faded(FOUNDATIONS) || undefined} style={{ left: foundations.x - half, top: foundations.y - half, width: figure, opacity: fadeOf(FOUNDATIONS) }}>
          <button
            type="button"
            data-tree-foundations={placed.folded}
            aria-expanded={foundationsOpen}
            aria-label={foundationsOpen ? t('tree.foundationsClose') : t('tree.foundationsOpen', { count: placed.folded })}
            onClick={() => setFoundationsOpen((value) => !value)}
            className={cn('starmap-tree-node relative block cursor-pointer border-0 bg-transparent p-0', foundationsOpen && 'starmap-tree-node-chosen')}
            style={{ width: figure, height: figure }}
          >
            <FoundationsGlyph size={figure} count={placed.folded} />
          </button>
          <span
            aria-hidden="true"
            className={cn(
              'starmap-tree-name starmap-tree-name-lit pointer-events-none absolute t-meta',
              // Wide: under the glyph. Phones: beside it, off the planet below.
              wide ? 'top-full left-1/2 mt-1' : 'top-1/2 left-full ml-2 -translate-y-1/2',
            )}
            data-edge={wide ? 'start' : undefined}
            style={wide ? undefined : { transform: 'translateY(-50%)', marginBottom: 0 }}
          >
            {t('tree.foundations', { count: placed.folded })}
          </span>
        </div>
      )}
      <ul aria-label={t('tree.label', { subject: subjectName })} className="m-0 list-none p-0">
        {placed.nodes.map((n) => {
          const horizon = horizonById.get(n.id)
          const p = byId.get(n.id)
          if (!p && !horizon) return null
          const at = centre(n)
          const label = name(n.id)
          const lighthouse = lighthouses.includes(n.id)
          const next = n.id === home && !done(p)
          const quiet = n.band === 'fog' || n.band === 'horizon'
          // Card 143 decides which names fit; a lighthouse and the one picked are always named.
          const named = !underBar.has(n.id) && (shown.has(n.id) || lighthouse || related === n.id)
          const look = p ? treeLook(p, next) : 'later'
          const lit = p ? t('summary.lit', { lit: p.lit, total: p.total }) : ''
          const aria = horizon
            ? t('tree.horizon', { name: label })
            : n.band === 'fog'
              ? t('tree.fog', { name: `${label}, ${lit}` })
              : n.band === 'gap'
                ? t('tree.gap', { name: label, lit: p!.lit, total: p!.total })
                : n.band === 'folded'
                  ? `${t('tree.presumed', { name: label })}, ${lit}`
                  : `${label}, ${lit}`
          return (
            <li
              key={n.id}
              data-tree-band={n.band}
              data-tree-faded={(faded(n.id) && related !== n.id) || undefined}
              className={cn('absolute', (named || related === n.id) && 'z-10')}
              style={{
                left: at.x - half,
                top: at.y - half,
                width: figure,
                opacity: faded(n.id) && related !== n.id ? TREE.pickFade : quiet && related !== n.id && !lighthouse ? TREE.fogOpacity : undefined,
              }}
            >
              <button
                type="button"
                data-tree-node={n.id}
                data-state={p?.state ?? 'untouched'}
                aria-label={lighthouse ? `${aria}. ${t('tree.lighthouse', { name: label })}` : aria}
                aria-current={next ? 'step' : undefined}
                aria-pressed={quiet ? related === n.id : undefined}
                onClick={() => choose(n.id)}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setHover(n.id)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => wide && setHover(n.id)}
                onBlur={() => setHover(null)}
                className={cn(
                  'starmap-tree-node relative block cursor-pointer border-0 bg-transparent p-0',
                  related === n.id && 'starmap-tree-node-chosen',
                  n.band === 'folded' && 'starmap-tree-node-presumed',
                )}
                style={{ width: figure, height: figure }}
              >
                {next && <span aria-hidden="true" className={cn('starmap-tree-next absolute', !reducedMotion && 'starmap-tree-next-live')} style={{ inset: -TREE.ring }} />}
                {n.band === 'gap' && <span aria-hidden="true" data-tree-gap className="starmap-tree-gap absolute" style={{ inset: -TREE.ring }} />}
                {p ? <TreeStar p={p} size={figure} /> : <HorizonGlyph size={figure} />}
                {lighthouse && (
                  <span aria-hidden="true" data-tree-lighthouse className="absolute -top-1 -right-1">
                    <Sparkle size={Math.max(14, figure * 0.32)} />
                  </span>
                )}
              </button>
              {named && (
                <span
                  aria-hidden="true"
                  data-tree-name={n.id}
                  data-look={look}
                  data-edge={edgeOf(at)}
                  className={cn('starmap-tree-name pointer-events-none absolute bottom-full left-1/2', `starmap-tree-name-${look}`, lighthouse && look !== 'next' && look !== 'done' && 'starmap-tree-name-lighthouse')}
                >
                  <span className="starmap-tree-name-text">{short(n.id)}</span>
                  {p && look === 'done' && (
                    <span className="starmap-tree-name-count t-number">
                      {p.lit} / {p.total}
                    </span>
                  )}
                  {p && look === 'active' && (
                    <span className="starmap-tree-name-bar">
                      <span style={{ width: `${p.total > 0 ? (p.lit / p.total) * 100 : 0}%` }} />
                    </span>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {open && (
        <button
          type="button"
          data-tree-open={open.region.regionId}
          onClick={() => onOpen(open.region.regionId)}
          className={cn(
            'starmap-flat absolute top-0 z-20 flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--corner-list)] px-3 py-1.5 text-left',
            wide ? 'left-6 w-[min(340px,calc(100%-3rem))]' : 'inset-x-3',
          )}
        >
          <span className="min-w-0 flex-1 t-label t-clamp-1 text-type-primary">{short(open.region.regionId)}</span>
          <span className="t-meta text-type-dim">
            {open.lit} / {open.total}
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-[color:var(--shell136-gold)]" />
        </button>
      )}
      {extras.provided && (
        <LighthousePanel
          targets={targets}
          lighthouses={lighthouses}
          onSaved={setHeld}
          open={panelOpen}
          onOpenChange={setPanelOpen}
          wide={wide}
          corner={corner}
        />
      )}
      {onRoute.size > 0 && <span hidden data-lighthouse-route={[...onRoute].join(' ')} />}
    </div>
  )
}
