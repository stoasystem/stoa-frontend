import { useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Group, Pill, Row } from '@/components/base'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { Caption, GroupStats, GroupText, Wrapped } from '@/components/parent/rowText'
// Card 007 (frozen): import { UpgradePromptCard } from '@/components/parent/UpgradePromptCard'
import { Button } from '@/components/ui/button'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useChildReportForWeekQuery, useChildReportQuery } from '@/hooks/parent/useChildReportQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { formatDate, formatDateTime } from '@/lib/formatDateTime'
import { trackEvent } from '@/services/analytics/analyticsClient'
import type { ParentChildReportDetail } from '@/types/parentReport'

export function ChildReportPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const [params] = useSearchParams()
  // `?week=YYYY-MM-DD` opens an earlier week (#790); without it, the latest.
  const week = weekParam(params.get('week'))
  const latestQuery = useChildReportQuery(childId)
  const weekQuery = useChildReportForWeekQuery(childId, week)
  const reportQuery = week ? weekQuery : latestQuery
  const reportState = reportQuery.data
  const report = reportState?.report
  const latestWeek = weekParam(latestQuery.data?.report?.weekStart)
  // The week on screen: the report's own, or the one asked for when it has none.
  const shownWeek = weekParam(report?.weekStart) ?? week
  // The same query the child page reads, so the name is usually cached already.
  const childName = useChildLearningSummaryQuery(childId).data?.student.name
  // A pending or failed report carries placeholder zeros and empty lists, and an
  // email that was never due; only a finished report has results to show (#338).
  const isReady = reportState?.status === 'available'
  // The child's page stays on the trail this one was opened on (Reports', #411).
  const { keep } = useReportsTrail()

  useEffect(() => {
    if (!report) return

    trackEvent('parent_report_viewed', {
      childId: report.studentId,
      reportId: report.reportId,
      periodLabel: report.weekStart,
    })
  }, [report])

  return (
    <ParentPage
      title={childName ? t('report.titleFor', { name: childName }) : t('weeklyReport')}
      trail={[
        { label: childName || t('child'), to: childId ? keep(`/parent/children/${childId}`) : undefined },
        { label: t('weeklyReport') },
      ]}
    >
      {/*
        * The monthly report button comes back when /parent/children/:id/monthly-report
        * is a registered route; until then it would open the 404 page (#25).
        * <Button asChild><Link to={`/parent/children/${childId}/monthly-report`}>{t('monthlyReport')}</Link></Button>
      */}
      {/* The week is said here and nowhere else on the page (#790). */}
      {shownWeek && (
        <WeekSwitcher week={shownWeek} latestWeek={latestWeek} params={params} />
      )}
      {reportQuery.isLoading && <PageSkeleton rows={4} header={false} />}
      {reportQuery.isError && (
        <ParentLoadError message={t('loadReportFailed')} onRetry={() => reportQuery.refetch()} />
      )}
      {reportState?.status === 'missing' && (
        <Group>
          <GroupText>
            {/* The backend's `message` is English whatever the reader's language (#254). */}
            {week
              ? t('report.noReportForWeek', { week: formatWeekRange(week, addDays(week, 6)) })
              : t('report.noReportBody')}
          </GroupText>
        </Group>
      )}
      {(reportState?.status === 'pending' || reportState?.status === 'failed') && report && (
        <UnfinishedReport report={report} failed={reportState.status === 'failed'} />
      )}
      {isReady && report && <FinishedReport report={report} />}
    </ParentPage>
  )
}

/** A report still being made, or one that could not be: its state and what there is to say, no figures (#338). */
function UnfinishedReport({ report, failed }: { report: ParentChildReportDetail; failed: boolean }) {
  const { t } = useTranslation('parent')
  return (
    <Group>
      <GroupText className="space-y-2">
        <Pill tone={failed ? 'danger' : 'gold'}>{t(failed ? 'report.status.failed' : 'report.status.pending')}</Pill>
        <p className="m-0 text-ink">
          {report.summary || t(failed ? 'report.summaryUnavailable' : 'report.summaryFallback')}
        </p>
        <p className="m-0">{t(failed ? 'report.failedNote' : 'report.pendingNote')}</p>
      </GroupText>
    </Group>
  )
}

/*
 * A finished report on one level (#790): what the week was like, its figures,
 * the weak topics, the recommendations, then any notes. When it was made and
 * whether it went out by email is one small line; the report's id is the
 * system's, not the family's, and is not shown.
 */
