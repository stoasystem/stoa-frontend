import { useTranslation } from 'react-i18next'
import { formattingLocale } from '@/i18n/languages'
import { Group, Pill, Row, type PillTone } from '@/components/base'
import { HelpRequestStatusBadge } from '@/components/teacher/HelpRequestStatusBadge'
import { slaTones } from '@/components/teacher/slaTones'
import { MathRenderer } from '@/components/ui/MathRenderer'
import { getHelpRequestWhere } from '@/lib/displayLabels'
import { helpModeOf, isOpenHelpRequest } from '@/types/teacherHelp'
import type { TeacherHelpRequestSummary } from '@/types/teacher'

/*
 * Teacher board, Requests: one grouped list, a row per request (avatar 36,
 * the student, "subject · grade -- the question", then when it came in and
 * its state as tinted pills, and the chevron into the request). Only what is
 * out of the ordinary gets a pill beside the status: a priority that is not
 * the everyday one, the classroom rather than a text answer. On a phone or a tablet
 * the time and the pills stand on their own line under the text, so the name and
 * the question keep the row's width. The response-time target shows only on
 * an open request, when it is at risk (gold) or missed (red): on a finished
 * one it is history (#162). The first teacher action is on the request itself
 * (HelpRequestDetailCard).
 */
// The API's "medium" is the everyday level: it is not marked.
const markedPriorities = {
  low: { labelKey: 'common:status.priority.low', tone: 'neutral' },
  high: { labelKey: 'common:status.priority.high', tone: 'gold' },
} as const satisfies Record<string, { labelKey: string; tone: PillTone }>

export function HelpRequestList({
  requests,
  emptyMessage,
}: {
  requests: TeacherHelpRequestSummary[]
  /** What an empty list says when it is empty because of a filter (#333). */
  emptyMessage?: string
}) {
  const { t, i18n } = useTranslation('teacher')

  if (requests.length === 0) {
    return <p className="m-0 text-[15px] text-caption">{emptyMessage ?? t('requests.empty')}</p>
  }

  const opened = (iso: string) =>
    new Date(iso).toLocaleString(formattingLocale(i18n.resolvedLanguage), { dateStyle: 'short', timeStyle: 'short' })
  // On a phone, short, beside the pills: today's requests show the time,
  // older ones the day.
  const openedShort = (iso: string) => {
    const date = new Date(iso)
    const today = date.toDateString() === new Date().toDateString()
    return date.toLocaleString(
      formattingLocale(i18n.resolvedLanguage),
      today ? { timeStyle: 'short' } : { day: 'numeric', month: 'numeric' },
    )
  }

  return (
    <Group label={t('requests.listLabel')}>
      {requests.map((request) => {
        // The subject arrives as its id, or null; the detail page names it the same way.
        const where = getHelpRequestWhere(request.subject, request.grade, t)
        const sla = isOpenHelpRequest(request.status) ? request.sla?.status : undefined
        const priority = request.priority && request.priority !== 'medium' ? markedPriorities[request.priority] : undefined
        return (
          <Row
            key={request.requestId}
            to={`/teacher/requests/${request.requestId}`}
            leading={{ kind: 'avatar', name: request.studentName }}
            title={request.studentName}
            // The question is what the teacher triages by: two lines of it,
            // as the old card gave it, not one cut after "subject · grade".
            subtitleLines={2}
            subtitle={
              request.requestMessage ? (
                <>
                  {`${where} — `}
                  {/* The student's own words, formulas as maths, as they see them in Ask. */}
                  <MathRenderer plain>{request.requestMessage}</MathRenderer>
                </>
              ) : (
                where
              )
            }
            stackTrailing
            trailing={
              <>
                <time
                  data-phone-time
                  dateTime={request.createdAt}
                  title={opened(request.createdAt)}
                  className="text-[13px] lg:hidden"
                >
                  {openedShort(request.createdAt)}
                </time>
                <time dateTime={request.createdAt} className="hidden text-[13px] lg:inline">
                  {opened(request.createdAt)}
                </time>
                {priority && (
                  <Pill tone={priority.tone}>{t('requests.priority', { priority: t(priority.labelKey) })}</Pill>
                )}
                {(sla === 'at_risk' || sla === 'breached') && <Pill tone={slaTones[sla]}>{t(`requests.sla.${sla}`)}</Pill>}
                {/* How the student asked to be helped (#705): only the classroom is
                  * marked. A text answer is the usual, and what an older request is. */}
                {helpModeOf(request) === 'classroom' && (
                  <Pill tone="accent">
                    <span data-help-mode="classroom">{t('helpMode.classroom')}</span>
                  </Pill>
                )}
                <HelpRequestStatusBadge status={request.status} />
              </>
            }
          />
        )
      })}
    </Group>
  )
}
