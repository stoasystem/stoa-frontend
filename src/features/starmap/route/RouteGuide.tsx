/*
 * Murmi in a star cluster's route scene (#747).
 *
 *   - `SceneLandingBubble`: the cluster a newcomer's first landing points at
 *     on the whole view, tapped, opens the scene on the recommended star,
 *     its card open (`useFirstLanding`, #769); Murmi says
 *     start here, and that the card's "Start practising" begins, and keeps
 *     the landing's "Find my own star" (#586). Beside the card on a wide
 *     screen, above it on a phone.
 *   - `RouteTour`: the first time a student enters any cluster's route
 *     (once per account, `shownOnce.ts`), Murmi walks through how to read
 *     it (#787): the main line, a side path, a chapter, an entrance from
 *     another cluster, the star to start at -- a step left out where the
 *     route has no such element. After a newcomer's landing bubble, not over
 *     it: one Murmi at a time. The scene's header replays it ("How to read
 *     this map").
 */
import { Hand, MoveHorizontal, Pointer, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { Murmi } from '@/components/brand/Murmi'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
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

/** The tour's steps, in order (#787): the main line, a side path, a chapter, an entrance from another cluster, where to start. */
export const TOUR_STEPS = ['main', 'branch', 'chapter', 'entrance', 'start'] as const
export type TourStepId = (typeof TOUR_STEPS)[number]

/** What a route has to point at: a step whose element this route has not is left out. */
export type TourHas = Record<TourStepId, boolean>

/** The tour's steps for a route: every step whose element it has, in order. */
export function tourSteps(has: TourHas): TourStepId[] {
  return TOUR_STEPS.filter((id) => has[id])
}

type Box = { left: number; top: number; width: number; height: number }

/** Room round the picked-out element, CSS px. */
const RING_PAD = 6
/** How far inside the route's view a step's element is brought, CSS px. */
const VIEW_MARGIN = 24
/** The tallest a step's element counts for, CSS px: Murmi's gap from it follows its height. */
const SPOT_MAX = 160

/** The route's view: the scroller's box, else the scene's. */
function viewOf(root: HTMLElement, scroller: HTMLElement | null): DOMRect {
  return (scroller ?? root).getBoundingClientRect()
}

/** The element nearest the middle of the route's view, among `els`. */
function nearestMiddle(els: readonly HTMLElement[], view: DOMRect): HTMLElement | undefined {
  const middle = view.left + view.width / 2
  let best: HTMLElement | undefined
  let distance = Infinity
  for (const el of els) {
    const r = el.getBoundingClientRect()
    const d = Math.abs(r.left + r.width / 2 - middle)
    if (d < distance) {
      best = el
      distance = d
    }
  }
  return best
}

/**
 * The elements a step points at, found when the step begins: the main line
 * (all its stars), the side star nearest the middle, the chapter holding the
 * star to start at (else the nearest), the nearest entrance, the star to start at.
 */
export function tourTargets(id: TourStepId, root: HTMLElement, scroller: HTMLElement | null, start: string | null): HTMLElement[] {
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)]
  const view = viewOf(root, scroller)
  const startStar = start ? all('[data-unit]').find((el) => el.dataset.unit === start) : undefined
  const one = (el: HTMLElement | undefined) => (el ? [el] : [])
  switch (id) {
    case 'main':
      return all('[data-main]')
    case 'branch':
      return one(nearestMiddle(all('[data-unit]:not([data-main])'), view))
    case 'chapter': {
      const headers = all('[data-chapter-header]')
      const chapter = startStar?.dataset.chapter
      return one(headers.find((el) => chapter !== undefined && el.dataset.chapterHeader === chapter) ?? nearestMiddle(headers, view))
    }
    case 'entrance':
      return one(nearestMiddle(all('[data-route-entrance]'), view))
    case 'start':
      return one(startStar ?? all('[data-next]')[0])
  }
}

/**
 * What a step points at, in `root`'s px: those of `els` in the route's view
 * (the main line: every star of it there), cut to the view; null if none is.
 */
