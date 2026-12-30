import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'

/*
 * What a parent page says when its read fails (#790): the page's own words
 * and a button that reads it again. Every parent page used to end at the
 * sentence, so the only way to try again was to reload the whole app.
 */
export function ParentLoadError({
  title,
  message,
  onRetry,
}: {
  title?: string
  message: string
  onRetry: () => unknown
}) {
  const { t } = useTranslation('common')
  return (
    <ErrorState
      title={title}
      message={message}
      action={
        <Button type="button" variant="outline" size="sm" onClick={() => void onRetry()} data-parent-retry>
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          {t('actions.tryAgain')}
        </Button>
      }
    />
  )
}
