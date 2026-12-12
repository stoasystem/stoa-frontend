/*
 * 卡 137 星座近景（第 2、3 级）的 DOM 部分：页头与「先学 <星座>」胶囊（左右「从哪里来 / 学完通往」侧栏
 * 已去掉，卡 139 补：跨星座的关系由画布上流动的去向弯线与星卡的「先学 / 学完解锁」说）。
 * 画布上的星与连线是 Z 包画的。底部的学习顺序条与星的序号已去掉（卡 137 补）：
 * 先后由画布上的动效说——点亮一颗星后它解锁的星亮起来，该去的那一颗慢慢呼吸。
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
