/*
 * 卡 138 A：学科第 1 级转盘。卡 138 补：正中星座的名字写在它上方（横向居中，在顶栏与星座的星之间），
 * 名字旁的 ▾ 与名字一起是按钮，打开全部星座的列表（ConstellationIndex）；名字下面一行是星座名、进度格与点亮数。
 * 转盘转到哪座，标题就写哪座：位置不动（正中星座总在舞台正中），框的高度交给画布，星座让出它。
 * 底部的信息卡只剩一个主按钮和「拉近看全部星」与位置圆点；两侧转动按钮（下面写下一座的名字，转到头写下一科）。
 * 分区与第几座只给读屏（眼睛看圆点）；卡住的原因在「先学 X」、学到哪颗在「从 08 继续」里。
 * 画布上不再写区名，名字只在标题里。
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CSSProperties, Ref } from 'react'
import { ConstellationIndex } from '@/features/starmap/components/ConstellationIndex'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/base'
import { M3_COMMON_BUTTON } from '@/components/base/sizes'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'
import { Fraction } from '@/components/common/Numerals'
import { regionById, regionProgress, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { regionMembers, withoutStar } from '@/features/starmap/components/RegionShell'
import { subjectOfNebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import type { JumpTarget } from '@/features/starmap/search/searchIndex'
import { clusterPath } from '@/features/starmap/view/layers'
import { cn } from '@/lib/utils'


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
  /** 卡 138 补：星座上方标题块的顶边，舞台 CSS px（carouselSlot 的 titleTop）。 */
  titleTop: number
  titleRef?: Ref<HTMLDivElement>
  /** 星座列表里点一项：跳到那座。 */
  onJump?: (target: JumpTarget) => void
}

/** 卡上的主按钮：全部点亮、卡在别的星座、学习中、点亮过一些、还没开始。 */
function cardAction(progress: RegionProgress, members: Star[]) {
  if (progress.state === 'done') return { kind: 'again' as const, unitId: members[0]?.unitId ?? null }
  if (progress.startUnitId === null && progress.startBlockedBy !== null) return { kind: 'blocked' as const, unitId: null, blockedBy: progress.startBlockedBy }
  if (progress.state === 'untouched') return { kind: 'start' as const, unitId: progress.startUnitId }
  return { kind: 'continue' as const, unitId: progress.nextUnitId }
}

