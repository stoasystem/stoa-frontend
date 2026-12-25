import type { TFunction } from 'i18next'
import { FileText, History, ListChecks } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { LoadingState } from '@/components/common/LoadingState'
import { LearningProfileSignals } from '@/components/learning/LearningProfileSignals'
import { ActivityRow } from '@/components/parent/ActivityRow'
import { ChildStarAnswersCard } from '@/components/parent/ChildStarAnswersCard'
import { ChildVoiceQuestionsCard } from '@/components/parent/ChildVoiceQuestionsCard'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { GroupStats, GroupText } from '@/components/parent/rowText'
import { useChildLearningProfileQuery } from '@/hooks/parent/useChildLearningProfileQuery'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { getGradeLabel, getSubjectLabel, getTopicLabel } from '@/lib/displayLabels'
import type { ChildLearningSummary } from '@/types/parent'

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
 * One child, for their parent (#790): the week's figures, the way to the
 * child's three other pages, their subjects and weak topics, what they did
 * last, what they got right by star, and the one setting a parent has here.
 */
export function ChildSummaryPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const summaryQuery = useChildLearningSummaryQuery(childId)
  const learningProfileQuery = useChildLearningProfileQuery(childId)
  const summary = summaryQuery.data

  return (
    <ParentPage
      // The page keeps a heading while the child loads or fails to (#339).
      title={summary?.student.name ?? t('childSummary')}
      description={summary ? (getGradeLabel(summary.student.grade, t) ?? t('reports.gradeNotSet')) : undefined}
      trail={[{ label: summary?.student.name ?? t('childSummary') }]}
    >
      {summaryQuery.isLoading && <LoadingState message={t('summary.loading')} />}
      {summaryQuery.isError && (
        <ParentLoadError message={t('summary.loadFailed')} onRetry={() => summaryQuery.refetch()} />
      )}
      {summary && (
        <>
          <WeekFigures summary={summary} />
          <ChildPages childId={summary.student.id} />
          {/* The profile's topics carry a subject and a date; the summary's own
            * list is drawn only when the profile has none, so nothing is said twice. */}
          <LearningProfileSignals
            profile={learningProfileQuery.data}
            isLoading={learningProfileQuery.isLoading}
            isError={learningProfileQuery.isError}
            otherWeakTopics={[...new Set(summary.weakTopics.map((value) => readableTopic(value, t)).filter(Boolean))]}
          />
          <Group title={t('summary.recentActivity')}>
            {summary.recentActivity.length === 0 && <GroupText>{t('summary.noRecentActivity')}</GroupText>}
            {summary.recentActivity.map((activity) => (
              <ActivityRow key={activity.id} activity={activity} />
            ))}
          </Group>
          {/* After what is short and changes weekly: this list grows with every star. */}
          <ChildStarAnswersCard starAnswers={summary.starAnswers} />
          {/* The child's settings (#697): asking by voice, off until a parent allows it. */}
          {childId && <ChildVoiceQuestionsCard childId={childId} childName={summary.student.name} />}
        </>
      )}
    </ParentPage>
  )
}

function WeekFigures({ summary }: { summary: ChildLearningSummary }) {
  const { t } = useTranslation('parent')
  return (
    <Group title={t('summary.thisWeek')}>
      <div data-week-stats>
        <GroupStats
          items={[
            { key: 'questions', value: summary.questionsAskedThisWeek, label: t('summary.questionsAsked') },
            { key: 'ai', value: summary.aiResolvedThisWeek, label: t('summary.aiResolved') },
            { key: 'practice', value: summary.practiceLessonsCompletedThisWeek, label: t('summary.practiceCompleted') },
            { key: 'teacher', value: summary.teacherHelpRequestsThisWeek, label: t('summary.teacherHelp') },
          ]}
        />
      </div>
    </Group>
  )
}

/** The child's other pages, each under the name it has there. */
function ChildPages({ childId }: { childId: string }) {
  const { t } = useTranslation('parent')
  // Opened from Reports, the child's other pages are still Reports' (#411).
  const { keep } = useReportsTrail()
  return (
    <Group>
      <Row
        to={keep(`/parent/children/${childId}/report`)}
        leading={{ kind: 'icon', icon: FileText, tone: 'accent' }}
        title={t('weeklyReport')}
      />
      <Row
        to={keep(`/parent/children/${childId}/history`)}
        leading={{ kind: 'icon', icon: History }}
        title={t('history.title')}
      />
      <Row
        to={keep(`/parent/children/${childId}/progress`)}
        leading={{ kind: 'icon', icon: ListChecks }}
        title={t('progress.title')}
      />
    </Group>
  )
}
