import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import type { MotionRole } from './roles'
import { createSurfaceEngine, type CloseReason, type EngineOptions, type MotionTarget } from './surfaceEngine'
import './motion.css'

export type MotionSurfaceOptions = {
  role: MotionRole
  /** Whether the surface is open. */
  open: boolean
  surface: MotionTarget
  /** What it opens from and goes back into. Gone, off screen or left out: a fade and a small drift instead. */
  origin?: MotionTarget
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
  /** False for a surface with an entrance of its own in CSS: only the way out is this one's. */
  entrance?: boolean
  /** Dragged down, it stops here first instead of closing: `fraction` of its height lower. The parent then lays it out so. */
  detent?: { fraction: number; onReach: () => void }
  /**
   * What `open` turning false on its own does. Without it the surface is gone
   * at once. With it, it sees itself out first: render it while `present`.
   */
  linger?: boolean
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
export function useMotionSurface({ entrance = true, linger = false, ...options }: MotionSurfaceOptions) {
  const { role, open, surface } = options
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [closing, setClosing] = useState(false)
  const [held, setHeld] = useState(false)
  if (open && linger && !held) setHeld(true)
  const present = open || held

  const latest = useRef<EngineOptions>({ ...options, entrance, reducedMotion })
  useLayoutEffect(() => {
    latest.current = { ...options, entrance, reducedMotion }
  })
  const [engine] = useState(() =>
    createSurfaceEngine(() => latest.current, { closing: setClosing, gone: () => setHeld(false) }),
  )

  // Before paint, so the first frame is the origin.
  const was = useRef<{ open: boolean; role: MotionRole } | null>(null)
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
      const enter = () => engine.enter(!other)
      const element = typeof surface === 'function' ? surface() : surface.current
      // In a portal it is on the page a moment later, still before paint.
      if (element) enter()
      else queueMicrotask(() => was.current?.open && enter())
    } else if (before?.open) {
      if (held) engine.leave()
      else engine.reset()
    }
  }, [open, role, engine, held, surface])
  useLayoutEffect(() => {
    if (!present) engine.reset()
  }, [present, engine])

  useEffect(
    () => () => {
      const asked = engine.isClosing() && latest.current.open
      engine.reset()
      if (asked) latest.current.onClose('unmounted')
    },
    [engine],
  )

  const requestClose = useCallback(() => engine.requestClose(), [engine])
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
    /** Spread on what a finger may drag it by. */
    dragHandle,
    /** Spread on the surface: on its way out it takes no press, no Enter and no submit. */
    surfaceProps,
  }
}
