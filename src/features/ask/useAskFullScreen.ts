import { useCallback, useState } from 'react'

/**
 * Ask given the whole screen (#676): the button in its header, risen over the
 * map on a wide screen or as the sheet on a phone. How it gets there and back
 * is `src/motion`'s (`AskHost`, `place`).
 *
 * Nothing is stored: `reset` (Ask closed, or moved beside the map) ends it, so
 * the next open rises at the normal size.
 */
export function useAskFullScreen({ reset }: { reset: boolean }) {
  const [full, setFull] = useState(false)
  if (reset && full) setFull(false)
  const leave = useCallback(() => setFull(false), [])
  const toggle = useCallback(() => setFull((now) => !now), [])
  return { full, toggle, leave }
}
