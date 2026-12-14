/*
 * 卡 137 星座近景（第 2、3 级）的 DOM 部分：页头、底部学习顺序条、左右「从哪里来 / 学完通往」侧栏、
 * 缩放级别控件、「先学 <星座>」胶囊。画布上的星、连线与序号是 Z 包画的。
 * 第 2 级 = 对准一个星座区（nebula 层），第 3 级 = 选中其中一颗星（star 层，星卡打开）。
 */
import { Minus, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Fraction } from '@/components/common/Numerals'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { allRegions, regionById, regionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { ConstellationFigure } from '@/features/starmap/constellation/constellationTypes'
import { starLook, type Star, type StarMap } from '@/features/starmap/model/starMap'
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

export type RegionPort = { nebulaId: string; name: string; links: number; figure: ConstellationFigure | null; main?: boolean }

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
  // 卡 140：星座树里的父星座与子星座排在前面，是主依赖；其余只是次要推荐。
  const region = regionById(nebulaId)
  if (!region) return { from: ports(from), to: ports(to) }
  const port = (id: string, main: boolean): RegionPort => ({
    nebulaId: id,
    name: map.nebulae.find((n) => n.topicId === id)?.name ?? id,
    links: from.get(id) ?? to.get(id) ?? 0,
    figure: map.figures?.find((f) => f.topicId === id) ?? null,
    main,
  })
  const present = (id: string) => map.nebulae.some((n) => n.topicId === id)
  const others = allRegions().filter((r) => r.subjectId === region.subjectId && present(r.regionId))
  return {
    from: [...(region.parent && present(region.parent) ? [port(region.parent, true)] : []), ...region.also.filter(present).map((id) => port(id, false))],
    to: [...others.filter((r) => r.parent === nebulaId).map((r) => port(r.regionId, true)), ...others.filter((r) => r.also.includes(nebulaId) && r.parent !== nebulaId).map((r) => port(r.regionId, false))],
  }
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
}: {
  map: StarMap
  nebulaId: string
  name: string
  wide: boolean
  onGo: (nebulaId: string) => void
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
      <h1 title={name} className={cn('m-0 min-w-0 max-w-full t-title-1 t-name', wide ? 't-clamp-2' : 't-clamp-1')}>
        {name}
      </h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span data-starmap-lit className="inline-flex items-baseline gap-1.5">
          <span className="sr-only">{t('summary.lit', { lit, total: members.length })}</span>
          <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
            <Fraction done={lit} total={members.length} />
            <span className="t-meta">{t('shell137.litWord', { count: members.length })}</span>
          </span>
        </span>
        {wide && members.length > 0 && members.length <= 24 && (
          <span aria-hidden="true" data-region-segments className="t-segments w-[calc(var(--starmap-order-step)*2.4)]">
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

/** 缩放级别控件：− 第 N 级 +。− 退一级；第 2 级的 + 选中该接着学的星，第 3 级的 + 放大画布。 */
export function ZoomLevelControl({
  level,
  onOut,
  onIn,
  inDisabled,
}: {
  level: 2 | 3
  onOut: () => void
  onIn: () => void
  inDisabled: boolean
}) {
  const { t } = useTranslation('starmap')
  const button =
    'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-on-sky hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'
  return (
    <div role="group" aria-label={t('shell137.level', { level })} data-zoom-level={level} className="starmap-flat flex h-12 items-center rounded-[var(--corner-pill)] px-0.5">
      <button type="button" aria-label={t('zoom.out')} title={t('zoom.out')} onClick={onOut} className={button}>
        <Minus size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <span className="px-1.5 t-label whitespace-nowrap text-type-primary">{t('shell137.level', { level })}</span>
      <button type="button" aria-label={t('zoom.in')} title={t('zoom.in')} onClick={onIn} disabled={inDisabled} className={button}>
        <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  )
}

/** 底部学习顺序条：区内的星按序，已点亮的之间连金线；点一颗选中它。手机上横向滑动。 */
export function LearningOrder({
  stars,
  current,
  wide,
  beside = false,
  reducedMotion,
  onPick,
}: {
  stars: readonly Star[]
  current: string | null
  wide: boolean
  /** 宽屏第 3 级：星卡在右边，条子靠左，到星卡前止。 */
  beside?: boolean
  reducedMotion: boolean
  onPick: (star: Star) => void
}) {
  const { t } = useTranslation('starmap')
  if (stars.length === 0) return null
  const items = (
    <ol data-learning-order-list className={cn('m-0 flex list-none items-start p-0', !wide && 'min-w-max')}>
      {stars.map((star, i) => {
        const n = String(i + 1).padStart(2, '0')
        const look = starLook(star)
        const here = star.unitId === current
        return (
          <li key={star.unitId} className={cn('relative flex justify-center', wide ? 'min-w-0 flex-1' : 'w-[var(--starmap-order-step)] shrink-0')}>
            {i > 0 && <span aria-hidden="true" className="starmap-order-line" data-walked={star.state === 'lit' && stars[i - 1].state === 'lit' ? '' : undefined} />}
            <button
              type="button"
              data-order-unit={star.unitId}
              data-order-state={star.recommendation ? 'recommended' : look}
              aria-current={here ? 'step' : undefined}
              aria-label={t('shell137.orderItem', { n: i + 1, name: star.name, state: t(`state.${star.state}`) })}
              onClick={() => onPick(star)}
              className="relative flex min-h-11 min-w-11 cursor-pointer flex-col items-center gap-0.5 border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="relative inline-flex size-11 items-center justify-center rounded-full" style={here ? { background: 'var(--shell136-chip)' } : undefined}>
                {star.state === 'in_progress' && (
                  // 进行中：呼吸环动内层，按钮本身不动
                  <span aria-hidden="true" data-order-breathe className={cn('absolute inset-2 rounded-full border-2 border-solid border-[color:var(--lit)]', !reducedMotion && 'attn-breathe')} />
                )}
                <StarGlyph state={look} size={22} progress={star.progress} recommended={Boolean(star.recommendation)} reviewDue={star.reviewDue > 0} />
              </span>
              <span aria-hidden="true" className={cn('t-number', here || star.state === 'in_progress' ? 'text-type-primary' : 'text-type-dim')}>
                {n}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
  return (
    <nav
      data-starmap-overlay
      data-canvas-keepout
      data-learning-order
      aria-label={t('shell137.order')}
      className={cn(
        'starmap-flat pointer-events-auto absolute flex items-center gap-3.5',
        wide && beside
          ? 'right-[calc(var(--space-24)+var(--starmap-card-width)+var(--space-16))] bottom-[calc(var(--space-12)+var(--page-bottom-inset,0px))] left-6 rounded-[var(--corner-card)] px-5 py-2'
          : wide
          ? 'bottom-[calc(var(--space-12)+var(--page-bottom-inset,0px))] left-1/2 w-[min(var(--starmap-order-width),calc(100%-var(--space-48)*2))] -translate-x-1/2 rounded-[var(--corner-card)] px-5 py-2'
          : 'inset-x-0 bottom-[calc(var(--space-8)+var(--page-bottom-inset,0px))] rounded-none border-x-0 px-4 py-1.5',
      )}
    >
      {wide && (
        <div className="flex w-28 shrink-0 flex-col">
          <span className="t-eyebrow text-type-secondary">{t('shell137.order')}</span>
          <span className="t-meta text-type-dim">{t('shell137.orderNote')}</span>
        </div>
      )}
      {wide ? <div className="min-w-0 flex-1">{items}</div> : <div className="min-w-0 flex-1 touch-pan-x overflow-x-auto [scrollbar-width:none]">{items}</div>}
    </nav>
  )
}

function PortList({ title, ports, empty, more, map, onGo }: { title: string; ports: RegionPort[]; empty: string; more: (count: number) => string; map: StarMap; onGo: (nebulaId: string) => void }) {
  const shown = ports.slice(0, 5)
  const stars = new Map(map.stars.map((s) => [s.unitId, s]))
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="m-0 t-eyebrow text-type-secondary">{title}</h2>
      {shown.length === 0 ? (
        <p className="m-0 rounded-[var(--corner-list)] border border-dashed border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-panel)] p-3.5 t-meta text-type-secondary">{empty}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {shown.map((port) => (
            <li key={port.nebulaId}>
              <button
                type="button"
                data-region-port={port.nebulaId}
                onClick={() => onGo(port.nebulaId)}
                data-main={port.main ? '' : undefined}
                className={cn(
                  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[var(--corner-list)] border bg-[color:var(--shell136-panel)] px-2.5 py-2 text-left hover:border-[color:var(--shell136-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  port.main ? 'border-solid border-[color:var(--shell136-gold)]' : 'border-dashed border-[color:var(--shell136-line)] opacity-70',
                )}
              >
                {port.figure ? <MiniFigure figure={port.figure} stars={stars} /> : null}
                <span className="flex min-w-0 flex-col">
                  <span className="t-label t-clamp-2 text-type-primary">{port.name}</span>
                  {port.figure?.name && <span className="t-meta text-type-dim">{port.figure.name}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {ports.length > shown.length && <p className="m-0 t-meta text-type-dim">{more(ports.length - shown.length)}</p>}
    </section>
  )
}

/** 左「从哪里来」、右「学完通往」：宽屏第 2 级才有。 */
export function RegionPorts({ map, nebulaId, onGo }: { map: StarMap; nebulaId: string; onGo: (nebulaId: string) => void }) {
  const { t } = useTranslation('starmap')
  const { from, to } = regionPorts(map, nebulaId)
  const side = (place: string, children: ReactNode) => (
    <div data-starmap-overlay data-canvas-keepout className={cn('pointer-events-auto absolute top-[calc(var(--starmap-top-line,var(--starmap-top-line-fallback))+var(--space-24))] w-[var(--starmap-port-width)]', place)}>
      {children}
    </div>
  )
  return (
    <div data-region-ports={nebulaId}>
      {side(
        'left-6',
        <PortList title={t('shell137.comesFrom')} ports={from} empty={t('shell137.fromNone')} more={(count) => t('shell137.moreFrom', { count })} map={map} onGo={onGo} />,
      )}
      {side(
        'right-6',
        <PortList title={t('shell137.leadsTo')} ports={to} empty={t('shell137.toNone')} more={(count) => t('shell137.moreTo', { count })} map={map} onGo={onGo} />,
      )}
    </div>
  )
}
