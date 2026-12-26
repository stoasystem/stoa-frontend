import { memo, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { reducedMs } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { carry, type Pivot } from './settledBox'
import { whenCopied } from './settle'
import { mix } from './shape'
import { seen, shown, UNSEEN } from './words'

/** What is on its way out stays as it was last. */
const Kept = memo(function Kept({ children }: { live: boolean; children: ReactNode }) {
  return children
}, (_, next) => !next.live)

/** Which way it all goes: -1 on to the next, so to the left; 1 back; 0 not known. */
type Way = -1 | 0 | 1

/** Kept in its own box, a line must not find itself a hair too long for it (px). */
const HAIR = 0.1

/** An id twice on a page is no id: what leaves keeps only those its own drawings use. */
const NAMED = '[id]:not(svg *)'

/** How far (px) it is from its place, and the way it is on, over what is seen of the progress. */
type Path = { x: number; from: number; to: number; since: number; until: number }
/** The one there now, when it came to be that, and what it is told when another takes over from it. */
type Lead = { at: number; one: { progress: ReturnType<typeof createProgress>; path: { current: Path }; relieved: boolean } | null }

function Layer({ lead, live, first, way, role, pivot, onGone, onElement, className, children }: { lead: { current: Lead }; live: boolean; first: boolean; way: Way; role: SwapRole; pivot?: Pivot; onGone: () => void; onElement: (element: HTMLElement | null) => void; className?: string; children: ReactNode }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  const gone = useRef(onGone)
  const path = useRef<Path>({ x: 0, from: 0, to: 0, since: 0, until: 1 })
  const round = useRef(pivot)
  const leaving = useRef(!live)
  // The role is the same for good: what follows is worked out once.
  const { after = UNSEEN, sweep, big } = swapRole(role)
  /** How far along the way it is: with a `sweep` all of the way, unseen or not, so that the two keep step. */
  const along = (value: number) => (sweep === undefined ? shown(value, after) : value)
  const place = (x: number) => carry(element.current, x, 0, round.current)
  const [progress] = useState(() => {
    const paint = () => {
      const { from, to, since, until } = path.current
      const at = since === until ? 1 : (along(progress.value) - since) / (until - since)
      path.current.x = mix(from, to, at)
      element.current?.style.setProperty('opacity', seen(progress.value, after))
      place(path.current.x)
    }
    const progress = createProgress({
      onFrame: () => {
        paint()
        // Not to be seen any more: gone, however far it still has to go.
        if (leaving.current && progress.value <= after) gone.current()
      },
      onArrive: () => {
        paint()
        element.current?.style.removeProperty('will-change')
        if (progress.value === 0) gone.current()
      },
    })
    if (!first) progress.hold(0)
    return progress
  })
  const [own] = useState(() => ({ progress, path, relieved: false }))
  const latestWay = useRef(way)
  useLayoutEffect(() => {
    gone.current = onGone
    latestWay.current = way
    round.current = pivot
    leaving.current = !live
  })
  // What leaves leaves its ids to what comes; back again, it has them back.
  useLayoutEffect(() => {
    const root = element.current
    if (live || !root) return
    const named = Array.from(root.querySelectorAll(NAMED), (each) => [each, each.id] as const)
    for (const [each] of named) each.removeAttribute('id')
    return () => {
      for (const [each, id] of named) each.id = id
    }
  }, [live])
  useLayoutEffect(() => {
    const goal = live ? 1 : 0
    const { words, shift, run = 0, under } = swapRole(role)
    const before = lead.current.one
    let speed = progress.speed
    if (live && before !== own) {
      const now = performance.now()
      // In a run of changes it takes over from the last, as much of it seen and as far on its way: there is always one to read.
      if (before && now - lead.current.at < run && before.progress.value > progress.value) {
        speed = before.progress.speed
        progress.hold(before.progress.value)
        path.current = { ...before.path.current }
        before.relieved = true
      }
      lead.current = { at: before ? now : -Infinity, one: own }
    }
    if (!live && own.relieved) {
      own.relieved = false
      progress.hold(0)
      element.current?.style.setProperty('opacity', '0')
      gone.current()
      return
    }
    if (live && under) progress.hold(1)
    if (progress.value === goal && !progress.running) {
      element.current?.style.setProperty('opacity', seen(goal, after))
      // Back again on its way out, there at once.
      element.current?.style.removeProperty('will-change')
      return
    }
    // With no layout there is nothing to see: there at once.
    const width = element.current?.parentElement?.getBoundingClientRect().width ?? 0
    const laidOut = width > 0
    // Nor of one sent away again before it was ever seen: changed many times in a row, they do not pile up.
    if (!laidOut || (!live && progress.value <= after)) {
      progress.hold(goal)
      element.current?.style.setProperty('opacity', live ? '' : '0')
      place(0)
      if (!live) gone.current()
      return
    }
    const by = reducedMotion ? 0 : latestWay.current * (sweep === undefined ? shift : sweep * width)
    const since = along(progress.value)
    // Not seen yet, it comes from the other side; else on from where it is.
    const from = live && since === 0 ? -by : path.current.x
    path.current = { x: from, from, to: live ? 0 : by, since, until: goal }
    element.current?.style.setProperty('opacity', seen(progress.value, after))
    if (big) element.current?.style.setProperty('will-change', 'transform, opacity')
    place(from)
    progress.to(goal, reducedMotion ? { linear: reducedMs() } : live ? words.come : words.go, speed)
    return () => progress.halt()
  }, [live, lead, own, progress, role, reducedMotion])
  // A picture of the page has the new content whole, and the old one not at all.
  useLayoutEffect(
    () =>
      whenCopied(
        () => element.current,
        () => {
          progress.hold(live ? 1 : 0)
          element.current?.style.setProperty('opacity', live ? '' : '0')
          element.current?.style.removeProperty('will-change')
          carry(element.current, 0, 0)
          if (!live) gone.current()
        },
      ),
    [live, progress],
  )
  return (
    <div
      ref={(node) => {
        element.current = node
        onElement(node)
      }}
      data-motion-swap={live ? 'in' : 'out'}
      className={className}
      inert={!live}
      aria-hidden={live ? undefined : true}
      style={live ? { position: 'relative' } : { position: 'absolute', inset: '0 0 auto', pointerEvents: 'none' }}
    >
      <Kept live={live}>{children}</Kept>
    </div>
  )
}

/** What leaves stays where it was on screen and as wide, however the place it stood in is laid out for what comes. */
function keepInPlace(element: HTMLElement, was: DOMRect) {
  const now = element.getBoundingClientRect()
  if (!(was.width > 0) || !(now.width > 0)) return
  const { style } = element
  if (Math.abs(now.width - was.width) > 0.5) {
    style.width = `${was.width + HAIR}px`
    style.right = 'auto'
  }
  const { left, top } = element.getBoundingClientRect()
  if (Math.abs(was.left - left) > 0.5) style.left = `${(Number.parseFloat(style.left) || 0) + was.left - left}px`
  if (Math.abs(was.top - top) > 0.5) style.top = `${(Number.parseFloat(style.top) || 0) + was.top - top}px`
}

/**
 * Its content, changed for another in the same place: with another `id` the new
 * one comes as the old one goes, nothing stretched. The old one is out of
 * everyone's reach at once and takes no room; asked for again on its way out,
 * it comes back from there. The same `id` is the same content, updated.
 *
 * `order`: the ids as they follow one another from left to right. On to a later
 * one the old goes a little to the left and the new comes from the right; back,
 * the other way. One that is not in it only fades. Its parent has to be positioned.
 *
 * Changed again and again faster than it can be seen (the role's `run`), each
 * takes over from the last where that had got to, and the last is gone at once.
 *
 * `pivot`: with a role that has a `sweep`, the way goes round this point.
 * `scroller`: what scrolls it. Scrolled elsewhere for the new one, the old one stays where it was seen.
 */
export function MotionSwap({ id, role = 'companion', order, pivot, scroller, className, children }: { id: string; role?: SwapRole; order?: readonly string[]; pivot?: Pivot; scroller?: RefObject<HTMLElement | null>; className?: string; children: ReactNode }) {
  // The one there now first, then those on their way out.
  const [{ ids, way }, setNow] = useState<{ ids: string[]; way: Way }>({ ids: [id], way: 0 })
  const [first] = useState(id)
  if (ids[0] !== id) {
    const from = order?.indexOf(ids[0]) ?? -1
    const to = order?.indexOf(id) ?? -1
    setNow({ ids: [id, ...ids.filter((each) => each !== id)], way: from < 0 || to < 0 ? 0 : to > from ? -1 : 1 })
  }
  const elements = useRef(new Map<string, HTMLElement>())
  const live = useRef(id)
  const lead = useRef<Lead>({ at: -Infinity, one: null })
  const were = useRef<[string, DOMRect][]>([])
  /** Where each that leaves was pinned, and how far its scroller had gone then. */
  const pinned = useRef(new Map<HTMLElement, { top: number; at: number }>())
  const [hold] = useState(() => () => {
    const now = scroller?.current?.scrollTop ?? 0
    for (const [element, { top, at }] of pinned.current) if (now !== at) element.style.top = `${top + now - at}px`
  })
  // With every render, not only its own change: what leaves stays there too when something else moves the place it stood in.
  useLayoutEffect(() => {
    live.current = id
    for (const [each, was] of were.current) {
      const element = elements.current.get(each)
      if (element && each !== id) {
        keepInPlace(element, was)
        if (scroller) pinned.current.set(element, { top: Number.parseFloat(element.style.top) || 0, at: scroller.current?.scrollTop ?? 0 })
      }
      // Back in the flow, as wide as that makes it.
      else if (element) {
        element.style.removeProperty('width')
        pinned.current.delete(element)
      }
    }
    were.current = []
  })
  const leaving = ids.length > 1
  useLayoutEffect(() => {
    const element = scroller?.current
    const pins = pinned.current
    if (!leaving || !element) return
    // Told before the next frame is drawn.
    element.addEventListener('scroll', hold, { passive: true })
    return () => {
      element.removeEventListener('scroll', hold)
      pins.clear()
    }
  }, [leaving, scroller, hold])
  return (
    <>
      <BeforeChange
        take={() => {
          hold()
          if (live.current !== id || ids.length > 1) were.current = Array.from(elements.current, ([each, element]) => [each, element.getBoundingClientRect()])
        }}
      />
      {ids.map((each) => (
        <Layer
          key={each}
          lead={lead}
          live={each === id}
          first={each === first && ids.length === 1}
          way={way}
          role={role}
          pivot={pivot}
          className={className}
          onGone={() => setNow((now) => ({ ...now, ids: now.ids.filter((one) => one !== each || one === now.ids[0]) }))}
          onElement={(element) => {
            if (element) elements.current.set(each, element)
            else elements.current.delete(each)
          }}
        >
          {children}
        </Layer>
      ))}
    </>
  )
}
