import { useTranslation } from 'react-i18next'
import { PACKAGE_IDS, type PackageId } from '@/services/admin/usagePeriodApi'

/** Which package a parent's first payment was for. Nothing is chosen for the administrator. */
export function PackageSelect({
  id,
  value,
  onChange,
  onBlur,
}: {
  id?: string
  value: PackageId | ''
  onChange: (value: PackageId | '') => void
  onBlur: () => void
}) {
  const { t } = useTranslation('admin')
  return (
    <select
      id={id}
      className="h-9 rounded-md border px-2"
      value={value}
      aria-required
      onChange={(event) => onChange(event.target.value as PackageId | '')}
      onBlur={onBlur}
    >
      <option value="">{t('usagePeriod.packageChoose')}</option>
      {PACKAGE_IDS.map((item) => (
        <option key={item} value={item}>
          {t(`accountOperations.codes.plan.${item}`)}
        </option>
      ))}
    </select>
  )
}
