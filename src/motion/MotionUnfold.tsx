import { useImperativeHandle, useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { cn } from '@/lib/utils'
import { BeforeChange } from './BeforeChange'
import { takeCopy, type Copy } from './copy'
import type { UnfoldRole } from './roles'
import { whenCopied } from './settle'
import { createUnfold, type UnfoldOptions } from './unfold'

/**
 * Something more in the middle of a page: opened, room is made for it, so that
 * all round it moves aside, and it is uncovered from its top, never squashed
 * and never over or behind what stands round it;
 * shut, the same back. `open` and what is in it change in the same render: what
 * comes is there at once for everyone, what goes is gone at once, and a still
 * copy folds away. Turned round on the way it goes on from where it is.
 *
 * `gone`: shut, it takes no room at all, not even its parent's gap.
 *
 * Inside something `hidden` (a review card off screen) it changes at once.
 */
export function MotionUnfold({ open, role, gone = false, ref, className, children, ...rest }: { open: boolean; role: UnfoldRole; gone?: boolean; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, 'role'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const room = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => room.current!, [])
  const options = useRef<UnfoldOptions>({ role, gone, reducedMotion })
  const taken = useRef<Copy | null>(null)
  const [unfold] = useState(() => createUnfold(() => ({ room: room.current, content: content.current }), () => options.current))
  const known = useRef(false)
  useLayoutEffect(() => {
    options.current = { role, gone, reducedMotion }
  })
  useLayoutEffect(() => {
    if (!known.current) {
      known.current = true
      unfold.start(open)
      return
    }
    if (unfold.open === open) return
    const left = taken.current
    taken.current = null
    // Inside something hidden there is nothing to see: as it is now at once, with nothing
    // measured and no copy put on the page, which made a page lay itself out again (#969).
    if (room.current?.closest('[hidden]')) {
      left?.remove()
      unfold.drop()
      unfold.start(open)
      return
    }
    unfold.change(open, left)
  }, [open, unfold])
  useLayoutEffect(() => {
    const forget = whenCopied(() => room.current, unfold.settle)
    return () => {
      forget()
      unfold.drop()
    }
  }, [unfold])
  return (
    <>
      <BeforeChange
        take={() => {
          if (!open && unfold.open && !options.current.reducedMotion && content.current) taken.current = takeCopy(content.current, [])
        }}
      />
      <div {...rest} ref={room} data-motion-unfold={open ? 'open' : 'shut'} className={cn('min-w-0', className)}>
        <div ref={content} className="flex min-w-0 flex-col">
          {children}
        </div>
      </div>
    </>
  )
}
