import { useTranslation } from 'react-i18next'
import { Pill } from '@/components/base'
import { slaTones } from '@/components/teacher/slaTones'
import { formatMinutes } from '@/lib/displayLabels'
import type { TeacherSlaSnapshot } from '@/types/teacher'

/**
 * The response time on the request itself. Not known yet, only the target is
 * said; without a snapshot there is nothing to say at all.
 */
export function TeacherSlaBadge({ sla }: { sla?: TeacherSlaSnapshot }) {
  const { t } = useTranslation('teacher')
  if (!sla) return null
  const target = t('requests.sla.target', { target: formatMinutes(sla.targetMinutes, t) })
  if (sla.status === 'unknown') return <Pill tone="neutral">{target}</Pill>
  // A request left for four days read "6576m / 30m". Nobody counts in
  // thousands of minutes: past an hour this says hours, past a day, days.
  const detail =
    typeof sla.requestToFirstActionMinutes === 'number'
      ? t('requests.sla.elapsed', {
          elapsed: formatMinutes(sla.requestToFirstActionMinutes, t),
          target: formatMinutes(sla.targetMinutes, t),
        })
      : target

  return (
    <Pill tone={slaTones[sla.status]} className="gap-1.5">
      <span>{t(`requests.sla.${sla.status}`)}</span>
      <span className="font-normal">{detail}</span>
    </Pill>
  )
}
