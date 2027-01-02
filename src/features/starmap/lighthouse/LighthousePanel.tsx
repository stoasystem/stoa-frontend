/*
 * Murmi's lighthouse chat on the subject's star map (#834, ADR 0008
 * decision 6; moved from the learning-network page onto the constellation
 * tree on 2026-12-17, as the user asked).
 *
 * Wide screens: a narrow panel at the right, above the map's own buttons.
 * Phones: a drawer from the bottom, which folds to one line once a
 * lighthouse is set so the map shows it. Not a modal. The first time a
 * student with no lighthouse opens the map, it opens by itself; "Maybe
 * later" remembers that it was offered.
 *
 * Murmi's first line is fixed text, no model call. The student types freely;
 * Murmi's suggestions come as cards, and nothing is set until the student
 * presses "Set as lighthouse" on one. Two at most: a third is refused with a
 * plain message. Every word the model wrote is rendered as a text node, never
 * as HTML. A failed or over-quota turn says so in the chat and never blocks
 * anything else.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Murmi } from '@/components/brand/Murmi'
import { MurmiStands } from '@/components/brand/MurmiStands'
import { HISTORY_MAX, LIGHTHOUSE_MAX, LINE_MAX, STUDENT_TEXT_MAX, type ChatLine, type LighthouseSuggestion } from '@/features/starmap/lighthouse/contract'
import { useLighthouseServer } from '@/features/starmap/lighthouse/lighthouseServer'
import { sparklePoints } from '@/features/starmap/components/StarGlyph'
import { useBothRefs } from '@/components/ui/useBothRefs'
import { cn } from '@/lib/utils'
import { useMotionSurface } from '@/motion'

/** Set once the guide was offered and put aside (or a lighthouse was set). */
export const GUIDE_SEEN_KEY = 'stoa:starmap:lighthouse-guide-seen'

export function guideSeen(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_SEEN_KEY) === '1'
  } catch {
    return true
  }
}

function markGuideSeen() {
  try {
    window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
  } catch {
    // Private mode: offered again next time, nothing worse.
  }
}

const SPARKLE = sparklePoints(6, 0.3)
  .map(([x, y]) => `${x},${y}`)
  .join(' ')

export function Sparkle({ size = 13 }: { size?: number }) {
  return (
    <svg viewBox="-7 -7 14 14" width={size} height={size} aria-hidden="true" focusable="false" className="shrink-0 text-[color:var(--starmap-ice)]">
      <polygon points={SPARKLE} fill="currentColor" />
    </svg>
  )
}

/** For a finger a button reaches 44 px up and down (each says by how much), never sideways: its neighbours are close. */
const REACH_Y = "relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:content-['']"

const TEXT_BUTTON = cn(REACH_Y, 'cursor-pointer text-[13px] font-bold text-[color:var(--on-sky-plain)] hover:bg-[color:var(--on-sky-selected)]')

/** `starmap-gold` takes its edge away when pressed; the button sinks by as much, as base/Button does. */
const GOLD_BUTTON = cn(
  REACH_Y,
  'starmap-gold cursor-pointer rounded-[var(--corner-list)] font-extrabold transition-[background-color,opacity,transform,box-shadow] duration-[var(--motion-press)] ease-out',
  'active:translate-y-[var(--press-sink)] aria-disabled:pointer-events-none aria-disabled:opacity-[var(--disabled-opacity)]',
)

type Entry =
  | { key: number; kind: 'murmi'; text: string }
  | { key: number; kind: 'student'; text: string }
  | { key: number; kind: 'cards'; suggestions: LighthouseSuggestion[] }
  | { key: number; kind: 'notice'; notice: 'over_quota' | 'failed' }

type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, 'key'> : never) : never

/** A place that can be a lighthouse, as the panel names it. */
export type LighthouseTarget = { name: string; kind: 'zone' | 'horizon'; subjectName: string }

type Props = {
  /** Every constellation and horizon chapter of the map that can be a lighthouse, by id. */
  targets: ReadonlyMap<string, LighthouseTarget>
  lighthouses: readonly string[]
  onSaved: (lighthouses: string[]) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  wide: boolean
  reducedMotion: boolean
  /** A constellation is picked: the folded chat makes room for its card. */
  aside?: boolean
  /** The map's corner column: the toggle goes there as one more round icon button, styled like its neighbours. */
  corner?: CornerSlot
}

