/*
 * A guide step over a whole page (#787, `guideModel.ts`): Murmi points at a
 * real control of the page -- Ask's field, its microphone, its "+" and the
 * menu it opens, "Ask a teacher" under an answer, the review reminder, the
 * demo classroom's chat, board, tools and way out -- with a short bold title,
 * one line, a small picture where one helps (`figure`), and the guide's ways
 * on (`GuideWays`: dots, Back, Skip, Next).
 *
 * It is drawn in a layer over the whole window (a portal, `data-guide-layer`),
 * above Ask risen over the map and the classroom's panels, so it reaches
 * whatever the step is about; the layer itself takes no tap. The control is
 * ringed, and found again whenever the page changes (Ask opening, the "+"
 * menu, a phone's tabs); the bubble keeps clear of it, and on a phone
 * (< 560 px) docks across the page as on the map, clear of it too.
 *
 * Murmi only points. Nothing here presses, focuses or opens anything for the
 * student: the page tells the guide what the student did (`act`), and Next
 * moves on. Not modal; Escape and ✕ skip the stage. Reduced motion: the ring
 * does not glide.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { GuideWays, useGuideFocus } from '@/features/guide/GuideWays'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { TOUCH_QUERY, useMediaQuery } from '@/hooks/layout/useMediaQuery'

/** What a step points at now. */
export type PageTarget = {
  /** The controls to ring, on screen now; empty: none is. */
  els: HTMLElement[]
  /** With nothing to ring: an element Murmi stands by all the same (Ask's bar), unringed. */
  near?: HTMLElement | null
  /** A word on what to do first: the phone's tab the control is under. */
  note?: string
}

type Box = { left: number; top: number; width: number; height: number }

/** Room round the ringed control, CSS px. */
const RING_PAD = 6
/** The tallest a control counts for, CSS px: Murmi's gap from it follows its height. */
const SPOT_MAX = 160

/** Whether an element is drawn: in the page, with a size, under nothing hidden. */
export function drawn(el: Element | null | undefined): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected) return false
  if (el.closest('[hidden], [inert], [aria-hidden="true"][data-away]')) return false
  const box = el.getBoundingClientRect()
  return box.width > 0 && box.height > 0
}

/** The drawn elements of `selector` in the document. */
export function drawnAll(selector: string): HTMLElement[] {
  return [...document.querySelectorAll(selector)].filter(drawn)
}

/** One box round all of `els`, in the window's px. */
export function boxOf(els: readonly HTMLElement[]): Box | null {
  const rects = els.filter((el) => el.isConnected).map((el) => el.getBoundingClientRect())
  if (rects.length === 0) return null
  const left = Math.min(...rects.map((r) => r.left))
  const top = Math.min(...rects.map((r) => r.top))
  const right = Math.max(...rects.map((r) => r.right))
  const bottom = Math.max(...rects.map((r) => r.bottom))
  return { left, top, width: right - left, height: bottom - top }
}

function sameBox(a: Box | null, b: Box | null): boolean {
  if (!a || !b) return a === b
  return Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5
}