export function targetBox(root: HTMLElement, scroller: HTMLElement | null, els: readonly HTMLElement[]): Box | null {
  const view = viewOf(root, scroller)
  const origin = root.getBoundingClientRect()
  const rects = els
    .filter((el) => el.isConnected)
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.right >= view.left && r.left <= view.right)
  if (rects.length === 0) return null
  const left = Math.max(view.left, Math.min(...rects.map((r) => r.left)))
  const right = Math.min(view.right, Math.max(...rects.map((r) => r.right)))
  const top = Math.min(...rects.map((r) => r.top))
  const bottom = Math.max(...rects.map((r) => r.bottom))
  return { left: left - origin.left, top: top - origin.top, width: Math.max(0, right - left), height: bottom - top }
}

/** Brings `el` into the route's view, unless it is there already. */
function bringIntoView(roll: HTMLElement, el: HTMLElement, reducedMotion: boolean) {
  const r = el.getBoundingClientRect()
  const v = roll.getBoundingClientRect()
  if (r.left >= v.left + VIEW_MARGIN && r.right <= v.right - VIEW_MARGIN) return
  const to = Math.max(0, roll.scrollLeft + (r.left - v.left) - Math.max(VIEW_MARGIN, (v.width - r.width) / 2))
  if (typeof roll.scrollTo === 'function') roll.scrollTo({ left: to, behavior: reducedMotion ? 'auto' : 'smooth' })
  else roll.scrollLeft = to
}

/** The gesture a step shows: a swipe along the main line, a tap on what it points at. */
const GESTURE: Partial<Record<TourStepId, 'swipe' | 'tap'>> = { main: 'swipe', chapter: 'tap', entrance: 'tap', start: 'tap' }

/** A small hand making the step's gesture; under reduced motion it stands still. */
function Gesture({ kind, reducedMotion }: { kind: 'swipe' | 'tap'; reducedMotion: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-tour-gesture={kind}
      data-still={reducedMotion ? '' : undefined}
      className="route-tour-gesture flex h-7 items-center gap-1 px-3 text-[color:var(--on-sky-text-body)]"
    >
      {kind === 'swipe' ? (
        <>
          {reducedMotion && <MoveHorizontal size={16} strokeWidth={1.8} />}
          <Hand size={18} strokeWidth={1.8} className={reducedMotion ? undefined : 'route-tour-swipe'} />
        </>
      ) : (
        <span className="relative inline-flex">
          {!reducedMotion && <span className="route-tour-tap-ring" />}
          <Pointer size={18} strokeWidth={1.8} />
        </span>
      )}
    </span>
  )
}

/**
 * The first visit to a cluster's route (#787): Murmi walks through how to
 * read it, a step at a time, each pointing at a real element on the route
 * (the main line, a side path, a chapter, an entrance from another cluster,
 * the star to start at). One bubble, `MurmiBubble`, as on the star map: a
 * short bold title, one line, step dots, "Next" and "Skip" ("Got it" on the
 * last). Escape and ✕ skip it. Not modal: the route behind stays usable,
 * focus stays where it is unless the student pressed "Next", which hands it
 * on to the next step's. Each step is said once. The element is ringed and
 * brought into the route's view; the bubble keeps clear of it, of the
 * scene's header (the way back) and card, and of Ask's docked row; on a
 * phone it docks across the scene between them.
 */
