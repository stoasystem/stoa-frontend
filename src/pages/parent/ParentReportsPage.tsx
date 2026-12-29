import { useTranslation } from 'react-i18next'
// CalendarDays goes back into this import with the monthly report row below.
import { FileText, ListChecks, UserRound } from 'lucide-react'
import { Group, Row } from '@/components/base'
import { NoLinkedChildrenNotice } from '@/components/parent/NoLinkedChildrenNotice'
import { ParentDashboardSkeleton } from '@/components/parent/ParentDashboardSkeleton'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { useParentChildrenQuery } from '@/hooks/parent/useParentChildrenQuery'
import { fromReports } from '@/hooks/parent/useReportsTrail'
import { getGradeLabel, getSubjectLabel } from '@/lib/displayLabels'
import type { ParentChild } from '@/types/parent'

/*
 * Parent board, Reports (#52): one grouped list per child whose rows open that
 * child's summary, weekly report and practice, each under the name its page
 * has (#790). The monthly report has no route yet, so it has no row. Each row
 * says it was opened from here (`?from=reports`, #411), so the page it opens
 * keeps Reports lit and leads back here.
 */
export function ParentReportsPage() {
  const { t } = useTranslation('parent')
  const childrenQuery = useParentChildrenQuery()
  const children = childrenQuery.data?.items ?? []

  return (
    <ParentPage title={t('reports.title')} description={t('reports.description')}>
      {childrenQuery.isLoading && <ParentDashboardSkeleton showHeader={false} rows={3} />}
      {childrenQuery.isError && (
        <ParentLoadError message={t('loadChildrenFailed')} onRetry={() => childrenQuery.refetch()} />
      )}
      {childrenQuery.data && children.length === 0 && (
        <NoLinkedChildrenNotice headline={t('reports.noChildren')} />
      )}
      {children.map((child) => (
        <ChildReports child={child} key={child.id} />
      ))}
    </ParentPage>
  )
}

function ChildReports({ child }: { child: ParentChild }) {
  const { t } = useTranslation('parent')
  // The profile stores subject ids; the rest of the app says Mathematik.
  const subjects = child.subjects
    .map((subject) => getSubjectLabel(subject, t))
    .filter(Boolean)
    .join(', ')
  const about = `${getGradeLabel(child.grade, t) ?? t('reports.gradeNotSet')} · ${subjects || t('reports.noSubjects')}`

  return (
    <Group title={t('reports.childReports', { name: child.name })}>
      <Row
        to={fromReports(`/parent/children/${child.id}`)}
        leading={{ kind: 'icon', icon: UserRound, tone: 'accent' }}
        title={t('childSummary')}
        subtitle={about}
        subtitleLines={2}
      />
      <Row
        to={fromReports(`/parent/children/${child.id}/report`)}
        leading={{ kind: 'icon', icon: FileText }}
        title={t('weeklyReport')}
        subtitle={t('reports.weeklyLinkDescription')}
        subtitleLines={2}
      />
      {/* The practice page had no way in (#256). */}
      <Row
        to={fromReports(`/parent/children/${child.id}/progress`)}
        leading={{ kind: 'icon', icon: ListChecks }}
        title={t('progress.title')}
        subtitle={t('reports.progressLinkDescription')}
      />
      {/*
        * The monthly report row comes back when /parent/children/:id/monthly-report
        * is a registered route; until then it would open the 404 page (#78 review).
      <Row
        to={`/parent/children/${child.id}/monthly-report`}
        leading={{ kind: 'icon', icon: CalendarDays }}
        title={t('monthlyReport')}
        subtitle={t('reports.monthlyLinkDescription')}
      />
      */}
    </Group>
  )
}
