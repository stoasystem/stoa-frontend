/*
 * The practice stage's "stuck?" tip (#586 step 3, reworked): Murmi points at
 * Ask -- "Stuck? Ask me – you can also send me a photo." -- not on arrival,
 * but when the student may be stuck: the first wrong answer, or a minute on
 * an exercise without answering, whichever comes first.
 *
 * - Only for a student new to Ask, read from the server alone: no Ask
 *   conversation at all (one started from a "Find my own star" example counts
 *   too). A student who has asked before never sees it.
 * - Once per account (`askGuide.ts`, localStorage): done once Ask is opened
 *   while it stands there, "Got it" or Escape. "Show the tips again" in the
 *   help star brings it back.
 * - Where Ask is closed: on a wide screen by the tab on the stage's right
 *   edge, its pointer at the tab -- beside it where the room between the
 *   exercise's column and the tab allows, else just above it, narrower; never
 *   over the column, whose answers must stay pressable (`edgeTipPlace`). On a
 *   phone over the docked composer. The tab
 *   or the composer is ringed once with it. Ask open, a quiz (Ask off), or the
 *   phone's sheet up: not shown.
 * - Not a modal: it takes no focus, the exercise stays usable, and what it
 *   says is read out once (`role="status"`). It comes out of the tab or the
 *   composer and goes back into it (`src/motion`, role `companion`); over the
 *   composer the exercise makes room for it as it comes.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { MurmiStands } from '@/components/brand/MurmiStands'
import { forgetStuckTip, markStuckTipDone, stuckTipDone } from '@/features/ask/askGuide'
import { ASK_CAST, ASK_REOPEN } from '@/features/ask/askLayout'
import { WAY_FIRST } from '@/features/starmap/components/bubbleWays'
import { useTipsReset } from '@/features/starmap/onboarding/shownOnce'
import { useConversationsQuery } from '@/hooks/chat/useConversationsQuery'
import { cn } from '@/lib/utils'
import { useTravellingSurface } from '@/motion'
import { useAuthStore } from '@/store/authStore'
import '@/features/ask/askGuide.css'

/** How long an exercise stands unanswered before Murmi offers help. */
export const STUCK_AFTER_MS = 60_000

/**
 * In the design preview (dev server) `?stuckAfter=<seconds>` shortens the
 * minute, for screenshots (as `?micPermission=` stands in for the browser).
 */
function stuckAfterMs(): number {
  if (!import.meta.env.DEV || typeof window === 'undefined') return STUCK_AFTER_MS
  const seconds = Number(new URLSearchParams(window.location.search).get('stuckAfter'))
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : STUCK_AFTER_MS
}

/**
 * What the stage says about the student's answering. `wrong`: the exercise on
 * screen was just answered wrong. `waiting`: which exercise is waiting for an
 * answer now (a new id, or a new wrong count, starts the minute again); null
 * when none is (the lesson's cards, feedback on screen, the quiz, done).
 */
export type StuckCue = { wrong: boolean; waiting: string | null }

export type StageAskTip = {
  /** Whether Murmi points at Ask now. */
  shown: boolean
  dismiss: () => void
}

/**
 * Whether the tip is due. `off`: Ask is off (a quiz). `open`: Ask is open
 * beside the stage; opening it while the tip stands there is the tip done.
 */
export function useStageAskTip({ off, open, cue }: { off: boolean; open: boolean; cue: StuckCue }): StageAskTip {
  const ownerId = useAuthStore((state) => state.user?.id ?? null)
  const conversations = useConversationsQuery()
  const [done, setDone] = useState(() => ownerId === null || stuckTipDone(ownerId))
  const [stuck, setStuck] = useState(false)
  const newToAsk = conversations.isSuccess && conversations.data.items.length === 0
  const due = !off && !done && newToAsk

  useTipsReset(ownerId ?? '', () => {
    if (!ownerId) return
    forgetStuckTip(ownerId)
    setDone(false)
    setStuck(false)
  })

  // The first wrong answer, made with Ask closed (with it open, Ask is found already).
  if (due && !stuck && !open && cue.wrong) setStuck(true)

  // A minute on one exercise without an answer, while Ask is closed (opening it starts the minute again).
  const { waiting } = cue
  useEffect(() => {
    if (!due || stuck || open || waiting === null) return
    const timer = window.setTimeout(() => setStuck(true), stuckAfterMs())
    return () => window.clearTimeout(timer)
  }, [due, open, stuck, waiting])

  const dismiss = useCallback(() => {
    if (ownerId) markStuckTipDone(ownerId)
    setDone(true)
  }, [ownerId])

  // Murmi only ever points with Ask closed, so Ask open once it has is Ask found.
  useEffect(() => {
    if (due && stuck && open) dismiss()
  }, [dismiss, due, open, stuck])

  return { shown: due && stuck && !open, dismiss }
}