/**
 * Where the star map's corner buttons stand, and how they look. `place` puts them where they are clear of what
 * covers their corner: the panel's state is not the map's, so the panel says when it came, went or changed its height.
 * `ceiling` is how high the panel may reach (viewport px) and still leave them room.
 */
export type CornerSlot = { host: HTMLElement | null; buttonClass: string; place: () => void; ceiling: () => number | null }

/**
 * The phone's drawer grows with the chat only as far as leaves the corner buttons room over it; the chat scrolls in
 * what there is. Where that would leave less than the chat's own least height (a very low stage) it takes all the
 * room it has, and the buttons step aside. Any other panel has no cap, and its ceiling is not measured.
 */
function fitDrawer(drawer: HTMLElement, log: HTMLElement | null, measure: CornerSlot['ceiling'] | undefined) {
  const ceiling = drawer.hasAttribute('data-lighthouse-drawer') ? (measure?.() ?? null) : null
  const form = drawer.querySelector('form')
  const room = drawer.parentElement
  let cap = ''
  if (ceiling !== null && log && form && room) {
    const most = Math.floor(room.getBoundingClientRect().bottom - ceiling)
    const look = getComputedStyle(drawer)
    // From the layout, not as painted: the same while the drawer is still coming up.
    const least =
      form.offsetTop + form.offsetHeight + (parseFloat(look.paddingBottom) || 0) + (drawer.offsetHeight - drawer.clientHeight) -
      log.offsetHeight + (parseFloat(getComputedStyle(log).minHeight) || 0)
    if (most >= least && most < room.clientHeight) cap = `${most}px`
  }
  if (drawer.style.maxHeight !== cap) drawer.style.maxHeight = cap
}

/** How long the folded chat stays on a phone once a lighthouse is set: the scroll to it, then four seconds. */
export const TUCK_MS = 4600
/** With less motion there is no scroll to wait for, but the line is still there to be read (#992, ADR 0008). */
export const TUCK_READ_MS = 4000

/** What Tab stops at on the tree. */
const TREE_STOP = '[data-tree-node], [data-tree-foundations]'

