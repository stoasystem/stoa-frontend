import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { reducedMs } from './paint'
import { createProgress } from './progress'
import { SWAP_ROLES, type SwapRole } from './roles'
import { whenCopied } from './settle'
import { smoothstep } from './shape'

/** What is on its way out stays as it was last. */
const Kept = memo(function Kept({ children }: { live: boolean; children: ReactNode }) {
  return children
}, (_, next) => !next.live)

/** The new words only come up once the old ones are nearly gone: never two texts to read at once. */
const UNSEEN = 0.3
const seen = (value: number) => (value === 1 ? '' : String(smoothstep(UNSEEN, 1, value)))

function Layer({ live, first, role, onGone, className, children }: { live: boolean; first: boolean; role: SwapRole; onGone: () => void; className?: string; children: ReactNode }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  const gone = useRef(onGone)
  const [progress] = useState(() => {
    const paint = () => {
      element.current?.style.setProperty('opacity', seen(progress.value))
    }
    const progress = createProgress({
      onFrame: paint,
      onArrive: () => {
        paint()
        if (progress.value === 0) gone.current()
      },
    })
    if (!first) progress.hold(0)
    return progress
  })
  useLayoutEffect(() => {
    gone.current = onGone
  })
  useLayoutEffect(() => {
    const goal = live ? 1 : 0
    const { words } = SWAP_ROLES[role]
    if (progress.value === goal && !progress.running) return
    element.current?.style.setProperty('opacity', seen(progress.value))
    // With no layout there is nothing to see: there at once.
    const laidOut = (element.current?.parentElement?.getBoundingClientRect().width ?? 0) > 0
    // Nor of one sent away again before it was ever seen: changed many times in a row, they do not pile up.
    if (!laidOut || (!live && progress.value <= UNSEEN)) {
      progress.hold(goal)
      element.current?.style.setProperty('opacity', live ? '' : '0')
      if (!live) gone.current()
      return
    }
    progress.to(goal, reducedMotion ? { linear: reducedMs() } : live ? words.come : words.go)
    return () => progress.halt()
  }, [live, progress, role, reducedMotion])
  // A picture of the page has the new content whole, and the old one not at all.
  useLayoutEffect(
    () =>
      whenCopied(
        () => element.current,
        () => {
          progress.hold(live ? 1 : 0)
          element.current?.style.setProperty('opacity', live ? '' : '0')
          if (!live) gone.current()
        },
      ),
    [live, progress],
  )
  return (
    <div ref={element} data-motion-swap={live ? 'in' : 'out'} className={className} inert={!live} aria-hidden={live ? undefined : true} style={live ? { position: 'relative' } : { position: 'absolute', inset: '0 0 auto', pointerEvents: 'none' }}>
      <Kept live={live}>{children}</Kept>
    </div>
  )
}

/**
 * Its content, changed for another in the same place: with another `id` the new
 * one comes as the old one goes, neither moved or stretched. The old one is out
 * of everyone's reach at once and takes no room; asked for again on its way
 * out, it comes back from there. The same `id` is the same content, updated.
 */
export function MotionSwap({ id, role = 'companion', className, children }: { id: string; role?: SwapRole; className?: string; children: ReactNode }) {
  // The one there now first, then those on their way out.
  const [ids, setIds] = useState([id])
  const [first] = useState(id)
  if (ids[0] !== id) setIds([id, ...ids.filter((each) => each !== id)])
  return ids.map((each) => (
    <Layer key={each} live={each === id} first={each === first && ids.length === 1} role={role} className={className} onGone={() => setIds((now) => now.filter((one) => one !== each || one === now[0]))}>
      {children}
    </Layer>
  ))
}
