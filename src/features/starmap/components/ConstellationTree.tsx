/*
 * 卡 140：第 1 级的学科星座树。选中一座时，它的次要依赖也亮着，不连线；依赖只是推荐，哪一座都能点开。
 * 2026-12-22（用户：树像个大括号；知识是各个星球，连接线是宇宙的航线）：
 *   - 脚下就是这一科的行星。每座是它上空轨道上的一颗星球，越往后的知识轨道越高（`fold/orbitLayout.ts`），名字都写在星球下面。
 *   - 连线是航线：从地面（或它的前置星球）起飞，沿轨道靠过去。平时只画通往下一座的那条，带着小飞船（用户：线全画出来太乱）；
 *     指到或选中一座，才画出它一路的来路。灯塔是学生自己定的，它的路线一直在。
 *   - 星球大小随知识点数，外圈是进度；没开始的颜色淡，学起来才亮。宽屏和手机同一种画法，放不下就往上滚。
 *
 * 2026-12-17（用户：在这张图上展开、折叠、加灯塔，不另做页面）：
 *   - 折叠：低于学生学年、没有缺口证据的星座收进贴着地面的「根基」（`fold/constellationFold.ts`），点开才画回来。
 *   - 迷雾：高出学年两年以上的星座暗着，名字用淡色照写，铺一层星图自己的星云画法。指到或选中时，通向它们的航线照样画。
 *   - 灯塔（#834）：最多两座，沿航线从学生走到的地方画到灯塔；Murmi 的面板在右下角。
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { readTheme } from '@/features/starmap/components/StarMapView'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { inRegion, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { foldConstellations, prerequisiteFarAhead, type ConstellationBand } from '@/features/starmap/fold/constellationFold'
import { FOUNDATIONS, foldTree } from '@/features/starmap/fold/foldTree'
import { ORBIT, orbitLayout, type OrbitNode, type Point } from '@/features/starmap/fold/orbitLayout'
import { useMapExtras } from '@/features/starmap/fold/mapExtras'
import { guideSeen, LighthousePanel, Sparkle, type CornerSlot, type LighthouseTarget } from '@/features/starmap/lighthouse/LighthousePanel'
import { lighthouseSteps, PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import { shortNameOf, type StarMap } from '@/features/starmap/model/starMap'
import { CLOUD_REACH, paintNebulaCloud } from '@/features/starmap/render/galaxy'
import { watchLabelFont } from '@/features/starmap/render/labelType'
import type { SceneData, StarMapTheme } from '@/features/starmap/render/types'
import { GALAXY_COLOURS, type Rgb } from '@/features/starmap/view/semanticZoom'
import type { SupportedLanguage } from '@/i18n/languages'
import { normalSubjectId } from '@/lib/subjects'
import { cn } from '@/lib/utils'

/** 布局参数，CSS px。 */
export const TREE = {
  /** 星球半径随知识点数在两端之间取；两边给地图自己的按钮留多宽；名字最宽多少。 */
  wide: { planet: [15, 23], left: 76, right: 78, name: 128 },
  phone: { planet: [12, 17], left: 10, right: 62, name: 92 },
  planetUnits: [2, 9] as const,
  /** 迷雾里的星球是平常的几分大；地平线章节的半径。 */
  fogScale: 0.72,
  horizon: 11,
  /** 进度圈在星球外多远，圈外再留多少。 */
  orbit: 4,
  ring: 2.5,
  /** `PlanetGlyph` 的画框是星球半径的几倍。 */
  art: 3.6,
  /** 根基那座小站：半径、离地多高。 */
  station: { r: 17, up: 28 },
  /** 点得到的最小边长。 */
  hit: 44,
  branchWidth: 1.6,
  aheadDash: '5 6',
  fogDash: '1 7',
  /** A route whose prerequisite is more than two years above (ADR 0008 point 4). */
  farDash: '12 5 2 5',
  shipSeconds: 7,
  flowSeconds: 3.6,
  /** 迷雾里的星座多暗。 */
  fogOpacity: 0.5,
  /** 选中一座时，不在它路线上的星座、航线多暗。 */
  pickFade: 0.18,
  /** 名字的字号、最粗的字重、行高、左右与上下内边距。 */
  name: { size: 13, weight: 700, line: 15.6, padX: 16, padY: 4 },
  /** 选中那座的「进入」栏：在它的星球上方。 */
  /** 进入条：头一行高 `height`，下面每个知识点一行高 `line`，末尾留 `pad`。 */
  openBar: { width: 230, height: 44, gap: 8, inset: 12, line: 22, pad: 8 },
} as const

