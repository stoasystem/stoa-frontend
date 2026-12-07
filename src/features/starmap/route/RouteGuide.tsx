/*
 * Murmi in a star cluster's route scene (#747).
 *
 *   - `SceneLandingBubble`: the cluster a newcomer's first landing points at
 *     on the whole view, tapped, opens the scene on the recommended star,
 *     its card open (`useFirstLanding`, #769); Murmi says
 *     start here, and that the card's "Start practising" begins, and keeps
 *     the landing's "Find my own star" (#586). Beside the card on a wide
 *     screen, above it on a phone.
 *   - `RouteGuideStep`: a step of Murmi's guide (#787, `features/guide`) on
 *     the route: how to read it (the main line, a side path, a chapter, an
 *     entrance from another cluster, the way back) and how to practise (a
 *     star, its card, "Practise", the lit stars) -- a step passed where the
 *     route has no such element. While the guide is on, the landing bubble
 *     waits: one Murmi at a time. The scene's header replays the route's part
 *     ("How to read this map").
 */
import { Hand, MoveHorizontal, Pointer, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { Murmi } from '@/components/brand/Murmi'
import { GuideWays, useGuideFocus } from '@/features/guide/GuideWays'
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

/** The route's steps of the guide, by id: what each points at (`routeTargets`). */
export type RouteStepId = 'main' | 'branch' | 'chapter' | 'entrance' | 'leave' | 'star' | 'card' | 'practise' | 'progress'

type Box = { left: number; top: number; width: number; height: number }

/** Room round the picked-out element, CSS px. */
const RING_PAD = 6
/** How far inside the route's view a step's element is brought, CSS px. */
const VIEW_MARGIN = 24
/** The tallest a step's element counts for as a glyph, CSS px (docked on a phone); beside it, Murmi stands off its whole box. */
const SPOT_MAX = 160
/** How far the student moves the route sideways before the main line's step counts as done, CSS px. */
export const SCROLL_DONE_PX = 40

/** What a step's bubble and ring follow the size of: its elements, and the star's card, which it keeps clear of. */
function sized(host: HTMLElement, els: readonly HTMLElement[]): HTMLElement[] {
  const card = host.querySelector<HTMLElement>('[data-route-card]')
  return card && !els.includes(card) ? [...els, card] : [...els]
}

/** Calls `listener` whenever one of `els` changes size; returns the way to stop. */
function observeSizes(els: readonly HTMLElement[], listener: () => void): () => void {
  if (typeof ResizeObserver === 'undefined' || els.length === 0) return () => {}
  const observer = new ResizeObserver(() => listener())
  for (const el of els) observer.observe(el)
  return () => observer.disconnect()
}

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
 * The elements a step points at: the main line (all its stars), the side star
 * nearest the middle, the chapter holding the star to start at (else the
 * nearest), the nearest entrance, the way back, the star to start at, its
 * card, the card's "Practise", the cluster's count of lit stars. None: the
 * route has no such element, and the step is passed.
 */
export function routeTargets(id: RouteStepId, root: HTMLElement, scroller: HTMLElement | null, start: string | null): HTMLElement[] {
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)]
  const view = viewOf(root, scroller)
  const startStar = start ? all('[data-unit]').find((el) => el.dataset.unit === start) : undefined
  const one = (el: HTMLElement | null | undefined) => (el ? [el] : [])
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
    case 'leave':
      return one(root.querySelector<HTMLElement>('[data-cluster-back]'))
    case 'star':
      return one(startStar ?? all('[data-next]')[0])
    case 'card':
      return one(root.querySelector<HTMLElement>('[data-route-card]'))
    case 'practise':
      return one(root.querySelector<HTMLElement>('[data-route-practise]'))
    case 'progress':
      return one(root.querySelector<HTMLElement>('[data-route-progress]'))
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
const GESTURE: Partial<Record<RouteStepId, 'swipe' | 'tap'>> = { main: 'swipe', branch: 'tap', chapter: 'tap', entrance: 'tap', leave: 'tap', star: 'tap' }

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
 * A guide step on a cluster's route (#787, `features/guide`): Murmi points at
 * a real element of the route -- the main line, a side path, a chapter, an
 * entrance from another cluster, the way back; the star to start at, its
 * card, its "Practise", the count of lit stars -- with a short bold title,
 * one line, a gesture where one helps, and the guide's ways on (`GuideWays`:
 * dots, Back, Skip, Next). The element is ringed and brought into the route's
 * view; the bubble keeps clear of it, of the scene's header (the way back)
 * and card, and of Ask's docked row; on a phone it docks across the scene.
 * Not modal: the route behind stays usable, and the step waits for the
 * student. The main line's step moves on once the student moves the route
 * sideways (`onScrolled`); a step whose element this route has not is passed
 * (`onAbsent`). Escape and ✕ skip the stage.
 */
