import { useImperativeHandle, useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { BeforeChange } from './BeforeChange'
import { takeCopy, type Copy } from './copy'
import { createPaint } from './paint'
import { LONGEST_FRAME, stepTowards } from './progress'
import { PLACE_ROLES } from './roles'
import { carriedTo } from './settledBox'

/** Nearer than this (px) and slower than this (px/ms) it is there. */
const NEAR = 0.25
const SLOW = 0.004

/** Where a `heavy` part is seen, from the page's left edge, and how wide. */
type Box = { left: number; width: number }

/**
 * `end`: where what is over the foot ends. `down`: how far the foot is off the
 * lower edge, of its `height`; null, there is none. `heavy`: where each heavy
 * part is seen.
 */
type Seen = { width: number; end: number | null; down: number | null; copy: Copy | null; view: string; heavy: Box[] }

const viewNow = () => `${window.innerWidth} ${window.innerHeight}`

/**
 * A page of words that makes room for a surface beside it, and has it back:
 * its own width goes from what it was to what it is, in step with the surface,
 * and what is in it is laid out in each. For a page that is quickly laid out:
 * nothing of it is ever seen twice. (A heavy one, drawn on a canvas:
 * `MotionRoom`.)
 *
 * It is a column in a row, `flex: 1`; `id` says
 * beside what it stands. `foot`: the last thing in the column, there with one
 * `id` and not with another. It goes down off the lower edge or comes up from
 * there, and `over`, what ends right over it, has its room little by little.
 * `heavy`: what is long to paint and to lay out (a page of formulas), centred
 * in the page: on a layer of its own while it moves. When the page's new
 * width gives it another width too (#970: a window of 1024-1195 px, where the
 * 680 column is squeezed beside the panel), it is laid out once, at the width
 * it ends at, and only carried along the way: its left edge goes from where
 * it was seen to where it ends, so it is never cut on the left and there is
 * only one of it. Laid out anew in every frame, nine lines of formulas took
 * longer than a frame. As wide as before, it is carried as it always was.
 */
export function MotionWidth({
  id,
  back = false,
  foot,
  over,
  heavy,
  ref,
  children,
  ...rest
}: {
  id: string
  /** The surface goes home. */
  back?: boolean
  /** Selectors. */
  foot?: string
  over?: string
  heavy?: string
  ref?: Ref<HTMLDivElement>
} & Omit<HTMLAttributes<HTMLDivElement>, 'id'>) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const element = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => element.current!, [])
  const was = useRef(id)
  const seen = useRef<Seen | null>(null)
  const [width] = useState(() => createWidth(() => element.current))
  useLayoutEffect(() => {
    if (was.current === id) return
    was.current = id
    const before = seen.current
    seen.current = null
    if (before) width.from(before, { foot, over, heavy }, PLACE_ROLES.window[back ? 'back' : 'travel'].pace)
  }, [id, back, foot, over, heavy, width])
  useLayoutEffect(() => () => width.arrive(), [width])
  return (
    <>
      <BeforeChange
        take={() => {
          if (was.current === id) return
          if (reducedMotion || document.hidden) width.arrive()
          else seen.current = width.take({ foot, over, heavy })
        }}
      />
      <div {...rest} ref={element}>
        {children}
      </div>
    </>
  )
}

type Parts = { foot?: string; over?: string; heavy?: string }

/** The nearest box between `part` and `page` that scrolls sideways, as a box that scrolls up and down also does. */
function scrollingBox(part: HTMLElement, page: HTMLElement): HTMLElement | null {
  for (let box = part.parentElement; box && box !== page; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowX)) return box
  }
  return null
}

/** One length on its way to `goal`. */
const createLength = () => ({ value: 0, speed: 0, goal: 0 })

