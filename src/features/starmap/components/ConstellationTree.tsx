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
 *   - 灯塔（#834）：最多两座，沿真实的前置一座一座画到灯塔（`lighthouse/lighthouseRoute.ts`，#869），刚设好时滚到看得见它；Murmi 的面板在右下角。
 *
 * 选中时也画去路（#867，`fold/leadsTo.ts`）：来路是点线，去路是带箭头的细实线，一律冷色；卡片在「Builds on」之外列「Leads to」，
 * 每一项都能点过去。宽屏上，滚出画面的去路、滚出画面又画在它上方的前置（#870）、另一学科的前置与去路（#868）在画面边缘有带名字的指向（`fold/edgeHints.ts`）；
 * 手机上卡片一直贴着底边、已经全列出来，不再画指向。卡片摆在哪、多高：`fold/cardPlace.ts`（#875）。
 *
 * 2026-12-25（#859，降落到星球）：一次只看一条航线。
 *   - 一个学科按分区分成几条航线（`routes/subjectRoutes.ts`），上沿的按钮切换（`routes/RouteBar.tsx`）；每条上的星座按学习顺序编号，从左下往右上排。
 *   - 先看下一步所在的那条；从搜索、链接、灯塔、另一学科过来时，看那座所在的那条。
 *   - 线只画在这一条里面。另一条航线上的前置与去路写成卡片里的一句话，点了就过去；灯塔路线离开这条航线时，按钮旁写着它接着去哪条、或先要走哪条。
 */
import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { readTheme } from '@/features/starmap/components/StarMapView'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { EdgeHint, HINT_HEIGHT, HINT_ROOM, HintLines, LinkHeading, LinkLine, RouteLine, WayOut, type TreeHint, type TreeLink } from '@/features/starmap/components/TreeLinks'
import { inRegion, membersOf, nextStepOf, regionById, regionProgress, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { CARD_COST, cardHeight, inSight, placeCard, scrollStops, type Tied } from '@/features/starmap/fold/cardPlace'
import { regionPlanets } from '@/features/starmap/constellation/regionPlanets'
import { foldConstellations, prerequisiteFarAhead, type ConstellationBand } from '@/features/starmap/fold/constellationFold'
import { dependencyRoutes, directNeeds } from '@/features/starmap/fold/dependencies'
import { hintLine, placeHints, type Box, type HintWant } from '@/features/starmap/fold/edgeHints'
import { flightPaths, stepKey } from '@/features/starmap/fold/flightPaths'
import { FOUNDATIONS, foldTree } from '@/features/starmap/fold/foldTree'
import { crossSubjectLinks, leadsTo } from '@/features/starmap/fold/leadsTo'
import { ORBIT, orbitLayout, type OrbitNode, type Point } from '@/features/starmap/fold/orbitLayout'
import { useMapExtras } from '@/features/starmap/fold/mapExtras'
import { guideSeen, LighthousePanel, Sparkle, type CornerSlot, type LighthouseTarget } from '@/features/starmap/lighthouse/LighthousePanel'
import { lighthouseRoute, lighthouseScroll } from '@/features/starmap/lighthouse/lighthouseRoute'
import { PLANET, type RouteStep } from '@/features/starmap/lighthouse/treeRoute'
import { RouteBar, ROUTE_BAR, routeBarHeight, routeBarRows, type RouteButton, type RouteOn } from '@/features/starmap/routes/RouteBar'
import { allBefore, tableNeeds } from '@/features/starmap/routes/routeOrder'
import { pathComesFrom, pathGoesOn, routesOf } from '@/features/starmap/routes/subjectRoutes'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { GLOW_REACH, usePlanetGlow } from '@/features/starmap/lighting/usePlanetGlow'
import { shortNameOf, type StarMap } from '@/features/starmap/model/starMap'
import { CLOUD_REACH, paintNebulaCloud } from '@/features/starmap/render/galaxy'
import { watchLabelFont } from '@/features/starmap/render/labelType'
import type { SceneData, StarMapTheme } from '@/features/starmap/render/types'
import { GALAXY_COLOURS, type Rgb } from '@/features/starmap/view/semanticZoom'
import type { SupportedLanguage } from '@/i18n/languages'
import { normalSubjectId } from '@/lib/subjects'
import { cn } from '@/lib/utils'
import { MotionTurn, orderOf, settledBox } from '@/motion'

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
  /** A route whose prerequisite is more than two years above (ADR 0008 point 4), or stands higher than what needs it (#870). */
  farDash: '12 5 2 5',
  shipSeconds: 7,
  flowSeconds: 3.6,
  /** 刚设好的灯塔停在画面上沿下面多远（上沿有一段淡出）。 */
  lighthouseTop: 36,
  /** 编号的小圆片多大。 */
  number: 18,
  /** 迷雾里的星座多暗。 */
  fogOpacity: 0.5,
  /** 选中一座时，不在它路线上的星座、航线多暗。 */
  pickFade: 0.18,
  /** 选中一座时，直接前置之前的那些航线多暗。 */
  backFade: 0.4,
  /** 名字的字号、最粗的字重、行高、左右与上下内边距。 */
  name: { size: 13, weight: 700, line: 15.6, padX: 16, padY: 4 },
  /** 选中那座的「进入」栏：宽屏在它的星球旁边；手机放不下，贴着树的底边，树停在它上沿、在它上面滚（#875）。 */
  /** 进入条：头一行高 `height`，下面每个知识点一行高 `line`，来路和去路每项一行高 `link`，末尾留 `pad`；画面装不下就在里面滚，手机上露出下一项的 `peek`。 */
  openBar: { width: 236, height: 44, gap: 8, inset: 12, line: 22, pad: 8, peek: 14, link: { wide: 26, phone: 36 }, across: 38, sentence: { line: 17, beside: 70 } },
} as const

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

/** 一句话在这么宽的地方要写几行。 */
function linesOf(text: string, room: number, fontFamily: string | undefined): number {
  let lines = 1
  let line = ''
  for (const word of text.split(/\s+/)) {
    const longer = line === '' ? word : `${line} ${word}`
    if (line !== '' && textWidth(longer, fontFamily) > room) {
      lines += 1
      line = word
    } else line = longer
  }
  return lines
}

/** 卡 143：树上名字的样子。 */
type TreeLook = 'next' | 'active' | 'done' | 'open' | 'later'

