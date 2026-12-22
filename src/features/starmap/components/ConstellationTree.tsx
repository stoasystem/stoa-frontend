/*
 * 卡 140：第 1 级的学科星座树。一个学科的星座从学科行星长成一棵树，树枝是主依赖；
 * 次要依赖只在指到或选中一座时显示。依赖只是推荐，哪一座都能点开。
 * 2026-12-22（用户：太乱，而且节点没有标题）：每一座都写名字，写在星的右边，不再因为挤而不写。
 *   - 宽屏往右长：每片叶子独占一行（`fold/foldTree.ts`），枝条先平走、到下一列前才拐弯，不交叉、不穿名字。
 *   - 手机写成缩进的一列：一座一行，放不下就上下滚。
 * 树上每一座画成一颗星：星的大小随知识点数，外圈是进度，学完整颗点亮；点开才是星座图。
 *
 * 2026-12-17（用户：在这张图上展开、折叠、加灯塔，不另做页面）：
 *   - 折叠：低于学生学年、没有缺口证据的星座收进行星旁的一个「根基」（`fold/constellationFold.ts`），
 *     点开才画回来；余下的重新排，不留空行。
 *   - 迷雾：高出学年两年以上的星座暗着，名字用淡色照写，铺一层星图自己的星云画法。通向它们（或收进根基的）的线照样能画。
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
  wide: { figure: 64, planet: 48, foot: 24, tail: 150 },
  phone: { figure: 34, planet: 28, foot: 12, tail: 72, end: 32 },
  /** 宽屏：第一列离行星多远（以列为单位），根基在多远。 */
  rootRise: 1.1,
  foldRise: 1.2,
  foundationsAt: 0.5,
  /** 宽屏：一列至少多宽，名字才写得下；窗口窄、树又深时左右滚。 */
  columnMin: 150,
  /** 宽屏：相邻两行最多离多远；星的边长不超过行距的这个比例。 */
  slotMax: 92,
  figureShare: 0.7,
  figureMin: 30,
  /** 宽屏：枝条在到达前这么远处才拐弯，占列宽的比例。 */
  bend: 0.24,
  /** 手机：一行多高、每深一层缩进多少、拐角多圆。 */
  line: [40, 52] as const,
  indent: 24,
  corner: 10,
  branchWidth: 1.6,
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
  /** 迷雾里的星座多暗。 */
  fogOpacity: 0.42,
  /** 选中一座时，不在它路线上的星座、枝条多暗。 */
  pickFade: 0.18,
  /** 名字离星多远、两行名字的半高、最窄给多少。 */
  name: { gap: 4, reach: 18, min: 72 },
  /** 选中那座的「进入」栏：宽屏在左上角，第一列之前。 */
  openBar: { inset: 24, max: 240, gap: 12 },
} as const

/** 卡 143：树上名字的样子。 */
type TreeLook = 'next' | 'active' | 'done' | 'open' | 'later'

function treeLook(p: RegionProgress, next: boolean): TreeLook {
  if (next) return 'next'
  if (p.state === 'done') return 'done'
  if (p.state === 'active' || p.state === 'started') return 'active'
  return p.startBlockedBy ? 'later' : 'open'
}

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

type Point = { x: number; y: number }

/** 一条枝条，已在两端各退到星外。宽屏先平走再拐向下一列；手机从上往下、折进那一行。 */
function branchPath(a: Point, b: Point, ra: number, rb: number, wide: boolean, bend: number): string {
  const n = (v: number) => Math.round(v * 10) / 10
  if (wide) {
    if (b.x - a.x < ra + rb) {
      const out = Math.min(a.x, b.x) - rb - bend
      return `M${n(a.x)} ${n(a.y)}C${n(out)} ${n(a.y)} ${n(out)} ${n(b.y)} ${n(b.x)} ${n(b.y)}`
    }
    const from = a.x + ra
    const to = b.x - rb
    const turn = to - Math.min(bend, (to - from) * 0.7)
    const mid = (turn + to) / 2
    return `M${n(from)} ${n(a.y)}L${n(turn)} ${n(a.y)}C${n(mid)} ${n(a.y)} ${n(mid)} ${n(b.y)} ${n(to)} ${n(b.y)}`
  }
  const to = b.x - rb
  const r = Math.min(TREE.corner, Math.max(0, to - a.x))
  return `M${n(a.x)} ${n(a.y + ra)}L${n(a.x)} ${n(b.y - r)}Q${n(a.x)} ${n(b.y)} ${n(a.x + r)} ${n(b.y)}L${n(to)} ${n(b.y)}`
}

