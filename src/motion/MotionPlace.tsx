import { useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { createPaint } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { whenCopied } from './settle'

/**
 * Where `MotionTurn` stands in a page that scrolls. What comes may be shorter,
 * and a page read to its end would jump back: with another `id` the place
 * keeps as much height as holds the page where it is, and gives that back
 * little by little. If the page would stay where it is anyway, so does this.
 */
export function MotionPlace({ id, role, children, ...rest }: { id: string; role: SwapRole } & Omit<HTMLAttributes<HTMLDivElement>, 'id' | 'role'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const place = useRef<HTMLDivElement>(null)
  const was = useRef(id)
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
      /** Just before the change: from here on the page is never laid out shorter, or it would have scrolled by then. */
      keep() {
        progress.halt()
        from = place.current?.getBoundingClientRect().height ?? 0
        if (place.current && from > 0) painted.set(place.current, 'min-height', `${from}px`)
      },
      start() {
        const page = document.scrollingElement
        const at = page?.scrollTop ?? 0
        const spare = page ? page.scrollHeight - page.clientHeight - at : 0
        painted.clear()
        // Read as short as it is now, the page scrolls back by itself: by so much it would have jumped.
        const lost = at - (page?.scrollTop ?? 0)
        if (!page || !place.current || !(from > 0) || lost < 1) return
        // Only the height that holds the page there is given back slowly; the rest nobody sees go.
        from -= spare
        to = from - lost
        progress.hold(1)
        painted.set(place.current, 'min-height', `${from}px`)
        page.scrollTo({ top: at, behavior: 'instant' })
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
    else ease.start()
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
          if (was.current !== id && !reducedMotion) ease.keep()
        }}
      />
      <div {...rest} ref={place}>
        {children}
      </div>
    </>
  )
}