function treeLook(p: RegionProgress, next: boolean): TreeLook {
  if (next) return 'next'
  if (p.state === 'done') return 'done'
  if (p.state === 'active' || p.state === 'started') return 'active'
  return p.learnFirst ? 'later' : 'open'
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
function RouteStepLine({ d, walked, flow, far, lighthouse }: { d: string; walked: boolean; flow: boolean; far?: boolean; lighthouse?: boolean }) {
  return (
    <g data-lighthouse-step={walked ? 'walked' : 'ahead'} strokeLinecap="round">
      <path d={d} fill="none" className={cn(walked ? 'starmap-tree-route-walked' : 'starmap-tree-route', lighthouse && !walked && 'starmap-tree-route-lighthouse', far && 'starmap-tree-route-far')} />
      {!walked && flow && (
        <circle r={TREE.branchWidth * 1.7} className="starmap-tree-route-flow">
          <animateMotion dur={`${TREE.flowSeconds}s`} repeatCount="indefinite" path={d} />
        </circle>
      )}
    </g>
  )
}

/** 选中后卡片里的一行：学会了的带金点。 */
function CardLine({ on, text, ...data }: { on: boolean; text: string; 'data-tree-holds'?: string }) {
  return (
    <span {...data} className="flex w-full items-center gap-1.5" style={{ height: TREE.openBar.line }}>
      <span aria-hidden="true" className={cn('mx-[5px] size-1.5 shrink-0 rounded-full', on ? 'bg-[color:var(--shell136-gold)]' : 'border border-[color:var(--line-ready)]')} />
      <span className="min-w-0 flex-1 truncate t-meta text-type-secondary">{text}</span>
    </span>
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

/** The points a line was drawn through, and enough between them that none goes unseen past a corner. */
function pointsOf(d: string): Point[] {
  if (d === '') return []
  const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number)).map(([x, y]) => ({ x, y }))
  return points.flatMap((p, i) => {
    if (i === 0) return [p]
    const before = points[i - 1]
    const parts = Math.max(1, Math.ceil(Math.hypot(p.x - before.x, p.y - before.y) / 6))
    return Array.from({ length: parts }, (_, k) => ({ x: before.x + ((p.x - before.x) * (k + 1)) / parts, y: before.y + ((p.y - before.y) * (k + 1)) / parts }))
  })
}

/** How far under the tree, on the ground, a hint to what comes before stands. */
const HINT_FOOT = HINT_HEIGHT + 8

/** A star's lighting moment on the tree, for the lighting layer over it: on its constellation's planet, or on Foundations while that is folded away. */
export type TreeMoments = {
  /** Where that planet is, stage CSS px; `hidden` while it is scrolled away or something lies over it. Null when it is not on the tree. */
  locate: (unitId: string) => StarOnScreen | null
  ignite: (unitId: string, at: number | null) => void
  /** Whether it is on its way in from another subject. */
  turning: () => boolean
}
/** How soon a planet found under something is looked for again, ms: what lay over it can go without the tree hearing. */
const COVERED_AGAIN_MS = 500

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

/** Whether something of the map's own lies over the planet (or Foundations) `id` at this place of the tree: a card, a panel, a button. */
function coveredAt(tree: HTMLElement, id: string, x: number, y: number): boolean {
  const { left, top } = tree.getBoundingClientRect()
  const over = document.elementFromPoint?.(left + x, top + y)
  if (!over || !(tree.closest('[data-starmap-stage]') ?? tree).contains(over)) return false
  return !over.closest(id === FOUNDATIONS ? '[data-tree-foundations]' : `[data-tree-node="${CSS.escape(id)}"]`)
}

export function ConstellationTree({
  map,
  subjectId,
  subjectName,
  wide,
  width,
  top: stageTop,
  bottom,
  reducedMotion,
  onOpen,
  corner,
  pick,
  onPickTaken,
  standing = null,
  onAcross,
  moments,
  onMoved,
  onPickChange,
  quiet = false,
  order,
}: {
  map: StarMap
  subjectId: string
  subjectName: string
  wide: boolean
  width: number
  /** 树占的竖向范围，舞台 CSS px。 */
  top: number
  bottom: number
  reducedMotion: boolean
  onOpen: (regionId: string) => void
  /** The map's corner column, for Murmi's lighthouse button. */
  corner?: CornerSlot
  /** Asks the tree to pick this one (come over from the other subject, #868), or with a null id to let go; a new `at` asks again. */
  pick?: { id: string | null; at: number } | null
  onPickTaken?: () => void
  /** The constellation the whole view stands on -- come back from, searched for, a star waiting to light up in it: its route is shown. */
  standing?: string | null
  /** Goes to a constellation or horizon chapter of another subject, on that subject's map; without one, to the map alone. */
  onAcross?: (subjectId: string, id?: string) => void
  moments?: Ref<TreeMoments>
  /** The tree scrolled or changed: what waits for a planet to come in sight looks again. */
  onMoved?: () => void
  /** Told which constellation is picked, its card open; null once it is let go or the tree has gone. */
  onPickChange?: (id: string | null) => void
  /** Murmi's guide is up (#787): the lighthouse chat does not open by itself, and makes room for it. */
  quiet?: boolean
  /** The subjects as they stand side by side: which way the tree goes for that of another. */
  order?: readonly string[]
}) {
  const { t, i18n } = useTranslation('starmap')
  const language = (['de', 'en', 'fr', 'it'].includes(i18n.language) ? i18n.language : 'en') as SupportedLanguage
  const extras = useMapExtras()
  const progress = useMemo(() => subjectRegionProgress(map, subjectId).filter((p) => p.total > 0), [map, subjectId])
  /** Every constellation of the subject on this map, whatever its route. */
  const treeIds = useMemo(() => new Set(progress.map((p) => p.region.regionId)), [progress])
  const allRoutes = useMemo(() => routesOf(subjectId).map((one) => ({ ...one, regionIds: one.regionIds.filter((id) => treeIds.has(id)) })).filter((one) => one.regionIds.length > 0), [subjectId, treeIds])
  const folds = useMemo(
    () => foldConstellations(progress.map((p) => ({ regionId: p.region.regionId, stars: map.stars.filter((star) => inRegion(star, p.region)) })), extras.studentYear),
    [progress, map.stars, extras.studentYear],
  )
  const bandOf = (id: string): ConstellationBand => folds.get(id)?.band ?? 'view'
  const subjectKey = normalSubjectId(subjectId) ?? subjectId
  const horizons = useMemo(
    () => extras.horizonChapters.filter((h) => (normalSubjectId(h.subjectId) ?? h.subjectId) === subjectKey && h.zoneIds.some((id) => treeIds.has(id))),
    [extras.horizonChapters, subjectKey, treeIds],
  )
  const byId = new Map(progress.map((p) => [p.region.regionId, p]))
  // The subject's next step. The one with the recommendation is always drawn (`foldConstellation`); without a
  // recommendation it may be folded away, and then there is no ship until Foundations is opened.
  const step = nextStepOf(map, subjectId)?.region?.regionId ?? null
  const routeOfRegion = (id: string | null) => allRoutes.find((one) => id !== null && one.regionIds.includes(id))?.id ?? null
  /** A horizon chapter is on the route most of its constellations are on; of several, that of the first named. */
  const routeOf = (id: string): string | null => {
    const zones = horizons.find((h) => h.chapterId === id)?.zoneIds.map(routeOfRegion).filter((one) => one !== null)
    if (!zones) return routeOfRegion(id)
    const count = (one: string) => zones.filter((other) => other === one).length
    return zones.reduce<string | null>((best, one) => (best === null || count(one) > count(best) ? one : best), null)
  }
  // Which route is shown. Fixed once the subject's sky is here: the next step moving on does not take the student along.
  // `chosen`: asked for here, so the view, which settles on a constellation of its own a little after a subject is come to, does not undo it.
  const [shown, setShown] = useState<{ subjectId: string; routeId: string; chosen?: boolean } | null>(null)
  const [stoodOn, setStoodOn] = useState<string | null>(null)
  if (allRoutes.length > 0) {
    const stands = routeOfRegion(standing)
    if (shown?.subjectId !== subjectId) {
      setShown({ subjectId, routeId: stands ?? routeOfRegion(step) ?? allRoutes[0].id })
      setStoodOn(stands === null ? null : standing)
    } else if (stands !== null && standing !== stoodOn) {
      setStoodOn(standing)
      if (stoodOn !== null || !shown.chosen) setShown({ subjectId, routeId: stands })
    }
  }
  const route = allRoutes.find((one) => one.id === shown?.routeId) ?? allRoutes[0] ?? null
  const routeId = route?.id ?? null
  // What the tree shows, for `MotionTurn`: a subject's routes stand side by side as their buttons do, and so do the subjects.
  // With both another it goes the subject's way. The first place the view settles on, just come here, is where the tree is: no motion.
  const [turn, setTurn] = useState<{ id: string; subjectId: string; routeId: string | null; stoodOn: string | null; order: readonly string[] }>({ id: `${subjectId}:${routeId ?? ''}`, subjectId, routeId, stoodOn, order: [] })
  if ((shown === null || shown.subjectId === subjectId) && (turn.subjectId !== subjectId || turn.routeId !== routeId || turn.stoodOn !== stoodOn)) {
    const plain = `${subjectId}:${routeId ?? ''}`
    // Settled on a route without a motion, the id is still the one before: back to that is a change as well.
    const id = plain === turn.id ? `${plain}:again` : plain
    const sameSubject = turn.subjectId === subjectId
    const settled = sameSubject && (turn.routeId === null || (turn.stoodOn === null && stoodOn !== null && !shown?.chosen))
    const at = (list: readonly string[] | undefined, one: string | null) => (one === null ? -1 : (list?.indexOf(one) ?? -1))
    const [from, to] = sameSubject ? [turn.routeId, routeId].map((one) => at(allRoutes.map((each) => each.id), one)) : [turn.subjectId, subjectId].map((one) => at(order, one))
    const changed = !settled && (!sameSubject || turn.routeId !== routeId)
    setTurn({ subjectId, routeId, stoodOn, id: changed ? id : turn.id, order: changed ? orderOf(turn.id, id, from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1) : turn.order })
  }
  /** What a constellation straight needs, by the table; of a horizon chapter, its constellations. Also across routes. */
  const needsOf = useCallback(
    (id: string): readonly string[] => {
      const horizon = horizons.find((h) => h.chapterId === id)
      const region = regionById(id)
      return (horizon ? horizon.zoneIds : region ? tableNeeds(region) : []).filter((need) => treeIds.has(need))
    },
    [horizons, treeIds],
  )
  const layout = useMemo(() => {
    const ids = route?.regionIds ?? []
    const needs = (id: string) => needsOf(id).filter((need) => ids.includes(need))
    // It hangs from the last of what it straight builds on here, so the way to the next one comes from the one before it, not from further back.
    return ids.map((id) => ({ id, parent: directNeeds(id, needs).sort((a, b) => ids.indexOf(b) - ids.indexOf(a))[0] ?? null }))
  }, [route, needsOf])
  const ownIds = useMemo(() => new Set(layout.map((n) => n.id)), [layout])
  const ownHorizons = horizons.filter((h) => routeOf(h.chapterId) === routeId)
  const ownHorizonsKey = ownHorizons.map((h) => h.chapterId).join()
  // Opened or closed by the student, on that route; until then closed, unless that would leave the route empty.
  const [unfolded, setUnfolded] = useState<ReadonlyMap<string, boolean>>(new Map())
  const foundationsOpen = (routeId !== null ? unfolded.get(routeId) : undefined) ?? (layout.length > 0 && layout.every((n) => bandOf(n.id) === 'folded'))
  const setFoundationsOpen = (value: boolean) => routeId !== null && setUnfolded((old) => new Map(old).set(routeId, value))
  const placed = useMemo(
    () => foldTree(layout, (id) => folds.get(id)?.band ?? 'view', foundationsOpen, ownHorizons.map((h) => ({ id: h.chapterId, zoneIds: h.zoneIds.filter((id) => treeIds.has(id)) }))),
    [layout, folds, foundationsOpen, ownHorizonsKey, treeIds],
  )
  const [hover, setHover] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  /** How far a tree that scrolls was scrolled when one was picked: its card opens in what is seen. */
  const [seenFrom, setSeenFrom] = useState(0)
  /** How far it was scrolled when the hints at its edge were last placed: again only when what is out of sight changes. */
  const [hintsFrom, setHintsFrom] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const turning = useRef(false)
  /** How it scrolls to one picked: on its way in it simply stands there, or it would go two ways at once. */
  const glide = () => (reducedMotion || turning.current ? 'auto' : 'smooth')
  /** One to pick once it is drawn: it may still be folded away, or its subject's map not here yet. */
  const [goingTo, setGoingTo] = useState<{ id: string; focus: boolean } | null>(null)
  // The same tree is kept from one subject to the next: a pick is only the one's.
  const [pickedIn, setPickedIn] = useState(subjectId)
  if (pickedIn !== subjectId) {
    setPickedIn(subjectId)
    setPicked(null)
    setHover(null)
  }
  const related = hover ?? picked
  const c = wide ? TREE.wide : TREE.phone
  const nodeOf = new Map(placed.nodes.map((n) => [n.id, n]))
  // Folded away since (Foundations closed, or the recommendation moved on and left it): no longer picked or pointed at.
  // One still to be unfolded waits in `goingTo`, not here.
  if (picked !== null && !nodeOf.has(picked)) setPicked(null)
  if (hover !== null && !nodeOf.has(hover)) setHover(null)
  const home = step && nodeOf.has(step) ? step : null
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
  /** Its number on its route (#859): by the course, so what is folded away keeps its own. */
  const numberOf = (id: string) => (route?.regionIds.indexOf(id) ?? -1) + 1
  const nebulaOf = (id: string) => map.nebulae.find((n) => n.topicId === id)
  /** What a place is called everywhere on this map: its name under the planet, what a screen reader hears, the card, the hints and Murmi's lighthouses (#878). */
  const name = (id: string) => {
    const nebula = nebulaOf(id)
    return nebula ? shortNameOf(nebula) : (horizonById.get(id)?.names[language] ?? t(byId.get(id)?.region.nameKey ?? id))
  }
  // 灯塔：资料里的（或刚存的），只认这一科有的；在哪条航线上都算。
  const [held, setHeld] = useState<string[] | null>(null)
  /** The lighthouse just set here: the tree scrolls to it. */
  const [lookAt, setLookAt] = useState<string | null>(null)
  const lighthouses = (held ?? [...extras.lighthouses]).filter((id) => treeIds.has(id) || horizonById.has(id))
  const done = (p: RegionProgress | undefined) => p?.state === 'done'
  const reached = (id: string) => done(byId.get(id)) || bandOf(id) === 'folded'
  // The whole way, over every route it takes; drawn is the part on this one.
  const tableParent = (id: string) => {
    const parent = regionById(id)?.parent ?? null
    return parent !== null && treeIds.has(parent) ? parent : null
  }
  const ways: { id: string; steps: RouteStep[] }[] = lighthouses.map((id) => ({
    id,
    steps: lighthouseRoute(id, { needs: needsOf, parentOf: tableParent }, (at) => bandOf(at) === 'folded', horizonById.has(id)),
  }))
  const routes = ways.map(({ id, steps }) => ({
    id,
    steps: steps.flatMap((step): RouteStep[] => {
      if (routeOf(step.to) !== routeId) return []
      if (step.from === PLANET || routeOf(step.from) === routeId) return [step]
      // From another route: no line comes over from there. What is learnt there is the ground the student sets out from.
      return reached(step.from) ? [{ from: PLANET, to: step.to }] : []
    }),
  }))
  const onRoute = new Set(ways.flatMap((way) => way.steps.map((step) => step.to)).filter((id) => routeOf(id) === routeId))
  const routeName = (id: string | null) => t(allRoutes.find((one) => one.id === id)?.nameKey ?? '')
  // The buttons that change routes: which has the next step, which a lighthouse's way takes; and where that goes on from here.
  const buttons: RouteButton[] = allRoutes.map((one) => ({
    id: one.id,
    name: routeName(one.id),
    next: routeOfRegion(step) === one.id,
    lighthouse: ways.some((way) => way.steps.some((at) => routeOf(at.to) === one.id)),
  }))
  const goesOn: RouteOn[] = []
  for (const way of ways) {
    if (routeId === null) break
    // What comes first counts for more: one thing to say for each lighthouse.
    const first = pathComesFrom(way.steps, routeId, routeOf, reached)
    const to = first ?? pathGoesOn(way.steps, routeId, routeOf, reached)
    const from = first !== null
    const same = goesOn.find((one) => one.id === to && one.from === from)
    if (same) same.lighthouses.push(name(way.id))
    else if (to !== null) goesOn.push({ id: to, name: routeName(to), lighthouses: [name(way.id)], from })
  }
  const barRows = routeBarRows(buttons, goesOn, (id, own) => t(id, own), { wide, width, textWidth: (text) => textWidth(text, fontFamily) })
  // Its first row stands in the room the header leaves over the tree, the rest takes from the tree.
  const barTop = stageTop - ROUTE_BAR.lift
  const top = Math.max(stageTop, barTop + routeBarHeight(barRows))
  const height = Math.max(0, bottom - top)
  // 每座是哪颗星球：按这一科里的次序定，折叠、换语言都不变。
  const bodyOf = regionPlanets(progress.map((p) => p.region.regionId), subjectPlanet(subjectId, subjectName))
  const planetR = (id: string): number => {
    const p = byId.get(id)
    if (!p) return TREE.horizon
    const [lo, hi] = TREE.planetUnits
    const r = c.planet[0] + (c.planet[1] - c.planet[0]) * Math.min(1, Math.max(0, (p.total - lo) / (hi - lo)))
    return Math.round(bandOf(id) === 'fog' ? r * TREE.fogScale : r)
  }
  const before = useMemo(() => new Map([...ownIds].map((id) => [id, [...allBefore(id, needsOf)]])), [ownIds, needsOf])
  const orbitNodes: OrbitNode[] = placed.nodes.map(({ id, from, band }) => {
    const { width: nameWidth, height: nameHeight } = nameBox(name(id), c.name, fontFamily)
    return { id, from, band, r: planetR(id) + TREE.orbit + TREE.ring, name: { width: nameWidth, height: nameHeight }, needs: before.get(id) ?? needsOf(id) }
  })
  const maskId = `tree-names-${useId().replace(/:/g, '')}`
  const foundationsName = t('tree.foundations', { count: placed.folded })
  const station = hasFoundations
    ? { up: TREE.station.up + TREE.station.r, r: TREE.station.r, left: TREE.station.r, right: TREE.station.r + TREE.name.padX + textWidth(foundationsName, fontFamily) }
    : null
  const layoutKey = JSON.stringify([orbitNodes, width, height, wide, station])
  // 挑航线要比对每一座的位置；只在排法真的变了时重算（指到、选中不算）。
  const sky = useMemo(
    () => orbitLayout(orbitNodes, { width, height, left: c.left, right: c.right, station }),
    [layoutKey],
  )
  const flights = useMemo(() => flightPaths(orbitNodes, sky.at, { width, height: sky.height, left: c.left, right: c.right, station }), [sky])
  const centre = (id: string): Point => sky.at.get(id) ?? { x: 0, y: 0 }
  const stationAt: Point = { x: width / 2, y: sky.height - TREE.station.up }

  // Picked or pointed at: a route from each thing it builds on here, followed back to what is already reached.
  const hidden = (id: string) => !nodeOf.has(id)
  const parentOf = useMemo(() => new Map(layout.map((n) => [n.id, n.parent])), [layout])
  const upOf = (id: string) => parentOf.get(id) ?? null
  const ownNeeds = (id: string) => needsOf(id).filter((need) => ownIds.has(need))
  const relatedRoutes: RouteStep[] = related ? dependencyRoutes(related, ownNeeds, upOf, reached, hidden) : []
  const pickedRoutes: RouteStep[] = picked === related ? relatedRoutes : picked ? dependencyRoutes(picked, ownNeeds, upOf, reached, hidden) : []
  // The first hop on from the picked one: a line out to each, unless the line in already joins the two.
  const pickedLeads = picked ? leadsTo(picked, [...layout.map((n) => n.id), ...ownHorizons.map((h) => h.chapterId)], ownNeeds) : []
  // On the other routes, a sentence each in the card and no line: what it straight needs there, and what straight needs it.
  const otherNeeds = picked ? directNeeds(picked, needsOf).filter((id) => !ownIds.has(id)) : []
  const otherLeads = picked ? leadsTo(picked, [...allRoutes.flatMap((one) => one.regionIds), ...horizons.map((h) => h.chapterId)].filter((id) => routeOf(id) !== routeId), needsOf) : []
  const outSteps: RouteStep[] = picked
    ? [...new Set(pickedLeads.map((id) => (hidden(id) ? FOUNDATIONS : id)))]
        .map((to) => ({ from: picked, to }))
        .filter((step) => !pickedRoutes.some((other) => other.from === step.to && other.to === picked))
    : []
  // What stays bright while one is picked: it, the way there and what it leads to. The rest fades.
  const onPicked = picked ? new Set<string>([picked, ...[...pickedRoutes, ...outSteps].flatMap((step) => [step.from, step.to])]) : null
  const faded = (id: string) => onPicked !== null && !onPicked.has(id)
  const targets = useMemo(() => {
    const out = new Map<string, LighthouseTarget>()
    for (const id of treeIds) out.set(id, { name: name(id), kind: 'zone', subjectName })
    for (const h of horizons) out.set(h.chapterId, { name: name(h.chapterId), kind: 'horizon', subjectName })
    return out
  }, [treeIds, horizons, language, subjectName, map.nebulae])
  // Opens by itself once, for a student with no lighthouse, when the profile (which says whether lighthouses exist) has come.
  const [panelOpen, setPanelOpen] = useState(false)
  const offered = useRef(false)
  const offer = extras.provided && extras.lighthouses.length === 0
  useEffect(() => {
    if (!extras.provided || offered.current) return
    offered.current = true
    // Under Murmi's guide, which shows the button itself: not on this visit.
    if (quiet) return
    if (offer && !guideSeen()) setPanelOpen(true)
  }, [extras.provided, offer, quiet])
  // The guide starting finds it open: it makes room. Opened under the guide, by the student, it stays.
  useEffect(() => {
    if (quiet) setPanelOpen(false)
  }, [quiet])

  const fogPoints = placed.nodes.filter((n) => n.band === 'fog' || n.band === 'horizon').map((n) => centre(n.id))
  const fog = useFog(fogPoints, subjectId, theme)

  // First click picks (names it, draws its route, offers to enter); a second click on it enters.
  const choose = (id: string) => {
    // A glide to a lighthouse just set stops here: the card and the lines are placed by what is seen now.
    const from = scroller.current?.scrollTop ?? 0
    if (scroller.current) scroller.current.scrollTop = from
    if (horizonById.has(id)) {
      setPicked(picked === id ? null : id)
      return
    }
    if (picked === id) onOpen(id)
    else {
      setSeenFrom(from)
      setHintsFrom(from)
      setPicked(id)
    }
  }
  const open = picked ? byId.get(picked) : undefined
  /** The one the card is about: a constellation, or a horizon chapter that needs something on another route. */
  const about = open ? picked : picked !== null && otherNeeds.length > 0 ? picked : null
  const openId = open?.region.regionId ?? null
  useEffect(() => {
    onPickChange?.(openId)
    return () => onPickChange?.(null)
  }, [openId, onPickChange])
  // Esc, or a click on empty sky, lets the pick go and the whole tree comes back.
  useEffect(() => {
    if (!picked) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPicked(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked])
  const routeSteps = routes.flatMap((route) => route.steps.map((step) => ({ ...step, from: hidden(step.from) && step.from !== PLANET ? FOUNDATIONS : step.from, owner: route.id })))
  // 两座灯塔共用的段只算一条；排法和路线没变就不重算（指到、选中不算）。
  const keysOf = (steps: readonly RouteStep[]) => steps.map(stepKey).join(' ')
  const routePaths = useMemo(() => flights(routeSteps), [flights, keysOf(routeSteps)])
  // The ways in and out keep off the lighthouses' lines, and those out off those in: so pointing at one and picking it
  // draw the same ways in. One out to the Foundations glyph flies the way in from it, the other way round.
  const unflown = (steps: readonly RouteStep[]) => steps.filter((step) => !routePaths.has(stepKey(step)))
  const [relatedSteps, pickedSteps] = [unflown(relatedRoutes), unflown(pickedRoutes)]
  const relatedPaths = useMemo(() => flights(relatedSteps, routePaths), [routePaths, keysOf(relatedSteps)])
  const pickedPaths = useMemo(() => (picked === related ? relatedPaths : flights(pickedSteps, routePaths)), [routePaths, relatedPaths, picked === related, keysOf(pickedSteps)])
  const leadSteps = unflown(outSteps).map((step) => (step.to === FOUNDATIONS ? { from: FOUNDATIONS, to: step.from } : step))
  const leadPaths = useMemo(() => flights(leadSteps, new Map([...routePaths, ...pickedPaths])), [routePaths, pickedPaths, keysOf(leadSteps)])
  // 平时只画通往下一座的航线；指到或选中一座时，另画它所依赖的每一座连过来的航线。
  const drawnSteps = [
    ...routeSteps,
    ...pickedRoutes.map((step) => ({ ...step, owner: picked })),
    ...relatedRoutes.map((step) => ({ ...step, owner: related })),
    ...outSteps.map((step) => ({ ...step, owner: picked, out: true })),
  ].filter((step, i, all) => (nodeOf.has(step.to) || ('out' in step && hasFoundations)) && !all.slice(i + 1).some((other) => other.from === step.from && other.to === step.to))
  /** A prerequisite drawn over what needs it: only where the two need each other, which no course has now. */
  const above = (from: string, to: string) => nodeOf.has(from) && nodeOf.has(to) && centre(from).y <= centre(to).y
  /** Its line is dash and dot: the prerequisite is far ahead by its year, or stands higher than what needs it. */
  const farStep = ({ from, to }: RouteStep) => prerequisiteFarAhead(folds.get(from)?.mainYear, folds.get(to)?.mainYear) || above(from, to)
  /** The line of a step: a lighthouse's route keeps its own when picked. */
  const flown = (step: RouteStep): string => {
    const key = stepKey(step)
    const path = routePaths.get(key) ?? (step.from === picked ? leadPaths.get(key) : undefined) ?? pickedPaths.get(key) ?? relatedPaths.get(key)
    if (path || step.to !== FOUNDATIONS) return path ?? ''
    const back = leadPaths.get(stepKey({ from: FOUNDATIONS, to: step.from }))
    return back ? `M${back.slice(1).split('L').reverse().join('L')}` : ''
  }
  const hintCaption = (kind: 'needs' | 'leads', link: TreeLink) => link.several ? null : [t(kind === 'needs' ? 'tree.buildsOn' : 'tree.leadsTo'), link.subject?.name].filter(Boolean).join(' · ')
  /** What a hint says large: the constellation, or how many of the other subject. */
  const hintName = (kind: 'needs' | 'leads', link: TreeLink) => link.several ? t('tree.acrossSeveral', { relation: t(kind === 'needs' ? 'tree.buildsOn' : 'tree.leadsTo'), subject: link.label, count: link.several.count }) : link.label
  const homeRoute = home && !drawnSteps.some((step) => step.to === home) ? home : null
  const homeStep = drawnSteps.find((step) => step.to === home)
  const homeFrom = homeRoute === null ? null : (nodeOf.get(homeRoute)?.from ?? PLANET)
  const homePath = useMemo(
    () => (homeRoute === null || homeFrom === null ? undefined : [...flights([{ from: homeFrom, to: homeRoute }], routePaths).values()][0]),
    [routePaths, homeRoute, homeFrom],
  )
  const shipRoute = homeRoute ? homePath : homeStep ? flown(homeStep) : undefined
  // 往上滚的树从地面看起；下一座不在画面里时，滚到看得见它。
  const homeY = home ? centre(home).y : sky.height
  const lookAtScroll = useRef<number | null>(null)
  lookAtScroll.current =
    lookAt !== null && lighthouses.includes(lookAt) && nodeOf.has(lookAt)
      ? lighthouseScroll(centre(lookAt).y - planetR(lookAt) - TREE.orbit - TREE.ring - TREE.lighthouseTop, height, sky.height)
      : null
  useLayoutEffect(() => {
    // Once a lighthouse is set, it is what the tree keeps in sight when the stage changes size.
    if (scroller.current) scroller.current.scrollTop = lookAtScroll.current ?? Math.min(sky.height - height, Math.max(0, homeY - height * 0.4))
  }, [routeId, sky.height, height, homeY])
  // Just set: the tree scrolls to it, with as much of the way there as fits below.
  useEffect(() => {
    const element = scroller.current
    const to = lookAtScroll.current
    if (!element || lookAt === null || to === null) return
    if (reducedMotion || !element.scrollTo) element.scrollTop = to
    else element.scrollTo({ top: to, behavior: 'smooth' })
  }, [lookAt, reducedMotion])
  /** Scrolls to where it is well in sight; says how far that is. */
  const scrollTo = (id: string): number => {
    const to = Math.max(0, Math.min(sky.height - height, centre(id).y - height * 0.45))
    if (scroller.current?.scrollTo) scroller.current.scrollTo({ top: to, behavior: glide() })
    return to
  }
  const focusNode = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-tree-node="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
  /** Picks one from elsewhere than its planet -- the card, a hint, the other subject's map -- and brings it in sight; one folded away is unfolded first. */
  const goTo = (id: string, focus = true) => setGoingTo({ id, focus })
  const showRoute = (id: string) => {
    if (id === routeId) return
    setPicked(null)
    setHover(null)
    setLookAt(null)
    setShown({ subjectId, routeId: id, chosen: true })
  }
  const pickAt = pick?.at
  useLayoutEffect(() => {
    if (pick && pick.id === null) {
      setPicked(null)
      onPickTaken?.()
      return
    }
    if (!pick?.id || !(treeIds.has(pick.id) || horizonById.has(pick.id))) return
    goTo(pick.id)
    onPickTaken?.()
  }, [pickAt, treeIds, horizons])
  useLayoutEffect(() => {
    if (!goingTo) return
    const there = routeOf(goingTo.id)
    if (there !== null && there !== routeId) {
      showRoute(there)
      return
    }
    if (hidden(goingTo.id)) {
      if (ownIds.has(goingTo.id)) setFoundationsOpen(true)
      else setGoingTo(null)
      return
    }
    const from = scrollTo(goingTo.id)
    setSeenFrom(from)
    setHintsFrom(from)
    setPicked(goingTo.id)
    if (goingTo.focus) focusNode(goingTo.id)
    setGoingTo(null)
  }, [goingTo, sky, routeId])
  const openAt = about ? centre(about) : null
  const openWidth = wide ? Math.min(TREE.openBar.width, width - 2 * TREE.openBar.inset) : width - c.left - c.right
  // What it holds, by name, so its short name never has to say it all (the user, 2026-12-22).
  // The same stars its fraction counts (#874).
  const openStars = open ? membersOf(map, open.region) : []
  // The other subject's constellations it is tied to (#868).
  const across = useMemo(() => crossSubjectLinks(map, extras.horizonChapters), [map, extras.horizonChapters])
  const here = (id: string): TreeLink => ({ id, label: name(id), known: reached(id), horizon: horizonById.has(id) })
  const acrossLink = (id: string): TreeLink & { subjectId: string } => {
    const region = regionById(id)
    const horizon = extras.horizonChapters.find((h) => h.chapterId === id)
    const key = region?.subjectId ?? normalSubjectId(horizon?.subjectId ?? '') ?? horizon?.subjectId ?? ''
    const subject = map.subjects.find((s) => (normalSubjectId(s.subjectId) ?? s.subjectId) === key)
    const nebula = nebulaOf(id)
    return {
      id,
      label: nebula ? shortNameOf(nebula) : (horizon?.names[language] ?? t(region?.nameKey ?? id)),
      known: region !== null && regionProgress(map, id).state === 'done',
      horizon: horizon !== undefined,
      subject: { name: subject?.name ?? key, body: subjectPlanet(key, subject?.name ?? key) },
      subjectId: subject?.subjectId ?? key,
    }
  }
  const acrossBefore = picked ? (across.before.get(picked) ?? []).map(acrossLink) : []
  const acrossAfter = picked ? (across.after.get(picked) ?? []).map(acrossLink) : []
  /** One hint for each other subject: several constellations of it are counted there, and named in the card. */
  const bySubject = (links: readonly (TreeLink & { subjectId: string })[], kind: 'needs' | 'leads'): TreeLink[] =>
    [...new Set(links.map((link) => link.subjectId))].map((subjectId) => {
      const own = links.filter((link) => link.subjectId === subjectId)
      return own.length === 1 ? own[0] : { id: `${kind}:${subjectId}`, label: own[0].subject!.name, known: false, subject: own[0].subject, several: { subjectId, count: own.length } }
    })
  // What to learn first: a line for each route that comes in, what is folded away under the name of the glyph.
  const openNeeds = open ? directNeeds(open.region.regionId, ownNeeds) : []
  const elsewhere = (id: string): TreeLink => ({ ...here(id), route: routeName(routeOf(id)) })
  const openOther = { needs: about ? otherNeeds.map(elsewhere) : [], leads: about ? otherLeads.map(elsewhere) : [] }
  const elsewhereText = (kind: 'needs' | 'leads', link: TreeLink) => t(kind === 'needs' ? 'tree.needsFrom' : 'tree.leadsToIn', { name: link.label, route: link.route })
  /** Such a sentence takes as many lines as it needs. */
  const elsewhereHeight = (kind: 'needs' | 'leads', link: TreeLink) => {
    const { across, sentence } = TREE.openBar
    return Math.max(across, linesOf(elsewhereText(kind, link), openWidth - sentence.beside, fontFamily) * sentence.line + 4)
  }
  const [otherNeedsHeight, otherLeadsHeight] = (['needs', 'leads'] as const).map((kind) => openOther[kind].reduce((sum, link) => sum + elsewhereHeight(kind, link), 0))
  const otherHeight = otherNeedsHeight + otherLeadsHeight
  const openFirst: TreeLink[] = [
    ...openNeeds.filter((id) => !hidden(id)).map(here),
    ...(openNeeds.some(hidden) ? [{ id: FOUNDATIONS, label: foundationsName, known: true }] : []),
  ]
  // What comes after: the first hop, each by its own name, also one folded away.
  const openNext = open ? pickedLeads.map(here) : []
  const beforeCount = openFirst.length + acrossBefore.length
  const afterCount = openNext.length + acrossAfter.length
  const { height: headHeight, line: lineHeight, pad: cardPad } = TREE.openBar
  const linkHeight = wide ? TREE.openBar.link.wide : TREE.openBar.link.phone
  // A phone's card has the two side by side, so both are seen at once; what the constellation holds is one tap further.
  const openFull = otherHeight + (!wide
    ? headHeight + (beforeCount + afterCount > 0 ? lineHeight + Math.max(beforeCount, afterCount) * linkHeight + cardPad : 0)
    : headHeight +
    openStars.length * lineHeight +
    [beforeCount, afterCount].reduce((sum, count) => sum + (count > 0 ? lineHeight + count * linkHeight : 0), 0) +
    (openStars.length + beforeCount + afterCount > 0 ? cardPad : 0))
  /** What a planet takes with its name, and the Foundations station with its. */
  const boxOf = (node: OrbitNode): Box => {
    const at = centre(node.id)
    const half = Math.max(node.r, node.name.width / 2)
    return { left: at.x - half, top: at.y - node.r, width: 2 * half, height: 2 * node.r + ORBIT.nameGap + node.name.height }
  }
  const stationBox = (one: { left: number; right: number }): Box => ({ left: stationAt.x - one.left, top: stationAt.y - TREE.station.r, width: one.left + one.right, height: 2 * TREE.station.r })
  const openMost = Math.min(openFull, Math.round(height * (wide ? 0.9 : 0.4)))
  // What the picked one is tied to straight, as drawn: on a phone what it leads to counts for more.
  const directSteps = pickedRoutes.filter((step) => step.to === picked)
  const tiedBox = (id: string): Box | null => {
    if (id === FOUNDATIONS) return station && stationBox(station)
    const node = orbitNodes.find((n) => n.id === id)
    return node ? boxOf(node) : null
  }
  const tiedBoxes: Tied[] = picked
    ? [
        { id: picked, worth: 1000 },
        ...outSteps.map((step) => ({ id: step.to, worth: 10 })),
        ...directSteps.map((step) => ({ id: step.from, worth: 3 })),
      ].flatMap(({ id, worth }) => {
        const box = tiedBox(id)
        return box ? [{ box, worth }] : []
      })
    : []
  const viewOver = (card: number) => Math.max(0, height - card - TREE.openBar.gap)
  // A phone's card gives up rows, down to one, where that shows more of them over it (#875); the next row peeks out, faded.
  const rows = Math.max(beforeCount, afterCount)
  const phoneHeights = [openMost, ...Array.from({ length: Math.max(0, rows - 1) }, (_, i) => headHeight + otherNeedsHeight + lineHeight + (rows - 1 - i) * linkHeight + TREE.openBar.peek).filter((one) => one < openMost)]
  const phoneHeight = useMemo(() => (wide || !about ? openMost : cardHeight(phoneHeights, tiedBoxes, sky.height, viewOver)), [wide, picked, openMost, phoneHeights.join(), sky, foundationsOpen])
  /** How much of the tree is seen: on a phone the card stands along its foot. */
  const view = !wide && about ? viewOver(phoneHeight) : height
  const scrolls = sky.height > view
  // The hints at the edge: what the picked one leads to that is scrolled out of sight, and the other subject's.
  const outOfSight = (id: string, from: number): 'up' | 'down' | null => {
    const node = orbitNodes.find((n) => n.id === id)
    if (!node || !scrolls) return null
    const { top, height: tall } = boxOf(node)
    // In sight: half of it with its name, or its name all but half a line.
    if (Math.min(top + tall, from + view) - Math.max(top, from) >= tall / 2 || (top + tall - node.name.height + TREE.name.line / 2 + TREE.name.padY >= from && top + tall <= from + view)) return null
    return top < from ? 'up' : 'down'
  }
  const drawnLeads = pickedLeads.filter((id) => !hidden(id))
  const outKey = (from: number) => drawnLeads.map((id) => outOfSight(id, from) ?? '-').join()
  /** Every hint and its place, scrolled this far; off the card where it already has its own. */
  const hintsAt = (from: number, card: { left: number; top: number } | null): TreeHint[] => {
    if (!wide || !picked || !nodeOf.has(picked)) return []
    const beside = boxOf(orbitNodes.find((node) => node.id === picked)!)
    const away = beside.width / 2 + 60
    const all: Omit<TreeHint, 'box'>[] = [
      ...drawnLeads.flatMap((id) => {
        const way = outOfSight(id, from)
        return way ? [{ link: here(id), kind: 'leads' as const, way }] : []
      }),
      ...bySubject(acrossAfter, 'leads').map((link) => ({ link, kind: 'leads' as const, way: 'across' as const })),
      ...bySubject(acrossBefore, 'needs').map((link) => ({ link, kind: 'needs' as const, way: 'across' as const })),
    ]
    const wants = all.map(({ link, kind, way }): HintWant => {
      const text = Math.max(textWidth(hintName(kind, link), fontFamily), textWidth(hintCaption(kind, link) ?? '', fontFamily) * 0.86)
      return {
        id: link.id,
        edge: way === 'down' || (way === 'across' && kind === 'needs') ? 'bottom' : 'top',
        // From the other subject: beside the planet, where a line to it goes clear of its name, away from the card.
        x: way !== 'across' ? centre(link.id).x : kind === 'leads' ? centre(picked).x : centre(picked).x + (card && card.left > centre(picked).x ? -away : away),
        width: Math.ceil(Math.min(text + HINT_ROOM, width - c.left - c.right)),
        height: HINT_HEIGHT,
      }
    })
    const keep: { box: Box; weight: number }[] = []
    if (card) keep.push({ box: { left: card.left, top: card.top - from, width: openWidth, height: openHeight }, weight: 1000 })
    for (const node of orbitNodes) {
      const box = boxOf(node)
      keep.push({ box: { ...box, top: box.top - from }, weight: node.id === picked ? 900 : onPicked?.has(node.id) ? 300 : 60 })
    }
    if (station) keep.push({ box: { ...stationBox(station), top: stationBox(station).top - from }, weight: onPicked?.has(FOUNDATIONS) ? 300 : 40 })
    for (const step of drawnSteps) {
      if (step.owner !== picked) continue
      for (const [x, y] of flown(step).slice(1).split('L').map((pair) => pair.split(' ').map(Number))) if (Number.isFinite(y)) keep.push({ box: { left: x - 2, top: y - 2 - from, width: 4, height: 4 }, weight: 4 })
    }
    const boxes = placeHints(wants, { width, height: view, left: c.left, right: c.right, foot: HINT_FOOT }, keep)
    return all.flatMap((hint) => (boxes.has(hint.link.id) ? [{ ...hint, box: boxes.get(hint.link.id)! }] : []))
  }
  const hintsKey = JSON.stringify([picked, width, view, sky.height, language, fontFamily, foundationsOpen, acrossBefore, acrossAfter, pickedLeads, routeId])
  // The card gives way to the hints as they are when one is picked; as the tree scrolls, they give way to it.
  const firstHints = useMemo(() => hintsAt(seenFrom, null), [hintsKey, seenFrom, sky])
  // The card stands in what is seen, as near its planet as it can without hiding it, its name, or what comes in to it.
  const straightLines = [...directSteps, ...outSteps].map((step) => pointsOf(flown(step)))
  /** What a line to a hint had better not cross: the planets, and the names. */
  const hintOver = orbitNodes.map((node) => ({ box: node.id === picked ? { ...boxOf(node), top: centre(node.id).y + node.r, height: ORBIT.nameGap + node.name.height } : boxOf(node), weight: onPicked?.has(node.id) ? 10 : 2 }))
  const placeKey = JSON.stringify([hintsKey, seenFrom, openMost, beforeCount, afterCount, otherHeight])
  const openPlace = useMemo((): { left: number; top: number; height: number } => {
    if (!about || !openAt || !wide) return { left: 0, top: 0, height: phoneHeight }
    const id = about
    const r = planetR(id) + TREE.orbit + TREE.ring + TREE.openBar.gap
    const nameSize = nameBox(name(id), c.name, fontFamily)
    const tied = new Set([...directSteps.map((step) => step.from), ...outSteps.map((step) => step.to)])
    // The lines to the other subject's hints come down (or up) beside the planet: the card leaves them room.
    const toHints = firstHints
      .filter((hint) => hint.way === 'across')
      .map(({ box }) => pointsOf(hintLine({ ...openAt, r: r - TREE.openBar.gap }, { ...box, top: box.top + seenFrom }, hintOver, straightLines)))
    const least = headHeight + 5 * lineHeight
    return placeCard({
      planet: openAt,
      beside: { aside: Math.max(r, nameSize.width / 2 + TREE.openBar.gap), over: r, under: r + ORBIT.nameGap + nameSize.height },
      width: openWidth,
      heights: [openMost, ...[0.8, 0.6].map((share) => Math.round(openMost * share)).filter((one) => one >= least)],
      // Off the map's own buttons at the right; where the tree scrolls its top edge fades out.
      room: { left: TREE.openBar.inset, right: width - c.right, top: seenFrom + (scrolls ? TREE.openBar.inset * 2 : 0), bottom: seenFrom + height },
      boxes: [
        ...orbitNodes.map((node) => ({ box: boxOf(node), weight: node.id === id ? CARD_COST.picked : tied.has(node.id) ? CARD_COST.tied : onPicked?.has(node.id) ? CARD_COST.onWay : CARD_COST.other })),
        ...(station ? [{ box: stationBox(station), weight: tied.has(FOUNDATIONS) ? CARD_COST.tied : onPicked?.has(FOUNDATIONS) ? CARD_COST.onWay : CARD_COST.other }] : []),
        ...firstHints.map(({ box }) => ({ box: { ...box, top: box.top + seenFrom }, weight: CARD_COST.hint })),
      ],
      lines: [
        ...straightLines.map((points) => ({ points, weight: CARD_COST.line })),
        ...toHints.map((points) => ({ points, weight: CARD_COST.hintLine })),
        ...pickedRoutes.filter((step) => step.to !== id).map((step) => ({ points: pointsOf(flown(step)), weight: CARD_COST.back })),
      ],
    })
  }, [placeKey, sky, pickedPaths, leadPaths])
  const openHeight = openPlace.height
  const hints = useMemo(() => hintsAt(hintsFrom, about && wide ? openPlace : null), [hintsKey, hintsFrom, sky, openPlace.left, openPlace.top, openHeight])
  // On a phone the card stands under the tree: the tree scrolls to where the one just picked is clear of it, with
  // as many of those it is tied to in sight as fit, what it leads to first; no further than that takes.
  useLayoutEffect(() => {
    const node = orbitNodes.find((n) => n.id === picked)
    if (wide || !node || !scroller.current) return
    const from = scroller.current.scrollTop
    const last = Math.max(0, sky.height - view)
    const worth = (at: number) => inSight(tiedBoxes, at, view) - Math.abs(at - from) / 1000
    const to = [Math.min(from, last), ...scrollStops(sky.height, view)].reduce((best, at) => (worth(at) > worth(best) ? at : best))
    if (to === from) return
    scroller.current.scrollTo?.({ top: to, behavior: glide() })
    setHintsFrom(to)
  }, [picked, wide, view, sky])
  // Where a star's lighting moment plays: its planet, in the tree's own px. Its light ends above the tree's foot, which would cut it off.
  const planetOf = (unitId: string) => {
    const star = map.stars.find((one) => one.unitId === unitId)
    const id = star && progress.find((p) => ownIds.has(p.region.regionId) && inRegion(star, p.region))?.region.regionId
    const folded = id !== undefined && !nodeOf.has(id)
    if (!id || (folded && !(hasFoundations && bandOf(id) === 'folded'))) return null
    const at = folded ? stationAt : centre(id)
    const r = folded ? TREE.station.r : planetR(id) + TREE.orbit + TREE.ring
    return { id: folded ? FOUNDATIONS : id, ...at, r, size: Math.min(r * 1.2, (sky.height - at.y) / GLOW_REACH) }
  }
  const coveredAgain = useRef<number | undefined>(undefined)
  // On its way in from another subject or route no planet is where it belongs yet: whoever waits for one looks again once it is.
  const moved = useRef(onMoved)
  useLayoutEffect(() => {
    moved.current = onMoved
  })
  const onTurning = useCallback((now: boolean) => {
    turning.current = now
    if (!now) moved.current?.()
  }, [])
  const locate = (unitId: string): StarOnScreen | null => {
    const at = planetOf(unitId)
    const box = frame.current
    if (!at || !box) return null
    const from = scroller.current?.scrollTop ?? 0
    const y = at.y - from
    const away = y - at.r / 2 < 0 || y + at.r / 2 > view
    const covered = !away && coveredAt(box, at.id, at.x, y)
    if (covered && !turning.current) coveredAgain.current ??= window.setTimeout(() => {
      coveredAgain.current = undefined
      onMoved?.()
    }, COVERED_AGAIN_MS)
    const rect = (one: Box, down: number) => ({ x0: one.left, y0: top + one.top - down, x1: one.left + one.width, y1: top + one.top + one.height - down })
    const own = box.getBoundingClientRect()
    const stage = box.closest('[data-starmap-stage]') ?? box
    const keepClear = [
      // The other planets with their names; its own name only: the label stands beside its planet.
      ...orbitNodes.map((node) => {
        const one = boxOf(node)
        return rect(node.id === at.id ? { ...one, top: centre(node.id).y + node.r, height: ORBIT.nameGap + node.name.height } : one, from)
      }),
      ...(station ? [rect(stationBox(station), from)] : []),
      // The map's title and buttons, and what is open on the tree.
      ...[...stage.querySelectorAll('[data-canvas-keepout], [data-starmap-where], [data-tree-card], [data-lighthouse-guide], [data-route-bar] button')].map(settledBox).filter((one) => one !== null).map(({ left, top: up, width: w, height: h }) => {
        return rect({ left: left - own.left, top: up - own.top, width: w, height: h }, 0)
      }),
    ]
    return { x: at.x, y: top + y, size: at.size, hidden: away || covered || turning.current, keepClear }
  }
  const latest = useRef({ planetOf, locate })
  latest.current = { planetOf, locate }
  const glow = useRef<HTMLDivElement>(null)
  const ignite = usePlanetGlow(
    glow,
    useCallback((unitId: string) => latest.current.planetOf(unitId), []),
  )
  useImperativeHandle(moments, () => ({ locate: (unitId) => latest.current.locate(unitId), ignite, turning: () => turning.current }), [ignite])
  useEffect(() => onMoved?.())
  useEffect(() => () => window.clearTimeout(coveredAgain.current), [])
  const goAcross = (id: string) => onAcross?.(acrossLink(id).subjectId, id)
  const hintLabel = (kind: 'needs' | 'leads', link: TreeLink) =>
    `${t(kind === 'needs' ? 'tree.buildsOn' : 'tree.leadsTo')}: ${link.several ? t('tree.acrossSeveralLabel', { subject: link.label, count: link.several.count }) : link.subject ? t('tree.inSubject', { name: link.label, subject: link.subject.name }) : link.label}`
  const linkLines = (kind: 'needs' | 'leads', own: readonly TreeLink[], other: readonly TreeLink[]) =>
    own.length + other.length > 0 && (
      <div key={kind} role="group" aria-label={t(kind === 'needs' ? 'tree.buildsOn' : 'tree.leadsTo')} className={cn('flex flex-col', wide ? 'shrink-0' : 'min-w-0 flex-1')}>
        <LinkHeading height={lineHeight}>{t(kind === 'needs' ? 'tree.buildsOn' : 'tree.leadsTo')}</LinkHeading>
        {[...own, ...other].map((link) => (
          <LinkLine
            key={link.id}
            link={link}
            height={linkHeight}
            stacked={!wide}
            label={hintLabel(kind, link)}
            onGo={link.id === FOUNDATIONS ? undefined : () => (link.subject ? goAcross(link.id) : goTo(link.id))}
            {...{ [`data-tree-${kind}`]: link.id }}
          />
        ))}
      </div>
    )
  const needsLines = linkLines('needs', openFirst, acrossBefore)
  const leadsLines = linkLines('leads', openNext, acrossAfter)
  /** On another route: said in a sentence, with the way there. */
  const otherLines = (kind: 'needs' | 'leads') =>
    openOther[kind].map((link) => (
      <RouteLine key={`${kind}:${link.id}`} link={link} height={elsewhereHeight(kind, link)} text={elsewhereText(kind, link)} onGo={() => goTo(link.id)} {...{ [`data-tree-${kind}-elsewhere`]: link.id }} />
    ))
  const holds = (
    <div key="holds" className="flex shrink-0 flex-col px-1">
      {openStars.map((star) => (
        <CardLine key={star.unitId} data-tree-holds={star.unitId} on={star.state === 'lit'} text={shortNameOf(star)} />
      ))}
    </div>
  )
  const card = about && openAt && (
    <div
      data-tree-card={about}
      className="starmap-flat absolute z-20 flex flex-col overflow-hidden rounded-[var(--corner-list)] px-2"
      style={{ ...(wide ? { left: openPlace.left, top: openPlace.top } : { left: c.left, bottom: 0 }), width: openWidth, height: openHeight }}
    >
      {open ? (
        <button
          type="button"
          data-tree-open={open.region.regionId}
          onClick={() => onOpen(open.region.regionId)}
          className="flex w-full shrink-0 cursor-pointer items-center gap-2 border-0 bg-transparent px-1 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          style={{ height: headHeight }}
        >
          <span className="min-w-0 flex-1 t-label t-clamp-2 leading-tight text-type-primary">{name(open.region.regionId)}</span>
          <span className="t-meta text-type-dim">
            {open.lit} / {open.total}
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-[color:var(--shell136-gold)]" />
        </button>
      ) : (
        <div className="flex w-full shrink-0 items-center gap-2 px-1" style={{ height: headHeight }}>
          <span className="min-w-0 flex-1 t-label t-clamp-2 leading-tight text-type-primary">{name(about)}</span>
        </div>
      )}
      <div className={cn('flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:thin] flex-col', openFull > openHeight && 'starmap-tree-card-more')}>
        {wide ? (
          <>
            {holds}
            {needsLines}
            {otherLines('needs')}
            {leadsLines}
            {otherLines('leads')}
          </>
        ) : (
          <>
            {otherLines('needs')}
            {(needsLines || leadsLines) && (
              <div className="flex w-full shrink-0 items-start gap-2">
                {needsLines}
                {leadsLines}
              </div>
            )}
            {otherLines('leads')}
          </>
        )}
      </div>
    </div>
  )
  return (
    <>
    {/* Another subject: its buttons and its tree go sideways as one, the last one's out the other way. What belongs to neither, the sky behind and Murmi's lighthouses, stays. For another route of the subject the buttons stay too. */}
    <MotionTurn id={subjectId} role="signs" order={order} className={cn('pointer-events-none absolute inset-0', wide ? 'z-[21]' : 'z-10')} data-tree-turn>
    {barRows.length > 0 && (
      <RouteBar rows={barRows} label={t('tree.routes', { subject: subjectName })} shown={routeId} wide={wide} top={barTop} announce={t('tree.routeShown', { route: routeName(routeId), count: route?.regionIds.length ?? 0 })} subjectId={subjectId} onShow={showRoute} />
    )}
    </MotionTurn>
    <div
      ref={frame}
      data-starmap-overlay
      data-constellation-tree
      className="starmap-tree pointer-events-auto absolute inset-x-0 isolate"
      style={{ top, height }}
      onClick={(event) => {
        if (picked && !(event.target as Element).closest('button, a, [role="dialog"], [data-tree-card]')) setPicked(null)
      }}
    >
      <MotionTurn id={turn.id} role="signs" order={turn.order} onMoving={onTurning} className="absolute inset-0" data-tree-turn>
      <div
        ref={scroller}
        data-tree-scroll
        onScroll={(event) => {
          onMoved?.()
          const from = event.currentTarget.scrollTop
          if (picked && outKey(from) !== outKey(hintsFrom)) setHintsFrom(from)
        }}
        // A phone's card stands under the tree, not over it: what is further down is a scroll away, not behind the card.
        style={view < height ? { bottom: height - view - TREE.openBar.gap } : undefined}
        className={cn('absolute inset-0 overscroll-contain', view < height && 'starmap-tree-scroll-over-card', wide && 'starmap-tree-scroll-wide', picked && 'starmap-tree-scroll-picked', scrolls && 'starmap-tree-scroll touch-pan-y overflow-x-hidden overflow-y-auto')}
      >
        {/* Never wider than what is seen beside a scrollbar: a focus would scroll the difference sideways. */}
        <div className="relative max-w-full overflow-x-clip" style={{ width, height: sky.height + (view < height ? TREE.openBar.gap : 0) }}>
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
              const d = homePath
              if (!d || n.id !== homeRoute) return null
              const p = byId.get(n.id)
              const parent = n.from && n.from !== FOUNDATIONS ? nodeOf.get(n.from) : undefined
              const parentLit = !parent || (byId.get(parent.id)?.lit ?? 0) > 0 || parent.band === 'folded'
              const gold = (p?.lit ?? 0) > 0 && parentLit
              const far = parent !== undefined && farStep({ from: parent.id, to: n.id })
              return (
                <g key={n.id} opacity={picked ? TREE.pickFade : undefined} data-tree-branch={n.id} data-tree-from={n.from ?? undefined} data-tree-far={far || undefined}>
                  <SpaceRoute d={d} gold={gold} far={far} />
                </g>
              )
            })}
            {drawnSteps.map((step) => {
              const far = farStep(step)
              const own = step.owner === picked || step.owner === related
              // What comes straight before it is bright; the way further back is only hinted at.
              const back = own && step.to !== step.owner && !lighthouses.includes(step.owner!)
              // Further back than what comes straight before it, a lighthouse's route stays dashed.
              const onLighthouse = lighthouses.includes(step.owner!) || (back && routePaths.has(stepKey(step)))
              if ('out' in step) {
                return (
                  <g key={`${step.from}>${step.to}`} data-tree-out={step.to} data-tree-from={step.from} data-tree-far={far || undefined}>
                    <WayOut d={flown(step)} far={far} />
                  </g>
                )
              }
              return (
                <g key={`${step.from}>${step.to}`} opacity={picked && !own ? TREE.pickFade : back ? TREE.backFade : undefined} data-tree-back={back || undefined} data-tree-branch={step.to} data-tree-from={step.from} data-tree-far={far || undefined}>
                  <RouteStepLine d={flown(step)} walked={reached(step.to)} flow={!reducedMotion && !back} far={far} lighthouse={onLighthouse} />
                </g>
              )
            })}
            </g>
            {home && shipRoute && (
              <g opacity={faded(home) ? TREE.pickFade : undefined}>
                <Ship d={shipRoute} still={reducedMotion} />
              </g>
            )}
          </svg>
          <div ref={glow} aria-hidden="true" data-tree-glow className="planet-glow" />
          {pickedRoutes.length > 0 && <span hidden data-picked-route={[...new Set(pickedRoutes.map((s) => s.to))].join(' ')} />}
          {hasFoundations && (
            <div className="absolute z-10" data-tree-faded={faded(FOUNDATIONS) || undefined} style={{ left: stationAt.x - TREE.station.r, top: stationAt.y - TREE.station.r, width: 2 * TREE.station.r, opacity: faded(FOUNDATIONS) ? TREE.pickFade : undefined }}>
              <button
                type="button"
                data-tree-foundations={placed.folded}
                aria-expanded={foundationsOpen}
                aria-label={foundationsOpen ? t('tree.foundationsClose') : t('tree.foundationsOpen', { count: placed.folded })}
                onClick={() => setFoundationsOpen(!foundationsOpen)}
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
          <ul aria-label={t('tree.label', { subject: allRoutes.length > 1 ? `${subjectName}, ${routeName(routeId)}` : subjectName })} className="m-0 list-none p-0">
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
              const number = numberOf(n.id)
              const said = horizon
                ? t('tree.horizon', { name: label })
                : n.band === 'fog'
                  ? t('tree.fog', { name: `${label}, ${lit}` })
                  : n.band === 'gap'
                    ? t('tree.gap', { name: label, lit: p!.lit, total: p!.total })
                    : n.band === 'folded'
                      ? `${t('tree.presumed', { name: label })}, ${lit}`
                      : `${label}, ${lit}`
              const aria = p ? `${said}, ${t('tree.number', { number, count: route!.regionIds.length })}` : said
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
                    // Moved onto, not scrolled under a pointer that stands still (the tree scrolls to a lighthouse just set).
                    onPointerMove={(event) => event.pointerType === 'mouse' && setHover(n.id)}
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
                    {p && (
                      <span aria-hidden="true" data-tree-number={number} className="starmap-tree-number absolute grid place-items-center" style={{ width: TREE.number, height: TREE.number, left: side / 2 - r - TREE.orbit - TREE.number * 0.55, top: side / 2 - r - TREE.orbit - TREE.number * 0.3 }}>
                        {number}
                      </span>
                    )}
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
                    className={cn('starmap-tree-name starmap-tree-name-under pointer-events-none absolute', `starmap-tree-name-${look}`, look !== 'next' && look !== 'done' && (lighthouse ? 'starmap-tree-name-lighthouse' : onRoute.has(n.id) && 'starmap-tree-name-on-route'))}
                  >
                    <span className="starmap-tree-name-text">
                      {nameBox(name(n.id), c.name, fontFamily).lines.map((one, i) => (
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
          {wide && card}
        </div>
      </div>
      {!wide && card}
      {hints.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30" data-tree-hints>
          <HintLines
            scroller={scroller}
            from={{ ...centre(picked!), r: planetR(picked!) + TREE.orbit + TREE.ring }}
            hints={hints.filter((hint) => hint.way === 'across')}
            lines={straightLines}
            over={[...hintOver, ...(about ? [{ box: { ...openPlace, width: openWidth, height: openHeight }, weight: 6 }] : [])]}
            width={width}
            height={height + HINT_FOOT}
          />
          {hints.map((hint) => (
            <EdgeHint
              key={hint.link.id}
              hint={hint}
              caption={hintCaption(hint.kind, hint.link)}
              name={hintName(hint.kind, hint.link)}
              label={hintLabel(hint.kind, hint.link)}
              onGo={(byKey) => {
                if (hint.link.several) onAcross?.(hint.link.several.subjectId)
                else if (hint.way === 'across') goAcross(hint.link.id)
                else {
                  scrollTo(hint.link.id)
                  // The hint goes once it is in sight: the keyboard goes on from there.
                  if (byKey) focusNode(hint.link.id)
                }
              }}
            />
          ))}
        </div>
      )}
      </MotionTurn>
      {extras.provided && (
        <LighthousePanel
          targets={targets}
          lighthouses={lighthouses}
          onSaved={(saved) => {
            setHeld(saved)
            const added = saved.find((id) => !lighthouses.includes(id)) ?? null
            setLookAt(added)
            // The tree goes to the new one: what was picked lets go, with its card and its own scroll.
            if (added) {
              const there = routeOf(added)
              setPicked(null)
              if (there !== null) setShown({ subjectId, routeId: there, chosen: true })
            }
          }}
          open={panelOpen}
          onOpenChange={setPanelOpen}
          wide={wide}
          reducedMotion={reducedMotion}
          aside={picked !== null}
          corner={corner}
        />
      )}
      {onRoute.size > 0 && <span hidden data-lighthouse-route={[...onRoute].join(' ')} />}
    </div>
    </>
  )
}
