import { useLayoutEffect, useRef, type HTMLAttributes } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { takeCopy, type Copy } from './copy'
import { reducedMs } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { whenCopied } from './settle'
import { seen } from './words'

/** What is fading out of each place, by name: the same coming back takes over from it. */
const leaving = new WeakMap<Element, Map<string, { copy: Copy; progress: ReturnType<typeof createProgress> }>>()

/**
 * Something small that is there or not, with room of its own either way: put on
 * the page it fades in, taken off it a still copy fades out where it stood. For
 * what its component simply no longer draws; where what is round it has to make
 * room, `MotionUnfold`. `name`: tells it from others in the same place.
 */
export function MotionFade({ name, role = 'heading', children, ...rest }: { name: string; role?: SwapRole } & Omit<HTMLAttributes<HTMLDivElement>, 'role'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  const how = useRef({ role, reducedMotion })
  useLayoutEffect(() => {
    how.current = { role, reducedMotion }
  })
  useLayoutEffect(() => {
    const own = element.current
    const parent = own?.parentElement
    if (!own || !parent) return
    const pace = (way: 'come' | 'go') => (how.current.reducedMotion ? { linear: reducedMs() } : swapRole(how.current.role).words[way])
    const show = () => own.style.setProperty('opacity', seen(progress.value))
    const progress = createProgress({ onFrame: show, onArrive: show })
    const before = leaving.get(parent)?.get(name)
    before?.progress.halt()
    before?.copy.remove()
    leaving.get(parent)?.delete(name)
    if (own.getBoundingClientRect().width > 0) {
      progress.hold(before?.progress.value ?? 0)
      show()
      progress.to(1, pace('come'))
    }
    const forget = whenCopied(
      () => own,
      () => {
        progress.hold(1)
        show()
      },
    )
    return () => {
      const { value } = progress
      const next = own.nextElementSibling
      const copy = takeCopy(own, [])
      forget()
      progress.halt()
      if (!copy) return
      // Not until it is off the page: all round it may be going too, and then there is nothing to see out.
      queueMicrotask(() => {
        if (own.isConnected || !parent.isConnected || leaving.get(parent)?.has(name)) return
        copy.place(parent, next?.previousElementSibling ?? parent.lastElementChild ?? undefined)
        const fade = () => copy.surface.style.setProperty('opacity', seen(gone.value) || '1')
        const gone = createProgress({
          onFrame: fade,
          onArrive: () => {
            copy.remove()
            leaving.get(parent)?.delete(name)
          },
        })
        gone.hold(value)
        fade()
        leaving.set(parent, (leaving.get(parent) ?? new Map()).set(name, { copy, progress: gone }))
        gone.to(0, pace('go'))
      })
    }
  }, [name])
  return (
    <div {...rest} ref={element}>
      {children}
    </div>
  )
}
