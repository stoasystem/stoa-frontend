/*
 * 卡 140 原型：第 1 级的学科星座树。一个学科的星座从学科行星长成一棵树（手机往上长；宽屏的舞台扁，
 * 同一套摆位转 90° 往右长），树枝是主依赖，
 * 从细暗到粗亮表示先后；次要依赖只在指到或选中一座时显示。依赖只是推荐，哪一座都能点开。
 * 平时只写推荐那一座的名字，其余指到或选中才写。
 * 树上每一座画成一颗星：星的大小随知识点数，外圈是进度，学完整颗点亮；点开才是星座图。
 */
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight, GalleryHorizontal } from 'lucide-react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { shortNameOf, type StarMap } from '@/features/starmap/model/starMap'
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
  /** 卡 143：名字估宽（每字 px）、左右内边距、各样子的高、离星的距离；放不下时按优先级让位。 */
  name: { charPx: 7, padPx: 16, lineH: { next: 24, active: 26, done: 38, open: 22, later: 22 }, gapPx: 8 },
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

function Branch({ from, to, gold, flow }: { from: Point; to: Point; gold: boolean; flow: boolean }) {
  const at = (t: number): Point => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
  return (
    <g className={gold ? 'starmap-tree-branch-lit' : 'starmap-tree-branch'} strokeLinecap="round">
      {Array.from({ length: TREE.steps }, (_, i) => {
        const a = at(i / TREE.steps)
        const b = at((i + 1) / TREE.steps)
        const mid = (i + 0.5) / TREE.steps
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={TREE.width[0] + (TREE.width[1] - TREE.width[0]) * mid} opacity={TREE.alpha[0] + (TREE.alpha[1] - TREE.alpha[0]) * mid} />
      })}
      {flow && (
        <circle r={TREE.width[1]} className="starmap-tree-flow">
          <animateMotion dur={`${TREE.flowSeconds}s`} repeatCount="indefinite" path={`M${from.x} ${from.y}L${to.x} ${to.y}`} />
        </circle>
      )}
    </g>
  )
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
  onCarousel,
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
  onCarousel: () => void
}) {
  const { t } = useTranslation('starmap')
  const progress = useMemo(() => subjectRegionProgress(map, subjectId).filter((p) => p.total > 0), [map, subjectId])
  const layout = useMemo(() => subjectTree(progress[0]?.region.subjectId ?? subjectId, progress.map((p) => p.region)), [progress, subjectId])
  const [hover, setHover] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const related = hover ?? picked
  const c = wide ? TREE.wide : TREE.phone
  const height = Math.max(0, bottom - top)
  const byId = new Map(progress.map((p) => [p.region.regionId, p]))
  const nodeOf = new Map(layout.nodes.map((n) => [n.id, n]))
  // across 是树的横向（列），along 是生长方向（行）：手机上是宽与高，宽屏对调。
  const across = wide ? height : Math.min(width, c.maxWidth)
  const along = wide ? width : height
  const col = (across - c.figure - (wide ? TREE.ring * 4 : 0)) / Math.max(1, layout.w - 1)
  const tallest = Math.max(0, ...layout.nodes.map((n) => n.y)) * layout.ys
  const ground = c.foot + c.planet
  const row = (along - ground - c.head - c.figure / 2) / (tallest + TREE.rootRise)
  const centre = (n: TreeNode): Point => {
    const a = n.x * col
    const b = ground + (n.y * layout.ys + TREE.rootRise) * row
    return wide ? { x: b, y: height / 2 + a } : { x: width / 2 + a, y: height - b }
  }
  const planet: Point = wide ? { x: c.foot + c.planet / 2, y: height / 2 } : { x: width / 2, y: height - c.foot - c.planet / 2 }
  const half = c.figure / 2
  // 树枝两端各退到星座图外。
  const branch = (from: Point, to: Point, fromReach: number): [Point, Point] => {
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const ux = (to.x - from.x) / d
    const uy = (to.y - from.y) / d
    const a = Math.min(fromReach, d * 0.4)
    const b = Math.min(c.figure * TREE.reach, d * 0.4)
    return [{ x: from.x + ux * a, y: from.y + uy * a }, { x: to.x - ux * b, y: to.y - uy * b }]
  }
  const done = (p: RegionProgress | undefined) => p?.state === 'done'
  const relatedRegion = related ? byId.get(related) : undefined
  const nebulaOf = (id: string) => map.nebulae.find((n) => n.topicId === id)
  const name = (id: string) => nebulaOf(id)?.name ?? t(byId.get(id)?.region.nameKey ?? id)
  const short = (id: string) => {
    const nebula = nebulaOf(id)
    return nebula ? shortNameOf(nebula) : name(id)
  }
  // 卡 143：每座都写短名；名字互相压到或压到别的星时，按 next、学习中、集齐、可学、推荐先学别处的顺序留，指到或选中的总写。
  const edgeOf = (at: Point) => (at.x < width * TREE.edge ? 'start' : at.x > width * (1 - TREE.edge) ? 'end' : undefined)
  const shown = new Set<string>()
  {
    const N = TREE.name
    const discs: NameBox[] = layout.nodes.map((n) => {
      const at = centre(n)
      return { x0: at.x - half, y0: at.y - half, x1: at.x + half, y1: at.y + half }
    })
    const order = layout.nodes
      .map((n) => ({ n, p: byId.get(n.id) }))
      .filter((e): e is { n: TreeNode; p: RegionProgress } => Boolean(e.p))
      .map((e) => ({ ...e, look: treeLook(e.p, e.n.id === homeId && e.p.state !== 'done') }))
      .sort((a, b) => Number(b.n.id === related) - Number(a.n.id === related) || LOOK_RANK[a.look] - LOOK_RANK[b.look])
    const taken: NameBox[] = []
    for (const { n, look } of order) {
      const at = centre(n)
      const w = short(n.id).length * N.charPx + N.padPx
      const h = N.lineH[look]
      const edge = edgeOf(at)
      const x0 = edge === 'start' ? at.x - half : edge === 'end' ? at.x + half - w : at.x - w / 2
      const box = { x0, y0: at.y - half - N.gapPx - h, x1: x0 + w, y1: at.y - half - N.gapPx }
      const clear = !taken.some((b) => overlaps(b, box)) && !discs.some((d) => overlaps(d, box))
      if (clear || n.id === related) {
        shown.add(n.id)
        taken.push(box)
      }
    }
  }
  const open = picked && !wide ? byId.get(picked) : undefined
  return (
    <div data-starmap-overlay data-constellation-tree className="starmap-tree pointer-events-auto absolute inset-x-0 isolate" style={{ top, height }}>
      <svg aria-hidden="true" width={width} height={height} className="absolute inset-0 overflow-visible">
        {layout.nodes.map((n) => {
          const parent = n.parent ? nodeOf.get(n.parent) : undefined
          const p = byId.get(n.id)
          const [from, to] = parent ? branch(centre(parent), centre(n), c.figure * TREE.reach) : branch(planet, centre(n), c.planet / 2 + TREE.ring)
          const gold = (p?.lit ?? 0) > 0 && (!parent || (byId.get(parent.id)?.lit ?? 0) > 0)
          return <Branch key={n.id} from={from} to={to} gold={gold} flow={!reducedMotion && n.id === homeId && !done(p)} />
        })}
        {relatedRegion?.region.also.map((id) => {
          const a = nodeOf.get(id)
          const b = nodeOf.get(relatedRegion.region.regionId)
          if (!a || !b) return null
          const from = centre(a)
          const to = centre(b)
          return <line key={id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="starmap-tree-also" strokeDasharray={TREE.alsoDash} />
        })}
      </svg>
      <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: planet.x, top: planet.y }}>
        <PlanetGlyph body={subjectPlanet(subjectId, subjectName)} size={`${c.planet}px`} label={subjectName} />
      </span>
      <ul aria-label={t('tree.label', { subject: subjectName })} className="m-0 list-none p-0">
        {layout.nodes.map((n) => {
          const p = byId.get(n.id)
          if (!p) return null
          const at = centre(n)
          const label = name(n.id)
          const next = n.id === homeId && !done(p)
          const named = shown.has(n.id)
          const look = treeLook(p, next)
          return (
            <li key={n.id} className={cn('absolute', named && 'z-10')} style={{ left: at.x - half, top: at.y - half, width: c.figure }}>
              <button
                type="button"
                data-tree-node={n.id}
                data-state={p.state}
                aria-label={`${label}, ${t('summary.lit', { lit: p.lit, total: p.total })}`}
                aria-current={next ? 'step' : undefined}
                onClick={() => (wide || picked === n.id ? onOpen(n.id) : setPicked(n.id))}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setHover(n.id)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => wide && setHover(n.id)}
                onBlur={() => setHover(null)}
                className={cn('starmap-tree-node relative block cursor-pointer border-0 bg-transparent p-0', related === n.id && 'starmap-tree-node-chosen')}
                style={{ width: c.figure, height: c.figure }}
              >
                {next && <span aria-hidden="true" className={cn('starmap-tree-next absolute', !reducedMotion && 'starmap-tree-next-live')} style={{ inset: -TREE.ring }} />}
                <TreeStar p={p} size={c.figure} />
              </button>
              {named && (
                <span
                  aria-hidden="true"
                  data-tree-name={n.id}
                  data-look={look}
                  data-edge={edgeOf(at)}
                  className={cn('starmap-tree-name pointer-events-none absolute bottom-full left-1/2', `starmap-tree-name-${look}`)}
                >
                  <span className="starmap-tree-name-text">{short(n.id)}</span>
                  {look === 'done' && (
                    <span className="starmap-tree-name-count t-number">
                      {p.lit} / {p.total}
                    </span>
                  )}
                  {look === 'active' && (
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
          className="starmap-flat absolute inset-x-3 top-0 flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--corner-list)] px-3 py-1.5 text-left"
        >
          <span className="min-w-0 flex-1 t-label t-clamp-1 text-type-primary">{short(open.region.regionId)}</span>
          <span className="t-meta text-type-dim">
            {open.lit} / {open.total}
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-[color:var(--shell136-gold)]" />
        </button>
      )}
      <button
        type="button"
        data-tree-to-carousel
        aria-label={t('tree.showCarousel')}
        title={t('tree.showCarousel')}
        onClick={onCarousel}
        className={cn('starmap-flat absolute bottom-0 grid size-11 cursor-pointer place-items-center rounded-[var(--corner-list)] text-[color:var(--on-sky-plain)]', wide ? 'right-6' : 'right-3')}
      >
        <GalleryHorizontal aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}
