/*
 * 卡 138 D：当前学科的星座列表。搜索旁的按钮展开、再点或 Esc 收起，按分区列出每座的名字、
 * 星座名、已点亮/总数与进度条，当前那座高亮；点一项交给 onJump 跳到那座。
 * 宽屏是按钮下方的面板，手机是页头下方的全宽面板。
 */
import { ChevronDown, ListTree } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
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
  triggerClassName?: string
}

type Sector = { sector: string; nameKey: string; rows: RegionProgress[] }

/** 按分区分组，组与组内都保持重组表顺序；没有星的区不列。 */
export function indexSectors(map: Pick<StarMap, 'stars'>, subjectId: string): Sector[] {
  const sectors: Sector[] = []
  for (const row of subjectRegionProgress(map, subjectId)) {
    if (row.total === 0) continue
    const last = sectors[sectors.length - 1]
    if (last && last.sector === row.region.sector) last.rows.push(row)
    else sectors.push({ sector: row.region.sector, nameKey: row.region.sectorNameKey, rows: [row] })
  }
  return sectors
}

export function ConstellationIndex({ map, subjectId, subjectName, wide, currentRegionId, onJump, triggerClassName }: ConstellationIndexProps) {
  const { t } = useTranslation('starmap')
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const sectors = useMemo(() => indexSectors(map, subjectId), [map, subjectId])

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

  if (sectors.length === 0) return null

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

  return (
    <div ref={rootRef} data-starmap-index onKeyDown={onKey} className={cn(wide && 'relative')}>
      <button
        ref={buttonRef}
        type="button"
        data-starmap-index-button
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={wide ? undefined : t('index138.open')}
        title={wide ? undefined : t('index138.open')}
        onClick={() => setOpen((was) => !was)}
        className={cn(triggerClassName, wide && 'h-10 w-auto gap-2 px-4', open && 'bg-[color:var(--shell136-chip)]')}
      >
        <ListTree size={18} strokeWidth={1.8} aria-hidden="true" />
        {wide && (
          <>
            <span className="t-label text-[14px] leading-5 font-medium text-[color:var(--on-sky-plain)]">{t('index138.open')}</span>
            <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
          </>
        )}
      </button>
      <div
        id={panelId}
        hidden={!open}
        data-starmap-index-panel
        className={cn(
          'starmap-flat absolute top-full z-20 mt-2 overflow-y-auto overscroll-contain rounded-[var(--corner-card)] p-2 text-on-sky',
          wide ? 'right-0 w-[var(--starmap-index-width)] max-h-[var(--starmap-index-max-height)]' : 'inset-x-0 max-h-[var(--starmap-index-max-height-phone)]',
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
