import { useLayoutEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { createProgress } from './progress'
import { RISE } from './roles'
import { mix } from './shape'

/**
 * A measure of something done (0 to 1) that has gone up since it was last seen:
 * drawn from `from` up to `to`, once, as it comes on the page. With nothing to
 * go up from, or changed later, it is simply `to`.
 */
export function useRising(to: number, from: number = to): number {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [at, setAt] = useState(() => (from < to && !reducedMotion ? 0 : 1))
  const begun = useRef(at < 1)
  const [start] = useState(from)
  useLayoutEffect(() => {
    if (!begun.current) return
    // With no layout there is nothing to see: there at once.
    if (!(document.documentElement.getBoundingClientRect().width > 0)) {
      setAt(1)
      return
    }
    const progress = createProgress({ onFrame: () => setAt(progress.value), onArrive: () => setAt(1) })
    progress.hold(0)
    progress.to(1, RISE)
    return () => progress.halt()
  }, [])
  return at === 1 ? to : mix(start, to, at)
}
