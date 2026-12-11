/*
 * 卡 137 星座近景（第 2、3 级）的 DOM 部分：页头、左右「从哪里来 / 学完通往」侧栏、
 * 「先学 <星座>」胶囊。画布上的星与连线是 Z 包画的。底部的学习顺序条与星的序号已去掉（卡 137 补）：
 * 先后由画布上的动效说——点亮一颗星后它解锁的星亮起来，该去的那一颗慢慢呼吸。
 * 第 2 级 = 对准一个星座区（nebula 层），第 3 级 = 选中其中一颗星（star 层，星卡打开）。
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Fraction } from '@/components/common/Numerals'
import { regionById, regionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { ConstellationFigure } from '@/features/starmap/constellation/constellationTypes'
import type { Star, StarMap } from '@/features/starmap/model/starMap'
import { cn } from '@/lib/utils'
import '@/features/starmap/components/shell137.css'

/** 查询串去掉 star 参数（星座区地址专用），其余照留。 */
export function withoutStar(search: string): string {
  const query = new URLSearchParams(search)
  if (!query.has('star')) return search
  query.delete('star')
  const rest = query.toString()
  return rest ? `?${rest}` : ''
}

/** 缩放级别：全景 1，对准星座区 2，选中一颗星 3。 */
export type ZoomLevel = 1 | 2 | 3

/** 一个星座区里的星，按学习顺序：重组表的星序在前，表外落到本区的按 order 接在后面。 */
export function regionMembers(map: Pick<StarMap, 'stars'>, nebulaId: string): Star[] {
  const units = regionById(nebulaId)?.units ?? []
  const place = new Map(units.map((unitId, i) => [unitId, i]))
  const rank = (star: Star) => place.get(star.unitId) ?? units.length + star.order
  return map.stars.filter((s) => s.nebulaId === nebulaId).sort((a, b) => rank(a) - rank(b) || (a.unitId < b.unitId ? -1 : 1))
}

/** 星座区的进度与入口；不在重组表里的天区为 null。 */
export function regionProgressOf(map: Pick<StarMap, 'stars'>, nebulaId: string): RegionProgress | null {
  return regionById(nebulaId) ? regionProgress(map, nebulaId) : null
}

export type RegionPort = { nebulaId: string; name: string; links: number; figure: ConstellationFigure | null }

/**
 * 跨区的先修关系：「从哪里来」是本区星的先修所在的别的区，「学完通往」是以本区星为先修的别的区。
 * 按先修条数从多到少，同数按天区顺序。
 */
export function regionPorts(map: Pick<StarMap, 'stars' | 'nebulae' | 'prerequisites' | 'figures'>, nebulaId: string): { from: RegionPort[]; to: RegionPort[] } {
  const nebulaOf = new Map(map.stars.map((s) => [s.unitId, s.nebulaId]))
  const from = new Map<string, number>()
  const to = new Map<string, number>()
  for (const { from: a, to: b } of map.prerequisites) {
    const na = nebulaOf.get(a)
    const nb = nebulaOf.get(b)
    if (!na || !nb || na === nb) continue
    if (nb === nebulaId) from.set(na, (from.get(na) ?? 0) + 1)
    if (na === nebulaId) to.set(nb, (to.get(nb) ?? 0) + 1)
  }
  const order = new Map(map.nebulae.map((n) => [n.topicId, n.order]))
  const ports = (counts: Map<string, number>) =>
    [...counts]
      .map(([id, links]): RegionPort => ({
        nebulaId: id,
        name: map.nebulae.find((n) => n.topicId === id)?.name ?? id,
        links,
        figure: map.figures?.find((f) => f.topicId === id) ?? null,
      }))
      .sort((a, b) => b.links - a.links || (order.get(a.nebulaId) ?? 0) - (order.get(b.nebulaId) ?? 0))
  return { from: ports(from), to: ports(to) }
}

/** 星座图的小样：连线与星，点亮的金色。 */
export function MiniFigure({ figure, stars, size = 44 }: { figure: ConstellationFigure; stars: ReadonlyMap<string, Star>; size?: number }) {
  const { x0, y0, x1, y1 } = figure.box
  const span = Math.max(x1 - x0, y1 - y0) || 1
  const pad = span * 0.12
  const points = figure.points
  const lit = (i: number) => {
    const unitId = points[i]?.unitId
    return unitId ? stars.get(unitId)?.state === 'lit' : false
  }
  const r = span / 28
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={`${x0 + (x1 - x0) / 2 - span / 2 - pad} ${y0 + (y1 - y0) / 2 - span / 2 - pad} ${span + pad * 2} ${span + pad * 2}`}
      className="shrink-0"
      data-mini-figure={figure.topicId}
    >
      {figure.segments.map(([a, b], k) => (
        <line
          key={k}
          x1={points[a].x}
          y1={points[a].y}
          x2={points[b].x}
          y2={points[b].y}
          stroke={lit(a) && lit(b) ? 'var(--starmap-line-lit)' : 'var(--starmap-line)'}
          strokeWidth={span / 60}
        />
      ))}
      {points.map((p, i) =>
        p.kind === 'line' ? <circle key={i} cx={p.x} cy={p.y} r={p.unitId ? r : r * 0.6} fill={lit(i) ? 'var(--starmap-lit-core)' : 'var(--starmap-figure-dot)'} /> : null,
      )}
    </svg>
  )
}