/** 每座换着用的星球（这一科自己的行星除外）；步长与个数互质，相邻的不重样。 */
const BODIES: readonly PlanetBody[] = ['venus', 'neptune', 'mars', 'uranus', 'jupiter', 'mercury', 'earth', 'pluto', 'moon', 'saturn']
const BODY_STEP = 5

let probe: CanvasRenderingContext2D | null | undefined
/** 一行名字多宽，CSS px，按最粗的写法量；量不了时按字数估。 */
function textWidth(text: string, fontFamily: string | undefined): number {
  if (probe === undefined) probe = document.createElement('canvas').getContext('2d')
  const { size, weight } = TREE.name
  if (probe && fontFamily) {
    probe.font = `${weight} ${size}px ${fontFamily}`
    const measured = probe.measureText(text)?.width
    if (measured !== undefined) return measured
  }
  return text.length * size * 0.6
}

/** 名字写成哪几行、占多大一块：先写一行，超过 `most` 就在最匀称的空格处折成两行；词不从中间断。 */
function nameBox(text: string, most: number, fontFamily: string | undefined): { lines: string[]; width: number; height: number } {
  const { line, padX, padY } = TREE.name
  const widthOf = (lines: readonly string[]) => Math.max(...lines.map((one) => textWidth(one, fontFamily)))
  const words = text.split(/\s+/)
  let lines = [text]
  if (widthOf(lines) + padX > most && words.length > 1) {
    const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
    lines = cuts.reduce((best, cut) => (widthOf(cut) < widthOf(best) ? cut : best))
  }
  return { lines, width: Math.ceil(widthOf(lines)) + padX, height: Math.ceil(lines.length * line + padY) }
}

/** 卡 143：树上名字的样子。 */
type TreeLook = 'next' | 'active' | 'done' | 'open' | 'later'

function treeLook(p: RegionProgress, next: boolean): TreeLook {
  if (next) return 'next'
  if (p.state === 'done') return 'done'
  if (p.state === 'active' || p.state === 'started') return 'active'
  return p.startBlockedBy ? 'later' : 'open'
}

/** 树上的一座：一颗星球，外圈是进度。 */
function TreePlanet({ p, r, body }: { p: RegionProgress; r: number; body: PlanetBody }) {
  const orbit = r + TREE.orbit
  const side = 2 * (orbit + TREE.ring)
  const len = 2 * Math.PI * orbit
  const share = p.lit / Math.max(1, p.total)
  return (
    <span aria-hidden="true" className="starmap-tree-planet absolute top-1/2 left-1/2 block -translate-x-1/2 -translate-y-1/2" data-state={p.state} style={{ width: side, height: side }}>
      <svg width={side} height={side} viewBox={`${-side / 2} ${-side / 2} ${side} ${side}`} className="absolute inset-0 overflow-visible">
        {p.state === 'done' && <circle r={orbit + TREE.ring + 2} className="starmap-tree-planet-halo" />}
        {share > 0 && <circle r={orbit} className="starmap-tree-planet-track" />}
        {share > 0 && <circle r={orbit} className="starmap-tree-planet-fill" strokeDasharray={`${len * share} ${len}`} transform="rotate(-90)" />}
      </svg>
      <span className="starmap-tree-planet-body absolute top-1/2 left-1/2 block -translate-x-1/2 -translate-y-1/2" style={{ width: r * TREE.art, height: r * TREE.art }}>
        <PlanetGlyph body={body} size={`${r * TREE.art}px`} />
      </span>
    </span>
  )
}

