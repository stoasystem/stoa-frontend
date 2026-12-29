import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { TeacherAvailabilityEditor } from '@/components/teacher/TeacherAvailabilityEditor'
import { TeacherDispatchStatusCard } from '@/components/teacher/TeacherDispatchStatusCard'
import { TeacherLoadError } from '@/components/teacher/TeacherLoadError'
import { TEACHER_PAGE } from '@/components/teacher/surface'
import { PageContainer } from '@/components/common/PageContainer'
import { PageHeader } from '@/components/common/PageHeader'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { useTeacherWeeklyAvailabilityQuery } from '@/hooks/teacher/useTeacherWeeklyAvailabilityQuery'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { trackEvent } from '@/services/analytics/analyticsClient'

export function TeacherAvailabilityPage() {
  const { t } = useTranslation('teacher')
  const availabilityQuery = useTeacherWeeklyAvailabilityQuery()

  useEffect(() => {
    trackEvent('teacher_availability_viewed')
  }, [])

  return (
    <DashboardLayout>
      <PageContainer className={TEACHER_PAGE}>
        <PageHeader
          title={t('availability.title')}
          description={t('availability.description')}
        />
        {availabilityQuery.isLoading && <PageSkeleton rows={4} header={false} />}
        {availabilityQuery.isError && (
          <TeacherLoadError message={t('availability.loadFailed')} query={availabilityQuery} />
        )}
        {availabilityQuery.data && (
          <div className="space-y-6">
            {/* First on the page: a teacher sent here by the bell sees at once whether they take requests (#768). */}
            <TeacherDispatchStatusCard status={availabilityQuery.data.status} />
            <TeacherAvailabilityEditor availability={availabilityQuery.data} />
          </div>
        )}
      </PageContainer>
    </DashboardLayout>
  )
}
