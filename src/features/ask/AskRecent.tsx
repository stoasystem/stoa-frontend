import { History, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { TOUCH_REACH } from '@/components/base/Button'
import { ICON, TOUCH_TARGET } from '@/components/base/sizes'
import { useBothRefs } from '@/components/ui/useBothRefs'
import { conversationDisplayTitle } from '@/components/chat/conversationTitle'
import { when } from '@/features/ask/AskConversationList'
import { useConversationsQuery } from '@/hooks/chat/useConversationsQuery'
import { useMotionSurface } from '@/motion'

/** How many of the latest conversations the docked composer offers. */
export const ASK_RECENT_COUNT = 3

/**
 * For the element the composer and `AskRecent` stand in: while the list is
 * there, the two are a layer of their own over the page (`z-10`), with the
 * composer on top. The list comes up from behind the composer and goes back
 * there, and a second press on the field is the field's, not the pill's that
 * is passing under it.
 */
export const ASK_RECENT_STAND = 'has-[[data-ask-recent]]:isolate has-[[data-ask-recent]]:z-10'

/** The × that puts it away: drawn 40, reached 44 on a touch screen. */
const CLOSE_SIZE = 40

/**
 * What a press on the docked composer's field offers (#645 follow-up): the
 * three latest conversations, newest first, and under them a way to the whole
 * list. One tap opens Ask on what was chosen.
 *
 * It replaced the round button at the end of the composer's row: that button
 * and the composer were two ways into the same thread (the button opened the
 * last one, typing opened it too). Now the composer is the one way in, and a
 * press on it says where it can go.
 *
 * A menu: the field says it has one (`aria-haspopup`, `aria-expanded`); the
 * arrows, Tab and Shift+Tab move through it; Escape puts it away and the
 * keyboard back in the field. Over the composer, its width, as the "Find my
 * own star" examples stand (#586); it is gone again as soon as the student
 * types, chooses, or presses anywhere else, and gives way to the
 * microphone's bubble, which stands in the same place (#789). An × at its top
 * right corner puts it away, the keyboard back in the composer it rose from:
 * the way to put it away that can be seen. It has a column of its own, so the
 * rows' dates never run under it.
 *
 * It opens out of the composer and goes back into it (`src/motion`, a `menu`):
 * put away with the × or a press elsewhere on the page. It is gone at once
 * when something else is to be there instead: what is typed, Ask on what was
 * chosen, or what another of the composer's buttons opens in the same place.
 * Always rendered, with `open`, so it can see itself out.
 */
export function AskRecent({ open, ...menu }: MenuProps & { open: boolean }) {
  const { field, onClose } = menu
  // Put away by the student with nothing to take its place: a copy goes home.
  const [seenOff, setSeenOff] = useState(false)
  const [was, setWas] = useState(open)
  if (was !== open) {
    setWas(open)
    if (open) setSeenOff(false)
  }
  const { surfaceRef } = useMotionSurface({
    role: 'menu',
    // Its own top edge comes up first, whole, from behind the composer.
    lead: 'corner',
    open,
    origin: () => composerOf(field),
    linger: open || seenOff ? 'copy' : false,
    onClose: () => {},
  })
  // Nor does the copy stay in the way of what comes after it.
  const leaving = seenOff && !open
  useEffect(() => {
    if (!leaving) return
    const over = new AbortController()
    const drop = () => setSeenOff(false)
    const onPress = (event: Event) => {
      if (onAnotherButton(event.target as Node, field)) drop()
    }
    const listen = { capture: true, signal: over.signal }
    document.addEventListener('keydown', drop, listen)
    document.addEventListener('input', drop, listen)
    document.addEventListener('pointerdown', onPress, listen)
    document.addEventListener('click', onPress, listen)
    return () => over.abort()
  }, [leaving, field])

  if (!open) return null
  return (
    <RecentMenu
      {...menu}
      surfaceRef={surfaceRef}
      onPutAway={(refocus) => {
        setSeenOff(true)
        onClose(refocus)
      }}
    />
  )
}

const composerOf = (field: () => HTMLElement | null) => field()?.closest<HTMLElement>('[data-composer]') ?? null

/** On the composer, but not its field: what that opens stands where the list does. */
const onAnotherButton = (target: Node, field: () => HTMLElement | null) =>
  Boolean(composerOf(field)?.contains(target)) && !field()?.contains(target)

type MenuProps = {
  id: string
  /** The field it belongs to: a press there is not a press outside. */
  field: () => HTMLElement | null
  /** A conversation, or `null` for the list. */
  onSelect: (conversationId: string | null) => void
  /** Put away; `refocus` when the keyboard goes back to the field. */
  onClose: (refocus: boolean) => void
}

function RecentMenu({
  id,
  field,
  onSelect,
  onClose,
  onPutAway,
  surfaceRef,
}: MenuProps & {
  /** As `onClose`, and it is seen going back into the composer. */
  onPutAway: (refocus: boolean) => void
  surfaceRef: Ref<HTMLDivElement>
}) {
  const { t } = useTranslation('chat')
  const own = useRef<HTMLDivElement>(null)
  const menuRef = useBothRefs(surfaceRef, own)
  const conversations = useConversationsQuery().data?.items ?? []
  const recent = [...conversations]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, ASK_RECENT_COUNT)
  // Read only now, the first time: the conversations come up after the pill, the same way.
  const card = useRef<HTMLDivElement>(null)
  const [known] = useState(recent.length > 0)
  useMotionSurface({
    role: 'menu',
    lead: 'corner',
    open: recent.length > 0,
    surface: card,
    origin: () => composerOf(field),
    entrance: !known,
    onClose: () => {},
  })

  useEffect(() => {
    function onPress(event: PointerEvent) {
      const target = event.target as Node
      if (own.current?.contains(target) || field()?.contains(target)) return
      if (onAnotherButton(target, field)) onClose(false)
      else onPutAway(false)
    }
    document.addEventListener('pointerdown', onPress)
    return () => document.removeEventListener('pointerdown', onPress)
  }, [field, onClose, onPutAway])

  const items = () => Array.from(own.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const move = (to: number) => {
      event.preventDefault()
      all[(to + all.length) % all.length]?.focus()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose(true)
    } else if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(all.length - 1)
    else if (event.key === 'Tab') {
      // Out of either end, back to the field rather than across the page.
      if ((event.shiftKey && at === 0) || (!event.shiftKey && at === all.length - 1)) {
        event.preventDefault()
        onClose(true)
      } else move(at + (event.shiftKey ? -1 : 1))
    }
  }

  const close = (onSky: boolean) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-ask-recent-close
      aria-label={t('ask.list.closeRecent')}
      title={t('ask.list.closeRecent')}
      onClick={() => onPutAway(true)}
      className={`${TOUCH_REACH} inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
        onSky
          ? 'text-[color:var(--on-sky-text)] hover:bg-[color:var(--node-fill)]'
          : 'text-caption hover:bg-fill focus-visible:bg-fill'
      }`}
      style={{ width: CLOSE_SIZE, height: CLOSE_SIZE, '--touch-reach': `${(TOUCH_TARGET - CLOSE_SIZE) / 2}px` } as CSSProperties}
    >
      <X size={ICON.button} strokeWidth={ICON.stroke} aria-hidden="true" />
    </button>
  )

  const item =
    'flex w-full min-h-11 cursor-pointer items-center gap-2 border-0 bg-transparent text-left hover:bg-fill focus-visible:bg-fill'

  return (
    <div
      ref={menuRef}
      id={id}
      role="menu"
      aria-label={t('ask.list.label')}
      data-ask-recent
      onKeyDown={onKeyDown}
      // Its corners, seen only while it moves, are the card's.
      className="absolute inset-x-0 bottom-full -z-1 mb-2 flex flex-col items-stretch gap-2 rounded-[14px]"
    >
      {recent.length > 0 && (
        <div
          ref={card}
          className="flex items-start gap-1 rounded-[14px] border border-solid border-[color:var(--float-border)] [background:linear-gradient(var(--surface),var(--surface)),var(--ground)] p-1.5 text-ink shadow-[var(--shadow-float)]"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            {recent.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-ask-recent-conversation={conversation.id}
                onClick={() => onSelect(conversation.id)}
                className={item}
                style={{ padding: '8px 10px', borderRadius: 10 }}
              >
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">
                  {conversationDisplayTitle(conversation, t) || t('ask.list.untitled')}
                </span>
                <span className="shrink-0 text-[12px] text-caption">{when(conversation.updatedAt)}</span>
              </button>
            ))}
          </div>
          {close(false)}
        </div>
      )}
      <div className="relative flex justify-center">
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-ask-recent-all
          onClick={() => onSelect(null)}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-center rounded-full border border-solid border-[color:var(--accent-on-sky)] bg-[color:var(--sky-2)] px-4 text-[14px] text-[color:var(--on-sky-text)] hover:bg-[color:var(--node-fill)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <History size={ICON.button} strokeWidth={ICON.stroke} aria-hidden="true" />
          {t('ask.back')}
        </button>
        {/* No conversations yet: the × stands at the end of the pill's row instead. */}
        {recent.length === 0 && <div className="absolute top-0.5 right-0">{close(true)}</div>}
      </div>
    </div>
  )
}

/** The field's own keys while the menu is open: into it, or put it away. */
export function recentFieldKeys(event: KeyboardEvent<HTMLTextAreaElement>, menu: string, onClose: () => void) {
  const items = Array.from(document.getElementById(menu)?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])
  if (items.length === 0) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    onClose()
  } else if (event.key === 'ArrowDown' || (event.key === 'Tab' && !event.shiftKey)) {
    event.preventDefault()
    items[0].focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    items[items.length - 1].focus()
  }
}
