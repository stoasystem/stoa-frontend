import { useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { createPaint } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { whenCopied } from './settle'

/**
 * Where `MotionTurn` stands in a page that scrolls. What comes may be shorter:
 * with another `id` the place gives the rest back little by little, or a page
 * read to its end would jump as it gets shorter. Longer, it is that at once.
 */
export function MotionPlace({ id, role, children, ...rest }: { id: string; role: SwapRole } & Omit<HTMLAttributes<HTMLDivElement>, 'id' | 'role'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const place = useRef<HTMLDivElement>(null)
  const was = useRef(id)
  const before = useRef(0)
  const [ease] = useState(() => {
    const painted = createPaint()
    let from = 0
    let to = 0
    const progress = createProgress({
      onFrame: () => {
        if (place.current) painted.set(place.current, 'min-height', `${to + (from - to) * progress.value}px`)
      },
      onArrive: () => painted.clear(),
    })
    return {
      start(high: number) {
        progress.halt()
        painted.clear()
        const element = place.current
        const now = element?.getBoundingClientRect().height ?? 0
        if (!element || !(now > 0) || high - now < 1) return
        from = high
        to = now
        progress.hold(1)
        painted.set(element, 'min-height', `${high}px`)
        progress.to(0, swapRole(role).words.come)
      },
      settle() {
        progress.halt()
        painted.clear()
      },
    }
  })
  useLayoutEffect(() => {
    if (was.current === id) return
    was.current = id
    if (reducedMotion) ease.settle()
    else ease.start(before.current)
  }, [id, ease, reducedMotion])
  useLayoutEffect(() => {
    const forget = whenCopied(() => place.current, ease.settle)
    return () => {
      forget()
      ease.settle()
    }
  }, [ease])
  return (
    <>
      <BeforeChange
        take={() => {
          if (was.current !== id) before.current = place.current?.getBoundingClientRect().height ?? 0
        }}
      />
      <div {...rest} ref={place}>
        {children}
      </div>
    </>
  )
}
