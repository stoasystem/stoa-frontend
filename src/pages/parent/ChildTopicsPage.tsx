import type { TFunction } from 'i18next'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '@/components/common/LoadingState'
import { LearningProfileSignals } from '@/components/learning/LearningProfileSignals'
import { ChildStarAnswersCard } from '@/components/parent/ChildStarAnswersCard'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { useChildLearningProfileQuery } from '@/hooks/parent/useChildLearningProfileQuery'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { getSubjectLabel, getTopicLabel } from '@/lib/displayLabels'

/**
 * A weak topic as a parent reads it. The summary's list mixes topic ids,
 * subject ids and free-text knowledge points ("linear-equations", "math",
 * "Brüche"); a subject reads as its name, an id as words, prose as sent (#339).
 */
function readableTopic(value: string, t: TFunction) {
  const subject = getSubjectLabel(value, t)
  if (subject) return subject
  if (/\s/.test(value.trim())) return value.trim()
  return getTopicLabel(value, t)
}

/*
 * What a child finds hard, what they asked about and what they got right by
 * star (#790): once most of the length of the child's own page, which now
 * leads here.
 */
export function ChildTopicsPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const summaryQuery = useChildLearningSummaryQuery(childId)
  const profileQuery = useChildLearningProfileQuery(childId)
  const summary = summaryQuery.data
  const childName = summary?.student.name
  // The child's page stays on the trail this one was opened on (Reports', #411).
  const { keep } = useReportsTrail()

  return (
    <ParentPage
      title={childName ? t('topics.titleFor', { name: childName }) : t('topics.title')}
      description={t('topics.description')}
      trail={[
        { label: childName || t('child'), to: childId ? keep(`/parent/children/${childId}`) : undefined },
        { label: t('topics.title') },
      ]}
    >
      {summaryQuery.isLoading && <LoadingState message={t('topics.loading')} />}
      {summaryQuery.isError && (
        <ParentLoadError message={t('topics.loadFailed')} onRetry={() => summaryQuery.refetch()} />
      )}
      {summary && (
        <>
          {/* The profile's topics carry a subject and a date; the summary's own
            * list is drawn only when the profile has none, so nothing is said twice. */}
          <LearningProfileSignals
            profile={profileQuery.data}
            isLoading={profileQuery.isLoading}
            isError={profileQuery.isError}
            onRetry={() => profileQuery.refetch()}
            otherWeakTopics={[...new Set(summary.weakTopics.map((value) => readableTopic(value, t)).filter(Boolean))]}
          />
          {/* Last: this list grows with every star. */}
          <ChildStarAnswersCard starAnswers={summary.starAnswers} />
        </>
      )}
    </ParentPage>
  )
}
