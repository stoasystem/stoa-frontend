import { FileText, History, ListChecks, Settings, Star } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { LoadingState } from '@/components/common/LoadingState'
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
 * One child, for their parent (#790), on one screen: the week's figures and
 * the way to everything else, each on its own page. It reads the summary and
 * nothing more; the subjects' read is as slow and belongs to Topics and stars.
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
  const stars = summary.starAnswers?.length ?? 0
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
        subtitle={
          [topics > 0 && t('topics.weakCount', { count: topics }), stars > 0 && t('topics.starCount', { count: stars })]
            .filter(Boolean)
            .join(' · ') || undefined
        }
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
