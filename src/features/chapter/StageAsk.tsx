import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MessageCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Composer } from '@/components/base'
import { focusFieldAt, type ComposerCursor } from '@/components/base/composerCursor'
import { ComposerPlace } from '@/components/base/ComposerPlace'
import { UsagePeriodPausedNotice } from '@/components/usagePeriod/UsagePeriodRenewal'
import { AskPanel } from '@/features/ask/AskPanel'
import { ASK_RECENT_STAND, AskRecent, recentFieldKeys } from '@/features/ask/AskRecent'
import { AskReopen } from '@/features/ask/AskReopen'
import {
  ASK_PANEL,
  ASK_REOPEN,
  ASK_SHEET,
  ASK_SURFACE_BACKGROUND,
  askDim,
  PHONE_COMPOSER_BOTTOM,
  sheetHeightFor,
} from '@/features/ask/askLayout'
import { clearAskQuote, useAskQuoteStore, type AskPractice } from '@/features/ask/practiceContext'
import { QuoteSelection } from '@/features/chapter/QuoteSelection'
import { StageAskTipBubble, StageAskTipStatus, useEdgeTipPlace, useStageAskTip, type StuckCue } from '@/features/chapter/StageAskTip'
import { useAskController, type AskController } from '@/features/ask/useAskController'
import { useAskKeyboard } from '@/features/ask/useAskKeyboard'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { useCoverShell } from '@/layouts/shellCover'
import { MotionAside, MotionWidth, useMotionSurface } from '@/motion'
import { useAskStore } from '@/store/askStore'
import { useVoiceQuestionInput } from '@/hooks/student/useVoiceQuestionInput'

/**
 * The docked composer's room under it: on a phone the same bottom as Ask's docked composer elsewhere,
 * `max(34px, safe area)` (#881); on a wider screen 22.
 */
const DOCK_BOTTOM = 'pb-[var(--ask-dock-bottom)] sm:pb-[22px]'
const DOCK_BOTTOM_VALUE = { '--ask-dock-bottom': PHONE_COMPOSER_BOTTOM } as CSSProperties

/**
 * Wide enough for the exercise and the 420 panel side by side (Placement:
 * "Practice stage: question column 620, left offset 360"). Narrower screens
 * get the phone's arrangement: the composer under the stage and a sheet.
 */
export const STAGE_SIDE_QUERY = '(min-width: 1024px)'

/**
 * A short window (#975): a small phone, a phone turned on its side, a page
 * zoomed in. The question needs the height the docked rows take: Skip goes
 * beside Check, and the docked composer becomes one button -- beside the
 * action row on a phone; on a wide screen there is the tab on the edge. Under
 * about 500 px the page scrolls as one, the docked rows after the answer
 * (chapter.css).
 */
export const STAGE_SHORT_QUERY = '(max-height: 740px)'

/** Lower still the page scrolls as one, not the exercise alone: the same line as chapter.css's. */
export const STAGE_PAGE_QUERY = '(max-height: 500px)'

/** The docked composer, or the place kept for it while the sheet is open, or the button it is in a short window. */
const DOCKED = '[data-composer-place], [data-ask-docked] [data-composer], [data-ask-compact] button'

/** The tab on the stage's edge, or its place while the panel is open; about as high as the tab is. */
const EDGE = '[data-ask-handle]:not([data-motion-copy] *), [data-ask-edge-place]'
const EDGE_HEIGHT = 112

const NOT_STUCK: StuckCue = { wrong: false, waiting: null }

/**
 * Ask beside the stage, driven like Ask anywhere else (`useAskController`):
 * the conversation and the draft are the student's one Ask, so a conversation
 * begun beside an exercise is the same one on the map afterwards. Only whether
 * it is open belongs to the stage, and it starts closed at every width (card
 * 136): the exercise has the stage, and Ask is a tab on its edge on a wide
 * screen, the composer under it on a phone. Opening a conversation here does
 * not leave Ask open over the map.
 */
