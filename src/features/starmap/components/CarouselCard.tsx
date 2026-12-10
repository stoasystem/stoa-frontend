/*
 * 卡 138 A：学科第 1 级转盘。正中星座下方的信息卡（分区与位置、星座区名、星座名与进度、一句状态、
 * 一个主按钮和「拉近看全部星」），两侧转动按钮（下面写下一座的名字，转到头写下一科），底部位置圆点。
 * 画布上不再写区名，名字只在这里。
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CSSProperties, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/base'
import { BUTTON_SIZES } from '@/components/base/sizes'
import { Fraction } from '@/components/common/Numerals'
import { CONSTELLATIONS } from '@/features/starmap/constellation/constellationSky.data'
import { regionById, regionProgress, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { regionMembers, withoutStar } from '@/features/starmap/components/RegionShell'
import { subjectOfNebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { clusterPath } from '@/features/starmap/view/layers'
import { cn } from '@/lib/utils'

// 拉丁名里的窄空格换成普通空格，和本地名比较时才认得出是同一个名字（英文的 Corona Borealis）。
const latinOf = new Map(CONSTELLATIONS.map((c) => [c.id, c.la.replace(/\s/gu, ' ')]))

const pad2 = (n: number) => String(n).padStart(2, '0')

type Neighbour = { regionId: string; label: string; aria: string; otherSubject: boolean }

export type CarouselProps = {
  map: StarMap
  regionId: string
  prevId: string | null
  nextId: string | null
  wide: boolean
  /** 正中星座框的竖向中心，舞台 CSS px：两侧按钮对齐它。 */
  slotY: number
  onTurn: (dir: 1 | -1) => void
  onTurnTo: (regionId: string) => void
  onZoomIn: (regionId: string) => void
  /**
   * 主按钮打开这座星座、停在这颗星：走页面点开星座的同一条路（首次落地、星座提示、缩放提示的记账），
   * 打开了返回 true。缺省或返回 false 时卡自己跳过去。
   */
  onOpen?: (regionId: string, unitId: string) => boolean
  cardRef?: Ref<HTMLDivElement>
}

/** 卡上的主按钮与状态句：全部点亮、卡在别的星座、学习中、点亮过一些、还没开始。 */
function cardAction(progress: RegionProgress, members: Star[]) {
  const number = (unitId: string | null) => pad2(Math.max(0, members.findIndex((s) => s.unitId === unitId)) + 1)
  if (progress.state === 'done') return { kind: 'again' as const, unitId: members[0]?.unitId ?? null, number: '01' }
  if (progress.startUnitId === null && progress.startBlockedBy !== null) return { kind: 'blocked' as const, unitId: null, number: '', blockedBy: progress.startBlockedBy }
  if (progress.state === 'untouched') return { kind: 'start' as const, unitId: progress.startUnitId, number: number(progress.startUnitId) }
  return { kind: 'continue' as const, unitId: progress.nextUnitId, number: number(progress.nextUnitId) }
}

