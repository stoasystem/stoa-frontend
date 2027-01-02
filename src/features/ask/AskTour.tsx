/*
 * Ask's first-time tour (#677), slimmed: the first time Ask opens for a
 * student new to Ask, and once the first answer is there, Murmi points at
 * "Ask a teacher" under it -- "Didn't help? A real teacher can take a look."
 * -- with "Got it". The microphone and the + are no longer steps: Ask's empty
 * state says what they do.
 *
 * - New to Ask is read from the server (ADR 0003, as `StageAskTip` does): no
 *   conversation before this open. One this open started -- the "Find my own
 *   star" example sent as Ask opens, a first question -- still counts as first.
 * - How far it got is kept in this tab only (`askGuide.ts`). "Got it", Escape
 *   or typing while it stands there ends it, and it does not come back in this
 *   tab. "Ask a teacher" greyed for this student ends it unseen.
 * - Not a modal: it takes no focus, and the composer stays usable. Nothing in
 *   the thread is left under the bubble: the thread keeps room at its end as
 *   tall as the bubble, so its newest answer and that answer's "Ask a teacher"
 *   scroll clear of it (`onRoom`).
 * - Read out once as it arrives (`role="status"`, always there). The bubble
 *   comes out of "Ask a teacher" and goes back into it (`src/motion`, role
 *   `companion`), which is ringed once (`askGuide.css`).
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { focusFieldAt } from '@/components/base/composerCursor'
import { MurmiStands } from '@/components/brand/MurmiStands'
import {
  askTourProgress,
  setAskTourProgress,
  subscribeAskTour,
  type AskTourProgress,
  type AskTourStep,
} from '@/features/ask/askGuide'
import { MotionSwap, settledBox, useTravellingSurface } from '@/motion'
import '@/features/ask/askGuide.css'

/** Where the step's control is, inside Ask's panel. */
const ASK_TOUR_TARGETS: Record<AskTourStep, string> = {
  teacher: '[data-help-action]:not([data-help-blocked]) button',
}
const TEACHER_BLOCKED = '[data-help-action][data-help-blocked]'

/** The tour's progress in this tab, for this account, kept in step with every change. */
function useAskTourProgress(ownerId: string | null): AskTourProgress {
  return useSyncExternalStore(
    subscribeAskTour,
    () => askTourProgress(ownerId),
    () => null,
  )
}

type Teacher = 'unmeasured' | 'ready' | 'blocked' | 'none'

function readTeacher(root: HTMLElement): Teacher {
  return root.querySelector(ASK_TOUR_TARGETS.teacher) ? 'ready' : root.querySelector(TEACHER_BLOCKED) ? 'blocked' : 'none'
}

/** Whether "Ask a teacher" is in the panel now, read again as it changes. */
function useTeacherControl(root: RefObject<HTMLElement | null>, watching: boolean): Teacher {
  const [teacher, setTeacher] = useState<Teacher>('unmeasured')
  useLayoutEffect(() => {
    const node = root.current
    if (!watching || !node) return
    const read = () => setTeacher(readTeacher(node))
    read()
    const observer = new MutationObserver(read)
    observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'data-help-blocked'] })
    return () => observer.disconnect()
  }, [root, watching])
  return teacher
}

export type AskTour = {
  /** The step Murmi points at now, if any. */
  step: AskTourStep | null
  /** "Got it" or Escape: the tour is over. */
  dismiss: () => void
  /** A conversation this open started: it does not make the student "not new" to Ask. */
  started: (conversationId: string) => void
}

/**
 * Whether the tour is due, and where it is. `conversations` is the list the
 * server reads back (`undefined` until it has), `draft` the composer's text.
 */
export function useAskTour({
  root,
  ownerId,
  conversations,
  draft,
  off,
}: {
  root: RefObject<HTMLElement | null>
  ownerId: string | null
  conversations: readonly { id: string }[] | undefined
  draft: string
  /** Nothing can be asked now (the usage period has ended): no tour. */
  off: boolean
}): AskTour {
  const progress = useAskTourProgress(ownerId)

  // Begun the first time the list is read during this open, if the student had
  // no conversation before it.
  const startedHere = useRef(new Set<string>())
  const decided = useRef(false)
  useLayoutEffect(() => {
    if (decided.current || !ownerId || conversations === undefined || off) return
    decided.current = true
    if (progress !== null) return
    if (conversations.every((item) => startedHere.current.has(item.id))) setAskTourProgress(ownerId, 'teacher')
  }, [conversations, off, ownerId, progress])

  const running = progress === 'teacher' && !off && ownerId !== null
  const teacher = useTeacherControl(root, running)

  // "Ask a teacher" greyed for this student: nothing to point at.
  useEffect(() => {
    if (running && ownerId && teacher === 'blocked') setAskTourProgress(ownerId, 'done')
  }, [ownerId, running, teacher])

  const empty = draft.trim().length === 0
  const step: AskTourStep | null = running && empty && teacher === 'ready' ? 'teacher' : null

  // Typing while it stands there ends it. Opened with something already typed, nothing was shown.
  const shown = useRef<AskTourStep | null>(null)
  useEffect(() => {
    if (!ownerId || empty || !shown.current) return
    setAskTourProgress(ownerId, 'done')
  }, [draft, empty, ownerId])
  useEffect(() => {
    shown.current = step
  })

  const dismiss = useCallback(() => {
    if (ownerId) setAskTourProgress(ownerId, 'done')
  }, [ownerId])
  const started = useCallback((conversationId: string) => {
    startedHere.current.add(conversationId)
  }, [])

  return { step, dismiss, started }
}

