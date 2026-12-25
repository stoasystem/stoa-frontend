import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { reducedMs } from './paint'
import { createProgress } from './progress'
import { TRAVEL_ROLES, type TravelRole } from './roles'
import { smoothstep } from './shape'

/** What is on its way out stays as it was last. */
const Kept = memo(function Kept({ children }: { live: boolean; children: ReactNode }) {
  return children
}, (_, next) => !next.live)

/** The new words only come up once the old ones are nearly gone: never two texts to read at once. */
const seen = (value: number) => (value === 1 ? '' : String(smoothstep(0.3, 1, value)))

function Layer({ live, first, role, onGone, className, children }: { live: boolean; first: boolean; role: TravelRole; onGone: () => void; className?: string; children: ReactNode }) {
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
    const { words } = TRAVEL_ROLES[role]
    if (progress.value === goal && !progress.running) return
    element.current?.style.setProperty('opacity', seen(progress.value))
    // With no layout there is nothing to see: there at once.
    const laidOut = (element.current?.parentElement?.getBoundingClientRect().width ?? 0) > 0
    if (!laidOut) {
      progress.hold(goal)
      element.current?.style.setProperty('opacity', '')
      if (!live) gone.current()
      return
    }
    progress.to(goal, reducedMotion ? { linear: reducedMs() } : live ? words.come : words.go)
    return () => progress.halt()
  }, [live, progress, role, reducedMotion])
  return (
    <div ref={element} className={className} inert={!live} aria-hidden={live ? undefined : true} style={live ? { position: 'relative' } : { position: 'absolute', inset: '0 0 auto', pointerEvents: 'none' }}>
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
export function MotionSwap({ id, role = 'companion', className, children }: { id: string; role?: TravelRole; className?: string; children: ReactNode }) {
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
