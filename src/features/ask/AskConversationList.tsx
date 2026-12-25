import { MathRenderer } from '@/components/ui/MathRenderer'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { BUTTON_SIZES } from '@/components/base/sizes'
import { conversationDisplayTitle } from '@/components/chat/conversationTitle'
import { formatDayAndMonth, formatTimeOfDay } from '@/lib/formatDateTime'
import { cn } from '@/lib/utils'
import type { ConversationSummary } from '@/types/chat'

/** A conversation's "when": the time today, else the day and month. */
export function when(updatedAt: string) {
  const date = new Date(updatedAt)
  if (Number.isNaN(date.getTime())) return ''
  return date.toDateString() === new Date().toDateString() ? formatTimeOfDay(date) : formatDayAndMonth(date)
}

/** A conversation's group in a grouped list: today, else its month and year. */
export function whenGroup(updatedAt: string, language: string, today: string) {
  const date = new Date(updatedAt)
  if (Number.isNaN(date.getTime())) return ''
  if (date.toDateString() === new Date().toDateString()) return today
  return new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(date)
}

/**
 * The student's conversations, shown whenever Ask has none open (#12 point 1).
 * Drawn as the conversation list on the Ask board: rows 10 / 12 padded, radius
 * 10, the title 14/500 with its date at 12, the last message two lines of 13.
 * Flat since card 136: the open one is ringed in Ask's blue; `grouped` puts a
 * heading over each day or month, as the full-screen column does.
 */
export function AskConversationList({
  conversations,
  onSelect,
  selectedId = null,
  grouped = false,
  large = false,
}: {
  conversations: readonly ConversationSummary[]
  onSelect: (conversationId: string) => void
  selectedId?: string | null
  grouped?: boolean
  /** The simple tier's text (#905). */
  large?: boolean
}) {
  const { t, i18n } = useTranslation('chat')
  const groups: { name: string; items: ConversationSummary[] }[] = []
  for (const conversation of conversations) {
    const name = grouped ? whenGroup(conversation.updatedAt, i18n.language, t('ask136.today')) : ''
    const last = groups[groups.length - 1]
    if (last && last.name === name) last.items.push(conversation)
    else groups.push({ name, items: [conversation] })
  }

  return (
    // Focusable from code, for the way back from a conversation that is no longer in it (#408).
    <nav data-ask-list tabIndex={-1} aria-label={t('ask.list.label')} className="outline-none">
      {groups.map((group) => (
        <section key={group.name || 'all'} aria-label={group.name || undefined}>
          {group.name && (
            <h3 data-ask-list-group className="m-0 px-3 pt-3.5 pb-1 text-[13px] font-extrabold tracking-[var(--t-section-tracking)] text-caption">
              {group.name}
            </h3>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((conversation) => {
              const title = conversationDisplayTitle(conversation, t) || t('ask.list.untitled')
              const selected = conversation.id === selectedId
              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    data-conversation-id={conversation.id}
                    aria-current={selected || undefined}
                    onClick={() => onSelect(conversation.id)}
                    className={cn(
                      'flex w-full cursor-pointer flex-col gap-[3px] border border-solid text-left hover:bg-fill',
                      selected ? 'border-accent bg-accent-tint' : 'border-transparent bg-transparent',
                    )}
                    style={{ padding: '10px 12px', borderRadius: 10, minHeight: 44 }}
                  >
                    <span className="flex w-full items-baseline gap-2">
                      <span className={cn('min-w-0 flex-1 truncate text-ink', large ? 'text-[17px]' : 'text-[14px]', selected ? 'font-bold' : 'font-medium')}>{title}</span>
                      <span className="shrink-0 text-[12px] text-caption">{when(conversation.updatedAt)}</span>
                    </span>
                    {conversation.lastMessagePreview && (
                      <span className={cn('line-clamp-2', large ? 'text-[15px]' : 'text-[13px]', 'leading-[1.35] text-caption')}>
                        {/* Mostly the start of an answer, so read as an answer is: formulas and emphasis (#183). */}
                        <MathRenderer>{conversation.lastMessagePreview}</MathRenderer>
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </nav>
  )
}

/**
 * No conversation yet (#12 point 7): one line, three example questions to
 * start from (`askExamples`; a tap sends one as a new question), and under
 * them what else Ask takes: a photo or a file with +, and -- where this
 * student may ask by voice (#697) -- the microphone.
 */
export function AskEmptyState({
  suggestions,
  voice,
  onAsk,
  disabled,
  simple = false,
}: {
  suggestions: readonly string[]
  /** The microphone records voice questions for this student (#697); off, it is not mentioned. */
  voice: boolean
  onAsk: (question: string) => void
  disabled?: boolean
  /** The simple tier (#905): larger, and no word of the + and the microphone, which are named buttons there. */
  simple?: boolean
}) {
  const { t } = useTranslation('chat')

  return (
    <div data-ask-empty className="flex flex-1 flex-col items-center justify-center gap-4 px-2 text-center">
      <p className={cn('font-semibold tracking-[-0.2px] text-ink', simple ? 'text-[22px]' : 'text-[17px]')}>{t('ask.empty.title')}</p>
      <ul aria-label={t('ask.empty.suggestionsLabel')} className="flex max-w-full flex-col items-center gap-2">
        {suggestions.map((suggestion) => (
          <li key={suggestion} className="max-w-full">
            <Button
              variant="tinted"
              size={simple ? 'regular' : 'small'}
              reach
              // A long example (German on a phone) wraps rather than lose its end: it is the question sent.
              className="max-w-full whitespace-normal text-center leading-snug"
              style={{ height: 'auto', ...(simple ? { minHeight: 48, fontSize: 17, paddingBlock: 10 } : { minHeight: BUTTON_SIZES.small.height, paddingBlock: 7 }) }}
              disabled={disabled}
              onClick={() => onAsk(suggestion)}
            >
              <span className="min-w-0">{suggestion}</span>
            </Button>
          </li>
        ))}
      </ul>
      <p data-ask-empty-more className={cn('m-0 max-w-[320px]', simple ? 'text-[16px]' : 'text-[13px]', 'leading-[1.4] text-caption')}>
        {simple
          ? t(voice ? 'ask.junior.moreVoice' : 'ask.junior.more')
          : voice ? t('ask.empty.moreVoice') : t('ask.empty.more')}
      </p>
    </div>
  )
}
