import { useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { BackButton } from '@/components/common/BackButton'
import { Breadcrumbs } from '@/components/common/Breadcrumbs'
import { PageContainer } from '@/components/common/PageContainer'
import { PageActions } from '@/components/common/PageActions'
import { PageHeader } from '@/components/common/PageHeader'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentValueCard } from '@/components/parent/ParentValueCard'
// Card 007 (frozen): import { UpgradePromptCard } from '@/components/parent/UpgradePromptCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useChildReportForWeekQuery, useChildReportQuery } from '@/hooks/parent/useChildReportQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { formatDate, formatDateTime } from '@/lib/formatDateTime'
import { trackEvent } from '@/services/analytics/analyticsClient'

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
  // Opened from Reports, it is Reports' and leads back there, not to the
  // child's summary (#411).
  const trail = useReportsTrail()

  useEffect(() => {
    if (!report) return

    trackEvent('parent_report_viewed', {
      childId: report.studentId,
      reportId: report.reportId,
      periodLabel: report.weekStart,
    })
  }, [report])

  return (
    <DashboardLayout>
      <PageContainer className="p-0">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <Breadcrumbs
              items={[
                trail.root({ label: t('dashboardTitle'), to: '/parent' }),
                { label: childName || t('child'), to: childId ? trail.keep(`/parent/children/${childId}`) : undefined },
                { label: t('weeklyReport') },
              ]}
            />
            {/* The child's name in the page's one heading; the card below is titled by its week (#790). */}
            <PageHeader
              className="mb-0"
              title={childName ? t('report.titleFor', { name: childName }) : t('weeklyReport')}
              description={t('reportDescription')}
            />
          </div>
          {/*
            * The monthly report button comes back when /parent/children/:id/monthly-report
            * is a registered route; until then it would open the 404 page (#25).
            * primary={<Button asChild><Link to={`/parent/children/${childId}/monthly-report`}>{t('monthlyReport')}</Link></Button>}
          */}
          <PageActions
            secondary={childId && <BackButton {...trail.back({ label: t('childSummary'), to: `/parent/children/${childId}` })} />}
          />
        </div>
        {shownWeek && (
          <WeekSwitcher week={shownWeek} latestWeek={latestWeek} params={params} />
        )}
        {reportQuery.isLoading && <PageSkeleton rows={4} />}
        {reportQuery.isError && (
          <ParentLoadError message={t('loadReportFailed')} onRetry={() => reportQuery.refetch()} />
        )}
        {reportState?.status === 'missing' && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t('report.noReportTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted-foreground">
              {/* The backend's `message` is English whatever the reader's language (#254). */}
              {week
                ? t('report.noReportForWeek', { week: formatWeekRange(week, addDays(week, 6)) })
                : t('report.noReportBody')}
            </CardContent>
          </Card>
        )}
        {(reportState?.status === 'available' || reportState?.status === 'pending' || reportState?.status === 'failed') && report && (
          <div className="report-surface space-y-6 rounded-lg border border-border/70 p-4 shadow-[var(--platform-shadow-soft)] sm:p-6">
            <Card className="border-primary/15 bg-card/90">
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="editorial-heading text-2xl">
                      {t('report.weekOf', { week: formatWeekRange(report.weekStart, report.weekEnd) })}
                    </CardTitle>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                      {report.summary || t(reportState.status === 'failed' ? 'report.summaryUnavailable' : 'report.summaryFallback')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={reportState.status === 'failed' ? 'destructive' : reportState.status === 'pending' ? 'outline' : 'secondary'}>
                      {formatReportStatus(report.reportStatus, reportState.status, t)}
                    </Badge>
                    {isReady && report.emailStatus && (
                      <Badge variant={report.emailStatus === 'failed' ? 'destructive' : 'outline'}>
                        {formatEmailBadge(report.emailStatus, t)}
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* The report's id is the system's, not the family's: it is not shown (#790). */}
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{t('report.generated')}:</span>{' '}
                  {report.generatedAt ? formatDateTime(report.generatedAt) : t('report.generatedPending')}
                </p>
              </CardContent>
            </Card>
            {isReady && (
              <>
                {/* Every figure the report carries, the AI answers and the mistakes included (#790). */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-report-stats>
                  <ReportMetric label={t('report.questions')} value={String(report.stats?.questionsAsked ?? report.usageCount)} description={t('report.questionsDescription')} />
                  <ReportMetric label={t('report.aiResolved')} value={String(report.stats?.aiResolved ?? report.aiResolved)} description={t('report.aiResolvedDescription')} />
                  <ReportMetric label={t('report.practice')} value={String(report.stats?.practiceLessonsCompleted ?? 0)} description={t('report.practiceDescription')} />
                  <ReportMetric label={t('report.teacherHelp')} value={String(report.stats?.teacherHelpRequests ?? report.teacherResolved)} description={t('report.teacherHelpDescription')} />
                  <ReportMetric label={t('report.mistakesLogged')} value={String(report.stats?.mistakesLogged ?? 0)} description={t('report.mistakesLoggedDescription')} />
                </div>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">{t('report.weakTopics')}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {getWeakTopics(report).length === 0 && (
                      <p className="text-sm text-muted-foreground">{t('report.noWeakTopics')}</p>
                    )}
                    {getWeakTopics(report).map((topic) => (
                      <div key={topic.topic} className="rounded-md border p-3">
                        <p className="text-sm font-medium text-foreground">{topic.topic}</p>
                        {topic.note && <p className="mt-1 text-sm leading-6 text-muted-foreground">{topic.note}</p>}
                      </div>
                    ))}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">{t('report.recommendations')}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {getRecommendations(report).length === 0 && (
                      <p className="text-sm text-muted-foreground">{t('report.noRecommendations')}</p>
                    )}
                    {getRecommendations(report).map((recommendation) => (
                      <p key={recommendation} className="rounded-md border p-3 text-sm leading-6 text-muted-foreground">
                        {recommendation}
                      </p>
                    ))}
                  </CardContent>
                </Card>
              </>
            )}
            {(!isReady || (report.strengths ?? []).length > 0 || report.teacherNote || report.emailStatus === 'failed') && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">{t('report.notesTitle')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
                  {isReady && (report.strengths ?? []).map((strength) => (
                    <p key={strength}>{strength}</p>
                  ))}
                  {isReady && report.teacherNote && <p>{report.teacherNote}</p>}
                  {isReady && report.emailStatus === 'failed' && (
                    <p>{t('report.emailFailedNote')}</p>
                  )}
                  {reportState.status === 'pending' && (
                    <p>{t('report.pendingNote')}</p>
                  )}
                  {reportState.status === 'failed' && (
                    <p>{t('report.failedNote')}</p>
                  )}
                </CardContent>
              </Card>
            )}
            <ParentValueCard />
          </div>
        )}
      </PageContainer>
    </DashboardLayout>
  )
}

function ReportMetric({
  label,
  value,
  description,
}: {
  label: string
  value: string
  description: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-2 text-2xl font-semibold">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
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

function formatReportStatus(
  status: string | null | undefined,
  stateStatus: string,
  t: TFunction,
) {
  if (stateStatus === 'failed') return t('report.status.failed')
  if (stateStatus === 'pending') return t('report.status.pending')
  if (status === 'email_failed') return t('report.status.generated')
  if (status === 'email_sent') return t('report.status.generated')
  if (status === 'generated') return t('report.status.generated')
  return t('report.status.available')
}

function formatEmailBadge(status: string, t: TFunction) {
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
