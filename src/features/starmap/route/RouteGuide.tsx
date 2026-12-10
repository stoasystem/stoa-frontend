/*
 * Murmi in a star cluster's route scene (#747).
 *
 *   - `SceneLandingBubble`: the cluster a newcomer's first landing points at
 *     on the whole view, tapped, opens the scene on the recommended star,
 *     its card open (`useFirstLanding`, #769); Murmi says
 *     start here, and that the card's "Start practising" begins, and keeps
 *     the landing's "Find my own star" (#586). Beside the card on a wide
 *     screen, above it on a phone.
 *   - `RouteTour`: the first visit to a scene (once per account,
 *     `shownOnce.ts`; not on the newcomer's landing visit, which has Murmi
 *     already) walks through how to read it in up to three steps -- the main
 *     line, a chapter header, an entrance from another cluster when there
 *     is one -- each picked out by a ring. "Next" goes on, "Got it" on the
 *     last step, ✕ and Escape close it. Focus moves to each step's card and,
 *     closed, back to where it was. Not modal: the route behind stays
 *     usable. Under reduced motion nothing slides or fades. The scene's
 *     header replays it ("How to read this map").
 */
import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { Murmi } from '@/components/brand/Murmi'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'

/** The pointer stays on the bubble's rounded edge. */
const LANDING_POINTER_MAX = 290

const GLASS = { background: 'var(--sky-glass)', backdropFilter: 'blur(var(--sky-glass-blur))', WebkitBackdropFilter: 'blur(var(--sky-glass-blur))' }

export function SceneLandingBubble({
  name,
  forGrade = false,
  cluster,
  point,
  onFindOwn,
  onDismiss,
}: {
  name: string
  /** Recommended for the year group the profile says (#591): Murmi says so, as on the map. */
  forGrade?: boolean
  cluster: string
  /** Where its star is, from the bubble's left edge, and on which side: a small pointer there. */
  point?: { x: number; side: 'top' | 'bottom' }
  onFindOwn?: () => void
  onDismiss: () => void
}) {
  const { t } = useTranslation('starmap')
  const titleId = useId()
  const title = forGrade ? t('firstLanding.titleGrade', { name }) : t('clusterGuide.landingTitle', { name })
  return (
    <aside
      data-scene-landing
      aria-labelledby={titleId}
      className="pointer-events-auto relative w-full space-y-2 rounded-[var(--corner-card)] border border-solid border-[color:var(--sky-glass-border)] px-4 py-3 text-on-sky"
      style={GLASS}
    >
      {point && (
        <span
          aria-hidden="true"
          data-scene-landing-pointer={point.side}
          className="absolute size-3 rotate-45 border-solid border-[color:var(--sky-glass-border)]"
          style={{
            ...GLASS,
            left: Math.max(14, Math.min(point.x, LANDING_POINTER_MAX)) - 6,
            ...(point.side === 'top' ? { top: -7, borderWidth: '1px 0 0 1px' } : { bottom: -7, borderWidth: '0 1px 1px 0' }),
          }}
        />
      )}
      <p role="status" className="sr-only">
        {title}
      </p>
      <div className="flex items-center gap-2">
        <Murmi mood="pointing" size={32} facing="right" />
        <h2 id={titleId} className="m-0 min-w-0 flex-1 text-[15px] font-semibold text-[color:var(--on-sky-text)]">
          {title}
        </h2>
        <CloseButton label={t('clusterGuide.close')} onClick={onDismiss} />
      </div>
      <p className="m-0 text-[13px] leading-5 text-[color:var(--on-sky-text-body)]">
        {t('clusterGuide.landingBody', { cluster, action: t('clusters.practise') })}
      </p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
        {onFindOwn && (
          // Knows all this already (#586): Ask's docked composer offers what to say; Murmi goes.
          <Button
            lift
            variant="onSky"
            size="small"
            onClick={() => {
              onFindOwn()
              onDismiss()
            }}
          >
            {t('firstLanding.findOwn')}
          </Button>
        )}
        <Button variant="onSkyPlain" size="small" onClick={onDismiss}>
          {t('clusterGuide.gotIt')}
        </Button>
      </div>
    </aside>
  )
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="-mr-2 -my-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
    >
      <X size={18} strokeWidth={1.6} aria-hidden="true" />
    </button>
  )
}

/** One step of the tour: what it picks out (a selector inside the scene), and what Murmi says. */
export type TourStep = { id: 'main' | 'chapter' | 'entrance'; selector: string; title: string; body: string }

/** The tour's steps for a scene: the main line, a chapter header, and an entrance when the route has one. */
export function tourSteps(t: (key: string) => string, hasEntrance: boolean): TourStep[] {
  const steps: TourStep[] = [
    { id: 'main', selector: '[data-main]', title: t('clusterGuide.tourMainTitle'), body: t('clusterGuide.tourMainBody') },
    { id: 'chapter', selector: '[data-chapter-header]', title: t('clusterGuide.tourChapterTitle'), body: t('clusterGuide.tourChapterBody') },
  ]
  if (hasEntrance) steps.push({ id: 'entrance', selector: '[data-route-entrance]', title: t('clusterGuide.tourEntranceTitle'), body: t('clusterGuide.tourEntranceBody') })
  return steps
}

