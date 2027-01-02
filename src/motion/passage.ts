import { reducedMs } from './paint'
import { afterPaint } from './film'
import { createProgress } from './progress'
import { PASSAGE_ROLES, type PassageRole } from './roles'

/**
 * From one page into another and back, on one progress between them: 0 the
 * page left, 1 the page gone to. The address changes when it always did; this
 * is only what is seen meanwhile. Whoever starts it brings the scene, which
 * draws the two pages at any progress; here are the progress, which can be
 * turned round at any time with the speed it has, and when to stop waiting.
 */

export type PassageEnd = 0 | 1

/** Where a scene puts what it draws: `behind` both pages, and `above` them. */
export type PassageLayers = { behind: HTMLElement; above: HTMLElement }

export type PassageControls = {
  layers: PassageLayers
  /** It cannot be played to its end: what there is of it fades, and the page is there. */
  giveUp: () => void
  /** The reader wants back (Escape): as the browser's own button, which turns it round. */
  goBack: () => void
}

/**
 * For a scene the browser plays by itself (`film.ts`) rather than one drawn
 * frame by frame: it goes on while the page it leads to keeps the browser busy.
 * It asks for its pages itself; under reduced motion it is not used.
 */
export type PassageFilm = {
  /** Off to `goal`, from wherever it is. `arrived` once: its last picture is the page there. */
  play: (goal: PassageEnd, arrived: () => void) => void
  /** Stands still as it is. */
  pause: () => void
}

export type PassageScene = {
  /** What `usePassageTo` tells scenes apart by. */
  name?: string
  film?: PassageFilm
  /**
   * The end an address (path and query) is at; `aside` is neither, but on the
   * way back to one of them; null has nothing to do with it.
   */
  endAt: (path: string) => PassageEnd | 'aside' | null
  /** How far towards `goal` it can go already: `goal`, or short of it while that page is not there. Asked every frame. */
  reach: (goal: PassageEnd, reduced: boolean) => number
  /** At `goal`: whether the page there can be seen as it is now. */
  there: (goal: PassageEnd) => boolean
  /** How long it may stand and wait for the page at `goal` (ms) before it gives up. */
  patience: (goal: PassageEnd) => number
  /** At `progress`, everything that moves at `presence`: 1, or, under reduced motion, out and in again around the middle. */
  frame: (progress: number, presence: number) => void
  /** Giving up, from 0 to 1. */
  fade: (amount: number) => void
  /** Resting at the other end, about to set off again: false if there is nothing to play. */
  wake: (goal: PassageEnd) => boolean
  /** There: the page is itself again, with nothing on it or over it. At 1 what the way back needs is kept. */
  rest: (end: PassageEnd) => void
  /** On a page at neither end. */
  aside: () => void
  /** Over for good. */
  drop: () => void
  /** A page at one end is in the document, or changed; and it is about to leave it. */
  page: (name: string, element: HTMLElement) => void
  leaving: (name: string, element: HTMLElement) => void
}

const REDUCED = '(prefers-reduced-motion: reduce)'

