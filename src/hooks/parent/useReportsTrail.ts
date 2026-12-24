import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import type { BreadcrumbItem } from '@/components/common/Breadcrumbs'

/*
 * A child's pages opened from Reports carry `?from=reports` (#411): the bar
 * keeps Reports lit (its manifest entry's `from`) and the breadcrumb, the one
 * way back (#790), starts at Reports. A page opened from Overview, or with no
 * marker, is Overview's; the root is called what that page is titled.
 */
export const FROM_REPORTS = 'reports'
const REPORTS_PATH = '/parent/reports'

/** `path`, marked as opened from Reports. */
export function fromReports(path: string) {
  return `${path}?from=${FROM_REPORTS}`
}

export function useReportsTrail() {
  const { t } = useTranslation('parent')
  const [params] = useSearchParams()
  const onTrail = params.get('from') === FROM_REPORTS
  const root: BreadcrumbItem = onTrail
    ? { label: t('reports.title'), to: REPORTS_PATH }
    : { label: t('dashboardTitle'), to: '/parent' }
  return {
    /** The breadcrumb's first item: Reports, or the Overview. */
    root,
    /** A link to another of the child's pages, kept on the trail. */
    keep: (path: string) => (onTrail ? fromReports(path) : path),
  }
}
