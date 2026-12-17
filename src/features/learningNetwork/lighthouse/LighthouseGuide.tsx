/*
 * Murmi's lighthouse chat in the learning network (#834, ADR 0008 decision 6).
 *
 * Wide screens: a narrow panel at the top right, the middle of the map left
 * free. Phones: a drawer from the bottom, which folds to one line once a
 * lighthouse is set so the map shows it. Not a modal: the network behind it
 * still moves. It is part of the first-time guide: the first time a student
 * with no lighthouse opens the network, it opens by itself; "Maybe later"
 * remembers that it was offered.
 *
 * Murmi's first line is fixed text, no model call. The student types freely;
 * Murmi's suggestions come as cards, and nothing is set until the student
 * presses "Set as lighthouse" on one. Two at most: a third is refused with a
 * plain message. Every word the model wrote is rendered as a text node, never
 * as HTML. A failed or over-quota turn says so in the chat and never blocks
 * anything else: the cards, the lighthouses and the map keep working.
 *
 * `WithLighthouses` owns the lighthouses and hands the network page what it
 * draws (`LighthouseLayer.tsx`) and this panel, so the page itself changes by
 * a prop.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Murmi } from '@/components/brand/Murmi'
import { COLUMN_WIDTH, type NetworkLayout, type Point } from '@/features/learningNetwork/layout/layoutNetwork'
import type { ZoneLocale } from '@/features/learningNetwork/layout/networkInput'
import {
  HISTORY_MAX,
  LIGHTHOUSE_MAX,
  LINE_MAX,
  STUDENT_TEXT_MAX,
  type ChatLine,
  type LighthouseSuggestion,
} from '@/features/learningNetwork/lighthouse/contract'
import { LighthouseLines, LighthouseMarks } from '@/features/learningNetwork/lighthouse/LighthouseLayer'
import { lighthouseCandidates, useLighthouseRoutes } from '@/features/learningNetwork/lighthouse/lighthouseRoutes'
import { useLighthouseServer } from '@/features/learningNetwork/lighthouse/lighthouseServer'
import { PHONE_WIDTH } from '@/features/learningNetwork/route/routeScene'
import { sparklePoints } from '@/features/starmap/components/StarGlyph'
import '@/features/starmap/starmap.css'

/** What the network page draws for the lighthouses, and where the panel goes. */
export type NetworkLighthouses = {
  /** Over the network's lines, under its stars. */
  /** Over the network's lines, under its stars; the flowing light holds still under reduced motion. */
  lines: (at: (point: Point) => Point, reducedMotion: boolean) => ReactNode
  /** Over the stars. `scale`: the camera's, for fitting names. */
  marks: (at: (point: Point) => Point, scale: number) => ReactNode
  /** HTML over the page: the toggle and the panel. */
  aside: ReactNode
}

/** Set once the guide was offered and put aside (or a lighthouse was set). */
export const GUIDE_SEEN_KEY = 'stoa:learning-network:lighthouse-guide-seen'

function guideSeen(): boolean {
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

function isPhone(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < PHONE_WIDTH
}

const SPARKLE = sparklePoints(6, 0.3)
  .map(([x, y]) => `${x},${y}`)
  .join(' ')

function Sparkle({ size = 13 }: { size?: number }) {
  return (
    <svg viewBox="-7 -7 14 14" width={size} height={size} aria-hidden="true" focusable="false" className="shrink-0 text-[color:var(--starmap-ice)]">
      <polygon points={SPARKLE} fill="currentColor" />
    </svg>
  )
}

type Entry =
  | { key: number; kind: 'murmi'; text: string }
  | { key: number; kind: 'student'; text: string }
  | { key: number; kind: 'cards'; suggestions: LighthouseSuggestion[] }
  | { key: number; kind: 'notice'; notice: 'over_quota' | 'failed' }

type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, 'key'> : never) : never