export function RouteTour({
  steps,
  root,
  scroller,
  start,
  onShown,
  onEnd,
}: {
  steps: readonly TourStepId[]
  /** The scene: the tour is laid over it, in its px. */
  root: RefObject<HTMLElement | null>
  /** The route's scroller: a step's element is brought into it, and picked out where it shows. */
  scroller: RefObject<HTMLElement | null>
  /** The star to start at: the one asked for, else the one to go on with. */
  start: string | null
  /** The first step is on screen. */
  onShown: () => void
  /** Finished or skipped. */
  onEnd: () => void
}) {
  const { t } = useTranslation('starmap')
  const reducedMotion = usePrefersReducedMotion()
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const step = steps[Math.min(index, steps.length - 1)]
  const last = index >= steps.length - 1
  const targets = useRef<HTMLElement[]>([])
  const primary = useRef<HTMLButtonElement>(null)
  // "Next" pressed: focus goes on to the next step's own button once it is there.
  const handOn = useRef(false)

  // Each step: its element found, brought into the route's view, and ringed; followed as the route scrolls or the screen turns.
  // After the scene's own refs are set: the tour mounts with the scene, on a first visit.
  useEffect(() => {
    const host = root.current
    const roll = scroller.current
    if (!host) return
    const els = tourTargets(step, host, roll, start)
    targets.current = els
    // The main line is in view wherever the route opens; any other step's element is brought there.
    const bring = step === 'main' ? (targetBox(host, roll, els) ? undefined : els[0]) : els[0]
    if (roll && bring) bringIntoView(roll, bring, reducedMotion)
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (root.current) setBox(targetBox(root.current, scroller.current, targets.current))
      })
    }
    measure()
    roll?.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(frame)
      roll?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [step, root, scroller, start, reducedMotion])

  // Where Murmi stands: by the step's element, as by a star on the map, never over it. A new step is a new bubble.
  const locate = useCallback((): StarOnScreen | null => {
    const host = root.current
    if (!host) return null
    const at = targetBox(host, scroller.current, targets.current)
    if (!at) return null
    return {
      x: at.left + at.width / 2,
      y: at.top + at.height / 2,
      size: Math.min(at.height, SPOT_MAX),
      name: { x0: at.left - RING_PAD, y0: at.top - RING_PAD, x1: at.left + at.width + RING_PAD, y1: at.top + at.height + RING_PAD },
    }
  }, [root, scroller])
  const watch = useCallback(
    (listener: () => void) => {
      const roll = scroller.current
      roll?.addEventListener('scroll', listener, { passive: true })
      return () => roll?.removeEventListener('scroll', listener)
    },
    [scroller],
  )

  const shownOnce = useRef(false)
  const placed = useCallback(() => {
    if (!shownOnce.current) {
      shownOnce.current = true
      onShown()
    }
    if (handOn.current) {
      handOn.current = false
      primary.current?.focus({ preventScroll: true })
    }
  }, [onShown])

  const end = useCallback(() => {
    // Focus was in the bubble, or nowhere: to the star to start at after the last step, else the scene's title.
    const host = root.current
    const active = document.activeElement
    const bubble = host?.querySelector('[data-route-tour]')
    if (!active || active === document.body || (bubble && bubble.contains(active))) {
      const star = start ? [...(host?.querySelectorAll<HTMLElement>('[data-unit]') ?? [])].find((el) => el.dataset.unit === start) : undefined
      ;(step === 'start' && star ? star : host?.querySelector<HTMLElement>('#cluster-route-title'))?.focus({ preventScroll: true })
    }
    onEnd()
  }, [root, start, step, onEnd])

  const title = t(`clusterGuide.tour.${step}.title`)
  const body = t(`clusterGuide.tour.${step}.body`, { action: t('clusters.practise') })
  const gesture = GESTURE[step]

  return (
    <>
      {box && (
        <div
          aria-hidden="true"
          data-tour-ring={step}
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
        key={step}
        unitId={step}
        marker="data-route-tour"
        title={title}
        body={body}
        announce={t('clusterGuide.tourAnnounce', { step: index + 1, count: steps.length, title, body })}
        figure={gesture ? <Gesture kind={gesture} reducedMotion={reducedMotion} /> : undefined}
        closeLabel={t('clusterGuide.close')}
        locate={locate}
        watch={watch}
        controls="[data-route-control], [data-route-card]"
        onPlaced={placed}
        onDismiss={end}
        ways={({ leave }) => (
          <>
            <span
              role="img"
              data-tour-dots
              aria-label={t('clusterGuide.tourStep', { step: index + 1, count: steps.length })}
              className="mr-auto flex items-center gap-1.5"
            >
              {steps.map((id, i) => (
                <span
                  key={id}
                  data-current={i === index ? '' : undefined}
                  className="block size-1.5 rounded-full"
                  style={{ background: i === index ? 'var(--on-sky-text)' : 'var(--on-sky-text-caption)', opacity: i === index ? 1 : 0.5 }}
                />
              ))}
            </span>
            {!last && (
              <Button variant="onSkyPlain" size="small" onClick={leave} data-tour-skip>
                {t('clusterGuide.skip')}
              </Button>
            )}
            {last ? (
              <Button ref={primary} variant="onSky" size="small" onClick={leave} data-tour-done>
                {t('clusterGuide.gotIt')}
              </Button>
            ) : (
              <Button
                ref={primary}
                variant="onSky"
                size="small"
                data-tour-next
                onClick={() => {
                  handOn.current = true
                  setIndex((i) => Math.min(i + 1, steps.length - 1))
                }}
              >
                {t('clusterGuide.next')}
              </Button>
            )}
          </>
        )}
      />
    </>
  )
}
