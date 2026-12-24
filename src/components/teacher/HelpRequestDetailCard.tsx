import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Group, Pill } from '@/components/base'
import { formattingLocale } from '@/i18n/languages'
import { HelpRequestAttachments } from '@/components/teacher/HelpRequestAttachments'
import { HelpRequestStatusBadge } from '@/components/teacher/HelpRequestStatusBadge'
import { ModerationReportDialog } from '@/components/moderation/ModerationReportDialog'
import { TeacherPrepTable } from '@/components/teacher/TeacherPrepTable'
import { TeacherSlaBadge } from '@/components/teacher/TeacherSlaBadge'
import { MathRenderer } from '@/components/ui/MathRenderer'
import type { TeacherHelpMessage, TeacherHelpRequestDetail } from '@/types/teacher'
import { helpModeOf, isOpenHelpRequest } from '@/types/teacherHelp'

/**
 * The request as the student left it: how it stands, their question, the
 * preparation table, and the whole conversation folded under it. Whose it is
 * stands above it, as the page's title.
 */
export function HelpRequestDetailCard({ request }: { request: TeacherHelpRequestDetail }) {
  const { t, i18n } = useTranslation('teacher')
  // The whole conversation is folded: the preparation table above it is what
  // a teacher reads first, and leads to a message in it (#704).
  const [conversationOpen, setConversationOpen] = useState(false)
  const [shownMessage, setShownMessage] = useState<string | null>(null)
  const messages = conversationMessages(request)
  const showMessage = (messageId: string) => {
    setConversationOpen(true)
    setShownMessage(messageId)
  }
  useEffect(() => {
    if (!conversationOpen || !shownMessage) return
    const message = document.getElementById(messageAnchor(shownMessage))
    if (!message) return
    message.scrollIntoView?.({ block: 'center' })
    message.focus({ preventScroll: true })
  }, [conversationOpen, shownMessage])
  const firstAction = request.firstTeacherActionAt
    ? t('requests.firstAction', {
        time: new Date(request.firstTeacherActionAt).toLocaleString(formattingLocale(i18n.resolvedLanguage), {
          dateStyle: 'short',
          timeStyle: 'short',
        }),
      })
    : null

  return (
    <Group title={t('detail.requestSummary')}>
      <div className="flex flex-col gap-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <HelpRequestStatusBadge status={request.status} />
          {/* How the student asked to be helped (#705); an older request is a text answer. */}
          <Pill tone={helpModeOf(request) === 'classroom' ? 'accent' : 'neutral'}>
            <span data-help-mode={helpModeOf(request)}>{t(`helpMode.${helpModeOf(request)}`)}</span>
          </Pill>
          {/* A finished request has no target left to miss; as on its row in
            * the list, the pill only shows while it is open (#162). */}
          {isOpenHelpRequest(request.status) && <TeacherSlaBadge sla={request.sla} />}
        </div>
        {/* The message itself is the student's own words: served, not
          * translated, its formulas drawn as maths as Ask draws them for the
          * student, the rest as typed (#183). */}
        {request.requestMessage && (
          <p data-request-message className="m-0 whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">
            <MathRenderer plain>{request.requestMessage}</MathRenderer>
          </p>
        )}
        {/* The request list leaves this out of its rows; it lives here. */}
        {firstAction && (
          <p className="m-0 text-[13px] text-caption" data-first-action>
            {firstAction}
          </p>
        )}
      </div>
      <TeacherPrepTable request={request} onShowMessage={showMessage} />
      {messages.length > 0 && (
        <details
          data-conversation
          open={conversationOpen}
          onToggle={(event) => setConversationOpen(event.currentTarget.open)}
        >
          <summary className="cursor-pointer px-4 py-3 text-[15px] font-medium text-ink focus-visible:-outline-offset-2">
            {t('detail.conversation', { count: messages.length })}
          </summary>
          <div className="space-y-3 border-t border-hairline p-4">
            {messages.map((message) => (
              <div
                key={message.id}
                id={messageAnchor(message.id)}
                tabIndex={-1}
                data-message-id={message.id}
                data-shown-message={message.id === shownMessage ? true : undefined}
                className={[
                  message.role === 'student'
                    ? 'rounded-md border border-primary/30 bg-primary/5 p-3'
                    : 'rounded-md border p-3',
                  message.id === shownMessage ? 'ring-2 ring-primary ring-offset-2' : '',
                ].join(' ')}
              >
                <p className="m-0 text-[13px] text-caption">
                  {t(`detail.roles.${message.role}`, { defaultValue: message.role })}
                </p>
                {/* Served by the backend, in whatever language it wrote it. The
                  * assistant's answer is Markdown with formulas, drawn as Ask
                  * draws it for the student, line breaks kept (#545). */}
                {message.role === 'assistant' ? (
                  <p data-assistant-answer className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                    <MathRenderer>{message.content}</MathRenderer>
                  </p>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                    <MathRenderer plain>{message.content}</MathRenderer>
                  </p>
                )}
                <HelpRequestAttachments
                  requestId={request.requestId}
                  attachments={message.attachments}
                  byTeacher={message.role === 'teacher'}
                />
                {(message.role === 'student' || message.role === 'assistant') && (
                  <div className="mt-2 border-t pt-2">
                    <ModerationReportDialog
                      questionId={request.requestId}
                      surface={message.role === 'assistant' ? 'ai_answer' : 'question'}
                      triggerLabel={t(
                        message.role === 'student' ? 'detail.reportStudentContent' : 'detail.reportContent',
                      )}
                      contextLabel={t('detail.reportContext')}
                      defaultReason={message.role === 'assistant' ? 'incorrect_answer' : 'other'}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
    </Group>
  )
}

/**
 * The conversation without the teacher replies the timeline already shows.
 * The server writes each reply twice, as a note and as a teacher message in
 * the student's conversation (same text, same time), and returns both; the
 * note keeps the formatting, so the message copy is the one left out (#271).
 */
function conversationMessages(request: TeacherHelpRequestDetail): TeacherHelpMessage[] {
  const noted = new Set((request.notes ?? []).map((note) => replyKey(note.createdAt, note.note)))
  return request.messages.filter(
    (message) => message.role !== 'teacher' || !noted.has(replyKey(message.createdAt, message.content)),
  )
}

/** Where the preparation table finds a message in the conversation. */
function messageAnchor(messageId: string) {
  return `help-message-${messageId}`
}

function replyKey(createdAt: string, text: string) {
  return `${createdAt}\u0000${text}`
}
