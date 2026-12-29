import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { takeCopy, type Copy } from './copy'
import { createPaint, reducedMs } from './paint'
import { createProgress } from './progress'
import { swapRole, type SwapRole } from './roles'
import { whenCopied } from './settle'
import { mix, smoothstep } from './shape'

/** The old word is not to be read any more from here on, and the new one is from there: hardly two at once, never none for long. */
const GONE = 0.4
const COMES = 0.25

/** What it said, just before it changes; `hurried`, the way to it is not over and goes on. */
type Taken = { copy: Copy | null; width: number; seen: number; hurried: boolean } | null

function createLabel(parts: () => { box: HTMLElement | null; words: HTMLElement | null }) {
  const painted = createPaint()
  const progress = createProgress({ onFrame: () => paint(), onArrive: () => rest() })
  let copy: { copy: Copy; width: number; seen: number } | null = null
  let changed = -Infinity
  /** The width it set out with. */
  let from = 0
  let rise = 0
  let align: 'center' | 'start' = 'center'
  const widthOf = (element: HTMLElement | null) => element?.getBoundingClientRect().width ?? 0

  function rest() {
    copy?.copy.remove()
    copy = null
    painted.clear()
  }
  function paint() {
    const { box, words } = parts()
    if (!box || !words) return
    const { value } = progress
    const own = widthOf(words)
    const width = mix(from, own, value)
    const aside = (of: number) => (align === 'center' ? (width - of) / 2 : 0)
    painted.set(box, 'width', `${width}px`)
    painted.set(words, 'margin-left', `${aside(own)}px`)
    painted.set(words, 'opacity', String(smoothstep(COMES, 1, value)))
    painted.set(words, 'transform', `translateY(${rise * (1 - value)}px)`)
    if (copy) Object.assign(copy.copy.surface.style, { left: `${aside(copy.width)}px`, opacity: String(copy.seen * (1 - smoothstep(0, GONE, value))), transform: `translateY(${-rise * value}px)` })
  }
  return {
    /** Just before it changes: what it says now, as it is seen. */
    take(run: number) {
      const { box, words } = parts()
      if (!box || !words) return null
      const width = widthOf(box)
      // In a run of changes the next takes over from the last, as much of it seen: there is always one to read.
      if (progress.running && performance.now() - changed < run) return { copy: null, width, seen: 0, hurried: true }
      const seen = progress.running ? smoothstep(COMES, 1, progress.value) : 1
      return { copy: takeCopy(words, []), width, seen, hurried: false }
    },
    change(taken: Taken, { role, reducedMotion, way, centred }: { role: SwapRole; reducedMotion: boolean; way: number; centred: boolean }) {
      const { box, words } = parts()
      changed = performance.now()
      if (taken?.hurried && progress.running && words) {
        const { value } = progress
        from = (taken.width - widthOf(words) * value) / (1 - value)
        paint()
        return
      }
      rest()
      if (!taken || !box || !words || !(taken.width + widthOf(words) > 0)) {
        progress.hold(1)
        return
      }
      from = reducedMotion ? widthOf(words) : taken.width
      rise = reducedMotion ? 0 : way * swapRole(role).shift
      align = centred ? 'center' : 'start'
      painted.set(box, 'display', 'inline-block')
      painted.set(box, 'position', 'relative')
      painted.set(box, 'white-space', 'pre')
      // The line goes on right after it: what is wider than its place now is cut, or it would lie under the next words.
      if (!centred) painted.set(box, 'clip-path', 'inset(-1em 0)')
      painted.set(words, 'display', words.dataset.motionWords === 'row' ? 'inline-flex' : 'inline-block')
      if (taken.copy?.place(box, words)) {
        const { surface } = taken.copy
        copy = { copy: taken.copy, width: widthOf(surface), seen: taken.seen }
        Object.assign(surface.style, { position: 'absolute', top: '0', bottom: 'auto', margin: '0' })
      }
      progress.hold(0)
      paint()
      progress.to(1, reducedMotion ? { linear: reducedMs() } : swapRole(role).words.come)
    },
    settle() {
      if (!progress.running) return
      progress.hold(1)
      rest()
    },
    drop() {
      progress.halt()
      rest()
    },
  }
}

/**
 * A word or three in a line, or on a button, changed for others: the old goes
 * as the new comes, and its width goes from the one to the other, so what it
 * stands in and beside follows and nothing jumps. The new is there at once for
 * everyone. At rest it is a plain inline `span`, cut off with an ellipsis like
 * any other text.
 *
 * `count`: a number that counts something: a higher one comes from below, a lower one from above.
 * `align`: `start` where the text runs on from its left. `row`: more than words, an icon beside them.
 */
export function MotionLabel({ id, role = 'heading', count = false, align = 'center', row = false, className, children }: { id: string; role?: SwapRole; count?: boolean; align?: 'center' | 'start'; row?: boolean; className?: string; children: ReactNode }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const box = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const shown = useRef(id)
  const [label] = useState(() => createLabel(() => ({ box: box.current, words: words.current })))
  const taken = useRef<Taken>(null)
  useLayoutEffect(() => {
    if (shown.current === id) return
    const way = count ? Math.sign(Number(id) - Number(shown.current)) || 0 : 0
    shown.current = id
    const before = taken.current
    taken.current = null
    label.change(before, { role, reducedMotion, way, centred: align === 'center' })
    // How it goes is what it is as it changes.
  }, [id, label, role, reducedMotion, count, align])
  useLayoutEffect(() => {
    const forget = whenCopied(() => box.current, label.settle)
    return () => {
      forget()
      label.drop()
    }
  }, [label])
  return (
    <>
      <BeforeChange
        take={() => {
          if (shown.current !== id) taken.current = label.take(swapRole(role).run ?? 0)
        }}
      />
      <span ref={box} data-motion-label>
        <span ref={words} data-motion-words={row ? 'row' : ''} className={className}>
          {children}
        </span>
      </span>
    </>
  )
}