/** What Murmi says, in the page's language. */
function useLine(step: AskTourStep | null): string {
  const { t } = useTranslation('chat')
  return step === 'teacher' ? t('ask.tour.teacher') : ''
}

/**
 * What Murmi says, read out once as it arrives: a live region that is always
 * there, so the words arriving in it are announced.
 */
export function AskTourStatus({ step }: { step: AskTourStep | null }) {
  const line = useLine(step)
  return (
    <p role="status" data-ask-tour-status className="sr-only">
      {line}
    </p>
  )
}

/** Room kept between the bubble and the control, and between it and the panel's edges. */
const GAP = 10
const EDGE = 8
/** How far the bubble's pointer reaches out of it. */
const POINTER = 6
/** The first place along the bubble's upper edge that Murmi and its arm leave free (`murmiStands.css`). */
const BESIDE_MURMI = 90

/** Its ground. Solid, as the add menu is: over the thread, what is under it must not show through. */
const PLATE = 'rounded-[var(--corner-card)] border border-solid border-[color:var(--float-border)] [background:linear-gradient(var(--surface),var(--surface)),var(--ground)]'

type Place = { left: number; top: number; pointer: number; side: 'above' | 'below' }

/**
 * Where the bubble stands in the panel: under "Ask a teacher" when there is
 * room below it, else over it, within the panel and the part of the screen
 * the phone's keyboard leaves, clear of the composer area.
 */
function placeFor(root: HTMLElement, target: HTMLElement, bubble: HTMLElement): Place {
  const box = root.getBoundingClientRect()
  // Where the thread, making room, has it in the end.
  const spot = settledBox(target) ?? target.getBoundingClientRect()
  const width = bubble.offsetWidth
  const height = bubble.offsetHeight
  const viewport = window.visualViewport
  const screenBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight
  const bottomLimit = Math.min(box.height, screenBottom - box.top) - EDGE
  const area = root.querySelector('[data-ask-composer-area]')
  const composer = area?.getBoundingClientRect()
  const belowLimit = Math.min(bottomLimit, composer ? composer.top - box.top - EDGE : bottomLimit)

  const above = spot.top - box.top - GAP - POINTER - height
  // Under it, clear of what "Ask a teacher" says below the button too: Murmi's head would stand in those words.
  const words = target.closest('[data-help-action]')
  const end = words ? Math.max(spot.bottom, spot.bottom + words.getBoundingClientRect().bottom - target.getBoundingClientRect().bottom) : spot.bottom
  const below = end - box.top + GAP
  const side = below + height <= belowLimit ? 'below' : above >= EDGE ? 'above' : below + height <= bottomLimit ? 'below' : 'above'
  const rawTop = side === 'above' ? above : below
  const top = Math.max(EDGE, Math.min(rawTop, bottomLimit - height))
  const centre = spot.left + spot.width / 2 - box.left
  const left = Math.max(EDGE, Math.min(centre - width / 2, box.width - width - EDGE))
  // Under it, Murmi stands left of the pointer, not over it.
  const pointer = Math.max(side === 'below' ? BESIDE_MURMI : 16, Math.min(centre - left, width - 16))
  return { left, top, pointer, side }
}

/** The room the area above the composer keeps at its end for a bubble this tall: the bubble, its pointer and gaps. */
export function roomFor(bubbleHeight: number): number {
  return Math.ceil(bubbleHeight + GAP + POINTER + EDGE)
}

/**
 * Murmi's line beside "Ask a teacher", with "Got it". Stands in Ask's panel (`root`, positioned), over what
 * is there, and follows the control as the panel scrolls or changes size.
 *
 * It leaves the student nothing in the thread they cannot reach (#677): `onRoom`
 * says how much room the thread or list above the composer keeps at its end, so
 * the newest answer and its "Ask a teacher" stand clear of the bubble (on a
 * phone it stood over them), and 0 once the bubble goes.
 */
