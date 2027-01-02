import { useTranslation } from 'react-i18next'
import { PACKAGE_IDS, type PackageId } from '@/services/admin/usagePeriodApi'
import { Select } from '@/components/ui/select'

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
    <Select
      id={id}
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
    </Select>
  )
}
