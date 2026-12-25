import { Pill, type PillTone } from '@/components/base'
import { SafeStatusLabel } from '@/components/common/SafeStatusLabel'
import type { TeacherHelpStatus } from '@/types/teacherHelp'

const statusTones: Record<TeacherHelpStatus, PillTone> = {
  pending: 'accent',
  // Only the student's view says it; listed for the type, never on a teacher's page.
  waiting_no_teacher: 'accent',
  assigned: 'gold',
  in_progress: 'green',
  resolved: 'neutral',
  cancelled: 'neutral',
  withdrawn: 'neutral',
  expired: 'neutral',
}

/** Where a request stands: one pill, the same on the list and on the request. */
export function HelpRequestStatusBadge({ status }: { status: TeacherHelpStatus }) {
  return (
    <Pill tone={statusTones[status] ?? 'neutral'}>
      <SafeStatusLabel kind="teacherHelp" value={status} />
    </Pill>
  )
}
