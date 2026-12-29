import { useImperativeHandle, useLayoutEffect, useRef, useState, type AriaRole, type HTMLAttributes, type Ref } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { takeCopy, type Copy } from './copy'
import { reducedMs } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { carry } from './settledBox'
import { whenCopied } from './settle'
import { mix } from './shape'
import { seen, shown, UNSEEN } from './words'

/** How far (px) it is from its place, and the way it is on, over what is seen of the progress. */
type Path = { from: number; to: number; since: number; until: number }

/** One of the two on its way: all there is of it follows from the progress. */
function createWay(element: () => HTMLElement | null, role: SwapRole, onOver: (value: number) => void) {
  const { after = UNSEEN, whole, sweep, big } = swapRole(role)
  const along = (value: number) => (sweep === undefined ? shown(value, after) : value)
  let path: Path = { from: 0, to: 0, since: 0, until: 1 }
  let goal = 1
  const x = () => mix(path.from, path.to, path.since === path.until ? 1 : (along(progress.value) - path.since) / (path.until - path.since))
  const paint = () => {
    element()?.style.setProperty('opacity', seen(progress.value, after, whole))
    carry(element(), x(), 0)
  }
  const progress = createProgress({
    onFrame: () => {
      paint()
      // Not to be seen any more: gone, however far it still has to go.
      if (goal === 0 && progress.value <= after) over()
    },
    onArrive: () => over(),
  })
  function over() {
    progress.hold(goal)
    paint()
    element()?.style.removeProperty('will-change')
    onOver(goal)
  }
  return {
    get state() {
      return { value: progress.value, x: x(), speed: progress.speed, running: progress.running }
    },
    set(value: number, from: number, to: number, until: 0 | 1) {
      goal = until
      progress.hold(value)
      path = { from, to, since: along(value), until }
      if (big) element()?.style.setProperty('will-change', 'transform, opacity')
      paint()
    },
    go(reduced: boolean, speed = 0) {
      const { words } = swapRole(role)
      progress.to(goal, reduced ? { linear: reducedMs() } : goal === 1 ? words.come : words.go, speed)
    },
    halt: () => progress.halt(),
  }
}

/**
 * Something too big and too much alive to be there twice (`MotionSwap` has the
 * old and the new both for a moment), changed for another by its own content:
 * with another `id` it stays the same element, with all it knows, and comes
 * from the one side, while a still copy of what it showed goes to the other.
 * `order` says which, as in `MotionSwap`; so do the roles, and `run`: changed
 * again that soon it goes on from where it is with the newer content, so there
 * is always one to read and never a third. There from the start, it is simply there.
 *
 * It has to have a box of its own (`absolute`), in a parent that is positioned.
 * `shows`: where most of what is in it is hidden, the part to be seen, as a
 * selector; only that is copied. `onMoving`: told as it sets out, and once it is in its place.
 */
export function MotionTurn({ id, role, order, shows, onMoving, ariaRole, ref, children, ...rest }: { id: string; role: SwapRole; order?: readonly string[]; shows?: string; onMoving?: (moving: boolean) => void; ariaRole?: AriaRole; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, 'id' | 'role'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => element.current!, [])
  const was = useRef(id)
  const changed = useRef(-Infinity)
  const taken = useRef<{ copy: Copy | null; value: number; x: number } | 'run' | null>(null)
  const told = useRef(onMoving)
  const leaving = useRef<{ id: string; copy: Copy; way: ReturnType<typeof createWay> } | null>(null)
  const [clear] = useState(() => () => {
    leaving.current?.way.halt()
    leaving.current?.copy.remove()
    leaving.current = null
  })
  const [own] = useState(() => {
    let moving = false
    const tell = (now: boolean) => {
      if (moving === now) return
      moving = now
      told.current?.(now)
    }
    const way = createWay(() => element.current, role, () => tell(false))
    return {
      way,
      start(reduced: boolean, speed?: number) {
        tell(true)
        way.go(reduced, speed)
      },
      /** There at once. */
      settle() {
        way.set(1, 0, 0, 1)
        element.current?.style.removeProperty('will-change')
        tell(false)
      },
    }
  })
  useLayoutEffect(() => {
    told.current = onMoving
  })
  useLayoutEffect(() => {
    if (was.current === id) return
    const old = was.current
    const from = order?.indexOf(old) ?? -1
    const to = order?.indexOf(id) ?? -1
    was.current = id
    const before = taken.current
    taken.current = null
    changed.current = performance.now()
    if (before === 'run') {
      // Back again to the one still going, and more of that to see: from there. Else on, as far as the last had come.
      const back = leaving.current?.id === id ? leaving.current.way.state : null
      if (!back || back.value <= own.way.state.value) return
      clear()
      own.way.set(back.value, back.x, 0, 1)
      own.start(reducedMotion, back.speed)
      return
    }
    clear()
    const parent = element.current?.parentElement
    if (!before?.copy || !parent) {
      own.settle()
      return
    }
    const { copy, value, x } = before
    const { sweep, most = Infinity, shift, after = UNSEEN } = swapRole(role)
    const width = parent.getBoundingClientRect().width
    const by = reducedMotion || from < 0 || to < 0 ? 0 : (to > from ? -1 : 1) * (sweep === undefined ? shift : Math.min(most, sweep * width))
    if (value > after) {
      for (const name of copy.surface.getAttributeNames()) if (name.startsWith('data-') && name !== 'data-motion-copy') copy.surface.removeAttribute(name)
      copy.place(parent, element.current!)
      pin(copy.surface)
      const way = createWay(() => copy.surface, role, clear)
      leaving.current = { id: old, copy, way }
      way.set(value, x, by, 0)
      way.go(reducedMotion)
    }
    own.way.set(0, -by, 0, 1)
    own.start(reducedMotion)
    // `order` is what it is as the id changes.
  }, [id, own, clear, role, reducedMotion])
  useLayoutEffect(() => {
    // A picture of the page has the new content whole, and the old one not at all.
    const forget = whenCopied(
      () => element.current,
      () => {
        clear()
        own.settle()
      },
    )
    return () => {
      forget()
      clear()
      own.way.halt()
    }
  }, [own, clear])
  return (
    <>
      <BeforeChange
        take={() => {
          if (was.current === id || !element.current) return
          // In a run of changes the new content takes over the way of the last.
          if (performance.now() - changed.current < (swapRole(role).run ?? 0)) {
            taken.current = 'run'
            return
          }
          // `takeCopy` brings it to its end, and what is in it; how far it had come is what the copy goes on from.
          const { value, x } = own.way.state
          taken.current = { copy: takeCopy((shows === undefined ? null : element.current.querySelector<HTMLElement>(shows)) ?? element.current, []), value, x }
        }}
      />
      <div {...rest} role={ariaRole} ref={element}>
        {children}
      </div>
    </>
  )
}

/** Where it is seen now, but in its parent and not on the screen: cut off where the parent's own content is. */
function pin(surface: HTMLElement) {
  const { left, top } = surface.getBoundingClientRect()
  Object.assign(surface.style, { position: 'absolute', left: '0', top: '0', bottom: 'auto' })
  const now = surface.getBoundingClientRect()
  Object.assign(surface.style, { left: `${left - now.left}px`, top: `${top - now.top}px` })
}
