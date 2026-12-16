import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BackButton } from '@/components/common/BackButton'
import { Breadcrumbs } from '@/components/common/Breadcrumbs'
import { LoadingState } from '@/components/common/LoadingState'
import { PageActions } from '@/components/common/PageActions'
import { PageContainer } from '@/components/common/PageContainer'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ChildLearningHistoryList } from '@/components/parent/ChildLearningHistoryList'
import { useChildLearningHistoryQuery } from '@/hooks/parent/useChildLearningHistoryQuery'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { DashboardLayout } from '@/layouts/DashboardLayout'

export function ChildLearningHistoryPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const historyQuery = useChildLearningHistoryQuery(childId)
  // The same query the child page reads, so the name is usually cached already.
  const childName = useChildLearningSummaryQuery(childId).data?.student.name
  // Reached from the child's summary only, so Back stays the summary, on the
  // trail it was opened on (Reports', #411).
  const { root, keep } = useReportsTrail()

  return (
    <DashboardLayout>
      <PageContainer className="p-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Breadcrumbs
            items={[
              root({ label: t('dashboardTitle'), to: '/parent' }),
              { label: childName || t('child'), to: childId ? keep(`/parent/children/${childId}`) : undefined },
              { label: t('summary.learningHistoryLink') },
            ]}
          />
          <PageActions
            secondary={childId && <BackButton label={t('childSummary')} to={keep(`/parent/children/${childId}`)} />}
          />
        </div>
        <div>
          {childName && <p className="text-sm text-muted-foreground">{childName}</p>}
          <h1 className="text-2xl font-semibold">{t('historyTitle')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t('history.description')}</p>
        </div>
        {historyQuery.isLoading && <LoadingState message={t('history.loading')} />}
        {historyQuery.isError && (
          <ParentLoadError message={t('history.loadFailed')} onRetry={() => historyQuery.refetch()} />
        )}
        {historyQuery.data && <ChildLearningHistoryList items={historyQuery.data.items} />}
      </PageContainer>
    </DashboardLayout>
  )
}