/** 一条航线。 */
function SpaceRoute({ d, gold, dim, far }: { d: string; gold: boolean; dim?: boolean; far?: boolean }) {
  return (
    <g
      className={gold ? 'starmap-tree-branch-lit' : 'starmap-tree-branch'}
      strokeLinecap="round"
      opacity={dim ? TREE.fogOpacity : undefined}
      // A prerequisite far above (ADR 0008 point 4): the dependency stays, dash and dot.
      strokeDasharray={far ? TREE.farDash : gold ? undefined : dim ? TREE.fogDash : TREE.aheadDash}
    >
      {gold && <path d={d} fill="none" className="starmap-tree-branch-glow" />}
      <path d={d} fill="none" strokeWidth={TREE.branchWidth} />
    </g>
  )
}

/** 飞往下一座的小飞船：沿航线飞过去，到了再从头来；减弱动效时停在半路。 */
function Ship({ d, still }: { d: string; still: boolean }) {
  const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number))
  const i = Math.max(1, Math.floor(points.length * 0.55))
  if (points.length < 2) return null
  const [[x0, y0], [x, y]] = [points[i - 1], points[i]]
  return (
    <g data-tree-ship transform={still ? `translate(${x} ${y}) rotate(${(Math.atan2(y - y0, x - x0) * 180) / Math.PI})` : undefined}>
      {!still && (
        <>
          <animateMotion dur={`${TREE.shipSeconds}s`} repeatCount="indefinite" rotate="auto" path={d} calcMode="linear" keyPoints="0;1;1" keyTimes="0;0.85;1" />
          <animate attributeName="opacity" dur={`${TREE.shipSeconds}s`} repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.1;0.75;0.85;1" />
        </>
      )}
      <path d="M-16 0H-8" className="starmap-tree-ship-trail" />
      <path d="M10 0C6 -4 -1 -4.5 -5 -3.4L-8.5 -6.5 -7.5 0 -8.5 6.5 -5 3.4C-1 4.5 6 4 10 0Z" className="starmap-tree-ship" />
      <circle cx="2.5" cy="0" r="1.6" className="starmap-tree-ship-window" />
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
          <animateMotion dur={`${TREE.flowSeconds}s`} repeatCount="indefinite" path={d} />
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
      <circle cx={m} cy={m} r={size * 0.48} className="starmap-tree-foundations-halo" />
      <circle cx={m} cy={m} r={size * 0.36} className="starmap-tree-foundations-ring" />
      {Array.from({ length: dots }, (_, i) => {
        const a = (i / dots) * Math.PI * 2 - Math.PI / 2
        return <circle key={i} cx={m + Math.cos(a) * size * 0.19} cy={m + Math.sin(a) * size * 0.19} r={size * 0.055} className="starmap-tree-foundations-dot" />
      })}
    </svg>
  )
}