export function PageGuideStep({
  stageId,
  stepId,
  index,
  count,
  canBack,
  find,
  figure,
  absentPasses = false,
  words,
  onNext,
  onBack,
  onSkip,
  onAbsent,
}: {
  stageId: string
  stepId: string
  index: number
  count: number
  canBack: boolean
  /** What the step points at, looked for again whenever the page changes. */
  find: () => PageTarget
  /** A small picture in the bubble: given whether the control is on screen. */
  figure?: (found: boolean) => ReactNode
  /** With nothing to point at a frame after the step began, the step is passed (a device with no microphone). */
  absentPasses?: boolean
  /** Values for the step's words. */
  words?: Record<string, string>
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  onAbsent?: () => void
}) {
  const { t, i18n } = useTranslation('starmap')
  const touch = useMediaQuery(TOUCH_QUERY)
  const reducedMotion = usePrefersReducedMotion()
  const { primary, placed } = useGuideFocus()
  const [box, setBox] = useState<Box | null>(null)
  const [note, setNote] = useState<string | undefined>(undefined)
  const findRef = useRef(find)
  const absentRef = useRef(onAbsent)
  useEffect(() => {
    findRef.current = find
    absentRef.current = onAbsent
  })
  const latest = useRef<{ box: Box | null; near: Box | null }>({ box: null, near: null })
  const nudges = useRef(new Set<() => void>())

  // The control found and measured, again whenever the page changes, scrolls or resizes. None a frame after the
  // step began, and the step says so: passed.
  useEffect(() => {
    let frame = 0
    let checked = false
    let live = true
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!live) return
        const found = findRef.current()
        if (!checked) {
          checked = true
          if (absentPasses && found.els.length === 0) {
            absentRef.current?.()
            return
          }
        }
        const nextBox = boxOf(found.els)
        const nextNear = nextBox ? null : found.near && drawn(found.near) ? boxOf([found.near]) : null
        const moved = !sameBox(latest.current.box, nextBox) || !sameBox(latest.current.near, nextNear)
        latest.current = { box: nextBox, near: nextNear }
        setBox((old) => (sameBox(old, nextBox) ? old : nextBox))
        setNote(found.note)
        if (moved) for (const nudge of [...nudges.current]) nudge()
      })
    }
    measure()
    // The page changing under the step: Ask opening, the "+" menu, a tab switched, an answer arriving. Not the
    // guide's own layer, which moves every frame.
    const observer =
      typeof MutationObserver === 'function'
        ? new MutationObserver((records) => {
            if (records.some((record) => !(record.target instanceof Element) || !record.target.closest('[data-guide-layer]'))) measure()
          })
        : null
    observer?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-state', 'aria-expanded', 'disabled', 'inert'] })
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, { capture: true, passive: true })
    return () => {
      live = false
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, { capture: true })
    }
  }, [stageId, stepId, absentPasses])

  // Murmi stands by the control, never over it; with nothing to point at, by Ask's bar, else mid-page.
  const locate = useCallback((): StarOnScreen | null => {
    const { box: at, near: by } = latest.current
    const spot = at ?? by
    if (!spot) {
      if (typeof window === 'undefined') return null
      return { x: window.innerWidth / 2, y: window.innerHeight / 2, size: 0 }
    }
    return {
      x: spot.left + spot.width / 2,
      y: spot.top + spot.height / 2,
      size: Math.min(spot.height, SPOT_MAX),
      name: { x0: spot.left - RING_PAD, y0: spot.top - RING_PAD, x1: spot.left + spot.width + RING_PAD, y1: spot.top + spot.height + RING_PAD },
    }
  }, [])
  const watch = useCallback((listener: () => void) => {
    nudges.current.add(listener)
    return () => {
      nudges.current.delete(listener)
    }
  }, [])

  const key = `guide.steps.${stageId}.${stepId}`
  const title = t(`${key}.title`, words)
  const body = touch && i18n.exists(`starmap:${key}.bodyTouch`) ? t(`${key}.bodyTouch`, words) : t(`${key}.body`, words)
  const said = note ? `${body} ${note}` : body

  if (typeof document === 'undefined') return null
  return createPortal(
    <div data-guide-layer={`${stageId}.${stepId}`} data-surface="sky" className="pointer-events-none fixed inset-0 z-[70]">
      {box && (
        <div
          aria-hidden="true"
          data-guide-ring={`${stageId}.${stepId}`}
          className="pointer-events-none absolute rounded-[14px] border-2 border-solid"
          style={{
            left: box.left - RING_PAD,
            top: box.top - RING_PAD,
            width: box.width + 2 * RING_PAD,
            height: box.height + 2 * RING_PAD,
            borderColor: 'var(--starmap-recommended, rgba(242, 197, 114, 0.95))',
            boxShadow: '0 0 0 4px rgba(242, 197, 114, 0.18)',
            transition: reducedMotion ? 'none' : 'left 200ms ease, top 200ms ease, width 200ms ease, height 200ms ease',
          }}
        />
      )}
      <MurmiBubble
        key={`${stageId}.${stepId}`}
        unitId={`${stageId}.${stepId}`}
        marker="data-guide-bubble"
        title={title}
        body={body}
        note={note}
        announce={t('guide.announce', { step: index + 1, count, title, body: said })}
        figure={figure?.(box !== null)}
        closeLabel={t('clusterGuide.close')}
        locate={locate}
        watch={watch}
        page
        controls="[data-demo-bar] button, [data-demo-bar] a"
        onPlaced={placed}
        onDismiss={onSkip}
        ways={({ leave }) => <GuideWays index={index} count={count} canBack={canBack} primary={primary} onBack={onBack} onNext={onNext} onSkip={leave} />}
      />
    </div>,
    document.body,
  )
}
