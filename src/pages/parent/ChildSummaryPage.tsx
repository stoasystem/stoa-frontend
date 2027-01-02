import { FileText, History, ListChecks, Settings, Star } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { LoadingState } from '@/components/common/LoadingState'
import { ActivityRow } from '@/components/parent/ActivityRow'
import { ChildProgressGroups } from '@/components/parent/ChildProgressGroups'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { GroupStats } from '@/components/parent/rowText'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useChildVoiceQuestionsQuery } from '@/hooks/parent/useChildVoiceQuestions'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { getGradeLabel } from '@/lib/displayLabels'
import { formatDayAndMonth } from '@/lib/formatDateTime'
import type { ChildLearningSummary } from '@/types/parent'

/*
 * One child, for their parent: the week's figures, then what the child's own
 * home shows them (stars per subject, the last weeks, the latest stars), what
 * they did last, and the way to everything else, each on its own page (#790).
 * The progress is a read of its own, so the week never waits for it; the weak
 * topics' read is as slow as the summary's and belongs to Topics and stars.
 */
export function ChildSummaryPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const summaryQuery = useChildLearningSummaryQuery(childId)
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
          <ChildProgressGroups childId={summary.student.id} />
          <LatestActivity summary={summary} />
          <ChildPages summary={summary} />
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

/** How many of the summary's entries stand here; the rest are the learning history's. */
const LATEST_SHOWN = 3

function LatestActivity({ summary }: { summary: ChildLearningSummary }) {
  const { t } = useTranslation('parent')
  const latest = summary.recentActivity.slice(0, LATEST_SHOWN)
  if (latest.length === 0) return null
  return (
    <div data-latest-activity>
      <Group title={t('learning.latestActivity')}>
        {latest.map((activity) => (
          <ActivityRow key={`${activity.type}-${activity.id}-${activity.createdAt}`} activity={activity} />
        ))}
      </Group>
    </div>
  )
}

/**
 * The child's other pages, each under the name it has there. The line under a
 * name comes from what this page has already read; with nothing to say, there
 * is none.
 */
function ChildPages({ summary }: { summary: ChildLearningSummary }) {
  const { t } = useTranslation('parent')
  // Opened from Reports, the child's other pages are still Reports' (#411).
  const { keep } = useReportsTrail()
  const childId = summary.student.id
  const page = (name: string) => keep(`/parent/children/${childId}/${name}`)

  const topics = summary.weakTopics.length
  const latest = summary.recentActivity[0]?.createdAt
  // Read on the settings page only; known here once a parent has been there.
  const voice = useChildVoiceQuestionsQuery(childId, { enabled: false }).data

  return (
    <Group>
      <Row
        to={page('report')}
        leading={{ kind: 'icon', icon: FileText, tone: 'accent' }}
        title={t('weeklyReport')}
      />
      <Row
        to={page('topics')}
        leading={{ kind: 'icon', icon: Star }}
        title={t('topics.title')}
        subtitle={topics > 0 ? t('topics.weakCount', { count: topics }) : undefined}
      />
      <Row
        to={page('history')}
        leading={{ kind: 'icon', icon: History }}
        title={t('history.title')}
        subtitle={latest ? t('history.latest', { date: formatDayAndMonth(latest) }) : undefined}
      />
      <Row
        to={page('progress')}
        leading={{ kind: 'icon', icon: ListChecks }}
        title={t('progress.title')}
      />
      <Row
        to={page('settings')}
        leading={{ kind: 'icon', icon: Settings }}
        title={t('settings.title')}
        subtitle={voice ? t(voice.allowed ? 'settings.voiceOn' : 'settings.voiceOff') : t('voiceQuestions.title')}
      />
    </Group>
  )
}
