import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '@/components/common/LoadingState'
import { ChildVoiceQuestionsCard } from '@/components/parent/ChildVoiceQuestionsCard'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'

/** What a parent decides for one child (#790): asking by voice, off until it is allowed (#697). */
export function ChildSettingsPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  // The switch names the child, so it waits for the name: cached when opened from the child's page.
  const summaryQuery = useChildLearningSummaryQuery(childId)
  const childName = summaryQuery.data?.student.name
  // The child's page stays on the trail this one was opened on (Reports', #411).
  const { keep } = useReportsTrail()

  return (
    <ParentPage
      title={childName ? t('settings.titleFor', { name: childName }) : t('settings.title')}
      description={t('settings.description')}
      trail={[
        { label: childName || t('child'), to: childId ? keep(`/parent/children/${childId}`) : undefined },
        { label: t('settings.title') },
      ]}
    >
      {summaryQuery.isLoading && <LoadingState message={t('settings.loading')} />}
      {summaryQuery.isError && !summaryQuery.data && (
        <ParentLoadError message={t('settings.loadFailed')} onRetry={() => summaryQuery.refetch()} />
      )}
      {childId && summaryQuery.data && (
        <ChildVoiceQuestionsCard childId={childId} childName={summaryQuery.data.student.name} />
      )}
    </ParentPage>
  )
}