type Props = {
  layout: NetworkLayout
  language: ZoneLocale
  subjectNames: ReadonlyMap<string, string>
  /** The lighthouses the profile holds (`lighthousesOf`). */
  stored: readonly string[]
  children: (lighthouses: NetworkLighthouses) => ReactNode
}

export function WithLighthouses({ layout, language, subjectNames, stored, children }: Props) {
  const [held, setHeld] = useState<string[] | null>(null)
  const lighthouses = useMemo(() => {
    const placed = new Set(layout.nodes.map((node) => node.id))
    return (held ?? [...stored]).filter((id) => placed.has(id))
  }, [held, stored, layout])
  const routes = useLighthouseRoutes(layout, lighthouses)
  const [open, setOpen] = useState(() => lighthouses.length === 0 && !guideSeen())

  return (
    <>
      {children({
        lines: (at, reducedMotion) => <LighthouseLines layout={layout} routes={routes} at={at} reducedMotion={reducedMotion} />,
        marks: (at, scale) => <LighthouseMarks layout={layout} routes={routes} at={at} language={language} columnPx={COLUMN_WIDTH * scale} />,
        aside: (
          <LighthouseGuide
            layout={layout}
            language={language}
            subjectNames={subjectNames}
            lighthouses={lighthouses}
            onSaved={setHeld}
            open={open}
            onOpenChange={setOpen}
          />
        ),
      })}
    </>
  )
}