type Box = { left: number; top: number; width: number; height: number }

/** Room round the picked-out element, CSS px. */
const RING_PAD = 6
/** Narrower than this, the step's card docks along the scene's bottom. */
const DOCK_BELOW_PX = 560

/** What a step picks out: its bounding box, and for the main line the outline that hugs each star and its name. */
type Picked = Box & { outline?: string }

/**
 * What a step picks out, in `root`'s px: the elements it selects that are in
 * view in `scroller` (the main line: every main-line star in view), cut to
 * the scroller's visible part; null if none is in view. The main line's ring
 * follows each star's own height, so a side star's name between two of them
 * stays outside it.
 */
function pickedOut(root: HTMLElement, scroller: HTMLElement | null, selector: string, all: boolean): Picked | null {
  const view = (scroller ?? root).getBoundingClientRect()
  const origin = root.getBoundingClientRect()
  const inView = [...root.querySelectorAll<Element>(selector)]
    .map((el) => ({ r: unionRect([el, ...el.querySelectorAll('.route-node-label')]), glyph: (el.querySelector('.route-node-glyph') ?? el).getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && r.right > view.left && r.left < view.right)
  const picked = all ? inView : inView.slice(0, 1)
  if (picked.length === 0) return null
  const rects = picked.map(({ r }) => r)
  const left = Math.max(view.left, Math.min(...rects.map((r) => r.left))) - RING_PAD
  const right = Math.min(view.right, Math.max(...rects.map((r) => r.right))) + RING_PAD
  const top = Math.min(...rects.map((r) => r.top)) - RING_PAD
  const bottom = Math.max(...rects.map((r) => r.bottom)) + RING_PAD
  const box = { left: left - origin.left, top: top - origin.top, width: right - left, height: bottom - top }
  if (!all) return box
  const band = { top: Math.min(...picked.map(({ glyph }) => glyph.top)) - RING_PAD, bottom: Math.max(...picked.map(({ glyph }) => glyph.bottom)) + RING_PAD }
  const spans = rects.map((r) => ({ x0: Math.max(left, r.left - RING_PAD), x1: Math.min(right, r.right + RING_PAD), top: r.top - RING_PAD, bottom: r.bottom + RING_PAD }))
  return { ...box, outline: ringOutline(spans, band, left, right, origin) }
}

/** 节点与它的名字合起来的外框：名字靠边对齐时会平移出按钮。 */
function unionRect(elements: readonly Element[]): DOMRect {
  const rects = elements.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 || r.height > 0)
  if (rects.length <= 1) return rects[0] ?? elements[0].getBoundingClientRect()
  const left = Math.min(...rects.map((r) => r.left))
  const top = Math.min(...rects.map((r) => r.top))
  return new DOMRect(left, top, Math.max(...rects.map((r) => r.right)) - left, Math.max(...rects.map((r) => r.bottom)) - top)
}

export type RingSpan ={ x0: number; x1: number; top: number; bottom: number }

/** An outline round spans laid side by side: each part as tall as the spans over it, `band` where none is. */
export function ringOutline(spans: readonly RingSpan[], band: { top: number; bottom: number }, left: number, right: number, origin: { left: number; top: number } = { left: 0, top: 0 }): string {
  const xs = [...new Set([left, right, ...spans.flatMap((s) => [s.x0, s.x1])])].filter((x) => x >= left && x <= right).sort((a, b) => a - b)
  const parts: RingSpan[] = []
  for (let i = 0; i < xs.length - 1; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]]
    if (x1 - x0 < 0.5) continue
    const over = spans.filter((s) => s.x0 < x1 - 0.25 && s.x1 > x0 + 0.25)
    const top = over.length ? Math.min(...over.map((s) => s.top)) : band.top
    const bottom = over.length ? Math.max(...over.map((s) => s.bottom)) : band.bottom
    const prev = parts[parts.length - 1]
    if (prev && Math.abs(prev.top - top) < 0.5 && Math.abs(prev.bottom - bottom) < 0.5) prev.x1 = x1
    else parts.push({ x0, x1, top, bottom })
  }
  if (parts.length === 0) return ''
  const px = (x: number) => Math.round((x - origin.left) * 10) / 10
  const py = (y: number) => Math.round((y - origin.top) * 10) / 10
  let d = `M${px(parts[0].x0)} ${py(parts[0].top)}`
  for (const p of parts) d += ` V${py(p.top)} H${px(p.x1)}`
  for (const p of [...parts].reverse()) d += ` V${py(p.bottom)} H${px(p.x0)}`
  return `${d} Z`
}