export function Carousel({ map, regionId, prevId, nextId, wide, slotY, onTurn, onTurnTo, onZoomIn, onOpen, cardRef }: CarouselProps) {
  const { t } = useTranslation('starmap')
  const navigate = useNavigate()
  const { search } = useLocation()
  const region = regionById(regionId)
  const subjectId = subjectOfNebula(map, regionId)
  const nebula = map.nebulae.find((n) => n.topicId === regionId)
  const members = regionMembers(map, regionId)
  const progress = region ? regionProgress(map, regionId) : null
  const lit = members.filter((s) => s.state === 'lit').length
  // 位置：本学科在天空里有星的星座区，按学习顺序。
  const inSubject = subjectRegionProgress(map, subjectId).filter((p) => p.total > 0)
  const index = inSubject.findIndex((p) => p.region.regionId === regionId)
  const name = region ? t(region.nameKey) : (nebula?.name ?? regionId)
  const subjectName = (id: string) => map.subjects.find((s) => s.subjectId === id)?.name ?? id

  const neighbour = (id: string | null, dir: 1 | -1): Neighbour | null => {
    if (!id || id === regionId) return null
    const other = subjectOfNebula(map, id)
    if (other !== subjectId) {
      const label = t(dir === 1 ? 'shell137.nextSubject' : 'shell137.prevSubject', { name: subjectName(other) })
      return { regionId: id, label, aria: label, otherSubject: true }
    }
    const known = regionById(id)
    const label = known ? t(known.nameKey) : (map.nebulae.find((n) => n.topicId === id)?.name ?? id)
    return { regionId: id, label, aria: t(dir === 1 ? 'carousel138.nextRegion' : 'carousel138.prevRegion', { name: label }), otherSubject: false }
  }
  const prev = neighbour(prevId, -1)
  const next = neighbour(nextId, 1)

  const action = progress ? cardAction(progress, members) : null
  const blockedName = action?.kind === 'blocked' ? (regionById(action.blockedBy)?.nameKey ?? null) : null
  const inProgress = members.findIndex((s) => s.state === 'in_progress')
  const hint = !action
    ? null
    : action.kind === 'again'
      ? t('carousel138.hint.done')
      : action.kind === 'blocked'
        ? t('carousel138.hint.blocked', { region: blockedName ? t(blockedName) : '' })
        : inProgress >= 0
          ? t('carousel138.hint.active', { count: lit, n: pad2(inProgress + 1) })
          : lit > 0
            ? t('carousel138.hint.started', { count: lit })
            : t('carousel138.hint.untouched')
  const primaryLabel = !action
    ? null
    : action.kind === 'again'
      ? t('shell137.practiseAgain')
      : action.kind === 'blocked'
        ? t('shell137.learnFirst', { region: blockedName ? t(blockedName) : '' })
        : t(action.kind === 'start' ? 'carousel138.start' : 'carousel138.continue', { n: action.number })
  const primary = () => {
    if (!action) return
    if (action.kind === 'blocked') {
      onTurnTo(action.blockedBy)
      return
    }
    if (action.unitId && !onOpen?.(regionId, action.unitId)) navigate(clusterPath(subjectId, regionId, action.unitId) + withoutStar(search).replace(/^\?/, '&'), { state: { fromSky: true } })
  }

  const arrow = (side: 'prev' | 'next', to: Neighbour | null) => {
    if (!to) return null
    const Chevron = side === 'prev' ? ChevronLeft : ChevronRight
    return (
      <button
        type="button"
        data-starmap-overlay
        data-carousel-step={side}
        data-carousel-to={to.regionId}
        data-carousel-subject={to.otherSubject ? subjectOfNebula(map, to.regionId) : undefined}
        data-canvas-keepout
        aria-label={to.aria}
        onClick={() => onTurn(side === 'prev' ? -1 : 1)}
        className={cn(
          'group pointer-events-auto absolute flex -translate-y-[var(--space-24)] cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-on-sky rounded-[var(--corner-pill)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          side === 'prev' ? 'left-[var(--space-4)]' : 'right-[var(--space-4)]',
          wide ? 'w-[var(--starmap-carousel-label)]' : 'w-11',
        )}
        style={{ top: slotY }}
      >
        <span
          className={cn(
            'starmap-flat inline-flex items-center justify-center rounded-full group-hover:border-[color:var(--shell136-line-strong)]',
            wide ? 'size-[var(--starmap-edge-button)]' : 'size-11',
          )}
        >
          <Chevron size={wide ? 22 : 18} strokeWidth={1.8} aria-hidden="true" />
        </span>
        {wide && (
          <span aria-hidden="true" className="t-meta t-clamp-2 max-w-full text-center text-type-dim">
            {to.label}
          </span>
        )}
      </button>
    )
  }

  return (
    <>
      {arrow('prev', prev)}
      {arrow('next', next)}
      <div
        ref={cardRef}
        data-starmap-overlay
        data-canvas-keepout
        data-carousel-card
        data-carousel-region={regionId}
        className={cn(
          'pointer-events-auto absolute left-1/2 flex w-[min(var(--starmap-carousel-card),calc(100%-var(--space-32)))] -translate-x-1/2 flex-col items-center gap-2 text-center',
          wide ? 'bottom-[calc(var(--space-24)+var(--page-bottom-inset,0px))]' : 'bottom-[calc(var(--space-12)+var(--page-bottom-inset,0px))]',
        )}
      >
        {region && index >= 0 && (
          <p data-carousel-position className="m-0 t-eyebrow t-clamp-1 text-type-secondary">
            {t('carousel138.position', { sector: t(region.sectorNameKey), index: index + 1, count: inSubject.length })}
          </p>
        )}
        <h2 className={cn('m-0 t-name', wide ? 't-title-1' : 't-title-2')}>{name}</h2>
        {region && (
          <p className="m-0 flex flex-wrap items-baseline justify-center gap-x-1.5 t-meta text-type-secondary">
            <span>{t(region.constellationNameKey)}</span>
            {latinOf.get(region.constellation) && latinOf.get(region.constellation) !== t(region.constellationNameKey) && (
              <>
                <span aria-hidden="true">·</span>
                <span lang="la">{latinOf.get(region.constellation)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="sr-only">{t('summary.lit', { lit, total: members.length })}</span>
            <span aria-hidden="true">
              <Fraction done={lit} total={members.length} />
            </span>
          </p>
        )}
        <div aria-hidden="true" data-carousel-progress className="flex w-[min(var(--starmap-carousel-progress),100%)] gap-[var(--space-4)]">
          {members.map((star) => (
            <span
              key={star.unitId}
              data-segment={star.state}
              className="h-[var(--space-4)] flex-1 rounded-[var(--corner-pill)]"
              style={segmentStyle(star)}
            />
          ))}
        </div>
        {hint && (
          <p data-carousel-hint className="m-0 t-label text-[color:var(--shell136-gold)]">
            {hint}
          </p>
        )}
        <div className={cn('mt-1 flex gap-2.5', wide ? 'items-center' : 'w-full flex-col')}>
          {primaryLabel && (
            <Button
              type="button"
              data-carousel-primary={action?.kind}
              lift={action?.kind !== 'again'}
              variant="onSky"
              size="regular"
              className={cn(action?.kind === 'again' ? 'starmap-outline' : 'starmap-gold', !wide && 'w-full')}
              onClick={primary}
            >
              {primaryLabel}
            </Button>
          )}
          <Button
            type="button"
            data-carousel-zoom
            variant="onSkyPlain"
            size="regular"
            className={cn('border border-solid border-[color:var(--shell136-line-strong)]', !wide && 'w-full')}
            style={{ paddingInline: BUTTON_SIZES.regular.paddingX }}
            onClick={() => onZoomIn(regionId)}
          >
            {t('carousel138.zoomIn')}
          </Button>
        </div>
        <CarouselDots progress={inSubject} current={regionId} />
      </div>
    </>
  )
}

function segmentStyle(star: Star): CSSProperties {
  if (star.state === 'lit') return { background: 'var(--shell136-gold)' }
  if (star.state === 'in_progress') return { background: 'linear-gradient(90deg, var(--shell136-gold) 50%, var(--shell136-line-strong) 50%)' }
  return { background: 'var(--shell136-line-strong)' }
}

/** 位置圆点：一座一个，按分区分组；正中那座大一号，收集完实心，学了一部分空心金圈。只给眼睛看，位置读屏读卡上的第几座。 */
function CarouselDots({ progress, current }: { progress: RegionProgress[]; current: string }) {
  return (
    <div aria-hidden="true" data-carousel-dots className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      {groupBySector(progress).map((group) => (
        <span key={group[0].region.regionId} className="flex items-center gap-1.5">
          {group.map((p) => {
            const here = p.region.regionId === current
            const look: CSSProperties = here
              ? { background: 'var(--shell136-gold)' }
              : p.state === 'done'
                ? { background: 'var(--shell136-gold)', opacity: 0.8 }
                : p.state === 'untouched'
                  ? { boxShadow: 'inset 0 0 0 1.5px var(--starmap-label-dim)' }
                  : { boxShadow: 'inset 0 0 0 1.5px var(--shell136-gold)' }
            return <span key={p.region.regionId} data-dot={p.region.regionId} data-here={here || undefined} className={cn('block rounded-full', here ? 'size-3' : 'size-2')} style={look} />
          })}
        </span>
      ))}
    </div>
  )
}

function groupBySector(progress: RegionProgress[]): RegionProgress[][] {
  const groups: RegionProgress[][] = []
  for (const p of progress) {
    const last = groups[groups.length - 1]
    if (last && last[0].region.sector === p.region.sector) last.push(p)
    else groups.push([p])
  }
  return groups
}