export function RouteGuideStep({
  stageId,
  stepId,
  index,
  count,
  canBack,
  root,
  scroller,
  start,
  onNext,
  onBack,
  onSkip,
  onAbsent,
  onScrolled,
}: {
  stageId: string
  stepId: RouteStepId
  index: number
  count: number
  canBack: boolean
  /** The scene: the step is laid over it, in its px. */
  root: RefObject<HTMLElement | null>
  /** The route's scroller: a step's element is brought into it, and picked out where it shows. */
  scroller: RefObject<HTMLElement | null>
  /** The star to start at: the one asked for, else the one to go on with. */
  start: string | null
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  /** This route has nothing for the step to point at. */
  onAbsent: () => void
  /** The student moved the route sideways (the main line's step). */
  onScrolled: () => void
}) {
  const { t } = useTranslation('starmap')
  const reducedMotion = usePrefersReducedMotion()
  const [box, setBox] = useState<Box | null>(null)
  const targets = useRef<HTMLElement[]>([])
  const { primary, placed } = useGuideFocus()
  const absent = useRef(onAbsent)
  const scrolled = useRef(onScrolled)
  useEffect(() => {
    absent.current = onAbsent
    scrolled.current = onScrolled
  })

  // The step's element found, brought into the route's view, and ringed; followed as the route scrolls or the screen
  // turns. Found again each time (a card opens with the step). None a frame after the step began: passed.
  useEffect(() => {
    const host = root.current
    const roll = scroller.current
    if (!host) return
    const find = () => {
      targets.current = routeTargets(stepId, host, scroller.current, start)
      return targets.current
    }
    const els = find()
    // The main line is in view wherever the route opens; a route element of any other step is brought there.
    const first = els[0]
    if (roll && first && roll.contains(first) && (stepId !== 'main' || !targetBox(host, roll, els))) bringIntoView(roll, first, reducedMotion)
    let frame = 0
    let checked = false
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const found = find()
        if (!checked) {
          checked = true
          if (found.length === 0) {
            absent.current()
            return
          }
        }
        if (root.current) setBox(targetBox(root.current, scroller.current, found))
      })
    }
    measure()
    roll?.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    const unobserve = observeSizes(sized(host, els), measure)
    return () => {
      unobserve()
      cancelAnimationFrame(frame)
      roll?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [stepId, root, scroller, start, reducedMotion])

  // The main line's step: done once the student moves the route sideways themselves (not the guide's own scroll).
  useEffect(() => {
    const roll = scroller.current
    if (stepId !== 'main' || !roll) return
    const from = roll.scrollLeft
    let touched = false
    const touch = () => {
      touched = true
    }
    const scroll = () => {
      if (touched && Math.abs(roll.scrollLeft - from) >= SCROLL_DONE_PX) scrolled.current()
    }
    const inputs = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const
    for (const type of inputs) roll.addEventListener(type, touch, { passive: true })
    roll.addEventListener('scroll', scroll, { passive: true })
    return () => {
      for (const type of inputs) roll.removeEventListener(type, touch)
      roll.removeEventListener('scroll', scroll)
    }
  }, [stepId, scroller])

  // Where Murmi stands: by the step's element, never over it. A new step is a new bubble.
  const locate = useCallback((): StarOnScreen | null => {
    const host = root.current
    if (!host) return null
    const at = targetBox(host, scroller.current, targets.current)
    if (!at) return null
    const x = at.left + at.width / 2
    const y = at.top + at.height / 2
    // Murmi stands off the ring's edges, each way: a card is wider and taller than SPOT_MAX. Off something in
    // the card (its "Practise"), he stands off the whole card, which he never covers and which would cover him.
    const card = host.querySelector<HTMLElement>('[data-route-card]')
    const holder = card && targets.current.some((el) => card !== el && card.contains(el)) ? card.getBoundingClientRect() : null
    const origin = host.getBoundingClientRect()
    const reach = holder
      ? {
          x: Math.max(x - (holder.left - origin.left), holder.right - origin.left - x),
          y: Math.max(y - (holder.top - origin.top), holder.bottom - origin.top - y),
        }
      : { x: at.width / 2, y: at.height / 2 }
    return {
      x,
      y,
      size: Math.min(at.height, SPOT_MAX),
      reach: { x: reach.x + RING_PAD, y: reach.y + RING_PAD },
      name: { x0: at.left - RING_PAD, y0: at.top - RING_PAD, x1: at.left + at.width + RING_PAD, y1: at.top + at.height + RING_PAD },
    }
  }, [root, scroller])
  // Followed as the route scrolls, and as the step's element or the card changes size (the card grows as it fills in).
  const watch = useCallback(
    (listener: () => void) => {
      const roll = scroller.current
      roll?.addEventListener('scroll', listener, { passive: true })
      const host = root.current
      const unobserve = host ? observeSizes(sized(host, routeTargets(stepId, host, scroller.current, start)), listener) : undefined
      return () => {
        roll?.removeEventListener('scroll', listener)
        unobserve?.()
      }
    },
    [root, scroller, stepId, start],
  )

  const skip = useCallback(() => {
    // Focus was in the bubble, or nowhere: to the scene's title.
    const host = root.current
    const active = document.activeElement
    const bubble = host?.querySelector('[data-guide-bubble]')
    if (!active || active === document.body || (bubble && bubble.contains(active))) host?.querySelector<HTMLElement>('#cluster-route-title')?.focus({ preventScroll: true })
    onSkip()
  }, [root, onSkip])

  const words = `guide.steps.${stageId}.${stepId}`
  const title = t(`${words}.title`)
  const body = t(`${words}.body`, { action: t('clusters.practise') })
  const gesture = GESTURE[stepId]

  return (
    <>
      {box && (
        <div
          aria-hidden="true"
          data-tour-ring={stepId}
          className="pointer-events-none absolute z-30 rounded-[14px] border-2 border-solid"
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
        announce={t('guide.announce', { step: index + 1, count, title, body })}
        figure={gesture ? <Gesture kind={gesture} reducedMotion={reducedMotion} /> : undefined}
        closeLabel={t('clusterGuide.close')}
        locate={locate}
        watch={watch}
        controls="[data-route-control], [data-route-card]"
        // Over the card (z-20), as the ring is: beside it, never under it.
        layerClass="z-30"
        onPlaced={placed}
        onDismiss={skip}
        ways={({ leave }) => <GuideWays index={index} count={count} canBack={canBack} primary={primary} onBack={onBack} onNext={onNext} onSkip={leave} />}
      />
    </>
  )
}
