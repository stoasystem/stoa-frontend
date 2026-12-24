/*
 * Murmi's guide on screen (#787): the one bubble every step and every talk
 * between stages uses, on the star map, over Ask and in the demo classroom.
 *
 * It is drawn in a layer over the whole window (a portal, `data-guide-layer`)
 * that takes no tap itself. What it points at is an element of the page,
 * looked for again as the page changes, ringed while the step is up
 * (`askGuide.css`, `[data-guide-target]`) and scrolled into sight as the step
 * begins; `guidePlace.ts` says where the bubble stands. It comes once what it
 * points at has stopped moving (a camera flight, a card sliding in), and then
 * follows it.
 *
 * It waits, unseen, under a dialog of the student's own (the help, the
 * search, Ask risen over the map, the lighthouse chat): one thing at a time.
 *
 * Not a modal: it takes no focus of its own and the page behind works. It is
 * said as it arrives (`role="status"`); Escape is Skip. It looks and comes as
 * the map's other Murmi bubbles do (`.starmap-first-landing`,
 * `.starmap-flat-bubble`); with reduced motion it only fades.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Murmi } from '@/components/brand/Murmi'
import { around, boxesOf, drawnAll, EDGE, inTheWay, placeGuide } from '@/features/guide/guidePlace'
import { BUBBLE_EXIT_MS, DOCK_BELOW_PX, murmiFacing, REDUCED_EXIT_MS } from '@/features/starmap/components/MurmiBubble'
import type { Box } from '@/features/starmap/fold/edgeHints'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { cn } from '@/lib/utils'
import '@/features/ask/askGuide.css'

/** What a step points at now. */
export type GuideTarget = {
  /** Ringed. */
  els: readonly HTMLElement[]
  /** Kept clear of as well, in the window's px: a planet's name, the chosen star. */
  clear?: readonly Box[]
  /** Kept off where there is another place: a constellation's stars. */
  stars?: readonly Box[]
  /** A word on what to do first: the phone's tab the control is under. */
  note?: string
}

/** Frames what it points at must stay put before the bubble comes, and before it is no longer followed frame by frame. */
const STILL_FRAMES = 8
/** The longest it waits for that, ms: something on the map may never rest. */
const SETTLE_MS = 1500
/** How often a page at rest is looked at again, ms. */
const LOOK_AGAIN_MS = 200
/** What a step points at not found for this long, ms: passed, or the bubble comes without it. */
const MISSING_MS = 1200

const DIALOGS = '[data-starmap-help-dialog], [data-starmap-search], [data-lighthouse-guide], [role="dialog"][aria-modal="true"]'

/** A dialog the student opened is up. `overAsk`: the step is about Ask, so Ask itself is not one. */
function covered(overAsk: boolean): boolean {
  return drawnAll(DIALOGS).some((dialog) => !dialog.closest('[data-guide-layer]') && !(overAsk && dialog.closest('[data-ask-surface]')))
}

export type GuideBubbleProps = {
  /** `<stage>.<step>`, or which talk it is. */
  id: string
  title: string
  body: string
  /** Read out as the bubble comes; without one, its title and body. */
  announce?: string
  /** A small picture, given whether what the step points at is on screen. */
  figure?: (found: boolean) => ReactNode
  /** What it points at, or null while that is not on the page. */
  find: () => GuideTarget | null
  /** What it points at may be scrolled out of sight: brought in as the step begins. */
  reveal?: boolean
  /** The step is passed when there is nothing to point at (a device with no microphone). */
  onAbsent?: () => void
  /** The step is on Ask, or stands over it: Ask open does not hide it. */
  overAsk?: boolean
  /** Beside the title. */
  aside?: ReactNode
  ways: (controls: { leave: () => void }) => ReactNode
  /** Escape, or `leave`, once the bubble has faded. */
  onLeave: () => void
  /** On screen, placed. */
  onPlaced?: () => void
}

export function GuideBubble(props: GuideBubbleProps) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div data-guide-layer={props.id} data-surface="sky" className="pointer-events-none fixed inset-0 z-[70]">
      <Bubble key={props.id} {...props} />
    </div>,
    document.body,
  )
}

