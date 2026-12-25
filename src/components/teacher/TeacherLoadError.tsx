import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base/Button'

/**
 * A read that failed on a teacher's page: what could not be loaded, and "Try
 * again" beside it. `ErrorState` fills a whole page; this stands above what
 * is still on screen as well (#331).
 */
export function TeacherLoadError({
  message,
  query,
}: {
  message: string
  query: { refetch: () => unknown; isFetching: boolean }
}) {
  const { t } = useTranslation('common')
  return (
    <div data-load-error className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="alert" className="m-0 text-sm text-destructive">
        {message}
      </p>
      <Button variant="tinted" size="small" disabled={query.isFetching} onClick={() => void query.refetch()}>
        {t('actions.tryAgain')}
      </Button>
    </div>
  )
}
