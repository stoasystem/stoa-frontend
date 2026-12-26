/*
 * 卡 137 星座近景（第 2、3 级）的 DOM 部分：页头与「先学 <星座>」胶囊（左右「从哪里来 / 学完通往」
 * 侧栏已去掉，卡 139 补 / 卡 140）。画布上的星、连线与序号是 Z 包画的。
 * 第 2 级 = 对准一个星座区（nebula 层），第 3 级 = 选中其中一颗星（star 层，星卡打开）。
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Fraction } from '@/components/common/Numerals'
import { regionById, regionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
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

/** 第 2/3 级的页头：星座本名与分区（眉题）、星座区名、点亮进度与分段条、要先去别处时的胶囊。 */
export function RegionHeading({
  map,
  nebulaId,
  name,
  fullName = name,
  wide,
  onGo,
  titleSlot,
  planet = false,
}: {
  map: StarMap
  nebulaId: string
  /** 卡 143：标题写短名，悬停与读屏给全名。 */
  name: string
  fullName?: string
  wide: boolean
  onGo: (nebulaId: string) => void
  /** 卡 138 补：把标题包一层（星座名旁的 ▾ 打开星座列表）。 */
  titleSlot?: (title: ReactNode) => ReactNode
  /** On the map of a planet: the sky's constellation is not named. */
  planet?: boolean
}) {
  const { t } = useTranslation('starmap')
  const members = regionMembers(map, nebulaId)
  const lit = members.filter((s) => s.state === 'lit').length
  const progress = regionProgressOf(map, nebulaId)
  const blockedBy = progress && progress.lit === 0 ? progress.learnFirst : null
  const blockedFull = blockedBy ? (map.nebulae.find((n) => n.topicId === blockedBy)?.name ?? t(regionById(blockedBy)?.nameKey ?? blockedBy)) : null
  // 同标题：写短名，悬停与读屏给全名。全名在窄手机上要折成三行。
  const blockedName = blockedBy ? (map.nebulae.find((n) => n.topicId === blockedBy)?.shortName ?? blockedFull) : null
  const constellationKey = regionById(nebulaId)?.constellationNameKey
  return (
    <div data-region-heading={nebulaId} data-canvas-keepout={wide ? undefined : ''} className={cn('flex min-w-0 flex-col gap-1', !wide && 'w-fit max-w-full')}>
      {constellationKey && !planet && (
        // 卡 143：真实星座名作眉题，冰蓝小字，前面一个小连线图标。
        <p data-region-constellation className="m-0 inline-flex items-center gap-2 t-label text-[color:var(--starmap-ice)]">
          <svg aria-hidden="true" viewBox="0 0 24 13" className="h-3 w-6 shrink-0">
            <path d="M2 10 L8 4 L15 7 L22 2" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
            <circle cx="2" cy="10" r="1.5" fill="currentColor" />
            <circle cx="8" cy="4" r="1.5" fill="currentColor" />
            <circle cx="15" cy="7" r="1.5" fill="currentColor" />
            <circle cx="22" cy="2" r="1.5" fill="currentColor" />
          </svg>
          {t(constellationKey)}
        </p>
      )}
      {/* 卡 143：标题写短名，悬停与读屏给全名；卡 138 补：标题外包一层（星座名旁的 ▾ 打开星座列表）。 */}
      {(titleSlot ?? ((title: ReactNode) => title))(
        <h1 title={fullName} aria-label={fullName} className="m-0 min-w-0 max-w-full t-title-1 t-name t-clamp-1">
          {name}
        </h1>,
      )}
      {/* 最窄的手机上「先学」胶囊和点亮数同一行：另起一行要吃掉路线近一半的高。 */}
      {/* 手机横放（宽屏布局、画布很矮）时路线排在标题左边：胶囊另起一行，标题块不把路线挤没。 */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 max-[359px]:flex-nowrap [@media(min-width:768px)_and_(max-height:495px)]:max-w-60">
        <span data-starmap-lit className="inline-flex shrink-0 items-baseline gap-1.5">
          <span className="sr-only">{t('summary.lit', { lit, total: members.length })}</span>
          <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
            <Fraction done={lit} total={members.length} />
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
            title={blockedFull ?? undefined}
            aria-label={t('shell137.learnFirst', { region: blockedFull })}
            onClick={() => onGo(blockedBy)}
            className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-[var(--corner-pill)] border border-dashed border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-panel)] px-3 t-label text-type-primary hover:border-[color:var(--shell136-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[color:var(--shell136-gold)]" />
            {t('shell137.learnFirst', { region: blockedName })}
          </button>
        )}
      </div>
    </div>
  )
}