export function Carousel({ map, regionId, prevId, nextId, wide, slotY, onTurn, onTurnTo, onZoomIn, onOpen, cardRef, titleTop, titleRef, onJump }: CarouselProps) {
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
  const primaryLabel = !action
    ? null
    : action.kind === 'again'
      ? t('shell137.practiseAgain')
      : action.kind === 'blocked'
        ? t('shell137.learnFirst', { region: blockedName ? t(blockedName) : '' })
        : t(action.kind === 'start' ? 'star.start' : 'star.continue')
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
      {/*
        卡 138 补：标题在正中星座上方，横向居中。宽屏的框不比信息卡宽，手机两边各留 16。
        名字与 ▾ 是打开星座列表的按钮；星座名、进度格与点亮数在名字下面，与它一起。
      */}
      <div
        ref={titleRef}
        data-starmap-overlay
        data-canvas-keepout
        data-carousel-title
        data-carousel-region={regionId}
        className={cn(
          // Over the card and the arrows: the list opens down across them.
          'pointer-events-auto absolute z-10 flex flex-col items-center text-center',
          wide ? 'left-1/2 w-[min(var(--starmap-carousel-card),calc(100%-var(--space-32)))] -translate-x-1/2' : 'inset-x-4',
        )}
        style={{ top: titleTop }}
      >
        {region && index >= 0 && (
          <p data-carousel-position className="sr-only">
            {t('carousel138.position', { sector: t(region.sectorNameKey), index: index + 1, count: inSubject.length })}
          </p>
        )}
        <ConstellationIndex
          map={map}
          subjectId={subjectId}
          subjectName={subjectName(subjectId)}
          wide={wide}
          currentRegionId={regionId}
          onJump={onJump}
          name={name}
          align="center"
          className="flex w-full flex-col items-center gap-1.5"
          rowClassName="justify-center"
          title={<h2 className={cn('m-0 min-w-0 t-name t-clamp-2', wide ? 't-title-1' : 't-title-2')}>{name}</h2>}
          after={
            // 第二行：星座名在左（太长就省略号），进度格吃掉中间，点亮数在右，手机上也不换行。
            <div data-carousel-meta className="flex w-[min(var(--starmap-carousel-meta),100%)] items-center gap-2 t-meta text-type-secondary">
              {region && <span className="min-w-0 truncate">{t(region.constellationNameKey)}</span>}
              <span className="sr-only">{t('summary.lit', { lit, total: members.length })}</span>
              <div aria-hidden="true" data-carousel-progress className="flex min-w-[var(--starmap-carousel-progress-min)] flex-1 gap-[var(--space-4)]">
                {members.map((star) => (
                  <span
                    key={star.unitId}
                    data-segment={star.state}
                    className="h-[var(--space-4)] flex-1 rounded-[var(--corner-pill)]"
                    style={segmentStyle(star)}
                  />
                ))}
              </div>
              <span aria-hidden="true" className="shrink-0">
                <Fraction done={lit} total={members.length} />
              </span>
            </div>
          }
        />
      </div>
      <div
        ref={cardRef}
        data-starmap-overlay
        data-canvas-keepout
        data-carousel-card
        data-carousel-region={regionId}
        aria-label={name}
        role="group"
        className={cn(
          'pointer-events-auto absolute left-1/2 flex w-[min(var(--starmap-carousel-card),calc(100%-var(--space-32)))] -translate-x-1/2 flex-col items-center gap-2 text-center',
          // 停在 Ask 输入框之上，也停在行星地平线正中（最高处，StarMapView 量的 --starmap-horizon）之上 12：
          // 圆点那一行不压行星边缘，没有输入框、或屏幕很高地平线升得高时也一样。
          wide
            ? 'bottom-[max(calc(var(--space-24)+var(--page-bottom-inset,0px)),calc(var(--starmap-horizon,0px)+var(--space-12)))]'
            : 'bottom-[max(calc(var(--space-12)+var(--page-bottom-inset,0px)),calc(var(--starmap-horizon,0px)+var(--space-12)))]',
        )}
      >
        {/*
          卡 138 补：两个按钮按内容宽，并排一行居中，间距 8（Material 3 的 common button，与 Murmi 气泡下的按钮同一套：
          40 高、14 px 字；主按钮实心、左右 24、尾随 18 px 的 ›；「拉近看全部星」是文字按钮，左右 12）。
          放不下（长的德语）才换行。触屏上各自够到 44。
        */}
        <div data-carousel-actions className="flex max-w-full flex-wrap items-center justify-center gap-2">
          {primaryLabel && (
            <Button
              type="button"
              data-carousel-primary={action?.kind}
              {...WAY_FIRST}
              // M3's filled button with a trailing icon: 24 before the label, 16 after the icon.
              style={{ ...WAY_FIRST.style, paddingInlineStart: M3_COMMON_BUTTON.filledPaddingX, paddingInlineEnd: M3_COMMON_BUTTON.iconPaddingX }}
              lift={action?.kind === 'again' ? false : 'edge'}
              className={cn(action?.kind === 'again' ? 'starmap-outline' : 'starmap-gold', 'gap-2')}
              onClick={primary}
            >
              {primaryLabel}
              <ChevronRight size={M3_COMMON_BUTTON.icon} strokeWidth={1.8} aria-hidden="true" data-carousel-primary-icon className="shrink-0" />
            </Button>
          )}
          <Button type="button" data-carousel-zoom {...WAY_TEXT} onClick={() => onZoomIn(regionId)}>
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
