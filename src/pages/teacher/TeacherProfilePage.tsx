import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Group, Pill, Row } from '@/components/base'
import { PageContainer } from '@/components/common/PageContainer'
import { PageHeader } from '@/components/common/PageHeader'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { TeacherLoadError } from '@/components/teacher/TeacherLoadError'
import { TeacherNotificationSettingsCard } from '@/components/teacher/TeacherNotificationSettingsCard'
import { TEACHER_PAGE } from '@/components/teacher/surface'
import { DeleteAccountGroup } from '@/features/account/DeleteAccountGroup'
import { useTeacherProfileQuery } from '@/hooks/teacher/useTeacherProfileQuery'
import { formattingLocale } from '@/i18n/languages'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { inWeekOrder } from '@/lib/availabilitySlots'
import { normalTeacherSubjects, teacherSubjectLabel } from '@/lib/subjects'
import { cn } from '@/lib/utils'
import { WEEKDAYS, weekdayName } from '@/lib/weekdays'
import type { TeacherProfile } from '@/types/teacher'

/*
 * The teacher's own account, as grouped lists like the student's /me: who
 * they are, what they teach (changed on Availability, one row away), their
 * notifications, and deleting the account last (#651).
 */
export function TeacherProfilePage() {
  const { t } = useTranslation('teacher')
  const profileQuery = useTeacherProfileQuery()
  const profile = profileQuery.data

  return (
    <DashboardLayout>
      <PageContainer className={cn(TEACHER_PAGE, 'space-y-7')}>
        <PageHeader title={t('profile.title')} description={t('profile.description')} />
        {profileQuery.isLoading && <PageSkeleton rows={4} header={false} />}
        {profileQuery.isError && <TeacherLoadError message={t('profile.loadFailed')} query={profileQuery} />}
        {profile && (
          <>
            <Group title={t('profile.accountTitle')}>
              <Row
                leading={{ kind: 'avatar', name: profile.name }}
                title={profile.name}
                subtitle={profile.email}
                // Said only when it is something other than an account in use.
                trailing={
                  profile.accountStatus !== 'active' ? (
                    <Pill tone="gold">
                      {t(`profile.accountStatus.${profile.accountStatus}`, { defaultValue: profile.accountStatus })}
                    </Pill>
                  ) : undefined
                }
              />
            </Group>
            <TeachingGroup profile={profile} />
          </>
        )}
        {/* Not behind the profile: the settings are read on their own. */}
        <TeacherNotificationSettingsCard />
        <DeleteAccountGroup />
      </PageContainer>
    </DashboardLayout>
  )
}

function TeachingGroup({ profile }: { profile: TeacherProfile }) {
  const { t, i18n } = useTranslation('teacher')
  const subjects = normalTeacherSubjects(profile.subjects)

  return (
    <Group title={t('profile.teachingTitle')}>
      <Fact label={t('profile.subjects')}>
        {subjects.length === 0 ? (
          <p className="m-0">{t('profile.noSubjects')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {subjects.map((subject) => (
              <li key={subject} className="flex">
                <Pill tone="neutral">{teacherSubjectLabel(subject, t)}</Pill>
              </li>
            ))}
          </ul>
        )}
      </Fact>
      <Fact label={t('profile.weeklyAvailability')}>
        {profile.weeklyAvailability.length === 0 ? (
          <p className="m-0">{t('profile.noWeeklyHours')}</p>
        ) : (
          <ul className="m-0 list-none space-y-0.5 p-0">
            {inWeekOrder(profile.weeklyAvailability).map((slot) => (
              <li key={`${slot.dayOfWeek}-${slot.startTime}-${slot.endTime}`}>
                {formatWeekday(slot.dayOfWeek, i18n.language)} · {slot.startTime}–{slot.endTime}
              </li>
            ))}
          </ul>
        )}
      </Fact>
      <Row
        to="/teacher/availability"
        leading={{ kind: 'icon', icon: CalendarDays }}
        // Wraps rather than cut, beside "Paused" on a phone.
        title={<span className="whitespace-normal">{t('profile.changeAvailability')}</span>}
        // A paused teacher gets no requests (#768): said beside the way to switch it back.
        trailing={profile.availabilityStatus === 'paused' ? <Pill tone="gold">{t('profile.paused')}</Pill> : undefined}
      />
    </Group>
  )
}

/** A row that shows all it holds: a `Row` cuts its subtitle, and hours cut off are hours not said. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
      <p className="m-0 text-[15px] leading-[1.45] font-medium text-ink">{label}</p>
      <div className="min-w-0 text-[15px] leading-[1.45] text-caption">{children}</div>
    </div>
  )
}

// The editor saves `monday`…`sunday`; older rows may carry 0–6 from Sunday
// (2024-01-07 is a Sunday, so day 0 lands on it).
function formatWeekday(dayOfWeek: number | string, language: string) {
  const named = WEEKDAYS.find((day) => day === String(dayOfWeek).trim().toLowerCase())
  if (named) return weekdayName(named, language)
  const day = Number(dayOfWeek)
  if (String(dayOfWeek).trim() === '' || !Number.isInteger(day) || day < 0 || day > 6) return String(dayOfWeek)

  return new Intl.DateTimeFormat(formattingLocale(language), { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, 0, 7 + day)),
  )
}
