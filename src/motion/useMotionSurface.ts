import { createElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { takeCopy } from './copy'
import type { MotionRole } from './roles'
import { createSurfaceEngine, type CloseReason, type EngineOptions, type Levels, type MotionTarget } from './surfaceEngine'
import './motion.css'

export type MotionSurfaceOptions = {
  role: MotionRole
  /** Whether the surface is open. */
  open: boolean
  /** The surface's element. Left out, put the returned `surfaceRef` on it. */
  surface?: MotionTarget
  /**
   * What it opens from and goes back into. Gone, off screen or left out: a
   * fade and a small drift instead. `bottom`: out of its own bottom edge, for a
   * sheet that nothing on the page opens; its bottom has to stay put, and what
   * is in it be cut off, when its height changes. `top`: down from
   * its own top edge, and back up into it: for one that takes the place of what
   * stood there. Nothing in it moves: its title is there from the first, and
   * more and more shows under it.
   */
  origin?: MotionTarget | 'bottom' | 'top'
  /**
   * A selector: the element in the surface that is the origin's twin, held
   * over the origin so the two read as one. What moves is its nearest
   * `data-motion-part="anchor"`, or itself.
   */
  anchor?: string
  /**
   * `corner`: what is in it comes along with its top left corner, so its title
   * is there from the first and the rest is uncovered to the right and below.
   * For a `surface` that is read from the top and has no `anchor`. Without it
   * the surface is uncovered where it stands, from the place nearest the origin.
   */
  lead?: 'corner'
  /** The dim or dims behind it, in their full colour; faded with it. */
  backdrop?: MotionTarget | readonly MotionTarget[]
  /** The page behind it, for a role that steps it back. */
  behind?: MotionTarget
  /**
   * False for one that is simply there when it opens: it was open from the
   * start, or it has an entrance of its own in CSS, which is let run. Its way
   * out is this one's all the same.
   */
  entrance?: boolean
  /** Dragged down, it stops here first instead of closing: `fraction` of its height lower. The parent then lays it out so. */
  detent?: { fraction: number; onReach: () => void }
  /** A sheet that rests at two heights, dragged from one to the other and closed from the lower one. Not with `detent`. */
  levels?: Levels
  /**
   * Which of its places it is laid out in: over the page, over the whole
   * window, beside the page. Laid out in another while it is open, it goes
   * there from where it is seen (`places.ts` says what to mark in it); render
   * the returned `beforePlace` beside it. Under reduced motion it is there.
   */
  place?: string
  /** Its name, for the surface that takes its place when it goes with its page in the same moment: that one, given the same name, goes on from where this was. */
  passes?: string
  /** Something else puts it in its place just before the first paint (a menu's popper): it is measured only then. */
  placedLate?: boolean
  /**
   * What `open` turning false on its own does. Without it the surface is gone
   * at once. With it, it sees itself out first: render it while `present`.
   * With `copy` it is gone at once for the page, the keyboard and a screen
   * reader, and a still copy sees itself out: render it while `open`, use
   * `surfaceRef`, and have a `backdrop` go with it in one parent.
   */
  linger?: boolean | 'copy'
  /**
   * Close it: once, when a close asked for here (`requestClose`, a drag) is
   * home; or with `unmounted`, when the component went on the way there.
   */
  onClose: (reason: CloseReason) => void
}

/**
 * A surface that opens out of what it came from and goes back into it, can be
 * caught at any point, and follows a finger: the one way in to `src/motion`.
 * docs/agents/motion.md says when to use it, which role, and shows it.
 *
 * Closing: `requestClose` runs the way home and then calls `onClose`; until
 * then the surface is open, whole, and can be caught. A parent that turns
 * `open` false itself gets either an instant close or, with `linger`, the same
 * way home while `present` stays true.
 */
export function useMotionSurface({ entrance = true, linger = false, placedLate = false, surface: given, ...options }: MotionSurfaceOptions) {
  const { role, open, levels, place } = options
  const own = useRef<HTMLElement | null>(null)
  const surface = given ?? own
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [closing, setClosing] = useState(false)
  const [held, setHeld] = useState(false)
  if (open && linger === true && !held) setHeld(true)
  const present = open || held

  const latest = useRef<EngineOptions>({ ...options, surface, entrance, linger, reducedMotion })
  useLayoutEffect(() => {
    latest.current = { ...options, surface, entrance, linger, reducedMotion }
  })
  const [engine] = useState(() =>
    createSurfaceEngine(() => latest.current, { closing: setClosing, gone: () => setHeld(false) }),
  )

  // Before paint, so the first frame is the origin.
  const was = useRef<{ open: boolean; role: MotionRole } | null>(null)
  const late = useRef(0)
  useLayoutEffect(() => {
    const before = was.current
    was.current = { open, role }
    if (open) {
      const other = before?.open === true && before.role !== role
      if (other) {
        // Another surface has taken its place (a breakpoint): that one is
        // simply there, and a close under way is not forgotten.
        const asked = engine.isClosing()
        engine.reset()
        if (asked) {
          latest.current.onClose('arrived')
          return
        }
      }
      if (before?.open && !other) return
      const enter = () => {
        if (!other && place !== undefined && engine.takesOver(place)) return
        engine.stands(place ?? '')
        engine.enter(!other)
      }
      const element = typeof surface === 'function' ? surface() : surface.current
      // In a portal it is on the page a moment later, still before paint.
      if (placedLate && !document.hidden) {
        // The first frame is asked for before the first paint.
        const frame = requestAnimationFrame(() => {
          late.current = 0
          enter()
        })
        late.current = frame
      } else if (element) enter()
      else queueMicrotask(() => was.current?.open && enter())
    } else if (before?.open) {
      if (late.current) {
        // Closed again before it was ever seen.
        cancelAnimationFrame(late.current)
        late.current = 0
        engine.reset()
      } else if (linger === 'copy') engine.leaveAsCopy()
      else if (held) engine.leave()
      else engine.reset()
    }
  }, [open, role, engine, held, surface, linger, placedLate, place])
  const placed = useRef(place)
  useLayoutEffect(() => {
    if (placed.current === place) return
    placed.current = place
    if (open && place !== undefined) engine.place(place)
  }, [engine, open, place])
  useLayoutEffect(() => engine.level(), [engine, open, levels?.at, levels?.low, levels?.high])
  useLayoutEffect(() => {
    if (!present && linger !== 'copy') engine.reset()
  }, [present, engine, linger])

  useEffect(
    () => () => {
      const asked = engine.isClosing() && latest.current.open
      cancelAnimationFrame(late.current)
      late.current = 0
      engine.reset()
      if (asked) latest.current.onClose('unmounted')
    },
    [engine],
  )

  // Told it is off the page while it is still there to be copied.
  const surfaceRef = useCallback(
    (element: HTMLElement | null) => {
      if (!element && own.current) engine.detach(own.current)
      own.current = element
    },
    [engine],
  )
  const requestClose = useCallback(() => engine.requestClose(), [engine])
  const seeOut = useCallback(() => {
    const element = own.current ?? (typeof surface === 'function' ? surface() : surface.current)
    const copy = element && takeCopy(element, [])
    if (!copy?.place(document.body)) return
    const settings: EngineOptions = { ...latest.current, open: false, surface: () => copy.surface, backdrop: undefined, behind: undefined, detent: undefined, levels: undefined, place: undefined, passes: undefined, linger: false }
    const engine = createSurfaceEngine(() => settings, {
      closing: () => {},
      gone: () => {
        engine.reset()
        copy.remove()
      },
    })
    engine.leave()
  }, [surface])
  const { dragHandle, surfaceProps } = useMemo(() => {
    const hold = (event: SyntheticEvent) => {
      if (!engine.isClosing()) return
      event.preventDefault()
      event.stopPropagation()
    }
    return {
      dragHandle: {
        onPointerDown: engine.pointerDown,
        onPointerMove: engine.pointerMove,
        onPointerUp: engine.pointerUp,
        onPointerCancel: engine.pointerCancel,
        onClickCapture: engine.click,
      },
      surfaceProps: {
        onClickCapture: hold,
        onSubmitCapture: hold,
        onKeyDownCapture: (event: KeyboardEvent) => {
          if (event.key === 'Enter') hold(event)
        },
      },
    }
  }, [engine])

  return {
    /** Keep the surface on the page while this is true (with `linger`). */
    present,
    /** On its way home: put the origin back under it, if opening took it away. */
    closing,
    requestClose,
    /**
     * For a surface that is a page of its own: called as that page is left, a
     * still copy goes home over whatever comes. Nothing waits for it.
     */
    seeOut,
    /** Rendered beside the surface, with `place`: it looks at it just before that changes. */
    beforePlace: createElement(BeforeChange, {
      take: () => {
        if (open && place !== undefined && engine.standsIn !== place && latest.current.open) engine.beforePlace(place)
      },
    }),
    /** For the surface, in place of a `surface` of your own. */
    surfaceRef,
    /** Spread on what a finger may drag it by. */
    dragHandle,
    /** Spread on the surface: on its way out it takes no press, no Enter and no submit. */
    surfaceProps,
  }
}
