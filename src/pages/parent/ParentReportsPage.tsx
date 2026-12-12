import { useTranslation } from 'react-i18next'
// CalendarDays goes back into this import with the monthly report row below.
import { FileText, ListChecks, UserRound } from 'lucide-react'
import { Group, Row, Stats } from '@/components/base'
import { PageContainer } from '@/components/common/PageContainer'
import { PageHeader } from '@/components/common/PageHeader'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { NoLinkedChildrenNotice } from '@/components/parent/NoLinkedChildrenNotice'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { useParentChildrenQuery } from '@/hooks/parent/useParentChildrenQuery'
import { fromReports } from '@/hooks/parent/useReportsTrail'
import { getGradeLabel, getSubjectLabel } from '@/lib/displayLabels'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import type { ParentChild } from '@/types/parent'

/*
 * Parent board, Reports (#52): the figures under the title, then one grouped
 * list per child whose rows open that child's summary and weekly report. The
 * monthly report has no route yet, so it has no row. Each row says it was
 * opened from here (`?from=reports`, #411), so the page it opens keeps
 * Reports lit and leads back here.
 */
export function ParentReportsPage() {
  const { t } = useTranslation('parent')
  const childrenQuery = useParentChildrenQuery()
  const children = childrenQuery.data?.items ?? []

  return (
    <DashboardLayout>
      <PageContainer className="max-w-[880px] space-y-6 p-0">
        <PageHeader eyebrow={t('reports.eyebrow')} title={t('reports.title')} description={t('reports.description')} />

        {/* The count only once the children have loaded: while loading and after
          * an error it would be a confident "0" above the skeleton or the error (#256). */}
        {childrenQuery.data && (
          <Stats
            items={[
              { key: 'children', value: children.length, label: t('reports.children') },
              // `Stats` is a row of figures. The weekly-report item put the word
              // "Ready" where a figure goes, so it read as "0 / Children" beside
              // a broken value; every child's weekly report is a row below.
              // { key: 'weekly', value: t('reports.weeklyReportsValue'), label: t('reports.weeklyReports') },
              // Monthly trends come back with the monthly report's route (see ChildReports).
              // { key: 'monthly', value: t('reports.monthlyTrendsValue'), label: t('reports.monthlyTrends') },
            ]}
          />
        )}

        <section className="space-y-4">
          {/* The line telling a parent to open a report only makes sense once
            * there is one: with no linked child it stood directly above the
            * line saying there is no linked child. */}
          {children.length > 0 && (
            <p className="m-0 text-[15px] leading-[1.45] text-caption">{t('reports.studentReportsDescription')}</p>
          )}
          {childrenQuery.isLoading && <PageSkeleton rows={3} />}
          {childrenQuery.isError && (
            <ParentLoadError message={t('loadChildrenFailed')} onRetry={() => childrenQuery.refetch()} />
          )}
          {childrenQuery.data && children.length === 0 && (
            <NoLinkedChildrenNotice headline={t('reports.noChildren')} />
          )}
          {children.map((child) => (
            <ChildReports child={child} key={child.id} />
          ))}
        </section>
      </PageContainer>
    </DashboardLayout>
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
        title={t('reports.summary')}
        subtitle={about}
      />
      <Row
        to={fromReports(`/parent/children/${child.id}/report`)}
        leading={{ kind: 'icon', icon: FileText }}
        title={t('weeklyReport')}
        subtitle={t('reports.weeklyLinkDescription')}
      />
      {/* The progress page had no way in (#256). */}
      <Row
        to={fromReports(`/parent/children/${child.id}/progress`)}
        leading={{ kind: 'icon', icon: ListChecks }}
        title={t('reports.progressLink')}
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
