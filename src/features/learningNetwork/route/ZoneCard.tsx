/*
 * The selected zone's card (#830): its name, subject, how many of its stars
 * are lit, and how many zones its route has each way. Its place comes from
 * the route's scene, which keeps it off the route; its size is fixed so the
 * scene knows it. Entering the zone (#831) adds its action here.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Rect } from '@/features/learningNetwork/route/routeScene'
import { ROUTE_DOWN, ROUTE_UP } from '@/features/learningNetwork/route/RouteLayer'

type Props = {
  rect: Rect
  name: string
  subject: string
  lit: number
  total: number
  upCount: number
  downCount: number
  onClose: () => void
  /** Room for what the card can do (entering the zone, #831). */
  children?: ReactNode
}

export function ZoneCard({ rect, name, subject, lit, total, upCount, downCount, onClose, children }: Props) {
  const { t } = useTranslation('starmap')
  return (
    <section
      data-zone-card
      aria-label={name}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      className="absolute flex flex-col gap-1 overflow-hidden rounded-2xl border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)] p-3 text-[color:var(--on-sky-text)] shadow-lg"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[12px] text-[color:var(--on-sky-text-body)]">{subject}</p>
          <h2 className="m-0 truncate text-[16px] font-semibold" title={name}>
            {name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('learningNetwork.route.close')}
          title={t('learningNetwork.route.close')}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-[18px] text-[color:var(--on-sky-text-body)]"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]">{t('learningNetwork.route.lit', { lit, total })}</p>
      <p className="m-0 flex flex-wrap gap-x-3 text-[13px] text-[color:var(--on-sky-text-body)]">
        <span>
          <span aria-hidden="true" style={{ color: ROUTE_UP }}>
            ━{' '}
          </span>
          {t('learningNetwork.route.comesFrom', { count: upCount })}
        </span>
        <span>
          <span aria-hidden="true" style={{ color: ROUTE_DOWN }}>
            ➝{' '}
          </span>
          {t('learningNetwork.route.leadsTo', { count: downCount })}
        </span>
      </p>
      {children}
    </section>
  )
}