/**
 * What Murmi says, read out once as it arrives: a live region that is always
 * there, so the words arriving in it are announced.
 */
export function StageAskTipStatus({ shown }: { shown: boolean }) {
  const { t } = useTranslation('chat')
  return (
    <p role="status" data-stage-ask-tip-status className="sr-only">
      {shown ? t('ask.stageTip.title') : ''}
    </p>
  )
}

/** Room the tip keeps on a wide stage: its widest, the narrowest it stands beside the tab at, the narrowest Murmi has the line beside it at, its gaps. */
export const EDGE_TIP = { max: 280, minBeside: 220, lineBeside: 260, gap: 12, edge: 8 } as const

/**
 * Where the tip stands by the edge tab, from where things are across the
 * stage (px from its left): the exercise's column ends at `columnRight`, the
 * tab starts at `tabLeft`, the stage ends at `stageRight`. The column is
 * never covered -- its answers are what the student presses. Beside the tab
 * where at least `minBeside` fits between the two; otherwise above the tab,
 * right-aligned, as wide as the room right of the column allows.
 */
export type EdgeTipPlace = { side: 'beside' | 'above'; width: number }

export function edgeTipPlace({ columnRight, tabLeft, stageRight }: { columnRight: number; tabLeft: number; stageRight: number }): EdgeTipPlace {
  const from = columnRight + EDGE_TIP.edge
  const beside = Math.floor(tabLeft - EDGE_TIP.gap - from)
  if (beside >= EDGE_TIP.minBeside) return { side: 'beside', width: Math.min(EDGE_TIP.max, beside) }
  return { side: 'above', width: Math.max(0, Math.min(EDGE_TIP.max, Math.floor(stageRight - EDGE_TIP.edge - from))) }
}

/**
 * `edgeTipPlace` for the stage in `host`, measured before it is painted and
 * again as the stage changes size. Its column is `[data-stage-column]`, the
 * tab `[data-ask-handle]`. Null until measured (or where nothing is laid out).
 */
export function useEdgeTipPlace(host: RefObject<HTMLElement | null>, active: boolean): EdgeTipPlace | null {
  const [place, setPlace] = useState<EdgeTipPlace | null>(null)
  useLayoutEffect(() => {
    const node = host.current
    if (!active || !node) return
    const measure = () => {
      const stage = node.getBoundingClientRect()
      const column = node.querySelector('[data-stage-column]')?.getBoundingClientRect()
      const tab = node.querySelector('[data-ask-handle]')?.getBoundingClientRect()
      if (!column || !tab || stage.width === 0) return setPlace(null)
      const next = edgeTipPlace({ columnRight: column.right - stage.left, tabLeft: tab.left - stage.left, stageRight: stage.width })
      setPlace((before) => (before && before.side === next.side && before.width === next.width ? before : next))
    }
    measure()
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    size?.observe(node)
    window.addEventListener('resize', measure)
    // Ask leaving gives the exercise its width back little by little: where it is once it has it.
    const arrived = ({ target }: Event) => {
      if ((target as Element).matches('[data-stage-page]')) measure()
    }
    node.addEventListener('transitionend', arrived)
    return () => {
      size?.disconnect()
      node.removeEventListener('transitionend', arrived)
      window.removeEventListener('resize', measure)
    }
  }, [host, active])
  return place
}

/**
 * Murmi's line. `edge`: by the tab on a wide stage's right edge, its pointer
 * at the tab (`place`: beside it, or above it; the caller puts it in the
 * tab's row); otherwise over the docked composer, in the flow.
 */
