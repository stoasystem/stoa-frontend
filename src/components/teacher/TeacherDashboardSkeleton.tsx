import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/common/Skeleton'
import { Card, CardContent } from '@/components/ui/card'

type TeacherDashboardSkeletonProps = {
  showHeader?: boolean
  /** What a screen reader hears; "Loading dashboard" where the page is not one. */
  label?: string
}

export function TeacherDashboardSkeleton({ showHeader = true, label }: TeacherDashboardSkeletonProps) {
  const { t } = useTranslation('common')
  const loading = label ?? t('a11y.loadingDashboard')
  return (
    <div className="space-y-6" role="status" aria-label={loading}>
      {showHeader && (
        <div className="space-y-3">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
      )}
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <Card key={index}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-6 w-24 rounded-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <span className="sr-only">{loading}</span>
    </div>
  )
}