export function useStageAskController(side: boolean, off = false): AskController {
  const base = useAskController()
  const storeClose = useAskStore((state) => state.close)
  const [open, setOpen] = useState(false)
  const [was, setWas] = useState({ side, off })
  // Narrowing docks it again rather than turning it into a sheet over the
  // exercise, and widening does not open it. Ask switched off (a quiz)
  // closes it; switched on again, it is as on arrival: closed.
  if (side !== was.side || off !== was.off) {
    setWas({ side, off })
    setOpen(false)
  }
  const { setDraft, select: baseSelect, open: planetOpen } = base

  const openWithDraft = useCallback(
    (value: string) => {
      setDraft(value)
      if (!off) setOpen(true)
    },
    [off, setDraft],
  )
  const select = useCallback(
    (conversationId: string | null) => {
      baseSelect(conversationId)
      if (!planetOpen) storeClose()
    },
    [baseSelect, planetOpen, storeClose],
  )
  const close = useCallback(() => setOpen(false), [])
  // Back to the panel beside the exercise, on the conversation it was showing:
  // only whether it is open belongs to the stage, and the conversation is the
  // student's one Ask (#125).
  const reopen = useCallback(() => {
    if (!off) setOpen(true)
  }, [off])

  return useMemo(
    () => ({ ...base, entry: 'stage' as const, open: open && !off, openWithDraft, reopen, select, close }),
    [base, open, off, openWithDraft, reopen, select, close],
  )
}

/**
 * The practice stage with Ask beside it (#12 points 4 and 6, #13 point 1).
 *
 * - wide: closed on arrival (card 136): the composer is docked under the
 *   stage and a tab on its right edge opens a 420 panel beside it; typing in
 *   the composer opens it too.
 * - narrow: the composer is docked under the stage; typing raises a 72% sheet
 *   over the dimmed, inert stage (and the bar), which keeps the keyboard in
 *   it, closes on Esc, a tap on the dim or a drag down. It opens out of that
 *   composer and goes back into it, as on the star map (`src/motion`).
 *
 * Ask knows the exercise on screen through `practice`: its three ids go out
 * with every question (#56). The panel and the sheet are light surfaces,
 * siblings of the sky. 「问这段」 watches the whole of it -- the exercise and
 * the answers in Ask alike -- and hands what was chosen to the composer.
 *
 * `off` (the short quiz, `quiz.ts`): the panel and the sheet are closed and
 * the docked composer is disabled, with `off` as the one-line reason.
 *
 * Closed, a conversation is found again from the docked composer, as on the
 * star map: a press on its field offers the latest conversations and the way
 * to all of them (`AskRecent`), and the one chosen opens beside the exercise.
 * The round `AskReopen` button at the end of the composer's row went for the
 * same reason it went from the map (it and the composer were two ways into
 * the same thread); it stays only while the usage period is paused (#615),
 * when the field is shut and it is the one way to read old conversations. On
 * a wide screen the tab on the stage's right edge is unchanged.
 *
 * A student new to Ask who seems stuck -- a first wrong answer, or a minute
 * without answering (`stuck`) -- is shown once where Ask is (#586,
 * `StageAskTip.tsx`): beside the edge tab on a wide screen, over the docked
 * composer on a phone; not during a quiz, nor while Ask is open.
 */