/** 地平线章节：没有星，画成一道冰蓝虚线环，中间一颗四芒。 */
function HorizonGlyph({ size, r }: { size: number; r: number }) {
  const m = size / 2
  return (
    <span aria-hidden="true" className="relative block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 overflow-visible">
        <circle cx={m} cy={m} r={r} className="starmap-tree-horizon-ring" />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        <Sparkle size={r * 1.1} />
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
  const frame = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useState<StarMapTheme | null>(null)
  useEffect(() => {
    if (frame.current) setTheme(readTheme(frame.current))
  }, [])
  const fontFamily = theme?.fontFamily
  // 字体晚到时重画一次，名字按真字体再量。
  const [, remeasure] = useState(0)
  useEffect(() => (fontFamily ? watchLabelFont(fontFamily, () => remeasure((n) => n + 1)).stop : undefined), [fontFamily])
  const hasFoundations = placed.folded > 0
  const horizonById = new Map(horizons.map((h) => [h.chapterId, h]))
  const nebulaOf = (id: string) => map.nebulae.find((n) => n.topicId === id)
  const name = (id: string) => horizonById.get(id)?.names[language] ?? nebulaOf(id)?.name ?? t(byId.get(id)?.region.nameKey ?? id)
  const short = (id: string) => {
    const nebula = nebulaOf(id)
    return nebula ? shortNameOf(nebula) : name(id)
  }
  // 每座是哪颗星球：按这一科里的次序定，折叠、换语言都不变。
  const ownBody = subjectPlanet(subjectId, subjectName)
  const bodies = BODIES.filter((body) => body !== ownBody)
  const bodyOf = new Map(progress.map((p, i) => [p.region.regionId, bodies[(i * BODY_STEP) % bodies.length]]))
  const planetR = (id: string): number => {
    const p = byId.get(id)
    if (!p) return TREE.horizon
    const [lo, hi] = TREE.planetUnits
    const r = c.planet[0] + (c.planet[1] - c.planet[0]) * Math.min(1, Math.max(0, (p.total - lo) / (hi - lo)))
    return Math.round(bandOf(id) === 'fog' ? r * TREE.fogScale : r)
  }
  const orbitNodes: OrbitNode[] = placed.nodes.map(({ id, x, y, from, band }) => {
    const { width: nameWidth, height: nameHeight } = nameBox(short(id), c.name, fontFamily)
    return { id, x, y, from, band, r: planetR(id) + TREE.orbit + TREE.ring, name: { width: nameWidth, height: nameHeight } }
  })
  const maskId = `tree-names-${useId().replace(/:/g, '')}`
  const foundationsName = t('tree.foundations', { count: placed.folded })
  const station = hasFoundations
    ? { up: TREE.station.up + TREE.station.r, left: TREE.station.r, right: TREE.station.r + TREE.name.padX + textWidth(foundationsName, fontFamily) }
    : null
  const layoutKey = JSON.stringify([orbitNodes, width, height, wide, station])
  // 挑航线要比对每一座的位置；只在排法真的变了时重算（指到、选中不算）。
  const sky = useMemo(
    () => orbitLayout(orbitNodes, { width, height, left: c.left, right: c.right, station }),
    [layoutKey],
  )
  const centre = (id: string): Point => sky.at.get(id) ?? { x: 0, y: 0 }
  const stationAt: Point = { x: width / 2, y: sky.height - TREE.station.up }
  const done = (p: RegionProgress | undefined) => p?.state === 'done'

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
    // Its other prerequisites stay bright too, with no line drawn to them (the user: too many lines).
    for (const id of byId.get(picked)?.region.also ?? []) keep.add(id)
    if ([...keep].some((id) => id === FOUNDATIONS || (treeIds.has(id) && bandOf(id) === 'folded'))) keep.add(FOUNDATIONS)
    return keep
  })()
  const faded = (id: string) => onPicked !== null && !onPicked.has(id)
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

  const fogPoints = placed.nodes.filter((n) => n.band === 'fog' || n.band === 'horizon').map((n) => centre(n.id))
  const fog = useFog(fogPoints, subjectId, theme)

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
  // 画哪些航线：通往下一座的，加上指到或选中那座一路的来路；灯塔或选中的路线已经画了的那几段不再叠一条。
  const shownRoutes = new Set<string>()
  if (home && !done(byId.get(home))) shownRoutes.add(home)
  for (let at = related; at && nodeOf.has(at); at = nodeOf.get(at)!.from) shownRoutes.add(at)
  for (const step of [...routes.flatMap((r) => r.steps), ...pickedRoute]) shownRoutes.delete(step.to)
  // 往上滚的树从地面看起；下一座不在画面里时，滚到看得见它。
  const scroller = useRef<HTMLDivElement>(null)
  const homeY = home ? centre(home).y : sky.height
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = Math.min(sky.height - height, Math.max(0, homeY - height * 0.4))
  }, [sky.height, height, homeY])
  const openAt = open ? centre(open.region.regionId) : null
  const openWidth = Math.min(TREE.openBar.width, width - 2 * TREE.openBar.inset)
  // What it holds, by name, so its short name never has to say it all (the user, 2026-12-22).
  const openStars = open ? open.region.units.flatMap((unitId) => map.stars.find((star) => star.unitId === unitId) ?? []) : []
  const openHeight = TREE.openBar.height + (openStars.length > 0 ? openStars.length * TREE.openBar.line + TREE.openBar.pad : 0)
  const openTop = ((): number => {
    if (!open || !openAt) return 0
    const r = planetR(open.region.regionId) + TREE.orbit + TREE.ring + TREE.openBar.gap
    const above = openAt.y - r - openHeight
    if (above >= 0) return above
    const below = openAt.y + r + ORBIT.nameGap + nameBox(short(open.region.regionId), c.name, fontFamily).height
    return Math.max(0, Math.min(below, sky.height - openHeight))
  })()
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
      <div
        ref={scroller}
        data-tree-scroll
        className={cn('absolute inset-0 overscroll-contain', wide && 'starmap-tree-scroll-wide', sky.height > height && 'starmap-tree-scroll touch-pan-y overflow-x-hidden overflow-y-auto')}
      >
        <div className="relative" style={{ width, height: sky.height }}>
          {fog && (
            // Clipped to the tree: the fog reaches past it, and an overflow would let a focus scroll the stage sideways.
            <div aria-hidden="true" className="starmap-tree-fog pointer-events-none absolute inset-0 overflow-hidden">
              <img
                alt=""
                data-tree-fog
                src={fog.href}
                className="absolute max-w-none opacity-10"
                style={{ left: fog.centre.x - fog.size / 2, top: fog.centre.y - fog.size / 2, width: fog.size, height: fog.size }}
              />
            </div>
          )}
          <svg aria-hidden="true" width={width} height={sky.height} className="absolute inset-0">
            {/* 轨道和航线在名字处断开，像地图上的线让开地名。 */}
            <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={sky.height}>
              <rect width={width} height={sky.height} fill="white" />
              {orbitNodes.map((n) => {
                const at = centre(n.id)
                const inner = n.name.width - TREE.name.padX / 2
                return <rect key={n.id} x={at.x - inner / 2} y={at.y + n.r + ORBIT.nameGap} width={inner} height={n.name.height} rx={6} fill="black" />
              })}
            </mask>
            <g mask={`url(#${maskId})`}>
            {sky.orbits.map((d) => (
              <path key={d} d={d} fill="none" className="starmap-tree-orbit" />
            ))}
            {placed.nodes.map((n) => {
              const d = sky.routes.get(n.id)
              if (!d || !shownRoutes.has(n.id)) return null
              const p = byId.get(n.id)
              const parent = n.from && n.from !== FOUNDATIONS ? nodeOf.get(n.from) : undefined
              const parentLit = !parent || (byId.get(parent.id)?.lit ?? 0) > 0 || parent.band === 'folded'
              const gold = ((p?.lit ?? 0) > 0 || n.band === 'folded') && parentLit
              const fade = faded(n.id) || faded(n.from ?? PLANET) ? TREE.pickFade : undefined
              const far = parent !== undefined && prerequisiteFarAhead(folds.get(parent.id)?.mainYear, folds.get(n.id)?.mainYear)
              return (
                <g key={n.id} opacity={fade} data-tree-branch={n.id} data-tree-from={parent?.id} data-tree-far={far || undefined}>
                  <SpaceRoute d={d} gold={gold} dim={n.band === 'fog'} far={far} />
                </g>
              )
            })}
            {[...routes, { id: picked, steps: pickedRoute }].flatMap((route) =>
              route.steps.map((step) => {
                // What is folded away, and the planet itself, are the ground.
                if (!nodeOf.has(step.to)) return null
                return (
                  <g key={`${route.id}:${step.from}>${step.to}`} opacity={picked && picked !== route.id ? TREE.pickFade : undefined}>
                    <RouteStepLine d={sky.fly(step.from, step.to)} walked={reached(step.to)} flow={!reducedMotion} />
                  </g>
                )
              }),
            )}
            </g>
            {home && sky.routes.has(home) && !done(byId.get(home)) && (
              <g opacity={faded(home) ? TREE.pickFade : undefined}>
                <Ship d={sky.routes.get(home)!} still={reducedMotion} />
              </g>
            )}
          </svg>
          {pickedRoute.length > 0 && <span hidden data-picked-route={pickedRoute.map((s) => s.to).join(' ')} />}
          {hasFoundations && (
            <div className="absolute z-10" data-tree-faded={faded(FOUNDATIONS) || undefined} style={{ left: stationAt.x - TREE.station.r, top: stationAt.y - TREE.station.r, width: 2 * TREE.station.r, opacity: faded(FOUNDATIONS) ? TREE.pickFade : undefined }}>
              <button
                type="button"
                data-tree-foundations={placed.folded}
                aria-expanded={foundationsOpen}
                aria-label={foundationsOpen ? t('tree.foundationsClose') : t('tree.foundationsOpen', { count: placed.folded })}
                onClick={() => setFoundationsOpen((value) => !value)}
                className={cn('starmap-tree-node relative block cursor-pointer border-0 bg-transparent p-0', foundationsOpen && 'starmap-tree-node-chosen')}
                style={{ width: 2 * TREE.station.r, height: 2 * TREE.station.r }}
              >
                <FoundationsGlyph size={2 * TREE.station.r} count={placed.folded} />
              </button>
              <span aria-hidden="true" className="starmap-tree-name starmap-tree-name-lit starmap-tree-name-beside pointer-events-none absolute t-meta">
                {foundationsName}
              </span>
            </div>
          )}
          <ul aria-label={t('tree.label', { subject: subjectName })} className="m-0 list-none p-0">
            {placed.nodes.map((n) => {
              const horizon = horizonById.get(n.id)
              const p = byId.get(n.id)
              if (!p && !horizon) return null
              const at = centre(n.id)
              const r = planetR(n.id)
              const side = Math.max(TREE.hit, 2 * (r + TREE.orbit + TREE.ring))
              const ringInset = side / 2 - (r + TREE.orbit + TREE.ring + 2)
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
                  style={{ left: at.x - side / 2, top: at.y - side / 2, width: side }}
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
                    style={{ width: side, height: side, opacity: faded(n.id) && related !== n.id ? TREE.pickFade : quiet && related !== n.id && !lighthouse ? TREE.fogOpacity : undefined }}
                  >
                    {next && <span aria-hidden="true" className={cn('starmap-tree-next absolute', !reducedMotion && 'starmap-tree-next-live')} style={{ inset: ringInset }} />}
                    {n.band === 'gap' && <span aria-hidden="true" data-tree-gap className="starmap-tree-gap absolute" style={{ inset: ringInset }} />}
                    {p ? <TreePlanet p={p} r={r} body={bodyOf.get(n.id) ?? 'moon'} /> : <HorizonGlyph size={side} r={r} />}
                    {lighthouse && (
                      <span aria-hidden="true" data-tree-lighthouse className="absolute -top-1 -right-1">
                        <Sparkle size={16} />
                      </span>
                    )}
                  </button>
                  <span
                    aria-hidden="true"
                    data-tree-name={n.id}
                    data-look={look}
                    style={{ top: side / 2 + r + TREE.orbit + TREE.ring + ORBIT.nameGap }}
                    className={cn('starmap-tree-name starmap-tree-name-under pointer-events-none absolute', `starmap-tree-name-${look}`, lighthouse && look !== 'next' && look !== 'done' && 'starmap-tree-name-lighthouse')}
                  >
                    <span className="starmap-tree-name-text">
                      {nameBox(short(n.id), c.name, fontFamily).lines.map((one, i) => (
                        <span key={i} className="block">
                          {i > 0 && ' '}
                          {one}
                        </span>
                      ))}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
          {open && openAt && (
            <button
              type="button"
              data-tree-open={open.region.regionId}
              onClick={() => onOpen(open.region.regionId)}
              className="starmap-flat absolute z-20 flex cursor-pointer flex-col rounded-[var(--corner-list)] px-3 text-left"
              style={{
                left: Math.min(width - openWidth - TREE.openBar.inset, Math.max(TREE.openBar.inset, openAt.x - openWidth / 2)),
                top: openTop,
                width: openWidth,
                height: openHeight,
              }}
            >
              <span className="flex w-full shrink-0 items-center gap-2" style={{ height: TREE.openBar.height }}>
                <span className="min-w-0 flex-1 t-label t-clamp-2 leading-tight text-type-primary">{short(open.region.regionId)}</span>
                <span className="t-meta text-type-dim">
                  {open.lit} / {open.total}
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-[color:var(--shell136-gold)]" />
              </span>
              {openStars.map((star) => (
                <span key={star.unitId} data-tree-holds={star.unitId} className="flex w-full items-center gap-2" style={{ height: TREE.openBar.line }}>
                  <span
                    aria-hidden="true"
                    className={cn('size-1.5 shrink-0 rounded-full', star.state === 'lit' ? 'bg-[color:var(--shell136-gold)]' : 'border border-[color:var(--line-ready)]')}
                  />
                  <span className="min-w-0 flex-1 truncate t-meta text-type-secondary">{shortNameOf(star)}</span>
                </span>
              ))}
            </button>
          )}
        </div>
      </div>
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
