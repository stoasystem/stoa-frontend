import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { Toggle } from '@/components/base/Toggle'
import { TeacherLoadError } from '@/components/teacher/TeacherLoadError'
import {
  useNotificationPreferencesQuery,
  useUpdateDispatchEmailMutation,
} from '@/hooks/notifications/useNotificationPreferences'

/*
 * A teacher's notification settings (stoa-backend#141). Every help request
 * offered to a teacher leaves a notification in the bell, which cannot be
 * switched off, since the offer lapses unanswered; the reminder email that
 * goes with it can. The group is named as the bell is in each language
 * ("Mitteilungen"), like the student's group on /me.
 *
 * On a `Group`'s solid --surface, the background the contrast gate rates the
 * off toggle against. The switch's words are written out in full rather than
 * in a `Row`, which cuts its subtitle: they say what the email never holds.
 */
export function TeacherNotificationSettingsCard() {
  const { t } = useTranslation('teacher')
  const query = useNotificationPreferencesQuery()
  const update = useUpdateDispatchEmailMutation()
  const titleId = 'teacher-dispatch-email-title'

  return (
    <div className="flex flex-col gap-2">
      <Group title={t('profile.notifications.title')}>
        {query.isLoading && <Row compact title={t('profile.notifications.loading')} />}
        {query.isError && !query.data && (
          <div className="px-4 py-3">
            <TeacherLoadError message={t('profile.notifications.unavailable')} query={query} />
          </div>
        )}
        {query.data && (
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p id={titleId} className="m-0 text-[15px] leading-[1.35] font-medium text-ink">
                {t('profile.notifications.dispatchEmail.title')}
              </p>
              <p className="m-0 mt-0.5 text-[13px] leading-[1.35] text-caption">
                {t('profile.notifications.dispatchEmail.body')}
              </p>
            </div>
            <Toggle
              checked={query.data.dispatchEmail !== false}
              aria-labelledby={titleId}
              disabled={update.isPending}
              onCheckedChange={(next) => update.mutate(next)}
            />
          </div>
        )}
      </Group>
      <p className="m-0 px-4 text-[13px] leading-[1.35] text-caption">{t('profile.notifications.description')}</p>
      {update.isError && (
        <p className="m-0 px-4 text-[13px] leading-[1.35] text-red" role="alert">
          {t('profile.notifications.saveFailed')}
        </p>
      )}
    </div>
  )
}
