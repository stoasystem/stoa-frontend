import { type CSSProperties, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Archive, Bell, ChevronRight, CircleAlert, Radio, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { IconButton } from '@/components/base/IconButton'
import { ICON } from '@/components/base/sizes'
import { notificationText } from '@/lib/notificationCopy'
import { helpOfferState, notificationTargetPath } from '@/components/notifications/notificationTargets'
import { Badge } from '@/components/ui/badge'
import {
  useArchiveNotificationMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUnreadNotificationCountQuery,
} from '@/hooks/notifications/useNotificationsQuery'
import {
  type RealtimeNotificationStatus,
  useRealtimeNotifications,
} from '@/hooks/notifications/useRealtimeNotifications'
import { useBothRefs } from '@/components/ui/useBothRefs'
import { cn } from '@/lib/utils'
import { useMotionSurface } from '@/motion'
import { useAuthStore } from '@/store/authStore'
import type { NotificationEvent } from '@/types/notification'

// The panel's one line about what arrives here. The student's is the default:
// a teacher read "Neues zu deinen Fragen, Übungen…" about questions they never
// asked, in the "du" a teacher is not addressed with (#162), and so did the
// organisation and school roles (#221).
const ROLES_WITH_OWN_SUBTITLE = new Set([
  'teacher',
  'parent',
  'admin',
  'organization_admin',
  'school_teacher',
  'school_viewer',
])

function subtitleKey(role: string | undefined): string {
  return role && ROLES_WITH_OWN_SUBTITLE.has(role) ? `notifications.subtitleByRole.${role}` : 'notifications.subtitle'
}

// The secondary badge is drawn in the old light brand tint; on the dark panel it takes the panel's fill.
const skyQuietBadge = 'border-hairline bg-fill text-ink'

const connectionKeys: Record<RealtimeNotificationStatus, string> = {
  disabled: 'notifications.connection.checking',
  connecting: 'notifications.connection.connecting',
  live: 'notifications.connection.live',
  reconnecting: 'notifications.connection.reconnecting',
  fallback: 'notifications.connection.checking',
  offline: 'notifications.connection.offline',
}

export function NotificationCenter({
  hitSize,
  onSky = false,
}: {
  hitSize?: number
  /** In the bar over a sky page: the bell takes the bar's sky values. */
  onSky?: boolean
} = {}) {
  const { t } = useTranslation(['common', 'chat'])
  const [open, setOpen] = useState(false)
  const shell = useRef<HTMLDivElement>(null)
  const bell = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // Out of the bell and back into it. Closed, the panel is gone at once: focus
  // is on the bell, or the page it opened, while a copy of it goes home.
  const motion = useMotionSurface({ role: 'surface', lead: 'corner', open, origin: bell, linger: 'copy', onClose: () => {} })
  const panelRef = useBothRefs<HTMLDivElement>(motion.surfaceRef, panel)
  const itemButtons = useRef(new Map<string, HTMLButtonElement>())
  // The item being archived and the list as it stood then: once the item is
  // gone, focus goes on to a neighbour in that list still there (#410).
  const archiving = useRef<{ eventId: string; order: string[] } | null>(null)
  const panelId = useId()
  const navigate = useNavigate()
  const role = useAuthStore((state) => state.user?.role)
  const query = useNotificationsQuery()
  const unreadCount = useUnreadNotificationCountQuery()
  const realtime = useRealtimeNotifications()
  const markRead = useMarkNotificationReadMutation()
  const archive = useArchiveNotificationMutation()
  const items = query.data?.items ?? []
  // A read or an archive the backend refused: said in the panel, not dropped (#791).
  const [actionFailed, setActionFailed] = useState(false)
  // On a phone the panel hangs under the whole top bar: its safe area, its
  // row and the parent's or teacher's second row of tabs. A fixed 56 px from
  // the top covered that second row, and sat under a notch (#791).
  const [phoneTop, setPhoneTop] = useState<number | null>(null)
  // Counted from the list while it is short of a page, read on its own once
  // it is full: a full page is the newest 50, and older unread ones went
  // uncounted (#373, #387). The count read on its own stops at the backend's
  // limit of 100, so above 99 the number reads "99+"; `count` still picks the
  // plural form.
  const unread = unreadCount.data ?? 0
  const unreadCopy = { count: unread, replace: { count: unread > 99 ? '99+' : String(unread) } }
  // 卡 137：未读数涨了，红点重新弹入一次。
  const [dot, setDot] = useState({ seen: unread, pops: 0 })
  if (dot.seen !== unread) setDot({ seen: unread, pops: dot.pops + (unread > dot.seen ? 1 : 0) })
  const RealtimeIcon = realtime.status === 'offline' ? WifiOff : Radio
  const targetOf = (event: NotificationEvent) => (role ? notificationTargetPath(event, role) : null)

  // Every item can be chosen (#46): it is marked read, and one with a target
  // opens it and closes the panel.
  function choose(event: NotificationEvent) {
    setActionFailed(false)
    if (event.status === 'created') markRead.mutate(event.eventId, { onError: () => setActionFailed(true) })
    const target = targetOf(event)
    if (!target) return
    setOpen(false)
    navigate(target)
  }

  function archiveItem(event: NotificationEvent) {
    archiving.current = { eventId: event.eventId, order: items.map((item) => item.eventId) }
    setActionFailed(false)
    archive.mutate(event.eventId, {
      onError: () => {
        archiving.current = null
        setActionFailed(true)
      },
    })
  }

  // An archived item leaves the list with its button, and focus fell to
  // <body> (#410). It goes to the next item, else the one before, else the
  // panel - unless it has been put somewhere else meanwhile.
  useEffect(() => {
    const pending = archiving.current
    if (!pending || items.some((item) => item.eventId === pending.eventId)) return
    archiving.current = null
    const active = document.activeElement
    if (active && active !== document.body) return
    const listed = new Set(items.map((item) => item.eventId))
    const at = pending.order.indexOf(pending.eventId)
    const neighbour =
      pending.order.slice(at + 1).find((id) => listed.has(id)) ??
      pending.order.slice(0, at).reverse().find((id) => listed.has(id))
    const next = neighbour ? itemButtons.current.get(neighbour) : panel.current
    next?.focus()
  }, [items])

  // Measured while open, and again when the screen turns or resizes: the bar's
  // height is the safe area plus one or two rows.
  useLayoutEffect(() => {
    if (!open) return
    function measure() {
      const bar = shell.current?.closest('[data-top-bar]')
      setPhoneTop(bar ? Math.round(bar.getBoundingClientRect().bottom) + 8 : null)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open])

  // A panel anchored to the bell closes the way every other one does: a click
  // outside it, or Escape. Focus goes back to the bell (#273), not to <body>;
  // a click outside that put focus somewhere else keeps it there.
  useEffect(() => {
    if (!open) return

    function onPointerDown(event: PointerEvent) {
      if (shell.current?.contains(event.target as Node)) return
      setOpen(false)
      window.setTimeout(() => {
        const active = document.activeElement
        if (!active || active === document.body) bell.current?.focus()
      })
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // One key closes one thing: not this under a dialog that is over it, nor
      // the page's own (the map goes back to its overview) with this.
      const over = event.target instanceof Element && event.target.closest('[role="dialog"]')
      if (over && over !== panel.current) return
      event.preventDefault()
      setOpen(false)
      bell.current?.focus()
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  return (
    <div className="relative" ref={shell}>
      {/* Sizes board: the bell in the bar is a 36 icon button with a 22 glyph. */}
      <IconButton
        ref={bell}
        icon={Bell}
        size={36}
        hitSize={hitSize}
        label={
          unread
            ? t('notifications.openLabelUnread', unreadCopy)
            : t('notifications.openLabel')
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          // A failure belongs to the panel it was said in.
          setActionFailed(false)
          setOpen((value) => !value)
        }}
        // Over a sky page the glyph takes the bar's sky values; the panel below does not.
        data-bar-control={onSky || undefined}
        badge={
          unread > 0 ? (
            <span key={dot.pops} className="attn-pop absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" data-bell-dot aria-hidden="true" />
          ) : undefined
        }
      />
      {open && (
        // On a phone the bell is not at the edge (the account button is to its
        // right), so a panel the screen's width anchored to the bell started
        // left of the screen and lost its first letters (#162). There it spans
        // the screen inside the gutters instead; wider, it hangs off the bell.
        <div
          ref={panelRef}
          id={panelId}
          tabIndex={-1}
          role="dialog"
          aria-label={t('notifications.title')}
          data-notification-panel
          // Below the bar as measured; before that, below a one-row bar and its safe area.
          style={phoneTop === null ? undefined : ({ '--notification-panel-top': `${phoneTop}px` } as CSSProperties)}
          // Over the sky it is a dark flat card with the hard offset cast (card 136).
          className={cn(
            'fixed inset-x-4 top-[var(--notification-panel-top,calc(env(safe-area-inset-top)+3.5rem))] z-50 rounded-lg border border-border/80 bg-card p-3 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[22rem]',
            onSky ? 'text-ink shadow-[var(--shadow-hard)]' : 'shadow-[var(--platform-shadow-soft)]',
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div className="min-w-40 flex-1">
              <p className="text-sm font-semibold">{t('notifications.title')}</p>
              <p className="text-xs text-muted-foreground">{t(subtitleKey(role))}</p>
            </div>
            {/* German says the same thing in half again the width, so these
                wrap rather than sit on a fixed one and cut the word off. */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={realtime.isLive ? 'default' : 'secondary'}
                className={cn('inline-flex items-center gap-1 text-left', onSky && !realtime.isLive && skyQuietBadge)}
              >
                <RealtimeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t(connectionKeys[realtime.status])}</span>
              </Badge>
              <Badge variant="secondary" className={cn(onSky && skyQuietBadge)}>
                {t('notifications.unread', unreadCopy)}
              </Badge>
            </div>
          </div>
          {actionFailed && (
            <p role="alert" data-notification-action-failed className="mt-3 flex items-center gap-2 text-sm text-destructive">
              <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('notifications.actionFailed')}
            </p>
          )}
          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
            {query.isLoading && (
              <p className="text-sm text-muted-foreground">{t('notifications.loading')}</p>
            )}
            {query.isError && (
              <p className="flex items-center gap-2 text-sm text-destructive">
                <CircleAlert className="h-4 w-4" aria-hidden="true" />
                {t('notifications.unavailable')}
              </p>
            )}
            {!query.isLoading && !query.isError && items.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('notifications.empty')}</p>
            )}
            {items.map((event) => {
              const target = targetOf(event)
              const text = notificationText(event, t)
              // A help-request offer that closed says how (#670); one in a
              // state this app does not know says nothing, but opens nothing.
              const offer = helpOfferState(event)
              // A read item with nowhere to go does nothing when chosen, and
              // does not look as if it would (#791).
              const actionable = Boolean(target) || event.status === 'created'
              return (
                <div
                  key={event.eventId}
                  data-notification={event.eventId}
                  className="flex items-start gap-1 rounded-md border border-border/70 p-1"
                >
                  <button
                    ref={(node) => {
                      if (node) itemButtons.current.set(event.eventId, node)
                      else itemButtons.current.delete(event.eventId)
                    }}
                    type="button"
                    data-notification-target={target ?? undefined}
                    data-actionable={actionable || undefined}
                    onClick={() => choose(event)}
                    className={cn(
                      'flex min-w-0 flex-1 items-start gap-2 rounded-[6px] border-0 bg-transparent p-2 text-left text-ink',
                      actionable ? 'cursor-pointer hover:bg-ground' : 'cursor-default',
                    )}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-medium">{text.title}</span>
                      <span className="mt-1 text-xs leading-5 text-muted-foreground">{text.summary}</span>
                      {offer && offer !== 'unknown' && (
                        <Badge variant="outline" data-offer-state={offer} className="mt-1.5 self-start">
                          {t(`notifications.offerState.${offer}`)}
                        </Badge>
                      )}
                    </span>
                    {event.status === 'created' && (
                      <Badge variant="default">{t('notifications.itemStatus.created')}</Badge>
                    )}
                    {target && (
                      <ChevronRight
                        aria-hidden="true"
                        size={ICON.rowTrailing}
                        strokeWidth={1.8}
                        className="mt-0.5 shrink-0 text-tertiary"
                      />
                    )}
                  </button>
                  <IconButton
                    icon={Archive}
                    size={28}
                    hitSize={hitSize}
                    // Named for its notification: a list of buttons all called
                    // "Archive" did not say which one each removes (#410).
                    label={t('notifications.archiveItem', { title: text.title })}
                    disabled={archive.isPending}
                    onClick={() => archiveItem(event)}
                  />
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
