/*
 * The selected zone's card (#830): its name, subject, how many of its stars
 * are lit, and how many zones its route has each way. Its place comes from
 * the route's scene, which keeps it off the route; its size is fixed so the
 * scene knows it. Entering the zone (#831) adds its action here.
 *
 * It wears the star map's star card (card 136/137): the flat panel, the
 * eyebrow over the name, the gold progress bar, the round close button.
 */
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ICON } from '@/components/base/sizes'
import type { Rect } from '@/features/learningNetwork/route/routeScene'
import { ROUTE_DOWN, ROUTE_UP } from '@/features/learningNetwork/route/RouteLayer'
import { STATUS_BUTTON } from '@/features/starmap/components/MapShellParts'
import { cn } from '@/lib/utils'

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
  const percent = total > 0 ? Math.round((lit / total) * 100) : 0
  return (
    <section
      data-zone-card
      aria-label={name}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      className="starmap-flat absolute flex flex-col gap-1.5 overflow-hidden rounded-[var(--corner-card)] p-4 text-on-sky"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn('m-0 t-eyebrow', lit > 0 ? 'text-type-gold' : 'text-type-secondary')}>{subject}</p>
          <h2 className="m-0 truncate t-title-2 t-name" title={name}>
            {name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('learningNetwork.route.close')}
          title={t('learningNetwork.route.close')}
          className={cn(STATUS_BUTTON, '-mt-2 -mr-2')}
        >
          <X size={18} strokeWidth={ICON.stroke} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-[var(--corner-pill)] bg-[color:var(--shell136-line-strong)]">
          <span className="block h-full rounded-[var(--corner-pill)] bg-[color:var(--shell136-gold)]" style={{ width: `${percent}%` }} />
        </span>
        <span className="shrink-0 t-meta text-[color:var(--on-sky-text-body)]">{t('learningNetwork.route.lit', { lit, total })}</span>
      </div>
      <p className="m-0 flex flex-wrap gap-x-3 t-meta text-[color:var(--on-sky-text-body)]">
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