function createWidth(element: () => HTMLElement | null) {
  const painted = createPaint()
  /** Wider than it is laid out, what is over the foot higher, and the foot lower. */
  const [wide, up, down] = [createLength(), createLength(), createLength()]
  const lengths = [wide, up, down]
  let foot: { element: HTMLElement; live: boolean } | null = null
  let copy: Copy | null = null
  /** The page's width as the copy was taken, and as it is laid out. */
  let copied = 0
  let laid = 0
  let parts: Parts = {}
  let pace = 0
  let frame = 0
  let last: number | null = null
  /** The heavy parts held at the width they end at, with where each was seen and ends; `wide` as it started. */
  let held: { element: HTMLElement; width: number; from: number; to: number }[] = []
  /** The boxes a held part scrolls in: wider than them for a moment, it would give them a sideways scrollbar. */
  let boxes: HTMLElement[] = []
  let wideAtStart = 0

  function clear() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = null
    painted.clear()
    if (foot?.live) carriedTo(foot.element, 0, 0)
    foot = null
    held = []
    boxes = []
    copy?.remove()
    copy = null
    window.removeEventListener('resize', arrive)
    document.removeEventListener('visibilitychange', onVisibility)
  }
  function arrive() {
    const moving = frame !== 0
    clear()
    for (const length of lengths) Object.assign(length, createLength())
    // For what measures around it once CSS transitions have ended.
    if (moving) element()?.dispatchEvent(new Event('transitionend', { bubbles: true }))
  }
  function onVisibility() {
    if (document.hidden) arrive()
  }

  function paint() {
    const own = element()
    if (!own) return
    // Nothing under its lower edge is to be scrolled to.
    painted.set(own, 'overflow', 'clip')
    const room = Math.round(wide.value)
    painted.set(own, 'margin-right', `${-room}px`)
    for (const part of partsOf(parts.heavy)) painted.set(part, 'will-change', 'transform')
    // Only sideways: the box keeps scrolling up and down, and where it was scrolled to.
    for (const box of boxes) painted.set(box, 'overflow-x', 'hidden')
    for (const part of held) {
      // Centred in the page as wide as it is now, it would stand `room / 2` from where it ends; its left edge goes from where it was to there instead.
      const goes = Math.abs(wideAtStart) < 1 ? 0 : (part.from - part.to) * (wide.value / wideAtStart)
      painted.set(part.element, 'width', `${part.width}px`)
      painted.set(part.element, 'max-width', 'none')
      painted.set(part.element, 'flex', 'none')
      painted.set(part.element, 'translate', `${Math.round(goes - room / 2)}px 0`)
    }
    painted.set(partOf(parts.over), 'margin-bottom', `${up.value}px`)
    if (!foot) return
    if (foot.live) {
      painted.set(foot.element, 'translate', `0 ${down.value}px`)
      carriedTo(foot.element, 0, down.value)
    } else foot.element.style.setProperty('translate', `${(laid + Math.round(wide.value) - copied) / 2}px ${down.value}px`)
  }

  function tick(now: number) {
    const dt = Math.min(LONGEST_FRAME, last === null ? 16 : Math.max(0, now - last))
    last = now
    for (const length of lengths) ({ value: length.value, velocity: length.speed } = stepTowards(length.value, length.speed, length.goal, pace, dt))
    if (lengths.every(({ value, speed, goal }) => Math.abs(value - goal) < NEAR && Math.abs(speed) < SLOW)) {
      arrive()
      return
    }
    frame = requestAnimationFrame(tick)
    paint()
  }

  const partOf = (selector: string | undefined) => (selector ? (element()?.querySelector<HTMLElement>(selector) ?? null) : null)
  const partsOf = (selector: string | undefined) => (selector ? Array.from(element()?.querySelectorAll<HTMLElement>(selector) ?? []) : [])
  /** Each heavy part, where it is seen from the page's left edge. */
  function boxesOf(selector: string | undefined, own: HTMLElement): Box[] {
    const edge = own.getBoundingClientRect().left
    return partsOf(selector).map((part) => {
      const { left, width } = part.getBoundingClientRect()
      return { left: left - edge, width }
    })
  }
  /** Where its content ends: its own room below that comes and goes with the foot. */
  function endOf(selector: string | undefined) {
    const over = partOf(selector)
    return over ? over.getBoundingClientRect().bottom - Number.parseFloat(getComputedStyle(over).paddingBottom || '0') : null
  }

  return {
    arrive,
    /** As it is seen, just before it is laid out otherwise. */
    take(now: Parts): Seen | null {
      const own = element()
      const { width = 0 } = own?.getBoundingClientRect() ?? {}
      if (!own || !(width > 0)) return null
      const there = partOf(now.foot)
      const seen = { width, end: endOf(now.over), down: foot ? down.value : there ? 0 : null, view: viewNow(), heavy: boxesOf(now.heavy, own) }
      if (!there) return { ...seen, copy: null }
      // Taken where it is at rest; its room inside is what the page gave it, and it is about to be out of that.
      there.style.removeProperty('translate')
      const { padding } = getComputedStyle(there)
      const inside = Array.from(there.children, (child) => child.getBoundingClientRect().width)
      const taken = takeCopy(there, [])
      if (taken) {
        taken.surface.style.setProperty('padding', padding)
        Array.from(taken.surface.children as HTMLCollectionOf<HTMLElement>, ({ style }, index) => Object.assign(style, { width: `${inside[index]}px`, maxWidth: 'none', flex: 'none' }))
      }
      return { ...seen, copy: taken }
    },
    from(before: Seen, now: Parts, by: number) {
      const own = element()
      clear()
      if (!own || before.view !== viewNow()) {
        arrive()
        return
      }
      parts = now
      laid = own.getBoundingClientRect().width
      const end = endOf(parts.over)
      const there = partOf(now.foot)
      const home = own.parentElement
      if (there) foot = { element: there, live: true }
      else if (home && before.copy?.place(home, own)) {
        copy = before.copy
        foot = { element: copy.surface, live: false }
        copied = before.width
      }
      const height = foot?.element.offsetHeight ?? 0
      wide.value = before.width - laid
      wideAtStart = wide.value
      // The heavy parts given another width by the new one: held at the width they end at (#970).
      const ends = boxesOf(now.heavy, own)
      const heavyParts = partsOf(now.heavy)
      if (ends.length === before.heavy.length)
        held = ends.flatMap((end, index) =>
          Math.abs(end.width - before.heavy[index].width) < 0.5 ? [] : [{ element: heavyParts[index], width: end.width, from: before.heavy[index].left, to: end.left }],
        )
      boxes = [...new Set(held.map(({ element }) => scrollingBox(element, own)).filter((box): box is HTMLElement => box !== null))]
      up.value = end === null || before.end === null ? 0 : end - before.end
      down.value = before.down ?? height
      down.goal = foot && !foot.live ? height : 0
      if (!foot) down.value = 0
      pace = by
      window.addEventListener('resize', arrive)
      document.addEventListener('visibilitychange', onVisibility)
      frame = requestAnimationFrame(tick)
      paint()
    },
  }
}
