import { IDLE_ROLES, SEQUENCE_ROLES, type Beat, type IdleRole, type SequenceRole } from './roles'

/**
 * A picture that puts itself together once, on one clock, and is then simply
 * the picture: the page draws it finished and lends the elements, this moves
 * them from where they start. Nothing of it stays: ended or cancelled, every
 * element is as the page drew it. When and how is in `SEQUENCE_ROLES`.
 *
 * It is played by the browser's own animations rather than frame by frame, so
 * a busy page does not hold it up, and a dev page can stop it at any moment
 * (`getAnimations()`; each carries the role's name as its `id`).
 */
export type Cast<R extends SequenceRole> = Partial<Record<keyof (typeof SEQUENCE_ROLES)[R], Iterable<Element>>>

export type Sequence = {
  /** Whether this element's own beat has begun. One with no part in it has always been there. */
  begun: (element: Element) => boolean
  /** Every element keeps, in its own style, how it is drawn at this moment, so that a copy of the page (`takeCopy`) is of that. Until `cancel`. */
  freeze: () => void
  /** Takes everything off, without a word to `onEnd`. */
  cancel: () => void
}

/** The curve runs from each frame to the next, as in a stylesheet, not once over them all. */
const eased = ({ ease, frames }: { ease: string; frames: readonly Keyframe[] }): Keyframe[] => frames.map((frame) => ({ ...frame, easing: ease }))

/** Whether there is anyone to play it to, and anything to play it with (jsdom has not). */
export const canPlay = () => !document.hidden && typeof Element.prototype.animate === 'function'

/** `onEnd` is called once, when the last beat is over; not after `cancel`. */
export function playSequence<R extends SequenceRole>(role: R, cast: Cast<R>, onEnd: () => void): Sequence {
  const playing = new Map<Element, { animation: Animation; from: number }>()
  let last: { animation: Animation; to: number } | null = null
  for (const [name, elements] of Object.entries(cast) as [string, Iterable<Element>][]) {
    const beat = (SEQUENCE_ROLES[role] as Record<string, Beat>)[name]
    const all = [...elements]
    const relay = beat.apart?.relay ?? false
    const step = beat.apart ? Math.min(beat.apart.by, beat.apart.within / Math.max(1, all.length - (relay ? 0 : 1))) : 0
    all.forEach((element, i) => {
      const from = beat.at[0] + i * step
      const to = relay ? from + step : beat.at[1] + i * step
      const animation = element.animate(eased(beat), { id: role, delay: from, duration: to - from, fill: 'both' })
      playing.set(element, { animation, from })
      if (!last || to > last.to) last = { animation, to }
    })
  }
  const end = last as { animation: Animation } | null
  const own = new Map<Element, string | null>()
  if (end) end.animation.onfinish = onEnd
  return {
    begun(element) {
      const one = playing.get(element)
      return !one || Number(one.animation.currentTime ?? 0) >= one.from
    },
    freeze() {
      for (const [element, { animation }] of playing) {
        if (!own.has(element)) own.set(element, element.getAttribute('style'))
        animation.commitStyles()
      }
    },
    cancel() {
      if (end) end.animation.onfinish = null
      for (const { animation } of playing.values()) animation.cancel()
      playing.clear()
      for (const [element, style] of own) {
        if (style === null) element.removeAttribute('style')
        else element.setAttribute('style', style)
      }
      own.clear()
    },
  }
}

/** Goes on for as long as the page is looked at. Returns what stops it. Not for reduced motion: the caller asks first. */
export function keepMoving(role: IdleRole, elements: Iterable<Element>): () => void {
  if (typeof Element.prototype.animate !== 'function') return () => {}
  const spec = IDLE_ROLES[role]
  const animations = [...elements].map((element) => element.animate(eased(spec), { id: role, duration: spec.period, iterations: Infinity }))
  const look = () => animations.forEach((animation) => (document.hidden ? animation.pause() : animation.play()))
  look()
  document.addEventListener('visibilitychange', look)
  return () => {
    document.removeEventListener('visibilitychange', look)
    for (const animation of animations) animation.cancel()
  }
}
