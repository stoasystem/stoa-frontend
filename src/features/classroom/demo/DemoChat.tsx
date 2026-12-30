import { SendHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/base'
import type { DemoClassroomEvent } from '@/features/classroom/demo/demoEvents'
import { DEMO_GREETING, DEMO_TEACHER_DELAY_MS, demoTeacherReply, type DemoScriptLine } from '@/features/classroom/demo/demoScript'

type Message = { id: number; from: 'teacher'; line: DemoScriptLine } | { id: number; from: 'student'; text: string }

/**
 * The demo classroom's chat (#787): the student writes, and a demo teacher
 * answers from a short script (`demoScript.ts`), after a moment of "typing"
 * when `teacherDelayMs` is above 0. Nothing is sent anywhere; the script runs
 * in this tab.
 */
export function DemoChat({
  emit,
  teacherDelayMs = DEMO_TEACHER_DELAY_MS,
  onClose,
}: {
  emit: (event: DemoClassroomEvent) => void
  teacherDelayMs?: number
  /** Folds the chat away: the sidebar on a computer, back to the board on a phone. */
  onClose?: () => void
}) {
  const { t } = useTranslation('chat')
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: 'teacher', line: DEMO_GREETING }])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(0)
  const nextId = useRef(1)
  const turn = useRef(0)
  const timers = useRef(new Set<number>())
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const running = timers.current
    return () => {
      for (const timer of running) window.clearTimeout(timer)
      running.clear()
    }
  }, [])

  // The newest message in view.
  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages, pending])

  const answer = (line: DemoScriptLine) => {
    setMessages((previous) => [...previous, { id: nextId.current++, from: 'teacher', line }])
    emit({ type: 'chatReply', reply: line })
  }

  const send = (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setDraft('')
    setMessages((previous) => [...previous, { id: nextId.current++, from: 'student', text }])
    emit({ type: 'chatSent', text })
    const line = demoTeacherReply(turn.current++, text)
    if (teacherDelayMs <= 0) {
      answer(line)
      return
    }
    setPending((count) => count + 1)
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setPending((count) => count - 1)
      answer(line)
    }, teacherDelayMs)
    timers.current.add(timer)
  }

  const teacherName = t('classroom.demo.teacherName')
  return (
    <div data-demo-chat className="flex h-full min-h-0 flex-col bg-surface text-ink">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-separator px-3">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{t('classroom.demo.chat.title')}</h2>
        {onClose && <IconButton label={t('classroom.sidebar.hide')} icon={X} size={30} variant="gray" onClick={onClose} />}
      </header>
      <ol
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label={t('classroom.demo.chat.log')}
        data-demo-chat-log
        className="flex min-h-0 flex-1 list-none flex-col gap-3 overflow-y-auto bg-ground p-3"
      >
        {messages.map((message) =>
          message.from === 'teacher' ? (
            <li key={message.id} data-demo-chat-message="teacher" data-demo-chat-line={message.line} className="flex max-w-[85%] flex-col gap-1 self-start">
              <span className="text-[12px] font-semibold text-caption">{teacherName}</span>
              <p className="rounded-[14px] rounded-tl-[4px] bg-surface px-3 py-2 text-[15px] leading-[1.45] shadow-[0_0_0_1px_var(--card-border)]">
                {t(`classroom.demo.teacher.${message.line}`)}
              </p>
            </li>
          ) : (
            <li key={message.id} data-demo-chat-message="student" className="flex max-w-[85%] flex-col items-end gap-1 self-end">
              <span className="text-[12px] font-semibold text-caption">{t('classroom.demo.chat.you')}</span>
              <p className="whitespace-pre-wrap break-words rounded-[14px] rounded-tr-[4px] bg-accent-tint px-3 py-2 text-[15px] leading-[1.45] text-ink">
                {message.text}
              </p>
            </li>
          ),
        )}
        {pending > 0 && (
          <li data-demo-chat-typing className="self-start text-[13px] text-caption">
            <span className="motion-safe:animate-pulse">{t('classroom.demo.chat.typing', { name: teacherName })}</span>
          </li>
        )}
      </ol>
      <form onSubmit={send} className="flex shrink-0 items-center gap-2 border-t border-separator bg-surface p-3">
        <label className="sr-only" htmlFor="demo-chat-input">
          {t('classroom.demo.chat.inputLabel')}
        </label>
        <input
          id="demo-chat-input"
          data-demo-chat-input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('classroom.demo.chat.placeholder')}
          autoComplete="off"
          maxLength={500}
          className="h-11 min-w-0 flex-1 rounded-[12px] border border-[color:var(--card-border)] bg-ground px-3 text-[15px] text-ink placeholder:text-caption focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        />
        <IconButton
          type="submit"
          label={t('classroom.demo.chat.send')}
          icon={SendHorizontal}
          variant="filled"
          size={36}
          hitSize={44}
          disabled={draft.trim() === ''}
          data-demo-chat-send
        />
      </form>
    </div>
  )
}