function FinishedReport({ report }: { report: ParentChildReportDetail }) {
  const { t } = useTranslation('parent')
  const weakTopics = getWeakTopics(report)
  const recommendations = getRecommendations(report)
  const strengths = report.strengths ?? []
  const hasNotes = strengths.length > 0 || Boolean(report.teacherNote) || report.emailStatus === 'failed'

  return (
    <>
      <div className="space-y-2">
        <Group>
          <GroupText className="text-ink">{report.summary || t('report.summaryFallback')}</GroupText>
          {/* Every figure the report carries, the AI answers and the mistakes included (#790). */}
          <div data-report-stats>
            <GroupStats
              items={[
                { key: 'questions', value: report.stats?.questionsAsked ?? report.usageCount, label: t('report.questions') },
                { key: 'ai', value: report.stats?.aiResolved ?? report.aiResolved, label: t('report.aiResolved') },
                { key: 'practice', value: report.stats?.practiceLessonsCompleted ?? 0, label: t('report.practice') },
                { key: 'teacher', value: report.stats?.teacherHelpRequests ?? report.teacherResolved, label: t('report.teacherHelp') },
                { key: 'mistakes', value: report.stats?.mistakesLogged ?? 0, label: t('report.mistakesLogged') },
              ]}
            />
          </div>
        </Group>
        <Caption>
          <span>{t('report.generated')}</span>{' '}
          <span>{report.generatedAt ? formatDateTime(report.generatedAt) : t('report.generatedPending')}</span>
          {report.emailStatus && (
            <>
              {' · '}
              <span>{formatEmailStatus(report.emailStatus, t)}</span>
            </>
          )}
        </Caption>
      </div>
      <Group title={t('report.weakTopics')}>
        {weakTopics.length === 0 && <GroupText>{t('report.noWeakTopics')}</GroupText>}
        {weakTopics.map((topic) => (
          <Row
            key={topic.topic}
            title={<Wrapped>{topic.topic}</Wrapped>}
            subtitle={topic.note ? <Wrapped>{topic.note}</Wrapped> : undefined}
          />
        ))}
      </Group>
      <Group title={t('report.recommendations')}>
        {recommendations.length === 0 && <GroupText>{t('report.noRecommendations')}</GroupText>}
        {recommendations.map((recommendation) => (
          <Row key={recommendation} title={<Wrapped className="font-normal">{recommendation}</Wrapped>} />
        ))}
      </Group>
      {hasNotes && (
        <Group title={t('report.notesTitle')}>
          {strengths.map((strength) => (
            <Row key={strength} title={<Wrapped className="font-normal">{strength}</Wrapped>} />
          ))}
          {report.teacherNote && <Row title={<Wrapped className="font-normal">{report.teacherNote}</Wrapped>} />}
          {report.emailStatus === 'failed' && (
            <Row title={<Wrapped className="font-normal">{t('report.emailFailedNote')}</Wrapped>} />
          )}
        </Group>
      )}
    </>
  )
}

const WEEK = /^\d{4}-\d{2}-\d{2}$/

/** A week's Monday as the backend names it, `YYYY-MM-DD`, or null for anything else. */
function weekParam(value: string | null | undefined) {
  const day = value?.slice(0, 10) ?? ''
  if (!WEEK.test(day)) return null
  return Number.isNaN(Date.parse(`${day}T00:00:00Z`)) ? null : day
}

/** `day` moved by `days`, as a calendar date (UTC, so no clock change shifts it). */
function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/*
 * The week switcher (#790): a report is made every week, and the page showed
 * only the latest. One week back, one week forward -- never past the latest
 * report -- and back to the latest. The links keep the page's other
 * parameters (`?from=reports`, #411).
 */
function WeekSwitcher({
  week,
  latestWeek,
  params,
}: {
  week: string
  latestWeek: string | null
  params: URLSearchParams
}) {
  const { t } = useTranslation('parent')
  const href = (target: string | null) => {
    const next = new URLSearchParams(params)
    if (target) next.set('week', target)
    else next.delete('week')
    const query = next.toString()
    return { search: query ? `?${query}` : '' }
  }
  const previous = addDays(week, -7)
  const following = addDays(week, 7)
  const isLatest = latestWeek !== null && week >= latestWeek
  // Forward only up to the latest report: the week after it has none yet.
  const canGoForward = latestWeek !== null && following <= latestWeek

  return (
    <nav aria-label={t('report.weeks')} className="flex flex-wrap items-center gap-2" data-report-weeks>
      <Button asChild variant="outline" size="sm">
        <Link to={href(previous)} data-report-week="previous">
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          {t('report.previousWeek')}
        </Link>
      </Button>
      <span className="px-2 text-sm font-medium text-foreground" aria-current="page">
        {formatWeekRange(week, addDays(week, 6))}
      </span>
      {canGoForward && (
        <Button asChild variant="outline" size="sm">
          <Link to={href(following === latestWeek ? null : following)} data-report-week="next">
            {t('report.nextWeek')}
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </Button>
      )}
      {!isLatest && latestWeek !== null && following !== latestWeek && (
        <Button asChild variant="plain" size="sm">
          <Link to={href(null)} data-report-week="latest">
            {t('report.latestWeek')}
          </Link>
        </Button>
      )}
    </nav>
  )
}

function formatWeekRange(start: string, end?: string | null) {
  return end ? `${formatDate(start)} - ${formatDate(end)}` : formatDate(start)
}

function formatEmailStatus(status: string, t: TFunction) {
  const known: Record<string, string> = {
    sent: 'report.emailStatus.sent',
    failed: 'report.emailStatus.failed',
    pending: 'report.emailStatus.pending',
    not_started: 'report.emailStatus.notStarted',
  }
  const key = known[status]
  // A status the page has no words for gets a neutral label, never the raw value (#338).
  return key ? t('report.emailBadge', { status: t(key) }) : t('report.emailBadgeUnknown')
}

function getRecommendations(report: {
  recommendationItems?: string[]
  recommendations?: string
}) {
  if (report.recommendationItems?.length) return report.recommendationItems
  return report.recommendations ? [report.recommendations] : []
}

function getWeakTopics(report: {
  weakTopics?: Array<{ topic: string; note: string }>
  weakKnowledgePoints?: string[]
}) {
  if (report.weakTopics?.length) return report.weakTopics
  return (report.weakKnowledgePoints ?? []).map((topic) => ({ topic, note: '' }))
}