export function StageWithAsk({
  children,
  practice,
  subjectId,
  off,
  stuck = NOT_STUCK,
}: {
  children: ReactNode
  practice?: AskPractice
  subjectId?: string
  /** How the student is getting on with the exercise, for the "stuck?" tip. */
  stuck?: StuckCue
  /** Why Ask is off right now, if it is. */
  off?: string
}) {
  const { t } = useTranslation('chat')
  const side = useMediaQuery(STAGE_SIDE_QUERY)
  const short = useMediaQuery(STAGE_SHORT_QUERY)
  const controller = useStageAskController(side, Boolean(off))
  const { open, close } = controller
  const voice = useVoiceQuestionInput()
  // The usage period has ended (#615): the docked composer is greyed and says
  // why; on a phone the conversations still open from the reopen button beside
  // it, on a wide screen from the tab on the stage's edge.
  const usagePeriod = useAskUsagePeriod()
  const paused = usagePeriod.paused
  const sheet = open && !side
  const surface = useRef<HTMLElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const docked = useRef<HTMLDivElement>(null)
  const cursor = useRef<ComposerCursor | null>(null)
  const wasOpen = useRef(open)
  const wasOff = useRef(off)
  const composing = useRef(false)
  useCoverShell(sheet)
  // A short phone has no docked composer for Murmi to point at: the tip waits for a taller window,
  // neither drawn, read out nor spent (#975).
  const compactRoom = short && !side && !off
  const tip = useStageAskTip({ off: Boolean(off) || (short && !side), open, cue: stuck })
  const tipShown = tip.shown
  // By the edge tab, clear of the exercise's column (its answers stay pressable).
  const tipPlace = useEdgeTipPlace(host, tipShown && side)

  useEffect(() => {
    const opened = !wasOpen.current && open
    const closed = wasOpen.current && !open
    wasOpen.current = open
    // Switched off or on again (a quiz begun or over): the keyboard stays
    // where the stage put it.
    const switched = wasOff.current !== off
    wasOff.current = off
    if (switched) return
    // Closed: back to the composer it was opened from. Opened by the student
    // (not on arrival): into Ask's own. The cursor stays where it was in the text.
    const now = closed ? docked.current : opened ? surface.current : null
    const field = now?.querySelector<HTMLTextAreaElement>('[data-composer-field]')
    // On a wide screen it is still on its way up from the lower edge: nothing scrolls to meet it.
    if (field) focusFieldAt(field, cursor.current, side ? { preventScroll: true } : undefined)
    // In a short window the composer it was opened from is a button (#975).
    else if (closed) docked.current?.querySelector<HTMLElement>('[data-ask-compact] button')?.focus()
  }, [open, off, side])

  const setQuote = useAskQuoteStore((state) => state.setQuote)
  // A quote belongs to where it was taken from (#263): leaving the exercise --
  // for the next one, a quiz, or off the stage altogether -- drops it, and so
  // does leaving the conversation a quoted answer is in.
  const challengeId = practice?.context.challengeId ?? null
  useEffect(() => clearAskQuote, [challengeId])
  const { conversationId } = controller
  useEffect(
    () => () => {
      if (useAskQuoteStore.getState().quote?.source.kind === 'message') clearAskQuote()
    },
    [conversationId],
  )
  // As on the star map: the student's own ways of closing the sheet take it
  // back into the docked composer first. The panel beside the exercise comes
  // out of the tab on the edge and goes back into it; closed, it is gone at
  // once, and a copy of it goes.
  const motion = useMotionSurface({
    role: side ? 'surface' : 'sheet',
    open,
    surface,
    origin: () => (side ? host.current?.querySelector<HTMLElement>(EDGE) : page.current?.querySelector<HTMLElement>(DOCKED)) ?? null,
    anchor: side ? undefined : '[data-composer]',
    linger: side ? 'copy' : false,
    backdrop: [backdrop, () => document.querySelector<HTMLElement>('[data-top-bar-dim]')],
    behind: page,
    onClose: close,
  })
  // The Ask button of a short phone stands over the action row's end: the row keeps room for it, as wide as
  // it is in this language (chapter.css).
  const compact = useRef<HTMLButtonElement>(null)
  const compactShown = compactRoom && (!open || motion.closing)
  useLayoutEffect(() => {
    const button = compact.current
    const stage = host.current
    if (!compactShown || !button || !stage) return
    const keep = () => stage.style.setProperty('--ask-compact-width', `${button.offsetWidth}px`)
    keep()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(keep)
    watch?.observe(button)
    return () => watch?.disconnect()
  }, [compactShown])
  const { surfaceRef } = motion
  const attach = useCallback(
    (element: HTMLElement | null) => {
      surfaceRef(element)
      surface.current = element
    },
    [surfaceRef],
  )
  const leave = sheet ? motion.requestClose : close
  const panelController = useMemo(() => ({ ...controller, close: leave }), [controller, leave])
  const onKeyDown = useAskKeyboard(surface, { trap: sheet, active: open, onEscape: leave })

  // A press on the docked field: the latest conversations, and the way to all
  // of them (`AskRecent`), as on the star map. The one chosen opens here.
  const [recentOpen, setRecentOpen] = useState(false)
  const recentId = useId()
  const dockedField = useCallback(() => docked.current?.querySelector<HTMLElement>('[data-composer-field]') ?? null, [])
  const { select, reopen } = controller
  const openRecent = useCallback(
    (id: string | null) => {
      setRecentOpen(false)
      select(id)
      reopen()
    },
    [select, reopen],
  )
  const closeRecent = useCallback(
    (refocus: boolean) => {
      setRecentOpen(false)
      if (refocus) dockedField()?.focus()
    },
    [dockedField],
  )
  // The microphone's bubble stands in the same place (#789): one at a time, as on the star map.
  const [micBubble, setMicBubble] = useState(false)
  const onMicBubble = useCallback((shown: boolean) => {
    setMicBubble(shown)
    if (shown) setRecentOpen(false)
  }, [])
  // Gone with Ask open, during a quiz, or with the period paused (the field is shut).
  const recentShown = recentOpen && !open && !off && !paused && !micBubble

  const onDockedChange = useCallback(
    (value: string) => {
      setRecentOpen(false)
      if (value.trim().length > 0 && !composing.current) controller.openWithDraft(value)
      else controller.setDraft(value)
    },
    [controller],
  )

  return (
    <div ref={host} data-stage-host data-ask-guide={tipShown ? (side ? 'edge' : 'docked') : undefined} className="relative flex min-h-0 flex-1 overflow-hidden">
      {/* The exercise moves over as the panel comes: one of it, never cut. Squeezed by the panel (a window under
        * about 1200 px), the question and its action row are laid out once, at the width they end at (#970). */}
      <MotionWidth
        id={side && open ? 'beside' : 'whole'}
        back={!open}
        foot="[data-ask-docked]"
        over="[data-stage-action-bar]"
        heavy="[data-stage-center] > *, [data-stage-action-bar] > *"
        ref={page}
        data-surface="sky"
        data-stage-page
        data-stage-layout={side ? 'side' : 'phone'}
        data-stage-short={short || undefined}
        data-ask-compact-room={compactRoom || undefined}
        inert={sheet || undefined}
        className="relative flex min-w-0 flex-1 flex-col bg-sky text-on-sky"
        // Always a layer of its own on a phone, where it steps back behind the
        // sheet: becoming one then paints and rasters the whole exercise anew,
        // holding the frame the sheet opens in (as the star map's, `AskHost`).
        style={side ? undefined : { backfaceVisibility: 'hidden' }}
      >
        <div data-stage-fill className="flex min-h-0 flex-1 flex-col">{children}</div>
        <StageAskTipStatus shown={tipShown} />
        {/* The docked composer's room while the sheet is open, so the exercise behind it does not move. */}
        {sheet && !motion.closing && !short && (
          <div data-ask-dock-room className={`flex shrink-0 justify-center ${DOCK_BOTTOM}`} style={DOCK_BOTTOM_VALUE}>
            <div data-stage-column className="flex w-full max-w-[var(--stage-column)]">
              <ComposerPlace className="min-w-0 flex-1" style={{ marginRight: paused ? ASK_REOPEN.size + ASK_REOPEN.gap : undefined }} />
            </div>
          </div>
        )}
        {/* A short window: one button for the composer, beside the action row; none on a wide screen, which has the tab (#975). */}
        {compactShown && (
          <div ref={docked} data-ask-docked data-ask-compact data-surface="sky" className="flex justify-center">
            <div data-stage-column className="flex w-full max-w-[var(--stage-column)] justify-end">
              <button
                ref={compact}
                type="button"
                title={t('ask.practice.placeholder')}
                // With the usage period paused the field is shut: this finds the old conversations (#615).
                onClick={() => (paused ? controller.reopen() : controller.openWithDraft(controller.draft))}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-solid border-[color:var(--accent-on-sky)] bg-[color:var(--sky-2)] px-3.5 text-[15px] font-semibold text-[color:var(--on-sky-text)] hover:bg-[color:var(--node-fill)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                style={{ height: ASK_REOPEN.size }}
              >
                <MessageCircle size={20} strokeWidth={2} aria-hidden="true" className="text-[color:var(--accent-on-sky)]" />
                {/* Under 360 px wide only the icon shows; the word is still its name (chapter.css). */}
                <span data-ask-compact-label>{t('ask136.handle')}</span>
              </button>
            </div>
          </div>
        )}
        {!short && (!open || motion.closing) && (
          <div ref={docked} data-ask-docked data-surface="sky" className={`flex shrink-0 justify-center ${DOCK_BOTTOM}`} style={DOCK_BOTTOM_VALUE}>
            {/* Same column and gutter as the question and its action row (chapter.css). */}
            <div data-stage-column className="flex w-full max-w-[var(--stage-column)] flex-col gap-1.5">
              {tipShown && !side && <StageAskTipBubble edge={false} onDismiss={tip.dismiss} />}
              {off && (
                <p data-ask-off id="stage-ask-off" className="m-0 text-center text-[13px] text-[color:var(--on-sky-text-body)]">
                  {off}
                </p>
              )}
              {!off && paused && usagePeriod.entitlement && (
                <UsagePeriodPausedNotice
                  id="stage-ask-paused"
                  entitlement={usagePeriod.entitlement}
                />
              )}
              <div className="flex items-center gap-2">
              <div className={`relative min-w-0 flex-1 ${ASK_RECENT_STAND}`}>
              <AskRecent open={recentShown} id={recentId} field={dockedField} onSelect={openRecent} onClose={closeRecent} />
              <Composer
                cursor={cursor}
                disabled={Boolean(off) || paused}
                // A quiz in progress keeps its own line and placeholder; only the
                // ended usage period says so in the field (#615).
                disabledPlaceholder={!off && paused ? t('ask.pausedPlaceholder') : undefined}
                describedBy={off ? 'stage-ask-off' : paused ? 'stage-ask-paused' : undefined}
                value={controller.draft}
                onChange={onDockedChange}
                onCompositionStart={() => {
                  composing.current = true
                }}
                onCompositionEnd={(value) => {
                  composing.current = false
                  if (value.trim().length > 0) controller.openWithDraft(value)
                }}
                onSubmit={(value) => controller.openWithDraft(value)}
                onFieldClick={() => {
                  if (!micBubble) setRecentOpen(true)
                }}
                onFieldKeyDown={(event) => {
                  if (recentShown) recentFieldKeys(event, recentId, () => setRecentOpen(false))
                }}
                fieldPopup={off || paused ? undefined : { id: recentId, expanded: recentShown }}
                dictation
                voice={voice}
                onBubbleChange={onMicBubble}
                label={t('ask.composerLabel')}
                placeholder={t('ask.practice.placeholder')}
              />
              </div>
              {/* Only while the period is paused: the field is shut, and this is the way to the old conversations (#615). */}
              {!off && !side && paused && <AskReopen onOpen={controller.reopen} resuming={controller.conversationId !== null} />}
              </div>
            </div>
          </div>
        )}
      </MotionWidth>

      {/* The way into Ask on a wide screen while it is closed: a tab on the stage's right edge. */}
      {side && (
        <div className="absolute top-1/2 right-0 z-10 flex -translate-y-1/2 items-center gap-3">
          {tipShown && !open && !off && <StageAskTipBubble edge place={tipPlace} onDismiss={tip.dismiss} />}
          <MotionAside away={open || Boolean(off)} role="aside">
            {!open && !off && <AskReopen edge onOpen={controller.reopen} resuming={controller.conversationId !== null} />}
          </MotionAside>
        </div>
      )}

      {/* Where that tab stands, for the panel to come out of. */}
      {side && open && <span data-ask-edge-place aria-hidden="true" className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2" style={{ width: ASK_REOPEN.size, height: EDGE_HEIGHT }} />}

      {sheet && (
        <div
          ref={backdrop}
          data-ask-backdrop
          aria-hidden="true"
          onClick={leave}
          className="absolute inset-0"
          style={{ background: askDim(ASK_SHEET.dim) }}
        />
      )}

      {open &&
        (side ? (
          <aside
            ref={attach}
            aria-label={t('ask.title')}
            data-ask-surface="panel"
            data-ask-entry="stage"
            data-ask-conversation={controller.conversationId ?? ''}
            onKeyDown={onKeyDown}
            data-surface="sky"
            className="relative shrink-0 border-l border-[color:var(--float-border)] text-ink"
            style={{
              width: ASK_PANEL.width,
              background: ASK_SURFACE_BACKGROUND.panel,
            } as CSSProperties}
          >
            <AskPanel controller={controller} cursor={cursor} layout="panel" subjectId={subjectId} practice={practice} />
          </aside>
        ) : (
          <section
            ref={attach}
            role="dialog"
            aria-modal
            aria-label={t('ask.title')}
            data-ask-surface="sheet"
            data-ask-entry="stage"
            data-ask-conversation={controller.conversationId ?? ''}
            {...motion.surfaceProps}
            onKeyDown={onKeyDown}
            data-surface="sky"
            className="absolute inset-x-0 bottom-0 flex flex-col overflow-hidden border-t border-[color:var(--float-border)] text-ink"
            style={{
              background: ASK_SURFACE_BACKGROUND.sheet,
              height: sheetHeightFor('stage'),
              borderRadius: `${ASK_SHEET.radius}px ${ASK_SHEET.radius}px 0 0`,
            } as CSSProperties}
          >
            <div {...motion.dragHandle} data-motion-part="edge" className="flex shrink-0 touch-none justify-center pt-2">
              <span
                aria-hidden="true"
                title={t('ask.grabber')}
                className="rounded-[3px] bg-tertiary"
                style={{ width: ASK_SHEET.grabber.width, height: ASK_SHEET.grabber.height }}
              />
            </div>
            <div className="min-h-0 flex-1">
              <AskPanel
                controller={panelController}
                cursor={cursor}
                layout="sheet"
                subjectId={subjectId}
                practice={practice}
                headerHandle={motion.dragHandle}
              />
            </div>
          </section>
        ))}

      {/* A quoted passage opens Ask with it waiting above the composer (#56). */}
      {!off && (
        <QuoteSelection
          scope={host}
          onQuote={(quote) => {
            setQuote(quote.source.kind === 'message' ? { ...quote, conversationId } : quote)
            controller.openWithDraft(controller.draft)
          }}
        />
      )}
    </div>
  )
}
