/*
 * 星座近景（第 2 级）底部的导航：上一座、下一座的名字，中间一座一个圆点（2026-12-22 产品负责人：提示还有别的星座可换）。
 * 只在本学科里换，一条航线接一条，按编号的次序（#859）；圆点按航线分组，圆点与转盘卡上的同一画法（`dotLook`）。宽屏的圆点可以点，悬停写名字；
 * 手机上圆点太小点不准，只看位置。不画底框：它只说「旁边还有」，不和星抢。
 * 落在星球上时没有它（#859）。
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import type { RegionProgress } from '@/features/starmap/constellation/regions'
import { shortNameOf, subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { cn } from '@/lib/utils'
import { dotLook } from '@/features/starmap/components/constellationDots'
import { routeProgress } from '@/features/starmap/routes/subjectRoutes'
import { MotionAside, MotionGlide, MotionSwap } from '@/motion'

/** 一行排得下圆点（数学 28 座）与两边名字的最小舞台宽。 */
const ONE_ROW_PX = 1120

/** `regionId` null: none is open. What is left of the bar fades, and it comes back the same way. */
export function ConstellationNav({ map, regionId, wide, stageWidth, onGo }: { map: StarMap; regionId: string | null; wide: boolean; stageWidth: number; onGo: (regionId: string) => void }) {
  const { t } = useTranslation('starmap')
  const routes = regionId === null ? [] : routeProgress(map, subjectOfNebula(map, regionId))
  const all = routes.flatMap(({ rows }) => rows)
  const index = all.findIndex((p) => p.region.regionId === regionId)
  const up = index >= 0 && all.length > 1
  const order = all.map((p) => p.region.regionId)
  // 名字与圆点排得进一行时一行，否则圆点一行、名字一行（手机、平板）。
  const row = wide && stageWidth >= ONE_ROW_PX
  const shortOf = (p: RegionProgress) => {
    const nebula = map.nebulae.find((n) => n.topicId === p.region.regionId)
    return nebula ? shortNameOf(nebula) : t(p.region.nameKey)
  }
  const step = (side: 'prev' | 'next') => {
    const to = all[index + (side === 'prev' ? -1 : 1)]
    const Chevron = side === 'prev' ? ChevronLeft : ChevronRight
    const id = to?.region.regionId ?? ''
    const button = to && (
      <button
        type="button"
        data-canvas-keepout={row ? '' : undefined}
        data-constellation-step={side}
        aria-label={t(side === 'prev' ? 'carousel138.prevRegion' : 'carousel138.nextRegion', { name: t(to.region.nameKey) })}
        onClick={() => onGo(to.region.regionId)}
        className={cn(
          't-meta pointer-events-auto flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-[var(--corner-pill)] border-0 bg-transparent px-2 text-type-secondary hover:text-on-sky focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          side === 'prev' ? 'justify-end text-right' : 'flex-row-reverse justify-end text-left',
          row ? 'max-w-full' : 'w-full',
          !row && (side === 'prev' ? 'flex-row justify-start text-left' : 'justify-start text-right'),
        )}
      >
        {/* 名字换了长短，箭头滑到新的位置；名字朝画布移动的那边换。 */}
        <MotionGlide as="span" id={id} role="heading" className="flex shrink-0">
          <Chevron size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
        </MotionGlide>
        <span className="relative block min-w-0">
          <MotionSwap id={id} role="heading" order={order} className="truncate">
            {shortOf(to)}
          </MotionSwap>
        </span>
      </button>
    )
    // 一行时按钮只占自己的字宽：两侧的空处留给画布，放大后落在那里的星看得见也点得到。
    // 头尾没有下一座时按钮淡出，位置留着，圆点不挪。
    return (
      <div className={cn('flex min-w-0 flex-1', row && side === 'prev' && 'justify-end')}>
        <MotionAside away={!to} role="heading" className={cn('flex min-w-0', row ? 'max-w-full' : 'flex-1')}>
          {button}
        </MotionAside>
      </div>
    )
  }
  const dots = () => (
    <div data-constellation-dots data-canvas-keepout={row ? '' : undefined} aria-hidden={wide ? undefined : true} className="pointer-events-auto flex shrink-0 items-center justify-center">
      {routes.map(({ route, rows }, g) => (
        <Fragment key={route.id}>
          {g > 0 && <span aria-hidden="true" className={wide ? 'w-2' : 'w-1'} />}
          {rows.map((p) => {
            const here = p.region.regionId === regionId
            const dot = <span aria-hidden="true" data-here={here || undefined} className={cn('block shrink-0 rounded-full', here ? 'size-3' : wide ? 'size-2' : 'size-1.5')} style={dotLook(p, here)} />
            if (!wide) return <span key={p.region.regionId} className="flex w-2.5 justify-center">{dot}</span>
            return (
              <button
                key={p.region.regionId}
                type="button"
                data-constellation-dot={p.region.regionId}
                aria-label={t(p.region.nameKey)}
                aria-current={here ? 'true' : undefined}
                title={shortOf(p)}
                onClick={() => !here && onGo(p.region.regionId)}
                className={cn(
                  'flex h-11 w-5 min-w-0 items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none',
                  here ? 'cursor-default' : 'cursor-pointer hover:scale-150',
                )}
              >
                {dot}
              </button>
            )
          })}
        </Fragment>
      ))}
    </div>
  )
  return (
    <MotionAside
      as="nav"
      away={!up}
      role="aside"
      // Away, it is nothing on the stage to make room for.
      data-starmap-overlay={up ? '' : undefined}
      data-canvas-keepout={up && !row ? '' : undefined}
      data-constellation-nav={up ? '' : undefined}
      aria-label={t('constellationNav.label')}
      className={cn(
        'absolute flex',
        row ? 'items-center gap-2' : 'flex-col gap-0',
        row ? 'pointer-events-none' : 'pointer-events-auto',
        // 停在 Ask 输入框之上，也停在行星地平线之上。
        wide
          ? 'bottom-[max(calc(var(--space-12)+var(--page-bottom-inset,0px)),calc(var(--starmap-horizon,0px)+var(--space-12)))] left-1/2 w-[min(1120px,calc(100%-9rem))] -translate-x-1/2'
          : 'inset-x-2 bottom-[max(calc(var(--space-8)+var(--page-bottom-inset,0px)),calc(var(--starmap-horizon,0px)+var(--space-8)))]',
      )}
    >
      {!up ? null : row ? (
        <>
          {step('prev')}
          {dots()}
          {step('next')}
        </>
      ) : (
        <>
          {dots()}
          <div className="flex w-full items-center justify-between gap-4">
            {step('prev')}
            {step('next')}
          </div>
        </>
      )}
    </MotionAside>
  )
}