export function createPassage(role: PassageRole, layersOf: () => PassageLayers | null, goBack: () => void = () => {}) {
  const pace = PASSAGE_ROLES[role]
  let scene: PassageScene | null = null
  let phase: 'rest' | 'moving' | 'fading' = 'rest'
  let goal: PassageEnd = 0
  let said: PassageEnd | null = null
  let aimed: number | null = null
  let waiting = 0
  let polling = 0
  let reduced: MediaQueryList | null = null
  /** Going to the new page, while the first frame is waited for. */
  let leave: { now: () => void; callOff: () => void } | null = null
  const listeners = new Set<() => void>()

  const progress = createProgress({
    onFrame() {
      draw()
      if (phase === 'moving') advance()
    },
    onArrive() {
      draw()
      if (phase === 'moving') advance()
    },
  })
  const fader = createProgress({ onFrame: () => scene?.fade(fader.value), onArrive: () => settle() })

  const calm = () => reduced?.matches ?? false
  const film = () => (calm() ? undefined : scene?.film)

  /** Towards the goal: by itself, or as far as it can go now, frame by frame. */
  function setOff() {
    const own = film()
    if (own) {
      own.play(goal, settle)
      return
    }
    draw()
    advance()
  }

  function enter(next: typeof phase) {
    const heading = next === 'rest' ? null : goal
    if (phase === next && heading === said) return
    phase = next
    said = heading
    for (const listener of [...listeners]) listener()
  }

  function draw() {
    const { value } = progress
    if (calm()) scene?.frame(value >= 0.5 ? 1 : 0, Math.abs(2 * value - 1))
    else scene?.frame(value, 1)
  }

  /** Towards the goal, as far as it can go now. */
  function advance() {
    if (!scene) return
    const reach = scene.reach(goal, calm())
    if (phase !== 'moving') return
    if (reach !== aimed) {
      aimed = reach
      if (progress.value !== reach) {
        stopPolling()
        waiting = 0
        progress.to(reach, calm() ? { linear: reducedMs() } : goal === 1 ? pace.in : pace.out)
        return
      }
      progress.halt()
    }
    if (progress.running) return
    if (reach === goal && scene.there(goal)) settle()
    else wait()
  }

  function stopPolling() {
    if (polling) cancelAnimationFrame(polling)
    polling = 0
  }

  /** Nothing moves: it looks again each frame, but only for as long as it has patience. A page that takes its time says when it is there. */
  function wait() {
    if (polling || !scene || scene.patience(goal) === Infinity) return
    waiting ||= performance.now()
    polling = requestAnimationFrame(() => {
      polling = 0
      if (!scene || phase !== 'moving') return
      if (performance.now() - waiting > scene.patience(goal)) giveUp()
      else advance()
    })
  }

  function halt() {
    stopPolling()
    progress.halt()
    fader.halt()
    scene?.film?.pause()
    aimed = null
  }

  function settle() {
    leave?.now()
    halt()
    progress.hold(goal)
    scene?.rest(goal)
    if (goal === 0) drop()
    else enter('rest')
  }

  function giveUp() {
    if (phase !== 'moving') return
    halt()
    enter('fading')
    fader.hold(0)
    scene?.fade(0)
    fader.to(1, { linear: reducedMs() })
  }

  /** The page itself, at once: the window is another size, or nobody is looking. */
  const cutShort = () => {
    if (phase !== 'rest') settle()
  }
  const onVisibility = () => {
    if (document.hidden) cutShort()
  }
  // The browser's own buttons change the address before the page follows.
  const onPop = () => {
    const end = scene?.endAt(window.location.pathname + window.location.search)
    if (end === 0 || end === 1) turn(end)
  }
  const onReduced = () => {
    if (phase !== 'moving') return
    if (scene?.film) {
      settle()
      return
    }
    aimed = null
    advance()
  }

  function listen(on: boolean) {
    const change = on ? 'addEventListener' : 'removeEventListener'
    window[change]('resize', cutShort)
    window[change]('popstate', onPop)
    document[change]('visibilitychange', onVisibility)
    if (on) reduced = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED) : null
    reduced?.[change]?.('change', onReduced)
  }

  function drop() {
    if (!scene) return
    leave?.callOff()
    halt()
    listen(false)
    const over = scene
    scene = null
    over.drop()
    enter('rest')
  }

  /** Off to `end`, from wherever it is. */
  function turn(end: PassageEnd) {
    if (!scene || end === goal) return
    if (phase === 'fading' || (phase === 'rest' && !scene.wake(end))) {
      drop()
      return
    }
    goal = end
    waiting = 0
    aimed = null
    enter('moving')
    setOff()
  }

  /** The address changes once the first frame of what was just set off is on the screen: the new page may keep the browser busy for long. */
  function thenGo(go: () => void) {
    leave?.callOff()
    const now = () => {
      callOff()
      go()
    }
    const waits = afterPaint(now)
    const callOff = () => {
      waits()
      leave = null
    }
    leave = { now, callOff }
  }

  /** Not gone yet: then there is no way back to take, it only stays. */
  function turnBack() {
    if (leave) leave.callOff()
    else goBack()
    turn(0)
  }

  return {
    /** Sets off from the page on screen, before the address changes. False: there is nothing to play. */
    start(make: (controls: PassageControls) => PassageScene | null): boolean {
      drop()
      const layers = layersOf()
      if (!layers || document.hidden) return false
      scene = make({ layers, giveUp, goBack: turnBack })
      if (!scene) return false
      listen(true)
      goal = 1
      waiting = 0
      progress.hold(0)
      enter('moving')
      setOff()
      return true
    },
    turn,
    thenGo,
    /** The end `path` is at for the scene there is, if any. */
    endAt: (path: string) => scene?.endAt(path) ?? null,
    /** The address is `path` now. */
    at(path: string) {
      if (!scene) return
      const end = scene.endAt(path)
      if (end === 0 || end === 1) turn(end)
      else {
        cutShort()
        if (end === null) drop()
        else scene?.aside()
      }
    },
    page(name: string, element: HTMLElement) {
      scene?.page(name, element)
      if (phase === 'moving' && !film()) advance()
    },
    leaving(name: string, element: HTMLElement) {
      // By the browser's own button the router may be first to hear of it: this is the last a film can see of the page it copies.
      if (phase === 'rest' && film()) onPop()
      scene?.leaving(name, element)
    },
    drop,
    /** The end it is on its way to, or null. */
    get heading() {
      return said
    },
    /** Which scene that is. */
    get scene() {
      return scene?.name
    },
    get running() {
      return phase !== 'rest'
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

export type Passage = Omit<ReturnType<typeof createPassage>, 'drop' | 'at' | 'subscribe'>
