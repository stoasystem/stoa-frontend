import { canPlay } from './sequence'

/**
 * A picture of many parts that is one pure function of a few clocks, handed to
 * the browser whole: where every part is from here to the end is worked out
 * ahead and given over as its own animations (transform and opacity only). So
 * it goes on while the page is busy drawing another one, which a picture
 * drawn frame by frame (`progress.ts`) does not. It can be planned anew at any
 * moment from the clocks it has then: turned round, hurried, or made to wait.
 */

/** How a part is drawn. What is left out is not touched. */
export type FilmLook = { x?: number; y?: number; turn?: number; scale?: number; scaleX?: number; scaleY?: number; opacity?: number }

/** `at`: how it is drawn at these clocks. `fine`: it moves in sudden straight lines, so it is asked four times a frame. */
export type FilmPart<C> = { element: HTMLElement | SVGElement; at: (clocks: C) => FilmLook; fine?: boolean }

/** The clocks `ms` after it is given over, for `length` ms; then it stays at the last of them. */
export type FilmPlan<C> = { clocks: (ms: number) => C; length: number }

const FRAME = 1000 / 60

const round = (value: number, digits: number) => +value.toFixed(digits)

function styleOf({ x, y, turn, scale, scaleX, scaleY, opacity }: FilmLook): Keyframe {
  const style: Keyframe = {}
  if (x !== undefined || y !== undefined || turn !== undefined || scale !== undefined || scaleX !== undefined || scaleY !== undefined) {
    style.transform = `translate(${round(x ?? 0, 2)}px, ${round(y ?? 0, 2)}px) rotate(${round(turn ?? 0, 2)}deg) scale(${round(scaleX ?? scale ?? 1, 5)}, ${round(scaleY ?? scale ?? 1, 5)})`
  }
  if (opacity !== undefined) style.opacity = round(Math.min(1, Math.max(0, opacity)), 4)
  return style
}

const clockNow = () => Number(document.timeline?.currentTime ?? performance.now())

export function createFilm<C>(name: string) {
  let playing: Animation[] = []
  let plan: FilmPlan<C> | null = null
  let from = 0
  let ending: ReturnType<typeof setTimeout> | undefined
  let held: number | null = null

  const elapsed = () => (plan ? Math.min(plan.length, Math.max(0, (held ?? clockNow()) - from)) : 0)
  const silence = () => {
    clearTimeout(ending)
    ending = undefined
  }

  /** From `start` on, every part as the plan has it. */
  const give = (parts: readonly FilmPart<C>[], given: FilmPlan<C>, start: number) => {
    const count = Math.max(1, Math.ceil(given.length / FRAME))
    const times = (steps: number) => Array.from({ length: steps + 1 }, (_, i) => given.clocks((i * given.length) / steps))
    const coarse = times(count)
    const finer = parts.some((part) => part.fine) ? times(count * 4) : coarse
    return parts.map(({ element, at, fine }) => {
      const clocks = fine ? finer : coarse
      const last = clocks.length - 1
      const looks = clocks.map((one) => styleOf(at(one)))
      const keys = looks.map((look) => `${look.transform}|${look.opacity}`)
      // Where nothing changes, its two ends say it all.
      const frames = looks.flatMap((look, i) => (i === 0 || i === last || keys[i] !== keys[i - 1] || keys[i] !== keys[i + 1] ? [{ ...look, offset: i / last }] : []))
      // A picture of its own for the graphics card, also while it stands still.
      element.style.willChange = [looks[0].transform && 'transform', looks[0].opacity !== undefined && 'opacity'].filter(Boolean).join(', ')
      const animation = element.animate(frames, { id: name, duration: Math.max(1, given.length), fill: 'both' })
      animation.startTime = start
      return animation
    })
  }

  return {
    /**
     * Every part, on this plan, from this moment on. `onEnd` once, when the
     * last of it has been on the screen; not after another plan, `pause` or `clear`.
     */
    play(parts: readonly FilmPart<C>[], next: FilmPlan<C>, onEnd?: () => void) {
      silence()
      const old = playing
      // What was worked out is for this moment, however long the working out takes.
      const start = clockNow()
      playing = give(parts, next, start)
      for (const animation of old) animation.cancel()
      plan = next
      from = start
      held = null
      if (onEnd) ending = setTimeout(onEnd, Math.max(0, next.length - (clockNow() - start)) + FRAME)
    },
    /** More parts, on the plan that is playing, as if they had been there from its start. */
    join(parts: readonly FilmPart<C>[]) {
      if (plan && held === null) playing.push(...give(parts, plan, from))
    },
    /** The clocks as they are now. */
    get clocks(): C | null {
      return plan ? plan.clocks(elapsed()) : null
    },
    /** Stands still as it is. */
    pause() {
      silence()
      if (!plan || held !== null) return
      held = clockNow()
      for (const animation of playing) animation.pause()
    },
    /** Takes everything off. */
    clear() {
      silence()
      for (const animation of playing) animation.cancel()
      playing = []
      plan = null
    },
  }
}

export type Film<C> = ReturnType<typeof createFilm<C>>

/**
 * `run` once what is on the page now has been painted: for work that would
 * keep the first frame from being seen. In a hidden tab, or where no frame
 * comes, soon all the same. Returns what calls it off.
 */
export function afterPaint(run: () => void): () => void {
  let frame = 0
  const callOff = () => {
    cancelAnimationFrame(frame)
    clearTimeout(late)
  }
  const now = () => {
    callOff()
    run()
  }
  const late = setTimeout(now, 120)
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(now)
  })
  return callOff
}

export const canFilm = canPlay