type GuideProps = {
  layout: NetworkLayout
  language: ZoneLocale
  subjectNames: ReadonlyMap<string, string>
  lighthouses: string[]
  onSaved: (lighthouses: string[]) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function LighthouseGuide({ layout, language, subjectNames, lighthouses, onSaved, open, onOpenChange }: GuideProps) {
  const { t } = useTranslation('starmap')
  const server = useLighthouseServer()
  const nodeById = useMemo(() => new Map(layout.nodes.map((node) => [node.id, node])), [layout])
  const nameOf = (id: string) => nodeById.get(id)?.names[language] ?? id
  const candidates = useMemo(() => new Set(lighthouseCandidates(layout, lighthouses)), [layout, lighthouses])

  const [entries, setEntries] = useState<Entry[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [peek, setPeek] = useState(false)
  const nextKey = useRef(1)
  const pending = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const expand = useRef<HTMLButtonElement>(null)
  const log = useRef<HTMLDivElement>(null)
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
        ? t('learningNetwork.lighthouse.openerHas', { names: lighthouses.map(nameOf).join(', ') })
        : t('learningNetwork.lighthouse.opener'),
  }
  const shown = entries.length > 0 ? entries : [opener]

  useEffect(() => {
    if (!open || !focusInput.current) return
    focusInput.current = false
    input.current?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [entries, busy])

  useEffect(() => () => pending.current?.abort(), [])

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
      const fresh = outcome.suggestions.filter((suggestion) => nodeById.has(suggestion.targetId))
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
        ? t('learningNetwork.lighthouse.limit')
        : outcome.kind === 'unknown_target'
          ? t('learningNetwork.lighthouse.unknownTarget')
          : t('learningNetwork.lighthouse.saveFailed')
    setNote(message)
    return false
  }

  async function choose(id: string) {
    if (lighthouses.includes(id) || saving) return
    if (lighthouses.length >= LIGHTHOUSE_MAX) {
      setNote(t('learningNetwork.lighthouse.limit'))
      return
    }
    setNote('')
    if (!(await store([...lighthouses, id]))) return
    markGuideSeen()
    add({ kind: 'murmi', text: t('learningNetwork.lighthouse.lit', { name: nameOf(id) }) })
    setAnnouncement(t('learningNetwork.lighthouse.announceSet', { name: nameOf(id) }))
    if (isPhone()) {
      setPeek(true)
      window.setTimeout(() => expand.current?.focus({ preventScroll: true }), 0)
    }
  }

  async function remove(id: string) {
    if (saving) return
    setNote('')
    if (!(await store(lighthouses.filter((kept) => kept !== id)))) return
    setAnnouncement(t('learningNetwork.lighthouse.announceRemoved', { name: nameOf(id) }))
    input.current?.focus({ preventScroll: true })
  }

  function openPanel() {
    focusInput.current = true
    setPeek(false)
    onOpenChange(true)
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

  const subjectName = (id: string) => subjectNames.get(id) ?? id

  return (
    <>
      <button
        ref={toggle}
        type="button"
        data-lighthouse-toggle
        aria-expanded={open}
        aria-controls="learning-network-lighthouse-guide"
        onClick={() => (open ? close() : openPanel())}
        className="absolute top-3 right-3 z-10 flex h-10 items-center gap-2 rounded-full border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)] px-3 text-[13px] font-bold text-[color:var(--on-sky-text)]"
      >
        <Sparkle size={15} />
        <span>{t('learningNetwork.lighthouse.toggle')}</span>
        {lighthouses.length > 0 && <span className="text-[color:var(--on-sky-text-caption)]">{lighthouses.length}/{LIGHTHOUSE_MAX}</span>}
      </button>

      <p className="sr-only" role="status" data-lighthouse-announce>
        {announcement}
      </p>

      {open && (
        <section
          id="learning-network-lighthouse-guide"
          data-lighthouse-guide
          data-peek={peek || undefined}
          aria-labelledby="learning-network-lighthouse-title"
          aria-busy={busy}
          onKeyDown={onKeyDown}
          className={[
            'starmap-flat-bubble absolute z-20 flex flex-col gap-2.5 text-[color:var(--on-sky-text)]',
            // wide: a narrow panel at the top right
            'top-16 right-3 max-h-[calc(100%-18rem)] w-[min(360px,calc(100%-1.5rem))] px-4 py-3.5',
            // phone: a drawer from the bottom
            'max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:w-auto max-sm:max-h-[64%] max-sm:rounded-b-none max-sm:px-3.5 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))]',
          ].join(' ')}
        >
          <div className="flex items-center gap-2.5">
            <Murmi mood="waving" size={40} />
            <h2 id="learning-network-lighthouse-title" className="m-0 flex-1 text-[15px] leading-[1.35] font-semibold">
              {t('learningNetwork.lighthouse.title')}
            </h2>
            {peek && (
              <button
                ref={expand}
                type="button"
                onClick={() => {
                  setPeek(false)
                  window.setTimeout(() => input.current?.focus({ preventScroll: true }), 0)
                }}
                className="h-8 rounded-[var(--corner-list)] px-2 text-[13px] font-bold whitespace-nowrap text-[color:var(--on-sky-plain)]"
              >
                {t('learningNetwork.lighthouse.expand')}
              </button>
            )}
            <button
              type="button"
              data-lighthouse-later
              onClick={close}
              className="h-8 rounded-[var(--corner-list)] px-2 text-[13px] font-bold whitespace-nowrap text-[color:var(--on-sky-plain)]"
            >
              {t('learningNetwork.lighthouse.later')}
            </button>
          </div>

          {!peek && (
            <>
              {lighthouses.length > 0 && (
                <ul aria-label={t('learningNetwork.lighthouse.current')} data-lighthouse-current className="m-0 flex list-none flex-wrap gap-1.5 p-0">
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
                        aria-label={t('learningNetwork.lighthouse.removeLabel', { name: nameOf(id) })}
                        className="h-[26px] rounded-full px-2 text-[12px] font-bold text-[color:var(--on-sky-plain)] hover:bg-[color:var(--on-sky-selected)]"
                      >
                        {t('learningNetwork.lighthouse.remove')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div
                ref={log}
                role="log"
                aria-live="polite"
                aria-label={t('learningNetwork.lighthouse.log')}
                data-lighthouse-log
                className="flex min-h-24 flex-auto flex-col gap-2 overflow-y-auto overscroll-contain pr-0.5"
              >
                {shown.map((entry) => {
                  if (entry.kind === 'murmi' || entry.kind === 'student') {
                    return (
                      <p
                        key={entry.key}
                        data-chat={entry.kind}
                        className={[
                          'm-0 max-w-[88%] rounded-[14px] px-3 py-2 text-[14px] leading-[1.45] break-words whitespace-pre-wrap [overflow-wrap:anywhere]',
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
                        className="m-0 max-w-[88%] self-start rounded-[14px] rounded-bl-[4px] border border-[color:var(--edge-lo)] bg-white/[.06] px-3 py-2 text-[14px] leading-[1.45] text-[color:var(--on-sky-text)]"
                      >
                        <span>{t(entry.notice === 'over_quota' ? 'learningNetwork.lighthouse.overQuota' : 'learningNetwork.lighthouse.failed')}</span>
                        {entry.notice === 'failed' && (
                          <button
                            type="button"
                            onClick={() => retry(entry.key)}
                            className="ml-2 h-7 rounded-full border border-[color:var(--on-sky-field-rule)] px-2.5 text-[13px] font-bold"
                          >
                            {t('learningNetwork.lighthouse.retry')}
                          </button>
                        )}
                      </p>
                    )
                  }
                  return entry.suggestions.map((suggestion) => {
                    const node = nodeById.get(suggestion.targetId)
                    const name = nameOf(suggestion.targetId)
                    const isSet = lighthouses.includes(suggestion.targetId)
                    return (
                      <div
                        key={`${entry.key}:${suggestion.targetId}`}
                        data-lighthouse-card={suggestion.targetId}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-2.5 gap-y-0.5 rounded-xl border border-[color:var(--edge-lo)] bg-white/[.04] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-1.5 text-[14px] leading-[1.3] font-bold">
                          <Sparkle />
                          <span>{name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void choose(suggestion.targetId)}
                          aria-disabled={isSet || saving}
                          aria-label={t(isSet ? 'learningNetwork.lighthouse.isSetLabel' : 'learningNetwork.lighthouse.setLabel', { name })}
                          className="starmap-gold row-span-2 h-9 rounded-[var(--corner-list)] px-3 text-[13px] font-extrabold aria-disabled:opacity-55"
                        >
                          {t(isSet ? 'learningNetwork.lighthouse.isSet' : 'learningNetwork.lighthouse.set')}
                        </button>
                        <div className="text-[12px] leading-[1.3] text-[color:var(--on-sky-text-caption)]">
                          {suggestion.kind === 'horizon' || node?.kind === 'horizon'
                            ? t('learningNetwork.lighthouse.horizon')
                            : subjectName(node?.subjectId ?? '')}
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
                  <p data-chat-thinking className="m-0 self-start px-3 py-2 text-[14px] text-[color:var(--on-sky-text-caption)]">
                    {t('learningNetwork.lighthouse.thinking')}
                  </p>
                )}
              </div>

              <p role="status" data-lighthouse-note className="m-0 text-[13px] leading-[1.4] text-[color:var(--on-sky-text)] empty:hidden">
                {note}
              </p>

              <form className="m-0 flex items-center gap-2" onSubmit={send} autoComplete="off">
                <label htmlFor="learning-network-lighthouse-input" className="sr-only">
                  {t('learningNetwork.lighthouse.inputLabel')}
                </label>
                <input
                  ref={input}
                  id="learning-network-lighthouse-input"
                  type="text"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={STUDENT_TEXT_MAX}
                  enterKeyHint="send"
                  placeholder={t('learningNetwork.lighthouse.inputLabel')}
                  className="h-10 min-w-0 flex-1 rounded-[var(--corner-list)] border border-[color:var(--on-sky-field-rule)] bg-white/[.06] px-3 text-[15px] text-[color:var(--on-sky-text)] placeholder:text-[color:var(--on-sky-text-caption)] max-sm:text-[16px]"
                />
                <button
                  type="submit"
                  aria-disabled={busy || !draft.trim()}
                  className="starmap-gold h-10 rounded-[var(--corner-list)] px-4 text-[14px] font-extrabold aria-disabled:opacity-55"
                >
                  {t('learningNetwork.lighthouse.send')}
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </>
  )
}
