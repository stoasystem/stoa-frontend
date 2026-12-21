/*
 * 卡 138 D：当前学科的星座列表。卡 138 补起没有单独的「星座」按钮：星座名旁的 ▾ 打开它——
 * 学科第 1 级是正中星座上方的标题，星座近景是右上角「你在哪」的标题。星座名连同 ▾ 是一个按钮，
 * 再点、Esc 或点在外面收起（Esc 把焦点还给它）。按分区列出每座的名字、星座名、已点亮/总数与进度条，
 * 当前那座高亮；点一项交给 onJump 跳到那座。宽屏是标题下方的面板（居中或靠右），手机是全宽面板。
 */
import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Fraction } from '@/components/common/Numerals'
import { subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import type { JumpTarget } from '@/features/starmap/search/searchIndex'
import { cn } from '@/lib/utils'

export type ConstellationIndexProps = {
  map: StarMap
  subjectId: string
  subjectName: string
  wide: boolean
  /** 当前所在的星座区，高亮。 */
  currentRegionId?: string | null
  onJump?: (target: JumpTarget) => void
  /** 标题上写的星座区名：按钮的可读名是「名字 – 全部星座」。 */
  name: string
  /** 看得见的标题（h1 / h2）：▾ 跟在它后面，两者一起是按钮。 */
  title: ReactNode
  /** 标题下面一起的内容（第 1 级的星座名与进度），面板开在它下面。 */
  after?: ReactNode
  /** 宽屏面板对齐标题的哪边：第 1 级居中，右上角靠右。手机上面板总是全宽，贴着外面那层定位的容器。 */
  align?: 'center' | 'end'
  className?: string
  /** 标题一行的排版（对齐、字色）。 */
  rowClassName?: string
}

/** Between the open list's bottom and Ask's docked composer, CSS px (STAR_CARD_PLACE.bottom's 12). */
export const INDEX_COMPOSER_GAP = 12

type Sector = { sector: string; nameKey: string; rows: RegionProgress[] }

/**
 * 按分区分组，组按首次出现的次序、组内按重组表顺序；没有星的区不列。
 * 一个分区的星座在表里不一定挨着（按依赖排时会交错），所以按分区收拢，不按相邻收拢——否则同一分区出现两次。
 */
export function indexSectors(map: Pick<StarMap, 'stars'>, subjectId: string): Sector[] {
  const sectors = new Map<string, Sector>()
  for (const row of subjectRegionProgress(map, subjectId)) {
    if (row.total === 0) continue
    const sector = sectors.get(row.region.sector)
    if (sector) sector.rows.push(row)
    else sectors.set(row.region.sector, { sector: row.region.sector, nameKey: row.region.sectorNameKey, rows: [row] })
  }
  return [...sectors.values()]
}

export function ConstellationIndex({ map, subjectId, subjectName, wide, currentRegionId, onJump, name, title, after, align = 'end', className, rowClassName }: ConstellationIndexProps) {
  const { t } = useTranslation('starmap')
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  // The room under the panel's top down to 12 px over Ask's docked composer (`--page-bottom-inset`, as
  // STAR_CARD_PLACE.bottom), CSS px; null until measured. The list scrolls inside what is left.
  const [room, setRoom] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const sectors = useMemo(() => indexSectors(map, subjectId), [map, subjectId])

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!open || !panel) return
    const measure = () => {
      const stage = panel.closest<HTMLElement>('[data-starmap-stage]')
      if (!stage) return
      const box = stage.getBoundingClientRect()
      const inset = parseFloat(getComputedStyle(stage).getPropertyValue('--page-bottom-inset')) || 0
      const top = panel.getBoundingClientRect().top
      setRoom(box.height > 0 ? Math.max(0, Math.floor(box.bottom - inset - INDEX_COMPOSER_GAP - top)) : null)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open])

  // 点在列表与按钮之外收起。
  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const chevron = (
    <ChevronDown
      size={wide ? 20 : 18}
      strokeWidth={1.8}
      aria-hidden="true"
      data-starmap-index-chevron
      className={cn('shrink-0 text-[color:var(--on-sky-plain)] transition-transform motion-reduce:transition-none', open && 'rotate-180')}
    />
  )
  // 没有可列的星座：标题照写，不带 ▾。
  if (sectors.length === 0)
    return (
      <div data-starmap-index className={className}>
        <div className={cn('flex min-w-0 max-w-full items-center', rowClassName)}>{title}</div>
        {after}
      </div>
    )

  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }
  const label = t('index138.trigger', { name })

  return (
    <div ref={rootRef} data-starmap-index data-starmap-index-open={open ? '' : undefined} onKeyDown={onKey} className={cn(wide && 'relative', className)}>
      <div className={cn('group/index relative flex min-w-0 max-w-full items-center gap-1.5', rowClassName)}>
        {title}
        {chevron}
        {/*
          Laid over the title and its ▾, so the heading stays a heading: the name and the ▾ both open the list.
          At least 44 tall on every pointer (a phone's title is shorter than that).
        */}
        <button
          ref={buttonRef}
          type="button"
          data-starmap-index-button
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={label}
          title={label}
          onClick={() => setOpen((was) => !was)}
          className={cn(
            'absolute -inset-x-2 top-1/2 h-[calc(100%+8px)] min-h-11 -translate-y-1/2 cursor-pointer rounded-[var(--corner-card)] border border-solid border-transparent bg-transparent p-0',
            'hover:border-[color:var(--shell136-line-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-expanded:border-[color:var(--shell136-line-strong)]',
          )}
        />
      </div>
      {after}
      <div
        id={panelId}
        ref={panelRef}
        hidden={!open}
        data-starmap-index-panel
        style={room === null ? undefined : { maxHeight: `min(var(${wide ? '--starmap-index-max-height' : '--starmap-index-max-height-phone'}), ${room}px)` }}
        className={cn(
          'starmap-flat absolute top-full z-20 mt-2 overflow-y-auto text-left overscroll-contain rounded-[var(--corner-card)] p-2 text-on-sky',
          wide
            ? cn('w-[var(--starmap-index-width)] max-h-[var(--starmap-index-max-height)]', align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0')
            : 'inset-x-0 max-h-[var(--starmap-index-max-height-phone)]',
        )}
      >
        <h2 className="m-0 px-3 pt-2 pb-1 t-title-3">{t('index138.label', { subject: subjectName })}</h2>
        {sectors.map((sector) => (
          <section key={sector.sector} aria-label={t(sector.nameKey)} className="pb-1">
            <h3 aria-hidden="true" className="m-0 px-3 pt-3 pb-1 t-eyebrow">
              {t(sector.nameKey)}
            </h3>
            <ul className="m-0 flex list-none flex-col p-0">
              {sector.rows.map((row) => {
                const here = row.region.regionId === currentRegionId
                const name = t(row.region.nameKey)
                const share = row.total > 0 ? row.lit / row.total : 0
                return (
                  <li key={row.region.regionId}>
                    <button
                      type="button"
                      data-index-region={row.region.regionId}
                      aria-current={here ? 'true' : undefined}
                      onClick={() => {
                        setOpen(false)
                        onJump?.({ subjectId, regionId: row.region.regionId })
                      }}
                      className={cn(
                        'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[var(--corner-list)] border-0 bg-transparent px-3 py-2 text-left text-on-sky hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring',
                        here && 'bg-[color:var(--shell136-gold-tint)] shadow-[var(--starmap-index-here-ring)]',
                      )}
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className={cn('truncate t-label', here && 'text-type-gold')} title={name}>
                          {name}
                        </span>
                        <span className="truncate t-meta">{t(row.region.constellationNameKey)}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="sr-only">{t('summary.lit', { lit: row.lit, total: row.total })}</span>
                        <span aria-hidden="true">
                          <Fraction done={row.lit} total={row.total} />
                        </span>
                        <span aria-hidden="true" className="block h-1 w-16 overflow-hidden rounded-[var(--corner-pill)] bg-[color:var(--starmap-progress-track)]">
                          <span className="block h-full bg-[color:var(--starmap-progress-fill)]" style={{ width: `${Math.round(share * 100)}%` }} />
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
