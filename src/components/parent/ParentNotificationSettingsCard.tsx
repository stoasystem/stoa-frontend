import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { Toggle } from '@/components/base/Toggle'
import { GroupText, Wrapped } from '@/components/parent/rowText'
import {
  useNotificationPreferencesQuery,
  useUpdateWeeklyReportEmailMutation,
} from '@/hooks/notifications/useNotificationPreferences'

/*
 * A parent's email settings (#621, stoa-backend#363): the weekly report email,
 * on by default. Off stops only the email; the report is still made and is
 * still under Reports in the app, which the line beside the switch says. The
 * same switch is what the link at the foot of that email turns off.
 *
 * On a group's `bg-surface`, the background the contrast gate rates the off
 * toggle against, as the teacher's card.
 */
export function ParentNotificationSettingsCard() {
  const { t } = useTranslation('parent')
  const query = useNotificationPreferencesQuery()
  const update = useUpdateWeeklyReportEmailMutation()
  const titleId = 'parent-weekly-report-email-title'

  return (
    <div>
      <Group title={t('notificationSettings.title')}>
        {query.isLoading && <GroupText>{t('notificationSettings.loading')}</GroupText>}
        {query.isError && !query.data && <GroupText>{t('notificationSettings.unavailable')}</GroupText>}
        {query.data && (
          <Row
            title={<Wrapped id={titleId}>{t('notificationSettings.weeklyReportEmail.title')}</Wrapped>}
            subtitle={<Wrapped>{t('notificationSettings.weeklyReportEmail.body')}</Wrapped>}
            trailing={
              <Toggle
                // Absent from an older answer: on, the backend's default.
                checked={query.data.weeklyReportEmail !== false}
                aria-labelledby={titleId}
                disabled={update.isPending}
                onCheckedChange={(next) => update.mutate(next)}
              />
            }
          />
        )}
      </Group>
      {update.isError && (
        <p className="m-0 px-4 pt-2 text-[13px] text-red" role="alert">
          {t('notificationSettings.saveFailed')}
        </p>
      )}
    </div>
  )
}
