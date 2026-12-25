/*
 * What a student whose usage period has ended is told to do about it
 * (stoa-frontend#615, #616): a parent's period covers them -> 「请让家长续期」;
 * their own, or none -> 「请联系 STOA 续期：{renewalContactEmail}」, the address a
 * link to write to.
 */
import { Trans, useTranslation } from 'react-i18next'
import type { StudentEntitlement, StudentUsagePeriodPaidBy } from '@/types/student'

export function UsagePeriodRenewalLine({
  paidBy,
  renewalContactEmail,
  className,
}: {
  /** `usagePeriod.paidBy` from the student's entitlement. */
  paidBy: StudentUsagePeriodPaidBy | null
  /** `renewalContactEmail` from the student's entitlement. */
  renewalContactEmail: string
  className?: string
}) {
  const { t } = useTranslation('common')
  return (
    <span data-usage-period-renewal={paidBy === 'parent' ? 'parent' : 'contact'} className={className}>
      {paidBy === 'parent' ? (
        t('usagePeriod.renewal.parent')
      ) : !renewalContactEmail.trim() ? (
        // No address configured: a plain sentence, not an empty mailto: link (#790).
        t('usagePeriod.renewal.contactNoEmail')
      ) : (
        <Trans
          t={t}
          i18nKey="usagePeriod.renewal.contact"
          values={{ email: renewalContactEmail }}
          components={{
            // Trans fills it with the address.
            email: <a href={`mailto:${renewalContactEmail}`} className="underline underline-offset-2" />,
          }}
        />
      )}
    </span>
  )
}

/**
 * The period has ended: asking and asking a teacher are paused, history and
 * practice are not, and how to get it renewed. `id` for a control it explains
 * (`aria-describedby`). 卡 141：页顶横幅已写明这些，这里只留给读屏。
 */
export function UsagePeriodPausedNotice({
  entitlement,
  id,
}: {
  entitlement: Pick<StudentEntitlement, 'usagePeriod' | 'renewalContactEmail'>
  id?: string
}) {
  const { t } = useTranslation('common')
  return (
    <p id={id} data-usage-period-paused className="sr-only">
      {t('usagePeriod.paused')}{' '}
      <UsagePeriodRenewalLine
        paidBy={entitlement.usagePeriod.paidBy}
        renewalContactEmail={entitlement.renewalContactEmail}
      />
    </p>
  )
}
