import { useImperativeHandle, useLayoutEffect, useRef, useState, type AriaRole, type HTMLAttributes, type Ref } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { takeCopy, type Copy } from './copy'
import { reducedMs } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { whenCopied } from './settle'
import { mix } from './shape'
import { seen, shown, UNSEEN } from './words'

/**
 * What makes way for something else, and comes back after it: `away`, it is
 * hidden (not unmounted) at once for everyone, and a copy of it fades where it
 * stood; back, it is there at once and fades in. Turned round on the way, it
 * goes on from as much of it as there is to see. Its children may go in the
 * same render as it does: the copy has them. It has to have a box of its own
 * (`absolute` itself, not only what is in it).
 */
export function MotionAside({ away, role, ariaRole, as: Tag = 'div', ref, children, ...rest }: { away: boolean; role: SwapRole; ariaRole?: AriaRole; as?: 'div' | 'nav'; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'hidden'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => element.current!, [])
  const copy = useRef<Copy | null>(null)
  const was = useRef(away)
  /** Where on its way it begins to be seen: on the way back, only after what it made way for. */
  const from = useRef(UNSEEN)
  const [progress] = useState(() => {
    const paint = () => (copy.current?.surface ?? element.current)?.style.setProperty('opacity', seen(progress.value, from.current))
    const progress = createProgress({
      onFrame: paint,
      onArrive: () => {
        if (progress.value === 0) {
          copy.current?.remove()
          copy.current = null
        }
        element.current?.style.removeProperty('opacity')
      },
    })
    progress.hold(away ? 0 : 1)
    return progress
  })
  useLayoutEffect(() => {
    if (was.current === away) return
    was.current = away
    const own = element.current
    const { words, after = UNSEEN } = swapRole(role)
    // Turned round, as much of it is seen as was.
    const much = shown(progress.value, from.current)
    from.current = away ? UNSEEN : after
    if (away) {
      own?.style.removeProperty('opacity')
      const left = copy.current
      // Sent away before it was seen, or nothing to see: gone.
      if (!left || !own?.parentElement || much === 0) {
        left?.remove()
        copy.current = null
        progress.hold(0)
        return
      }
      for (const name of left.surface.getAttributeNames()) if (name.startsWith('data-') && name !== 'data-motion-copy') left.surface.removeAttribute(name)
      left.place(own.parentElement, own)
      progress.hold(mix(UNSEEN, 1, much))
      left.surface.style.setProperty('opacity', seen(progress.value))
    } else {
      copy.current?.remove()
      copy.current = null
      if (!((own?.getBoundingClientRect().width ?? 0) > 0)) {
        progress.hold(1)
        return
      }
      if (much > 0) progress.hold(mix(after, 1, much))
      own?.style.setProperty('opacity', seen(progress.value, after))
    }
    progress.to(away ? 0 : 1, reducedMotion ? { linear: reducedMs() } : away ? words.go : words.come)
  }, [away, role, progress, reducedMotion])
  useLayoutEffect(() => {
    const settle = () => {
      if (was.current) return
      progress.hold(1)
      element.current?.style.removeProperty('opacity')
    }
    const forget = whenCopied(() => element.current, settle)
    return () => {
      forget()
      progress.halt()
      copy.current?.remove()
      copy.current = null
    }
  }, [progress])
  return (
    <>
      <BeforeChange
        take={() => {
          if (!away || was.current || !element.current) return
          // `takeCopy` brings what is in it to its end; how far it has come itself is ours to keep.
          const { value } = progress
          copy.current = takeCopy(element.current, [])
          progress.hold(value)
        }}
      />
      <Tag {...rest} role={ariaRole} ref={element} hidden={away}>
        {children}
      </Tag>
    </>
  )
}
