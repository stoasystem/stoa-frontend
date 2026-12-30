import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base/Button'

/** The query a failed read came from: enough to read it again. */
export type RetryableQuery = { refetch: () => unknown; isFetching: boolean }

/** "Try again": reads `query` again, and waits while it does. */
export function RetryButton({ query }: { query: RetryableQuery }) {
  const { t } = useTranslation('common')
  return (
    <Button variant="tinted" size="small" disabled={query.isFetching} onClick={() => void query.refetch()} data-load-retry>
      {t('actions.tryAgain')}
    </Button>
  )
}

/**
 * A read that failed in one part of a page: what could not be loaded, and
 * "Try again" beside it. `ErrorState` fills a whole page; this stands above
 * what is still on screen as well (#331). First the teacher's pages', now the
 * administrator's too (#981).
 */
export function LoadError({ message, query }: { message: string; query: RetryableQuery }) {
  return (
    <div data-load-error className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="alert" className="m-0 text-sm text-destructive">
        {message}
      </p>
      <RetryButton query={query} />
    </div>
  )
}
