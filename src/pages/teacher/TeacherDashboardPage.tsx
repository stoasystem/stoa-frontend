import { useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { PageContainer } from '@/components/common/PageContainer'
import { PageHeader } from '@/components/common/PageHeader'
import { HelpRequestList } from '@/components/teacher/HelpRequestList'
import { TeacherDashboardSkeleton } from '@/components/teacher/TeacherDashboardSkeleton'
import { TeacherLoadError } from '@/components/teacher/TeacherLoadError'
import { TeacherStatsCards } from '@/components/teacher/TeacherStatsCards'
import { TEACHER_PAGE } from '@/components/teacher/surface'
import { TEACHER_PRACTICE_PATH } from '@/features/assignPractice/practicePath'
import {
  TeacherRequestFilters,
  type TeacherRequestFilter,
} from '@/components/teacher/TeacherRequestFilters'
/* Card 020: used only by the classroom queue card, withdrawn below.
import { Link } from 'react-router-dom'
import { Video } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
*/
import { useTeacherHelpRequestsQuery } from '@/hooks/teacher/useTeacherHelpRequestsQuery'
import { useTeacherStatsQuery } from '@/hooks/teacher/useTeacherStatsQuery'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { isOpenHelpRequest } from '@/types/teacherHelp'

export function TeacherDashboardPage() {
  const { t } = useTranslation('teacher')
  const requestsQuery = useTeacherHelpRequestsQuery()
  const statsQuery = useTeacherStatsQuery()
  const [filter, setFilter] = useState<TeacherRequestFilter>('all')
  const requests = requestsQuery.data?.items ?? []
  const filteredRequests = useMemo(
    () =>
      filter === 'all'
        ? // The server sorts by when a request came in, whatever became of it.
          // What still waits comes first here; within each part its order stays.
          [...requests].sort((a, b) => Number(isOpenHelpRequest(b.status)) - Number(isOpenHelpRequest(a.status)))
        : requests.filter((request) => request.status === filter),
    [filter, requests],
  )

  return (
    <DashboardLayout>
      <PageContainer className={TEACHER_PAGE}>
        <PageHeader
          title={t('dashboardTitle')}
          description={t('dashboardDescription')}
        />
        {requestsQuery.isLoading && <TeacherDashboardSkeleton showHeader={false} />}
        {requestsQuery.isError && <TeacherLoadError message={t('loadRequestsFailed')} query={requestsQuery} />}
        {requestsQuery.data && (
          <div className="flex flex-col gap-[22px]">
            {/* Card 020: the classroom queue is withdrawn until it has a backend.
            <Card className="border-primary/15 bg-card/95">
              <CardHeader>
                <div className="flex items-start gap-3">
                  <div className="rounded-md bg-[hsl(var(--stoa-brand-burgundy-soft))] p-2 text-primary">
                    <Video className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="brand-section-kicker">{t('classroom.kicker')}</p>
                    <CardTitle className="text-xl">{t('classroom.title')}</CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm leading-6 text-muted-foreground">
                  {t('classroom.description')}
                </p>
                <Button asChild>
                  <Link to="/teacher/classroom">{t('classroom.open')}</Link>
                </Button>
              </CardContent>
            </Card>
            */}
            <TeacherStatsCards stats={statsQuery.data} isError={statsQuery.isError} />
            <TeacherRequestFilters value={filter} onChange={setFilter} />
            <HelpRequestList
              requests={filteredRequests}
              // "No requests are available" under a filter read as "you have none" (#333).
              emptyMessage={
                filter === 'all'
                  ? undefined
                  : t('requests.emptyFiltered', { status: t(`common:status.teacherHelp.${filter}`) })
              }
            />
          </div>
        )}
        {/* Recommending practice: the secondary entry inside Requests (#13 point 6, #703). */}
        <Group title={t('assignPractice.entry.group')}>
          <Row
            to={TEACHER_PRACTICE_PATH}
            leading={{ kind: 'icon', icon: Sparkles }}
            title={t('assignPractice.entry.title')}
            subtitle={t('assignPractice.entry.description')}
          />
        </Group>
      </PageContainer>
    </DashboardLayout>
  )
}