export function LighthousePanel({ targets, lighthouses, onSaved, open, onOpenChange, wide, reducedMotion, aside = false, corner }: Props) {
  const { t } = useTranslation('starmap')
  const server = useLighthouseServer()
  const nameOf = (id: string) => targets.get(id)?.name ?? id
  // The ids the panel takes back from Murmi: any place on the map, not already a lighthouse (the server checked its own list).
  const candidates = useMemo(() => new Set([...targets.keys()].filter((id) => !lighthouses.includes(id))), [targets, lighthouses])

  const [entries, setEntries] = useState<Entry[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [peek, setPeek] = useState(false)
  /** On a phone the folded chat shrinks on to Murmi alone, so the whole way is seen. */
  const [tucked, setTucked] = useState(false)
  const nextKey = useRef(1)
  const pending = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const expand = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  /** Opened with its button; the time it opens by itself it is simply there. */
  const [asked, setAsked] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  /** Where the chat is scrolled to at its newest line; null once the student scrolled up from there. */
  const end = useRef<number | null>(null)
  const toEnd = useCallback(() => {
    const element = log.current
    if (!element) return
    element.scrollTop = element.scrollHeight
    end.current = element.scrollTop
  }, [])
  // Before the motion, which measures how high the drawer is to come up. After every render: a note or a lighthouse takes from the chat.
  const ceiling = corner?.ceiling
  const fit = useCallback(() => {
    const element = panel.current
    if (!element) return
    fitDrawer(element, log.current, ceiling)
    // A lower drawer takes from the chat's end: it stays at its newest line, unless the student is reading further up.
    if (element.hasAttribute('data-lighthouse-drawer') && end.current !== null) toEnd()
  }, [ceiling, toEnd])
  useLayoutEffect(fit)
  // Out of its button, or on a phone up from the bottom, and back. Closed, it is gone at once: focus is on the
  // button while a copy goes home. Folded to its line, it only goes.
  const motion = useMotionSurface({
    role: wide ? 'surface' : 'sheet',
    lead: wide ? 'corner' : undefined,
    open,
    origin: wide ? toggle : 'bottom',
    entrance: asked,
    linger: peek ? false : 'copy',
    onClose: () => {},
  })
  const panelRef = useBothRefs<HTMLElement>(motion.surfaceRef, panel)
  const focusInput = useRef(false)

  const add = (entry: NewEntry) => {
    const full = { ...entry, key: nextKey.current++ } as Entry
    setEntries((list) => [...(list.length > 0 ? list : [opener]), full])
  }

  // The fixed first line, no model call: shown until the chat begins, then kept as its first line.
  const opener: Entry = {
    key: 0,
    kind: 'murmi',
    text:
      lighthouses.length > 0
        ? t('lighthouse.openerHas', { names: lighthouses.map(nameOf).join(', ') })
        : t('lighthouse.opener'),
  }
  const shown = entries.length > 0 ? entries : [opener]

  useEffect(() => {
    if (!open || !focusInput.current) return
    focusInput.current = false
    input.current?.focus({ preventScroll: true })
  }, [open])

  // Said, opened or unfolded: at the newest line.
  useLayoutEffect(toEnd, [toEnd, entries, busy, open, peek])

  useEffect(() => () => pending.current?.abort(), [])

  useEffect(() => {
    if (!open || !peek || wide) return
    const timer = window.setTimeout(
      () => {
        // Focus on the line that goes moves to Murmi, not to the page.
        const held = panel.current?.contains(document.activeElement)
        setTucked(true)
        if (held) window.setTimeout(() => expand.current?.focus({ preventScroll: true }), 0)
      },
      reducedMotion ? TUCK_READ_MS : TUCK_MS,
    )
    return () => {
      window.clearTimeout(timer)
      setTucked(false)
    }
  }, [open, peek, wide, reducedMotion])

  // On a phone the open drawer covers the lower part of the tree: a stop Tab goes to (a planet, or the foundations) may be
  // under it (#834). Tab onto one puts the chat aside, as "Maybe later" does, and the focus stays there. A tap is seen where it is.
  useEffect(() => {
    if (!open || wide || peek) return
    let byKey = false
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Tab') byKey = true
    }
    const onPointer = () => {
      byKey = false
    }
    const onFocus = (event: FocusEvent) => {
      if (!byKey || !(event.target instanceof Element) || !event.target.closest(TREE_STOP)) return
      pending.current?.abort()
      pending.current = null
      setBusy(false)
      markGuideSeen()
      onOpenChange(false)
    }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open, wide, peek, onOpenChange])

  // On a phone the open drawer reaches across the map's corner buttons: they stand over it, wherever its top is.
  const place = corner?.place
  useLayoutEffect(() => {
    if (!place || wide) return
    const element = panel.current
    const settle = () => {
      fit()
      place()
      // No room left over a tall drawer, and the button that had the focus is hidden: the chat takes it.
      const held = document.activeElement
      if (held?.closest('[data-starmap-overlay]') && getComputedStyle(held).visibility === 'hidden') input.current?.focus({ preventScroll: true })
    }
    settle()
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(settle)
    observer.observe(element)
    // The tree's box: a turned phone or a taller composer moves the drawer's room, not always its height.
    if (element.parentElement) observer.observe(element.parentElement)
    return () => observer.disconnect()
  }, [place, fit, open, peek, tucked, wide])

  const history = (list: Entry[]): ChatLine[] =>
    list
      .flatMap((entry): ChatLine[] =>
        entry.kind === 'murmi' || entry.kind === 'student' ? [{ role: entry.kind, text: entry.text.slice(0, LINE_MAX) }] : [],
      )
      .slice(-HISTORY_MAX)

  async function ask(list: Entry[]) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    const outcome = await server.chat({ messages: history(list) }, candidates, controller.signal)
    if (controller.signal.aborted) return
    pending.current = null
    setBusy(false)
    if (outcome.kind === 'reply') {
      add({ kind: 'murmi', text: outcome.reply })
      const fresh = outcome.suggestions.filter((suggestion) => targets.has(suggestion.targetId))
      if (fresh.length > 0) add({ kind: 'cards', suggestions: fresh })
    } else {
      add({ kind: 'notice', notice: outcome.kind })
    }
  }

  function send(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim().slice(0, STUDENT_TEXT_MAX)
    if (!text || busy) return
    setDraft('')
    setNote('')
    const entry: Entry = { key: nextKey.current++, kind: 'student', text }
    const list = [...shown, entry]
    setEntries(list)
    void ask(list)
  }

  /** Asks again with the conversation as it stood when that turn failed (the student's line last). */
  function retry(key: number) {
    if (busy) return
    const index = shown.findIndex((entry) => entry.key === key)
    setEntries(shown.filter((entry) => entry.key !== key))
    void ask(shown.slice(0, index))
  }

  async function store(next: string[]): Promise<boolean> {
    setSaving(true)
    const outcome = await server.save(next)
    setSaving(false)
    if (outcome.kind === 'saved') {
      onSaved(outcome.lighthouses)
      return true
    }
    const message =
      outcome.kind === 'limit'
        ? t('lighthouse.limit')
        : outcome.kind === 'unknown_target'
          ? t('lighthouse.unknownTarget')
          : t('lighthouse.saveFailed')
    setNote(message)
    return false
  }

  async function choose(id: string) {
    if (lighthouses.includes(id) || saving) return
    if (lighthouses.length >= LIGHTHOUSE_MAX) {
      setNote(t('lighthouse.limit'))
      return
    }
    setNote('')
    if (!(await store([...lighthouses, id]))) return
    markGuideSeen()
    add({ kind: 'murmi', text: t('lighthouse.lit', { name: nameOf(id) }) })
    setAnnouncement(t('lighthouse.announceSet', { name: nameOf(id) }))
    // Folded to its title line, so the way to the lighthouse is seen (#869).
    setPeek(true)
    window.setTimeout(() => expand.current?.focus({ preventScroll: true }), 0)
  }

  async function remove(id: string) {
    if (saving) return
    setNote('')
    if (!(await store(lighthouses.filter((kept) => kept !== id)))) return
    setAnnouncement(t('lighthouse.announceRemoved', { name: nameOf(id) }))
    input.current?.focus({ preventScroll: true })
  }

  function openPanel() {
    focusInput.current = true
    setPeek(false)
    setAsked(true)
    onOpenChange(true)
  }

  function unfold() {
    setPeek(false)
    window.setTimeout(() => input.current?.focus({ preventScroll: true }), 0)
  }

  function close() {
    pending.current?.abort()
    pending.current = null
    setBusy(false)
    markGuideSeen()
    onOpenChange(false)
    window.setTimeout(() => toggle.current?.focus({ preventScroll: true }), 0)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }

  return (
    <>
      {(() => {
        // An icon only, like the other corner buttons; the name is its label and tooltip, the count a small badge.
        const label = lighthouses.length > 0 ? `${t('lighthouse.toggle')} (${lighthouses.length}/${LIGHTHOUSE_MAX})` : t('lighthouse.toggle')
        const button = (
          <button
            ref={toggle}
            type="button"
            data-lighthouse-toggle
            aria-expanded={open}
            aria-controls="starmap-lighthouse-guide"
            aria-label={label}
            title={label}
            onClick={() => (open ? close() : openPanel())}
            className={cn(
              'relative',
              corner?.host
                ? corner.buttonClass
                : 'starmap-flat absolute right-16 bottom-0 z-10 grid size-11 cursor-pointer place-items-center rounded-full text-[color:var(--on-sky-plain)]',
              open && 'text-[color:var(--shell136-gold)]',
            )}
          >
            <Sparkle size={16} />
            {lighthouses.length > 0 && (
              <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-[color:var(--shell136-gold)] px-1 text-center text-[10px] leading-4 font-bold text-[color:var(--sky)]">
                {lighthouses.length}
              </span>
            )}
          </button>
        )
        return corner?.host ? createPortal(button, corner.host) : button
      })()}

      <p className="sr-only" role="status" data-lighthouse-announce>
        {announcement}
      </p>

      {open && (
        <section
          ref={panelRef}
          id="starmap-lighthouse-guide"
          data-lighthouse-guide
          data-lighthouse-drawer={(!wide && !peek) || undefined}
          data-peek={peek || undefined}
          data-tucked={tucked || undefined}
          aria-labelledby="starmap-lighthouse-title"
          aria-busy={busy}
          onKeyDown={onKeyDown}
          className={cn(
            // Open, Murmi's head is over its edge; folded, it is a line (or Murmi alone), and Murmi small in it.
            'absolute z-20 flex flex-col gap-2.5 rounded-[var(--corner-card)] border border-transparent text-[color:var(--on-sky-text)]',
            !peek && 'pointer-events-none pt-[calc(var(--murmi-head-room)+14px)] *:pointer-events-auto',
            peek && aside && 'invisible',
            wide
              ? // wide: a narrow panel at the right, beside the map's own buttons
                cn('right-24 bottom-14 max-h-[calc(100%-3.5rem)] px-4', peek ? 'w-auto py-2' : 'w-[min(360px,calc(100%-7.5rem))] pb-3.5')
              : // phone: a drawer from the bottom of the tree
                // (folded, a bar that ends before the corner buttons, then Murmi alone)
                tucked
                ? 'bottom-1 left-3 rounded-full!'
                : peek
                  ? 'right-17 bottom-1 left-3 py-1.5 pr-1.5 pl-3'
                  : 'inset-x-0 bottom-0 max-h-full rounded-b-none px-3.5 pb-3 data-[motion-moving]:overflow-hidden',
          )}
        >
          <div className={cn('murmi-ground starmap-flat-bubble', peek && 'top-0!', !wide && (tucked ? 'rounded-full!' : !peek && 'rounded-b-none!'))} />
          {!peek && <MurmiStands mood="waving" />}
          <div className={cn('flex items-center gap-2.5', !peek && 'murmi-beside')}>
            {tucked ? (
              <button
                ref={expand}
                type="button"
                data-lighthouse-tucked
                aria-label={t('lighthouse.expand')}
                title={t('lighthouse.expand')}
                onClick={unfold}
                className="grid size-12 cursor-pointer place-items-center rounded-full"
              >
                <Murmi mood="waving" size={36} />
              </button>
            ) : (
              peek && <Murmi mood="waving" size={40} />
            )}
            <h2 id="starmap-lighthouse-title" className={peek ? 'sr-only' : 'm-0 flex-1 text-[15px] leading-[1.35] font-semibold'}>
              {t('lighthouse.title')}
            </h2>
            {peek && !tucked && (
              <button
                ref={expand}
                type="button"
                onClick={unfold}
                className={cn(TEXT_BUTTON, 'h-8 rounded-[var(--corner-list)] px-2 whitespace-nowrap pointer-coarse:before:-inset-y-[6px]')}
              >
                {t('lighthouse.expand')}
              </button>
            )}
            {!tucked && (
              <button
                type="button"
                data-lighthouse-later
                onClick={close}
                className={cn(TEXT_BUTTON, 'h-8 rounded-[var(--corner-list)] px-2 whitespace-nowrap pointer-coarse:before:-inset-y-[6px]')}
              >
                {t('lighthouse.later')}
              </button>
            )}
          </div>

          {!peek && (
            <>
              {lighthouses.length > 0 && (
                <ul aria-label={t('lighthouse.current')} data-lighthouse-current className="m-0 flex list-none flex-wrap gap-1.5 p-0 pointer-coarse:gap-y-3">
                  {lighthouses.map((id) => (
                    <li
                      key={id}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[color:var(--on-sky-field-rule)] bg-white/5 pr-1 pl-2.5 text-[13px] font-semibold"
                    >
                      <Sparkle />
                      <span>{nameOf(id)}</span>
                      <button
                        type="button"
                        onClick={() => void remove(id)}
                        aria-label={t('lighthouse.removeLabel', { name: nameOf(id) })}
                        className={cn(TEXT_BUTTON, 'h-[26px] rounded-full px-2 pointer-coarse:before:-inset-y-[9px]')}
                      >
                        {t('lighthouse.remove')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div
                ref={log}
                role="log"
                aria-live="polite"
                aria-label={t('lighthouse.log')}
                data-lighthouse-log
                onScroll={({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) => {
                  if (scrollHeight - clientHeight - scrollTop < 2) end.current = scrollTop
                  // Short of the end but no further up: the room got lower, nobody scrolled.
                  else if (end.current !== null && scrollTop < end.current) end.current = null
                }}
                className="flex min-h-24 flex-auto flex-col gap-2 overflow-y-auto overscroll-contain pr-0.5"
              >
                {shown.map((entry) => {
                  if (entry.kind === 'murmi' || entry.kind === 'student') {
                    return (
                      <p
                        key={entry.key}
                        data-chat={entry.kind}
                        className={[
                          'm-0 max-w-[88%] rounded-[14px] px-3 py-2 t-body break-words whitespace-pre-wrap [overflow-wrap:anywhere]',
                          entry.kind === 'murmi'
                            ? 'self-start rounded-bl-[4px] border border-[color:var(--edge-lo)] bg-white/[.06] text-[color:var(--on-sky-text-body)]'
                            : 'self-end rounded-br-[4px] bg-white/15 text-[color:var(--on-sky-text)]',
                        ].join(' ')}
                      >
                        {entry.text}
                      </p>
                    )
                  }
                  if (entry.kind === 'notice') {
                    return (
                      <p
                        key={entry.key}
                        data-chat-notice={entry.notice}
                        className="m-0 max-w-[88%] self-start rounded-[14px] rounded-bl-[4px] border border-[color:var(--edge-lo)] bg-white/[.06] px-3 py-2 t-body text-[color:var(--on-sky-text)]"
                      >
                        <span>{t(entry.notice === 'over_quota' ? 'lighthouse.overQuota' : 'lighthouse.failed')}</span>
                        {entry.notice === 'failed' && (
                          <button
                            type="button"
                            onClick={() => retry(entry.key)}
                            className={cn(TEXT_BUTTON, 'ml-2 h-7 rounded-full border border-[color:var(--on-sky-field-rule)] px-2.5 text-[color:var(--on-sky-text)] pointer-coarse:before:-inset-y-[8px]')}
                          >
                            {t('lighthouse.retry')}
                          </button>
                        )}
                      </p>
                    )
                  }
                  return entry.suggestions.map((suggestion) => {
                    const target = targets.get(suggestion.targetId)
                    const name = nameOf(suggestion.targetId)
                    const isSet = lighthouses.includes(suggestion.targetId)
                    return (
                      <div
                        key={`${entry.key}:${suggestion.targetId}`}
                        data-lighthouse-card={suggestion.targetId}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-2.5 gap-y-0.5 rounded-xl border border-[color:var(--edge-lo)] bg-white/[.04] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-1.5 t-label">
                          <Sparkle />
                          <span>{name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void choose(suggestion.targetId)}
                          aria-disabled={isSet || saving}
                          aria-label={t(isSet ? 'lighthouse.isSetLabel' : 'lighthouse.setLabel', { name })}
                          className={cn(GOLD_BUTTON, 'row-span-2 h-9 px-3 text-[13px] pointer-coarse:before:-inset-y-[4px]')}
                        >
                          {t(isSet ? 'lighthouse.isSet' : 'lighthouse.set')}
                        </button>
                        <div className="t-meta text-[color:var(--on-sky-text-caption)]">
                          {suggestion.kind === 'horizon' || target?.kind === 'horizon' ? t('lighthouse.horizon') : (target?.subjectName ?? '')}
                        </div>
                        {suggestion.why && (
                          <p className="col-span-2 mt-1 mb-0 text-[13px] leading-[1.45] text-[color:var(--on-sky-text-body)] [overflow-wrap:anywhere]">
                            {suggestion.why}
                          </p>
                        )}
                      </div>
                    )
                  })
                })}
                {busy && (
                  <p data-chat-thinking className="m-0 self-start px-3 py-2 t-body text-[color:var(--on-sky-text-caption)]">
                    {t('lighthouse.thinking')}
                  </p>
                )}
              </div>

              <p role="status" data-lighthouse-note className="m-0 text-[13px] leading-[1.4] text-[color:var(--on-sky-text)] empty:hidden">
                {note}
              </p>

              <form className="m-0 flex items-center gap-2" onSubmit={send} autoComplete="off">
                <label htmlFor="starmap-lighthouse-input" className="sr-only">
                  {t('lighthouse.inputLabel')}
                </label>
                <input
                  ref={input}
                  id="starmap-lighthouse-input"
                  type="text"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={STUDENT_TEXT_MAX}
                  enterKeyHint="send"
                  placeholder={t('lighthouse.inputLabel')}
                  className="h-10 min-w-0 flex-1 rounded-[var(--corner-list)] border border-[color:var(--on-sky-field-rule)] bg-white/[.06] px-3 text-[15px] text-[color:var(--on-sky-text)] placeholder:text-[color:var(--on-sky-text-caption)] max-sm:text-[16px]"
                />
                <button
                  type="submit"
                  aria-disabled={busy || !draft.trim()}
                  className={cn(GOLD_BUTTON, 'h-10 px-4 text-[14px] pointer-coarse:before:-inset-y-[2px]')}
                >
                  {t('lighthouse.send')}
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </>
  )
}