function Bubble({ id, title, body, announce, figure, find, reveal, onAbsent, overAsk = false, aside, ways, onLeave, onPlaced }: GuideBubbleProps) {
  const titleId = useId()
  const box = useRef<HTMLElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [shown, setShown] = useState(false)
  const [found, setFound] = useState(false)
  const [note, setNote] = useState<string | undefined>(undefined)
  const [facing, setFacing] = useState<'left' | 'right'>('right')
  const [leaving, setLeaving] = useState(false)
  const latest = useRef({ find, onAbsent, onLeave, onPlaced })
  useLayoutEffect(() => {
    latest.current = { find, onAbsent, onLeave, onPlaced }
  })

  useEffect(() => {
    const bubble = box.current
    const layer = bubble?.parentElement
    if (!bubble || !layer) return
    let timer = 0
    let frame = 0
    let still = 0
    let last = ''
    let up = false
    let placed = false
    let revealed = !reveal
    let seenAt: number | null = null
    let missingAt: number | null = null
    let ringed: readonly HTMLElement[] = []
    const ring = (els: readonly HTMLElement[]) => {
      for (const el of ringed) if (!els.includes(el)) delete el.dataset.guideTarget
      for (const el of els) if (!ringed.includes(el)) el.dataset.guideTarget = ''
      ringed = els
    }
    const show = (now: boolean) => {
      if (up === now) return
      up = now
      bubble.style.visibility = now ? 'visible' : 'hidden'
      setShown(now)
      if (now && !placed) {
        placed = true
        latest.current.onPlaced?.()
      }
    }
    /** Whether it has moved since the last look. */
    const look = (): boolean => {
      const now = performance.now()
      if (covered(overAsk)) {
        ring([])
        show(false)
        seenAt = missingAt = null
        still = 0
        return false
      }
      const target = latest.current.find()
      if (!target) {
        missingAt ??= now
        if (now - missingAt < MISSING_MS) return false
        if (latest.current.onAbsent) {
          latest.current.onAbsent()
          return false
        }
      } else missingAt = null
      const els = target?.els ?? []
      if (!revealed && els.length > 0) {
        revealed = true
        els[0].scrollIntoView?.({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
      }
      setFound(els.length > 0)
      setNote(target?.note)
      const at = around(boxesOf(els))
      bubble.style.width = window.innerWidth < DOCK_BELOW_PX ? `${window.innerWidth - 2 * EDGE}px` : ''
      const size = { width: bubble.offsetWidth, height: bubble.offsetHeight }
      const way = inTheWay(layer, els, target?.stars ?? [])
      const clear = target?.clear ?? []
      const key = JSON.stringify([at, size, clear, way], (_, value: unknown) => (typeof value === 'number' ? Math.round(value / 2) : value))
      const moved = key !== last
      last = key
      still = moved ? 0 : still + 1
      seenAt ??= now
      if (!up && still < STILL_FRAMES && now - seenAt < SETTLE_MS) return true
      if (moved || !up) {
        const place = placeGuide({ target: at, clear, size, way })
        bubble.style.transform = `translate(${place.left}px, ${place.top}px)`
        if (at) setFacing(murmiFacing(at.left + at.width / 2, place.left))
        ring(els)
      }
      show(true)
      return still < STILL_FRAMES
    }
    const again = () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      if (look()) frame = requestAnimationFrame(again)
      else timer = window.setTimeout(again, LOOK_AGAIN_MS)
    }
    frame = requestAnimationFrame(again)
    window.addEventListener('resize', again)
    document.addEventListener('scroll', again, { capture: true, passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.removeEventListener('resize', again)
      document.removeEventListener('scroll', again, { capture: true })
      ring([])
    }
  }, [overAsk, reveal, reducedMotion])

  const leave = useCallback(() => setLeaving(true), [])
  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => latest.current.onLeave(), reducedMotion ? REDUCED_EXIT_MS : BUBBLE_EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [leaving, reducedMotion])

  // Escape is Skip wherever the focus is, and only that: not the map's or Ask's too. A menu open over the page has it first.
  useLayoutEffect(() => {
    if (!shown || leaving) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (document.querySelector('[data-composer-menu], [role="menu"]')) return
      event.preventDefault()
      event.stopPropagation()
      setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [shown, leaving])

  const said = announce ?? `${title}. ${body}`
  return (
    <>
      <p role="status" className="sr-only">
        {shown && !leaving ? (note ? `${said} ${note}` : said) : ''}
      </p>
      <aside
        ref={box}
        data-guide-bubble={id}
        aria-labelledby={titleId}
        className={cn('absolute top-0 left-0 w-[360px]', leaving ? 'pointer-events-none' : 'pointer-events-auto')}
        style={{ visibility: 'hidden' }}
      >
        <div className="starmap-first-landing starmap-flat-bubble flex flex-col gap-2 px-4 py-3 text-on-sky" data-shown={shown || undefined} data-leaving={leaving || undefined}>
          <div className="flex items-start gap-3">
            <Murmi mood="pointing" size={36} facing={facing} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-3">
                <h2 id={titleId} className="m-0 min-w-0 text-[15px] leading-5 font-semibold text-[color:var(--on-sky-text)]">
                  {title}
                </h2>
                {aside}
              </div>
              <p className="m-0 text-[14px] leading-5 text-[color:var(--on-sky-text-body)]">{body}</p>
              {note && (
                <p data-guide-note className="m-0 text-[14px] leading-5 font-semibold text-[color:var(--on-sky-text)]">
                  {note}
                </p>
              )}
              {figure?.(found)}
            </div>
          </div>
          <div className="flex items-center gap-2">{ways({ leave })}</div>
        </div>
      </aside>
    </>
  )
}
