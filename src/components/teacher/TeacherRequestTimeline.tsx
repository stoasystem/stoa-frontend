import { useTranslation } from 'react-i18next'
import { Group } from '@/components/base'
import { formattingLocale } from '@/i18n/languages'
import { HelpRequestAttachments } from '@/components/teacher/HelpRequestAttachments'
import { RichTeacherReply } from '@/components/teacher/RichTeacherReply'
import type { TeacherHelpRequestNote } from '@/types/teacher'

/**
 * Oldest first, as a conversation reads; two of one moment keep the order sent,
 * and one without a readable time goes last. The backend reads the replies by
 * their row key, a random id, so they arrive in no order at all.
 */
function oldestFirst(notes: TeacherHelpRequestNote[]) {
  const moment = (note: TeacherHelpRequestNote) => {
    const at = Date.parse(note.createdAt)
    return Number.isNaN(at) ? Number.MAX_SAFE_INTEGER : at
  }
  return [...notes].sort((a, b) => moment(a) - moment(b))
}

/** The replies already sent, under the one being written; nothing while there are none. */
export function TeacherRequestTimeline({
  requestId,
  notes,
}: {
  /** Whose request: a reply's pictures are read through it (stoa-backend#145). */
  requestId: string
  notes: TeacherHelpRequestNote[]
}) {
  const { t, i18n } = useTranslation('teacher')
  if (notes.length === 0) return null

  return (
    <Group title={t('detail.earlierReplies')}>
      {oldestFirst(notes).map((note) => (
        <article key={note.id} className="px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <p className="m-0 text-[15px] font-medium text-ink">{note.teacher.name}</p>
            <time dateTime={note.createdAt} className="text-[13px] text-caption">
              {new Date(note.createdAt).toLocaleString(formattingLocale(i18n.resolvedLanguage), {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </time>
          </div>
          <div className="mt-2">
            <RichTeacherReply content={note.richContent} fallback={note.note} />
            <HelpRequestAttachments requestId={requestId} attachments={note.attachments} byTeacher />
          </div>
        </article>
      ))}
    </Group>
  )
}
