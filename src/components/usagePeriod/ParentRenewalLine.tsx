import type { TFunction } from 'i18next'
import { Trans } from 'react-i18next'

/**
 * Where a parent asks for more time (#616): a sentence from the `parent`
 * namespace, which addresses them formally, with `<email>` the address as a
 * link to write to -- as the student's line does (`UsagePeriodRenewalLine`, #615).
 *
 * Without an address (the backend sends `renewalContactEmail: ""` when none is
 * configured) the line is `fallbackKey`'s plain sentence: the link would have
 * been an empty `mailto:` after "contact STOA:" (#790).
 */
export function ParentRenewalLine({
  t,
  i18nKey,
  fallbackKey,
  email,
}: {
  t: TFunction
  i18nKey: string
  fallbackKey: string
  email: string
}) {
  const address = email.trim()
  if (!address) return <>{t(fallbackKey)}</>
  return (
    <Trans
      t={t}
      i18nKey={i18nKey}
      values={{ email: address }}
      components={{ email: <a href={`mailto:${address}`} className="underline underline-offset-2" /> }}
    />
  )
}
