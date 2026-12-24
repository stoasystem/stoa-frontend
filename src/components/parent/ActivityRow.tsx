import { useTranslation } from 'react-i18next'
import { Row } from '@/components/base'
import { getActivityTypeLabel } from '@/components/parent/activityLabels'
import { Wrapped } from '@/components/parent/rowText'
import { getSubjectLabel } from '@/lib/displayLabels'
import { formatDateTime } from '@/lib/formatDateTime'
import type { ParentChildActivity } from '@/types/parent'

/** One thing the child did, the same on the child page and in the learning history (#790). */
export function ActivityRow({ activity }: { activity: ParentChildActivity }) {
  const { t } = useTranslation('parent')
  const subject = getSubjectLabel(activity.subject, t)
  return (
    <Row
      title={<Wrapped>{activity.title}</Wrapped>}
      subtitle={
        <>
          <Wrapped>
            <span>{getActivityTypeLabel(activity.type, t)}</span>
            {subject && (
              <>
                {' · '}
                <span>{subject}</span>
              </>
            )}
            {activity.createdAt && (
              <>
                {' · '}
                <span>{formatDateTime(activity.createdAt)}</span>
              </>
            )}
          </Wrapped>
          {activity.summary && <Wrapped className="mt-1 text-[15px] leading-[1.45] text-ink">{activity.summary}</Wrapped>}
        </>
      }
    />
  )
}
