import { ErrorState } from '@/components/common/ErrorState'
import { RetryButton, type RetryableQuery } from '@/components/common/LoadError'

/*
 * An administrator's page whose one read failed, so there is nothing else to
 * show (#981): what failed and "Try again", without Murmi or "it is not your
 * fault". A part of a page that failed while the rest stands uses `LoadError`.
 */
export function AdminPageError({ title, message, query }: { title?: string; message: string; query: RetryableQuery }) {
  return <ErrorState title={title} message={message} murmi={false} reassure={false} action={<RetryButton query={query} />} />
}