export function StageAskTipBubble({ edge, place = null, onDismiss }: { edge: boolean; place?: EdgeTipPlace | null; onDismiss: () => void }) {
  const { t } = useTranslation('chat')
  const titleId = useId()
  const [leaving, setLeaving] = useState(false)
  const leave = () => setLeaving(true)
  const pointedAt = useCallback(() => document.querySelector(edge ? '[data-ask-handle]' : '[data-ask-docked] [data-composer]'), [edge])
  // Ask opened while it stands there: a copy sees it out.
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion', linger: 'copy', from: pointedAt })
  const going = useRef(false)
  const dismissRef = useRef(onDismiss)
  useLayoutEffect(() => {
    dismissRef.current = onDismiss
  }, [onDismiss])
  useLayoutEffect(() => {
    if (!leaving || going.current) return
    going.current = true
    traveller.home(pointedAt(), () => dismissRef.current())
  }, [leaving, pointedAt, traveller])

  // Escape waves Murmi away wherever focus is -- the tip does not take it -- and only Murmi:
  // Ask's own Escape waits for the next press. Not while a dialog (Ask's sheet) is open, nor
  // while the docked field's recent conversations (`AskRecent`) are: that Escape is theirs.
  // A layout effect: heard from the moment it shows, or an Escape in between would go to what is under it.
  useLayoutEffect(() => {
    if (leaving) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"], [data-ask-recent]')) return
      event.stopPropagation()
      setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [leaving])

  const above = edge && place?.side === 'above'
  // Narrow, Murmi stands over the line, so the line keeps the width.
  const narrow = edge && place !== null && place.width < EDGE_TIP.lineBeside
  const tip = (
    <aside
      ref={surfaceRef}
      data-stage-ask-tip={edge ? 'edge' : 'docked'}
      data-stage-ask-tip-side={edge ? (place?.side ?? 'beside') : undefined}
      aria-labelledby={titleId}
      className={cn(
        'murmi-room isolate z-10 rounded-[var(--corner-card)] text-on-sky',
        // Murmi's head stands in the gap over it, beside Skip: a phone's question keeps its height.
        !edge && 'absolute -top-[var(--murmi-head-room)] left-0 w-full',
        // Its ground is what stands level with the tab, not that and the room for Murmi's head.
        edge && !above && 'relative -mt-[var(--murmi-head-room)]',
        // Above the tab: out of the tab's row, its right edge EDGE_TIP.edge in from the stage's.
        above && 'absolute bottom-full mb-3',
      )}
      style={{
        width: edge ? (place?.width ?? EDGE_TIP.max) : undefined,
        right: above ? EDGE_TIP.edge : undefined,
      }}
    >
      <div
        className="murmi-ground rounded-[var(--corner-card)] border border-solid border-[color:var(--accent-on-sky)]"
        style={{ background: 'var(--sky-2)', boxShadow: ASK_CAST }}
      >
        {edge && (
          // Pointing at the tab: on its right beside it, down at it from above.
          <span
            aria-hidden="true"
            data-stage-ask-tip-pointer
            className={cn(
              'absolute size-3 rotate-45 border-solid border-[color:var(--accent-on-sky)]',
              above ? '-bottom-[7px] border-r border-b' : 'top-1/2 -right-[7px] -translate-y-1/2 border-t border-r',
            )}
            // Above: over the tab's middle (the tab is ASK_REOPEN.size wide, at the stage's edge).
            style={{ background: 'var(--sky-2)', right: above ? ASK_REOPEN.size / 2 - EDGE_TIP.edge - 6 : undefined }}
          />
        )}
      </div>
      <MurmiStands mood="watching" />
      <div className={cn('space-y-2 border border-transparent px-4 py-3', leaving ? 'pointer-events-none' : 'pointer-events-auto')}>
        <div className={narrow ? 'murmi-above' : 'murmi-beside flex items-center'}>
          <h2 id={titleId} className="m-0 min-w-0 text-[15px] font-semibold text-[color:var(--on-sky-text)]">
            {t('ask.stageTip.title')}
          </h2>
        </div>
        <div className="flex justify-end">
          <Button {...WAY_FIRST} onClick={leave}>
            {t('ask.stageTip.close')}
          </Button>
        </div>
      </div>
    </aside>
  )
  // In the composer's column it takes its room, and the gap under it, as it comes, and gives them back as it goes.
  return edge ? tip : <div data-motion-room className="relative -mb-1.5 w-full">{tip}</div>
}