export function AskTourBubble({
  root,
  step,
  onDismiss,
  room,
  onRoom,
}: {
  root: RefObject<HTMLElement | null>
  step: AskTourStep
  onDismiss: () => void
  /** The room it has been given. */
  room?: number
  onRoom: (room: number) => void
}) {
  const { t } = useTranslation('chat')
  const line = useLine(step)
  const lineId = useId()
  const own = useRef<HTMLDivElement | null>(null)
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion', linger: 'copy' })
  const attach = useCallback(
    (element: HTMLDivElement | null) => {
      own.current = element
      surfaceRef(element)
    },
    [surfaceRef],
  )
  const [place, setPlace] = useState<Place | null>(null)
  const placeAgain = useRef<(() => void) | null>(null)
  const roomRef = useRef(onRoom)
  useLayoutEffect(() => {
    roomRef.current = onRoom
  })
  useLayoutEffect(() => () => roomRef.current(0), [])

  useLayoutEffect(() => {
    const panel = root.current
    const bubble = own.current
    const target = panel?.querySelector<HTMLElement>(ASK_TOUR_TARGETS[step])
    if (!panel || !bubble || !target) return
    // Under an answer the control may be out of the thread's view: brought into it, without the focus.
    target.scrollIntoView?.({ block: 'nearest' })
    let last: { left: number; top: number; side: Place['side'] } | null = null
    const measure = () => {
      roomRef.current(roomFor(bubble.offsetHeight))
      const now = panel.querySelector<HTMLElement>(ASK_TOUR_TARGETS[step])
      if (!now) return
      const next = placeFor(panel, now, bubble)
      // As it is seen: the thread may still be on its way to where it has room.
      const [spot, box] = [now.getBoundingClientRect(), panel.getBoundingClientRect()]
      const at = { left: spot.left - box.left, top: spot.top - box.top, side: next.side }
      const up = next.side === 'above'
      if (!traveller.place) traveller.to(next, { origin: now, up })
      // With the answer as it is scrolled, one to one; over to its other side, or on to another step's control, it goes.
      else if (last?.side === next.side) traveller.follow(next, { by: Math.hypot(at.left - last.left, at.top - last.top), up })
      else traveller.to(next, { up })
      last = at
      setPlace(next)
    }
    measure()
    placeAgain.current = measure
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    size?.observe(panel)
    size?.observe(bubble)
    const area = panel.querySelector('[data-ask-composer-area]')
    if (area) size?.observe(area)
    panel.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('scroll', measure)
    return () => {
      placeAgain.current = null
      size?.disconnect()
      panel.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
      window.visualViewport?.removeEventListener('resize', measure)
      window.visualViewport?.removeEventListener('scroll', measure)
    }
  }, [root, step, traveller])
  // The thread, given its room, has moved the control, whether it scrolled for it or not.
  useLayoutEffect(() => placeAgain.current?.(), [room])

  // Escape ends the tour wherever focus is -- the bubble does not take it --
  // and only the tour: Ask's own Escape waits for the next press. Not while
  // the add menu or the way to dictate is open, which Escape puts away first.
  const skipRef = useRef(onDismiss)
  useEffect(() => {
    skipRef.current = onDismiss
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (document.querySelector('[data-composer-menu]:not([data-motion-copy]), [data-composer-dictation], [data-composer-voice]')) return
      event.preventDefault()
      event.stopPropagation()
      skipRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  // Pressed "Got it": the button goes with the bubble, so the keyboard goes back to the composer rather than the page.
  useEffect(() => {
    const bubble = own.current
    const panel = root.current
    return () => {
      if (bubble && bubble.contains(document.activeElement)) {
        const field = panel?.querySelector<HTMLTextAreaElement>('[data-ask-composer-area] [data-composer-field]')
        // Behind the simple tier's three ways to ask the field takes no focus (#905).
        if (field?.closest('[inert]')) focusFieldAt(field, null)
        else field?.focus({ preventScroll: true })
      }
    }
  }, [root])

  return (
    <div
      ref={attach}
      role="group"
      aria-label={t('ask.tour.label')}
      aria-describedby={lineId}
      data-ask-tour-bubble={step}
      data-ask-tour-side={place?.side}
      className="murmi-room absolute left-0 top-0 z-20 w-[min(320px,calc(100%-16px))] text-on-sky"
    >
      <div data-motion-plate="top" className={PLATE} style={{ boxShadow: 'var(--shadow-float)' }} />
      <div data-motion-plate="end" className={PLATE} style={{ boxShadow: 'var(--shadow-float)' }} />
      {place && (
        <span
          aria-hidden="true"
          data-ask-tour-pointer
          className="absolute size-3 rotate-45 border-solid border-[color:var(--float-border)] [background:linear-gradient(var(--surface),var(--surface)),var(--ground)]"
          style={{
            left: place.pointer - 6,
            ...(place.side === 'above'
              ? { bottom: -POINTER - 1, borderWidth: '0 1px 1px 0' }
              : { top: `calc(var(--murmi-head-room) - ${POINTER + 1}px)`, borderWidth: '1px 0 0 1px' }),
          }}
        />
      )}
      <MurmiStands mood="guiding" facing={place && place.pointer < 80 ? 'left' : 'right'} />
      <div className="pointer-events-auto relative flex flex-col gap-2 border border-solid border-transparent px-4 py-3">
        <div className="murmi-beside">
          <div data-motion-part="words" className="relative">
            <MotionSwap id={step}>
              <p id={lineId} className="m-0 text-[14px] leading-5 text-[color:var(--on-sky-text)]">
                {line}
              </p>
            </MotionSwap>
          </div>
        </div>
        <div data-motion-part="end" className="relative flex justify-end">
          <Button variant="onSky" size="small" onClick={onDismiss} data-ask-tour-done>
            {t('ask.tour.done')}
          </Button>
        </div>
      </div>
    </div>
  )
}
