import { MessageCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ICON } from '@/components/base/sizes'
import { ASK_CAST, ASK_REOPEN } from '@/features/ask/askLayout'

/**
 * Ask, called back after it was closed (#125).
 *
 * Closing the panel left the conversation with no way back: the docked composer
 * stayed, so a new question could be asked, but the thread just read was gone
 * from the page -- the student's words were "I closed it and I cannot find it
 * again". This is the way back, and it goes back to the conversation that was
 * open, not to an empty new one: the id lives in the Ask store and closing
 * never cleared it, so re-opening lands on the same thread. With no
 * conversation it opens the list.
 *
 * It sits at the end of the docked composer's row, in the flow, wherever Ask
 * is docked. It first stood over the page, on the right edge's middle. On the
 * practice stage that band was the exercise, and at 375 the button sat over
 * the heading and the feedback (#180), so it went beside the composer there;
 * on the star map the edge button and the composer read as two ways into Ask
 * (#645), so it went beside the composer there too, and the edge is the
 * map's again.
 *
 * On the star map it then went from the row as well, except while the usage
 * period is paused (#615): the button and the composer were still two ways into
 * the same thread -- typing opened the last conversation, and so did this. A
 * press on the composer's field now offers the latest conversations and the
 * whole list (`AskRecent`). Paused, the field is shut, and this is the one way
 * to read the old conversations, so it stays for that. Beside the practice
 * stage's composer (`StageAsk`) it went the same way, with the same paused
 * exception (phone only: wide, the stage's edge tab below stays the way in).
 */
export function AskReopen({
  onOpen,
  /** A conversation is waiting; without one this opens the list. */
  resuming,
  edge = false,
}: {
  onOpen: () => void
  resuming: boolean
  /**
   * The practice stage on a wide screen (card 136): Ask starts closed there,
   * and this is a tab on the stage's right edge, its name written down it.
   */
  edge?: boolean
}) {
  const { t } = useTranslation('chat')
  const label = resuming ? t('ask.reopen.resume') : t('ask.reopen.open')

  if (edge) {
    const handle = t('ask136.handle')
    return (
      <button
        type="button"
        data-ask-reopen={resuming ? 'conversation' : 'list'}
        data-ask-handle
        // The words on the tab first, so what is read out starts with what is seen.
        aria-label={`${handle}: ${label}`}
        title={label}
        onClick={onOpen}
        className="inline-flex shrink-0 cursor-pointer flex-col items-center gap-2 rounded-l-[var(--corner-list)] border border-r-0 border-solid border-[color:var(--accent-on-sky)] bg-[color:var(--sky-2)] px-0 py-4 text-[15px] font-bold text-[color:var(--on-sky-text)] hover:bg-[color:var(--node-fill)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        style={{ width: ASK_REOPEN.size, boxShadow: ASK_CAST }}
      >
        <MessageCircle size={ICON.button} strokeWidth={ICON.stroke} aria-hidden="true" className="text-[color:var(--accent-on-sky)]" />
        <span aria-hidden="true" style={{ writingMode: 'vertical-rl' }}>
          {handle}
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      data-ask-reopen={resuming ? 'conversation' : 'list'}
      aria-label={label}
      title={label}
      onClick={onOpen}
      className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-solid border-[color:var(--accent-on-sky)] bg-[color:var(--sky-2)] p-0 text-[color:var(--on-sky-text)] hover:bg-[color:var(--node-fill)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      style={{
        width: ASK_REOPEN.size,
        height: ASK_REOPEN.size,
        boxShadow: ASK_CAST,
      }}
    >
      <MessageCircle size={ICON.button} strokeWidth={ICON.stroke} aria-hidden="true" />
    </button>
  )
}
