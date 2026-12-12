import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/common/Skeleton'
import { ROW } from '@/components/base/sizes'

type ParentDashboardSkeletonProps = {
  showHeader?: boolean
  /** How many child rows to hold the place of. */
  rows?: number
}

/*
 * The Overview while the children load, in the shape they arrive in (#790):
 * one column, a group header and a grouped list of avatar rows -- not the
 * old three-column card grid, which jumped to a single column on load.
 */
export function ParentDashboardSkeleton({ showHeader = true, rows = 2 }: ParentDashboardSkeletonProps) {
  const { t } = useTranslation('common')
  return (
    <div className="space-y-6" role="status" aria-label={t('a11y.loadingDashboard')} data-parent-dashboard-skeleton>
      {showHeader && (
        <div className="space-y-3">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
      )}
      <div className="flex flex-col">
        <div style={{ padding: '0 16px 8px' }}>
          <Skeleton className="h-3 w-24" />
        </div>
        <div
          className="flex flex-col overflow-hidden border border-[color:var(--card-border)] bg-surface [&>*+*]:border-t [&>*+*]:border-hairline"
          style={{ borderRadius: ROW.groupRadius }}
        >
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 px-4" style={{ minHeight: ROW.avatar }} data-skeleton-row>
              <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">{t('a11y.loadingDashboard')}</span>
    </div>
  )
}
