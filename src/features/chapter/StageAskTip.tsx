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
 * - Where Ask is closed: on a wide screen beside the tab on the stage's right
 *   edge, its pointer at the tab; on a phone over the docked composer. The tab
 *   or the composer is ringed once with it. Ask open, a quiz (Ask off), or the
 *   phone's sheet up: not shown.
 * - Not a modal: it takes no focus, the exercise stays usable, and what it
 *   says is read out once (`role="status"`). It fades in; nothing moves with
 *   reduced motion (`askGuide.css`).
 */
import { useCallback, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { Murmi } from '@/components/brand/Murmi'
import { forgetStuckTip, markStuckTipDone, stuckTipDone } from '@/features/ask/askGuide'
import { ASK_CAST } from '@/features/ask/askLayout'
import { useTipsReset } from '@/features/starmap/onboarding/shownOnce'
import { useConversationsQuery } from '@/hooks/chat/useConversationsQuery'
import { cn } from '@/lib/utils'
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

/**
 * Murmi's line. `edge`: beside the tab on a wide stage's right edge, its
 * pointer at the tab (the caller puts it in the tab's row); otherwise over the
 * docked composer, in the flow.
 */
export function StageAskTipBubble({ edge, onDismiss }: { edge: boolean; onDismiss: () => void }) {
  const { t } = useTranslation('chat')
  const titleId = useId()

  // Escape waves Murmi away wherever focus is -- the tip does not take it -- and only Murmi:
  // Ask's own Escape waits for the next press. Not while a dialog (Ask's sheet) is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.stopPropagation()
      onDismiss()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onDismiss])

  return (
    <aside
      data-stage-ask-tip={edge ? 'edge' : 'docked'}
      data-ask-guide-in
      aria-labelledby={titleId}
      className={cn(
        'relative z-10 space-y-2 rounded-[var(--corner-card)] border border-solid border-[color:var(--accent-on-sky)] px-4 py-3 text-on-sky',
        edge ? 'w-[min(280px,calc(100vw-120px))]' : 'w-full',
      )}
      style={{ background: 'var(--sky-2)', boxShadow: ASK_CAST }}
    >
      {edge && (
        // Pointing at the tab on its right.
        <span
          aria-hidden="true"
          data-stage-ask-tip-pointer
          className="absolute top-1/2 -right-[7px] size-3 -translate-y-1/2 rotate-45 border-t border-r border-solid border-[color:var(--accent-on-sky)]"
          style={{ background: 'var(--sky-2)' }}
        />
      )}
      <div className="flex items-center gap-2">
        <Murmi mood="watching" size={32} />
        <h2 id={titleId} className="m-0 min-w-0 flex-1 text-[15px] font-semibold text-[color:var(--on-sky-text)]">
          {t('ask.stageTip.title')}
        </h2>
      </div>
      <div className="flex justify-end">
        <Button variant="onSkyPlain" size="small" onClick={onDismiss}>
          {t('ask.stageTip.close')}
        </Button>
      </div>
    </aside>
  )
}
