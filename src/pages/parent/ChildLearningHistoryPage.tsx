import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '@/components/common/LoadingState'
import { ChildLearningHistoryList } from '@/components/parent/ChildLearningHistoryList'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { useChildLearningHistoryQuery } from '@/hooks/parent/useChildLearningHistoryQuery'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'

export function ChildLearningHistoryPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const historyQuery = useChildLearningHistoryQuery(childId)
  // The same query the child page reads, so the name is usually cached already.
  const childName = useChildLearningSummaryQuery(childId).data?.student.name
  // The child's page stays on the trail this one was opened on (Reports', #411).
  const { keep } = useReportsTrail()

  return (
    <ParentPage
      title={childName ? t('history.titleFor', { name: childName }) : t('history.title')}
      description={t('history.description')}
      trail={[
        { label: childName || t('child'), to: childId ? keep(`/parent/children/${childId}`) : undefined },
        { label: t('history.title') },
      ]}
    >
      {historyQuery.isLoading && <LoadingState message={t('history.loading')} />}
      {historyQuery.isError && (
        <ParentLoadError message={t('history.loadFailed')} onRetry={() => historyQuery.refetch()} />
      )}
      {historyQuery.data && <ChildLearningHistoryList items={historyQuery.data.items} />}
    </ParentPage>
  )
}