function Branch({ d, gold, flow, dim, dashed }: { d: string; gold: boolean; flow: boolean; dim?: boolean; dashed?: boolean }) {
  return (
    <g
      className={gold ? 'starmap-tree-branch-lit' : 'starmap-tree-branch'}
      strokeLinecap="round"
      opacity={dim ? TREE.fogOpacity : undefined}
      // A prerequisite far above (ADR 0008 point 4): the dependency stays, dashed.
      strokeDasharray={dashed ? TREE.farDash : undefined}
    >
      <path d={d} fill="none" strokeWidth={TREE.branchWidth} />
      {flow && (
        <circle r={TREE.branchWidth * 1.8} className="starmap-tree-flow">
          <animateMotion dur={`${TREE.flowSeconds}s`} repeatCount="indefinite" path={d} />
        </circle>
      )}
    </g>
  )
}

/** 一段灯塔路线：走过的金色实线，没走过的冰蓝虚线加流动光点（减弱动效下不动）。 */
function RouteStepLine({ d, walked, flow }: { d: string; walked: boolean; flow: boolean }) {
  return (
    <g data-lighthouse-step={walked ? 'walked' : 'ahead'} strokeLinecap="round">
      <path d={d} fill="none" className={walked ? 'starmap-tree-route-walked' : 'starmap-tree-route'} />
      {!walked && flow && (
        <circle r={TREE.branchWidth * 1.7} className="starmap-tree-route-flow">
          <animateMotion dur={`${TREE.flowSeconds * 1.5}s`} repeatCount="indefinite" path={d} />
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
  const layout = useMemo(() => {
    const ids = new Set(progress.map((p) => p.region.regionId))
    return progress.map(({ region }) => ({ id: region.regionId, parent: region.parent && ids.has(region.parent) ? region.parent : null }))
  }, [progress])
  const folds = useMemo(
    () => foldConstellations(progress.map((p) => ({ regionId: p.region.regionId, stars: map.stars.filter((star) => inRegion(star, p.region)) })), extras.studentYear),
    [progress, map.stars, extras.studentYear],
  )
  const bandOf = (id: string): ConstellationBand => folds.get(id)?.band ?? 'view'
  const treeIds = useMemo(() => new Set(layout.map((n) => n.id)), [layout])
  const subjectKey = normalSubjectId(subjectId) ?? subjectId
  const horizons = useMemo(
    () => extras.horizonChapters.filter((h) => (normalSubjectId(h.subjectId) ?? h.subjectId) === subjectKey && h.zoneIds.some((id) => treeIds.has(id))),
    [extras.horizonChapters, subjectKey, treeIds],
  )
  const [foundationsOpen, setFoundationsOpen] = useState(false)
  const placed = useMemo(
    () => foldTree(layout, (id) => folds.get(id)?.band ?? 'view', foundationsOpen, horizons.map((h) => ({ id: h.chapterId, zoneIds: h.zoneIds }))),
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
  // 宽屏：y 是列（往右长），x 是行；整棵树在竖向居中。手机：一座一行，y 是缩进，row 是第几行。
  const rise = hasFoundations ? TREE.foldRise : TREE.rootRise
  const [first, last] = placed.span
  const slot = Math.min(TREE.slotMax, (height - TREE.figureMin) / Math.max(1, last - first))
  const figure = wide ? Math.round(Math.max(TREE.figureMin, Math.min(c.figure, slot * TREE.figureShare))) : c.figure
  const ring = wide ? Math.max(0, Math.min(TREE.ring, (slot - figure) / 2)) : TREE.ring / 2
  const ground = c.foot + c.planet
  const column = Math.max(TREE.columnMin, (width - ground - c.tail - figure / 2) / (placed.tallest + rise))
  const bend = column * TREE.bend
  const before = hasFoundations ? 2 : 1
  const lines = placed.nodes.length + before
  const line = Math.max(TREE.line[0], Math.min(TREE.line[1], height / lines))
  const lineAt = (depth: number, i: number): Point => ({ x: c.foot + figure / 2 + depth * TREE.indent, y: (i + 0.5) * line })
  const contentWidth = wide ? Math.max(width, Math.ceil(ground + (placed.tallest + rise) * column + figure / 2 + c.tail)) : width
  const contentHeight = wide ? height : Math.max(height, lines * line + TREE.phone.end)
  const centre = (n: PlacedNode): Point =>
    wide
      ? { x: ground + (n.y + rise) * column, y: height / 2 + (n.x - (first + last) / 2) * slot }
      : lineAt(n.band === 'horizon' ? before : n.y + before, n.row + before)
  const planet: Point = wide ? { x: c.foot + c.planet / 2, y: height / 2 } : lineAt(0, 0)
  const foundations: Point = wide ? { x: ground + TREE.foundationsAt * column, y: height / 2 } : lineAt(1, 1)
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
  const pathOf = (from: Point, to: Point, fromReach: number) => branchPath(from, to, fromReach, figure * TREE.reach, wide, bend)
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
  const parentOf = useMemo(() => new Map(layout.map((n) => [n.id, n.parent])), [layout])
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
    for (const n of layout) out.set(n.id, { name: name(n.id), kind: 'zone', subjectName })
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

  // 每座都写短名，在星的右边；右边同一行还有星的，写到它的枝条拐弯处为止（放不下就折成两行）。
  const nameWidth = (n: PlacedNode): number => {
    const at = centre(n)
    const from = at.x + half + TREE.name.gap
    let to = contentWidth - (wide ? 8 : c.tail)
    if (wide) {
      for (const other of placed.nodes) {
        const o = centre(other)
        const child = other.from === n.id
        if (o.x > at.x + 1 && (child || Math.abs(o.y - at.y) < half + TREE.name.reach)) to = Math.min(to, o.x - half - (child ? bend * 0.6 : TREE.name.gap))
      }
    }
    return Math.max(TREE.name.min, Math.floor(to - from))
  }
  const openBarWidth = Math.min(TREE.openBar.max, ground + rise * column - half - TREE.openBar.gap - TREE.openBar.inset)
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
      <div data-tree-scroll className={cn(
          'absolute inset-0 overscroll-contain',
          !wide && 'starmap-tree-scroll touch-pan-y overflow-x-hidden overflow-y-auto',
          contentWidth > width && 'touch-pan-x overflow-x-auto overflow-y-hidden',
        )}>
        <div className="relative" style={{ width: contentWidth, height: contentHeight }}>
          {fog && (
            // Clipped to the tree: the fog reaches past it, and an overflow would let a focus scroll the stage sideways.
            <div aria-hidden="true" className="starmap-tree-fog pointer-events-none absolute inset-0 overflow-hidden">
              <img
                alt=""
                data-tree-fog
                src={fog.href}
                className="absolute max-w-none opacity-20"
                style={{ left: fog.centre.x - fog.size / 2, top: fog.centre.y - fog.size / 2, width: fog.size, height: fog.size }}
              />
            </div>
          )}
          <svg aria-hidden="true" width={contentWidth} height={contentHeight} className="absolute inset-0 overflow-visible">
            {hasFoundations && (
              <g opacity={fadeOf(FOUNDATIONS)}>
                <Branch d={pathOf(planet, foundations, c.planet / 2 + TREE.ring)} gold flow={false} />
              </g>
            )}
            {placed.nodes.map((n) => {
              if (n.band === 'horizon') return null
              const p = byId.get(n.id)
              const parent = n.from && n.from !== FOUNDATIONS ? nodeOf.get(n.from) : undefined
              const start = parent ? centre(parent) : hasFoundations ? foundations : planet
              const d = pathOf(start, centre(n), parent || hasFoundations ? figure * TREE.reach : c.planet / 2 + TREE.ring)
              const parentLit = !parent || (byId.get(parent.id)?.lit ?? 0) > 0 || parent.band === 'folded'
              const gold = ((p?.lit ?? 0) > 0 || n.band === 'folded') && parentLit
              const fade = faded(n.id) || faded(n.from ?? PLANET) ? TREE.pickFade : undefined
              const dashed = parent !== undefined && prerequisiteFarAhead(folds.get(parent.id)?.mainYear, folds.get(n.id)?.mainYear)
              return (
                <g key={n.id} opacity={fade} data-tree-branch={n.id} data-tree-from={parent?.id} data-tree-far={dashed || undefined}>
                  <Branch d={d} gold={gold} dim={n.band === 'fog'} dashed={dashed} flow={!reducedMotion && n.id === home && !done(p)} />
                </g>
              )
            })}
            {relatedRegion?.region.also.map((id) => {
              const from = pointOf(id)
              const to = pointOf(relatedRegion.region.regionId)
              if (!from || !to) return null
              return <path key={id} d={pathOf(from, to, figure * TREE.reach)} fill="none" className="starmap-tree-also" strokeDasharray={TREE.alsoDash} />
            })}
            {[...routes, { id: picked, steps: pickedRoute }].flatMap((route) =>
              route.steps.map((step) => {
                const a = pointOf(step.from)
                const b = pointOf(step.to)
                if (!a || !b || (a.x === b.x && a.y === b.y)) return null
                return (
                  <g key={`${route.id}:${step.from}>${step.to}`} opacity={picked && picked !== route.id ? TREE.pickFade : undefined}>
                    <RouteStepLine d={pathOf(a, b, reachOf(step.from))} walked={reached(step.to)} flow={!reducedMotion} />
                  </g>
                )
              }),
            )}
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
                  // Wide: under the glyph, clear of the branches. Phones: beside it, as every name.
                  wide ? 'starmap-tree-name-under' : 'starmap-tree-name-beside',
                )}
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
                  className="absolute z-10"
                  style={{
                    left: at.x - half,
                    top: at.y - half,
                    width: figure,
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
                    style={{ width: figure, height: figure, opacity: faded(n.id) && related !== n.id ? TREE.pickFade : quiet && related !== n.id && !lighthouse ? TREE.fogOpacity : undefined }}
                  >
                    {next && <span aria-hidden="true" className={cn('starmap-tree-next absolute', !reducedMotion && 'starmap-tree-next-live')} style={{ inset: -ring }} />}
                    {n.band === 'gap' && <span aria-hidden="true" data-tree-gap className="starmap-tree-gap absolute" style={{ inset: -ring }} />}
                    {p ? <TreeStar p={p} size={figure} /> : <HorizonGlyph size={figure} />}
                    {lighthouse && (
                      <span aria-hidden="true" data-tree-lighthouse className="absolute -top-1 -right-1">
                        <Sparkle size={Math.max(14, figure * 0.32)} />
                      </span>
                    )}
                  </button>
                  <span
                    aria-hidden="true"
                    data-tree-name={n.id}
                    data-look={look}
                    style={{ maxWidth: nameWidth(n) }}
                    className={cn('starmap-tree-name starmap-tree-name-beside pointer-events-none absolute', `starmap-tree-name-${look}`, lighthouse && look !== 'next' && look !== 'done' && 'starmap-tree-name-lighthouse')}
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
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      {open && (
        <button
          type="button"
          data-tree-open={open.region.regionId}
          onClick={() => onOpen(open.region.regionId)}
          className={cn(
            'starmap-flat absolute top-0 z-20 flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--corner-list)] px-3 py-1.5 text-left',
            !wide && 'inset-x-3',
          )}
          style={wide ? { left: TREE.openBar.inset, width: openBarWidth } : undefined}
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