export function RouteTour({
  steps,
  root,
  scroller,
  onClose,
}: {
  steps: readonly TourStep[]
  /** The scene: the tour is laid over it, in its px. */
  root: RefObject<HTMLElement | null>
  /** The route's scroller: a step's element is brought into it, and picked out where it shows. */
  scroller: RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const { t } = useTranslation('starmap')
  const reducedMotion = usePrefersReducedMotion()
  const titleId = useId()
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<Picked | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const cardRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Where focus was when the tour began: it goes back there.
  const [before] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null))
  const step = steps[Math.min(index, steps.length - 1)]
  const last = index >= steps.length - 1

  const close = useCallback(() => {
    onClose()
    const back = before && before.isConnected && before !== document.body ? before : root.current?.querySelector<HTMLElement>('#cluster-route-title')
    back?.focus({ preventScroll: true })
  }, [before, onClose, root])

  // Each step: its element brought into the route's view, then picked out; followed as the route scrolls or the screen turns.
  useLayoutEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(step.selector)
    const roll = scroller.current
    if (el && roll) {
      const r = el.getBoundingClientRect()
      const v = roll.getBoundingClientRect()
      if (r.left < v.left + 24 || r.right > v.right - 24) {
        const to = roll.scrollLeft + (r.left - v.left) - Math.max(24, (v.width - r.width) / 4)
        if (typeof roll.scrollTo === 'function') roll.scrollTo({ left: Math.max(0, to), behavior: reducedMotion ? 'auto' : 'smooth' })
        else roll.scrollLeft = Math.max(0, to)
      }
    }
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const host = root.current
        if (!host) return
        setBox(pickedOut(host, scroller.current, step.selector, step.id === 'main'))
        setSize({ width: host.clientWidth, height: host.clientHeight })
      })
    }
    measure()
    const rolled = scroller.current
    rolled?.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(frame)
      rolled?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [step, root, scroller, reducedMotion])

  // Focus follows the steps, so a screen reader reads each one.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [index])

  // Escape closes the tour, and only the tour: a card open behind it stays.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopImmediatePropagation()
      close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [close])

  const docked = size.width > 0 && size.width < DOCK_BELOW_PX
  const cardWidth = Math.min(340, Math.max(0, size.width - 32))
  const place = (() => {
    if (docked || !box) return null
    const below = box.top + box.height + 12
    const top = below + 200 < size.height ? below : Math.max(12, box.top - 12 - 200)
    const left = Math.min(Math.max(16, box.left), Math.max(16, size.width - cardWidth - 16))
    return { left, top }
  })()

  return (
    <div data-route-tour={step.id} className="pointer-events-none absolute inset-0 z-30">
      {box?.outline ? (
        <svg aria-hidden="true" focusable="false" className="absolute inset-0 overflow-visible" width={size.width} height={size.height}>
          <path data-tour-ring d={box.outline} fill="none" stroke="var(--starmap-recommended, var(--lit))" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      ) : (
        box && (
          <div
            aria-hidden="true"
            data-tour-ring
            className="absolute rounded-[14px] border-2 border-solid"
            style={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              borderColor: 'var(--starmap-recommended, var(--lit))',
              transition: reducedMotion ? 'none' : 'left 200ms ease, top 200ms ease, width 200ms ease, height 200ms ease',
            }}
          />
        )
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label={t('clusterGuide.tourLabel')}
        aria-describedby={titleId}
        data-tour-card
        className={docked || !place ? 'pointer-events-auto absolute inset-x-3 bottom-3 space-y-2 rounded-[var(--corner-card)] border border-solid border-[color:var(--sky-glass-border)] px-4 py-3 text-on-sky' : 'pointer-events-auto absolute space-y-2 rounded-[var(--corner-card)] border border-solid border-[color:var(--sky-glass-border)] px-4 py-3 text-on-sky'}
        style={{ ...GLASS, ...(place ? { left: place.left, top: place.top, width: cardWidth } : {}) }}
      >
        <div className="flex items-center gap-2">
          <Murmi mood="pointing" size={32} facing="right" />
          <h2 ref={headingRef} id={titleId} tabIndex={-1} className="m-0 min-w-0 flex-1 text-[15px] font-semibold text-[color:var(--on-sky-text)] outline-none">
            {step.title}
          </h2>
          <CloseButton label={t('clusterGuide.close')} onClick={close} />
        </div>
        <p className="m-0 text-[13px] leading-5 text-[color:var(--on-sky-text-body)]">{step.body}</p>
        <div className="flex items-center gap-2 pt-0.5">
          <span className="mr-auto text-[12px] text-[color:var(--on-sky-text-caption)]">
            {t('clusterGuide.tourStep', { step: index + 1, count: steps.length })}
          </span>
          {last ? (
            <Button variant="onSky" size="small" onClick={close} data-tour-done>
              {t('clusterGuide.gotIt')}
            </Button>
          ) : (
            <Button variant="onSky" size="small" onClick={() => setIndex((i) => i + 1)} data-tour-next>
              {t('clusterGuide.next')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