/** 第 2/3 级的页头：星座本名与分区（眉题）、星座区名、点亮进度与分段条、要先去别处时的胶囊。 */
export function RegionHeading({
  map,
  nebulaId,
  name,
  wide,
  onGo,
  titleSlot,
}: {
  map: StarMap
  nebulaId: string
  name: string
  wide: boolean
  onGo: (nebulaId: string) => void
  /** 卡 138 补：把标题包一层（星座名旁的 ▾ 打开星座列表）。 */
  titleSlot?: (title: ReactNode) => ReactNode
}) {
  const { t } = useTranslation('starmap')
  const members = regionMembers(map, nebulaId)
  const lit = members.filter((s) => s.state === 'lit').length
  const figure = map.figures?.find((f) => f.topicId === nebulaId) ?? null
  const constellation = figure?.name && figure.latin && figure.name !== figure.latin ? `${figure.name} · ${figure.latin}` : (figure?.name ?? figure?.latin ?? null)
  const progress = regionProgressOf(map, nebulaId)
  const blockedBy = progress?.startBlockedBy && progress.lit === 0 ? progress.startBlockedBy : null
  const blockedName = blockedBy ? (map.nebulae.find((n) => n.topicId === blockedBy)?.name ?? t(regionById(blockedBy)?.nameKey ?? blockedBy)) : null
  return (
    <div data-region-heading={nebulaId} className="flex min-w-0 flex-col gap-1">
      {(constellation || figure?.sectorName) && (
        <p data-region-eyebrow className="m-0 t-eyebrow t-clamp-1 text-type-secondary">
          {constellation}
          {constellation && figure?.sectorName && <span aria-hidden="true"> / </span>}
          {figure?.sectorName}
        </p>
      )}
      {(titleSlot ?? ((title: ReactNode) => title))(
        <h1 title={name} className={cn('m-0 min-w-0 max-w-full t-title-1 t-name', wide ? 't-clamp-2' : 't-clamp-1')}>
          {name}
        </h1>,
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span data-starmap-lit className="inline-flex items-baseline gap-1.5">
          <span className="sr-only">{t('summary.lit', { lit, total: members.length })}</span>
          <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
            <Fraction done={lit} total={members.length} />
            {/* Wide, the count stands beside its bar and says enough; the words are for a screen reader. */}
            {!wide && <span className="t-meta">{t('shell137.litWord', { count: members.length })}</span>}
          </span>
        </span>
        {wide && members.length > 0 && members.length <= 24 && (
          <span aria-hidden="true" data-region-segments className="t-segments w-[var(--starmap-segments-width)]">
            {members.map((s) => (
              <span key={s.unitId} data-on={s.state === 'lit' ? '' : undefined} />
            ))}
          </span>
        )}
        {blockedBy && blockedName && (
          <button
            type="button"
            data-learn-first={blockedBy}
            onClick={() => onGo(blockedBy)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--corner-pill)] border border-dashed border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-panel)] px-3 t-label text-type-primary hover:border-[color:var(--shell136-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span aria-hidden="true" className="size-2 rounded-full bg-[color:var(--shell136-gold)]" />
            {t('shell137.learnFirst', { region: blockedName })}
          </button>
        )}
      </div>
    </div>
  )
}

/** 侧栏最多列几座；放不下时少列，余下的数进「还有 N 座」一行（portsThatFit）。 */
export const PORTS_AT_MOST = 5

/**
 * 卡 137 补：一栏侧栏里放得下几张卡。itemBottoms 是每张卡底边（与 columnBottom 同一坐标），
 * moreHeight 是「还有 N 座」一行连同间距的高度：没列完时它也得放得下。
 */
export function portsThatFit(itemBottoms: readonly number[], total: number, columnBottom: number, moreHeight: number): number {
  let fit = 0
  for (let k = 0; k < itemBottoms.length; k += 1) {
    const rest = k + 1 < total ? moreHeight : 0
    if (itemBottoms[k] + rest > columnBottom) break
    fit = k + 1
  }
  return fit
}

function PortList({ title, ports, empty, more, map, onGo }: { title: string; ports: RegionPort[]; empty: string; more: (count: number) => string; map: StarMap; onGo: (nebulaId: string) => void }) {
  const { t } = useTranslation('starmap')
  const most = Math.min(PORTS_AT_MOST, ports.length)
  // null：量着（列满 most 张，「还有」一行也先放着量高度）；数字：放得下的张数。栏的大小变了再量一次。
  const [fit, setFit] = useState<number | null>(null)
  const key = ports.map((port) => port.nebulaId).join('|')
  const [measuredFor, setMeasuredFor] = useState(key)
  if (measuredFor !== key) {
    setMeasuredFor(key)
    setFit(null)
  }
  const sectionRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const moreRef = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (fit !== null) return
    const column = sectionRef.current?.parentElement
    const list = listRef.current
    if (!column || !list) return
    const box = column.getBoundingClientRect()
    if (!(box.height > 0)) return
    const gap = parseFloat(getComputedStyle(sectionRef.current!).rowGap) || 0
    const moreHeight = (moreRef.current?.offsetHeight ?? 0) + gap
    const bottoms = [...list.children].map((item) => item.getBoundingClientRect().bottom)
    setFit(portsThatFit(bottoms, ports.length, box.bottom, moreHeight))
  }, [fit, ports.length])
  useLayoutEffect(() => {
    const column = sectionRef.current?.parentElement
    if (!column || typeof ResizeObserver === 'undefined') return
    let size = ''
    const observer = new ResizeObserver(() => {
      const box = column.getBoundingClientRect()
      const now = `${Math.round(box.width)}x${Math.round(box.height)}`
      if (now !== size) {
        if (size) setFit(null)
        size = now
      }
    })
    observer.observe(column)
    return () => observer.disconnect()
  }, [])
  const shown = ports.slice(0, fit ?? most)
  const stars = new Map(map.stars.map((s) => [s.unitId, s]))
  const hidden = ports.length - shown.length
  return (
    <section ref={sectionRef} className="flex flex-col gap-2.5">
      <h2 className="m-0 t-eyebrow text-type-secondary">{title}</h2>
      {ports.length === 0 ? (
        <p className="m-0 rounded-[var(--corner-list)] border border-dashed border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-panel)] p-3.5 t-meta text-type-secondary">{empty}</p>
      ) : (
        <ul ref={listRef} className="m-0 flex list-none flex-col gap-2 p-0">
          {shown.map((port) => (
            <li key={port.nebulaId}>
              <button
                type="button"
                data-region-port={port.nebulaId}
                onClick={() => onGo(port.nebulaId)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[var(--corner-list)] border border-dashed border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-panel)] px-2.5 py-2 text-left hover:border-[color:var(--shell136-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {port.figure ? <MiniFigure figure={port.figure} stars={stars} /> : null}
                <span className="flex min-w-0 flex-col">
                  <span className="t-label t-clamp-2 text-type-primary">{port.name}</span>
                  <span className="t-meta text-type-dim">
                    {port.figure?.name ? `${port.figure.name} · ` : ''}
                    {t('shell137.portLinks', { count: port.links })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(hidden > 0 || (fit === null && ports.length > 1)) && (
        <p ref={moreRef} data-region-port-more className={cn('m-0 t-meta text-type-dim', hidden === 0 && 'invisible')}>
          {more(Math.max(1, hidden))}
        </p>
      )}
    </section>
  )
}

/** 左「从哪里来」、右「学完通往」：宽屏第 2 级才有。 */
export function RegionPorts({ map, nebulaId, onGo }: { map: StarMap; nebulaId: string; onGo: (nebulaId: string) => void }) {
  const { t } = useTranslation('starmap')
  const { from, to } = regionPorts(map, nebulaId)
  const side = (place: string, children: ReactNode) => (
    // 卡 137 补：栏底停在同侧角上按钮（左下帮助星、右下缩放）之上 12 px（StarMapView 量出来写进 --starmap-port-bottom-*），
    // 放不下的卡数进「还有 N 座」。
    <div
      data-starmap-overlay
      data-canvas-keepout
      data-region-port-side
      className={cn(
        'pointer-events-auto absolute top-[calc(var(--starmap-top-line,var(--starmap-top-line-fallback))+var(--space-24))] w-[var(--starmap-port-width)] overflow-hidden',
        place,
      )}
    >
      {children}
    </div>
  )
  return (
    <div data-region-ports={nebulaId}>
      {side(
        'left-6 bottom-[var(--starmap-port-bottom-left,calc(var(--space-24)+var(--page-bottom-inset,0px)))]',
        <PortList title={t('shell137.comesFrom')} ports={from} empty={t('shell137.fromNone')} more={(count) => t('shell137.moreFrom', { count })} map={map} onGo={onGo} />,
      )}
      {side(
        'right-6 bottom-[var(--starmap-port-bottom-right,calc(var(--space-24)+var(--page-bottom-inset,0px)))]',
        <PortList title={t('shell137.leadsTo')} ports={to} empty={t('shell137.toNone')} more={(count) => t('shell137.moreTo', { count })} map={map} onGo={onGo} />,
      )}
    </div>
  )
}
