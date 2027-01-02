/*
 * Down from the home onto the planet pressed, and up to its sky; and back.
 * Both pages are as they always are, at once, under it: all that moves is
 * copies (`homeSide.ts`, `subjectSide.ts`, `ground.ts`) in the passage's layer
 * over them, so nothing of a page can be left behind hidden or moved.
 *
 * One camera (`camera.ts`) draws it at any moment of its clocks, and the
 * browser plays what was worked out (`film.ts`): the subject page keeps the
 * main thread busy for long. Its sky is not there when it sets off; the clocks
 * that need it wait at a calm place.
 */
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { atHome, atSubject, camera, planHurry, planIn, planOut, type Clocks, type Place, type Pose } from '@/features/solarSystem/landing/camera'
import { createBall, createGround, landOf, layer, prepareGround, type Ground } from '@/features/solarSystem/landing/ground'
import { homeShown, takeHome, type HomeSide } from '@/features/solarSystem/landing/homeSide'
import { at, copyPage } from '@/features/solarSystem/landing/lift'
import { HOME_PAGE, LANDING, SUBJECT_MAP, SUBJECT_OTHER } from '@/features/solarSystem/landing/names'
import { horizonIn, layoutOf, subjectShown, takeSubject, type SubjectSide } from '@/features/solarSystem/landing/subjectSide'
import { afterPaint, createFilm, LANDING_ROLES, LANDING_TURNS, type FilmPlan, type LandingTimes, type PassageControls, type PassageEnd, type PassageScene } from '@/motion'
import '@/features/solarSystem/landing/landing.css'

/** How long it waits for the page it goes to, standing still (ms); less once the student has shown to be in a hurry. */
const PATIENCE = { calm: 5000, hurried: 1200 }
/** Drawn, a page still finds its places for a few frames; by then it is taken as it is (ms). */
const SETTLES = 500
const PHONE_BELOW = 600
const SHORT_BACK = 1.2

/** Subjects opened since the page was loaded: from the second time on it is short. */
const opened = new Set<string>()

export { prepareGround as prepare }
export const landsOn = (body: string): body is PlanetBody => landOf(body as PlanetBody) !== undefined

const subjectPath = (subjectId: string) => `/map/${subjectId}`
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function landing({ layers, giveUp, goBack }: PassageControls, { subjectId, body }: { subjectId: string; body: PlanetBody }): PassageScene | null {
  const { above } = layers
  const first = homeShown(subjectId)
  const from = first && takeHome(first, subjectId)
  const host = first?.closest('[data-ask-host]')?.getBoundingClientRect()
  const page = first?.closest('[data-ask-page]')?.getBoundingClientRect()
  // With Ask open beside it, the page is another width than the one to come may be.
  if (!from || !host || !page || Math.abs(host.width - page.width) > 1) return null

  const skyColour = getComputedStyle(first!.closest('[data-ask-page]')!).backgroundColor

  const film = createFilm<Pose>(LANDING)
  const mode = opened.has(subjectId) ? 'short' : 'full'
  let times: LandingTimes = LANDING_ROLES[mode]
  let place: Place
  let clocks: Clocks = atHome
  let home: HomeSide | null = null
  let subject: SubjectSide | null = null
  let ball: Ground | null = null
  let ground: Ground | null = null
  let toGround: (() => void) | null = null
  let stage: { clip: HTMLElement; world: HTMLElement } | null = null
  let goal: PassageEnd = 1
  let speed = 0
  let hurried = false
  let finished = false
  /** On the way back from the page at rest, at the pace meant for it. */
  let fromRest = false
  let arrived: (() => void) | null = null
  let ready = { home: true, subject: false }
  let patience: ReturnType<typeof setTimeout> | undefined
  let looking = 0
  let fading: { copy: HTMLElement; end: PassageEnd } | null = null

  const now = () => {
    clocks = film.clocks ?? clocks
    return clocks
  }

  /** What everything is drawn in: the page's own room, in the window's places. */
  function build() {
    const clip = at(document.createElement('div'), host!)
    clip.style.overflow = 'hidden'
    clip.dataset.landing = subjectId
    const world = layer()
    Object.assign(world.style, { left: `${-host!.left}px`, top: `${-host!.top}px` })
    const plain = at(document.createElement('div'), page!)
    plain.style.background = skyColour
    world.append(plain)
    clip.append(world)
    above.replaceChildren(clip)
    above.hidden = false
    above.style.opacity = ''
    stage = { clip, world }
  }

  /** Each thing in its order: sky, the sky to come, what flies past, the ground, and over it what is used. */
  function arrange() {
    const { world } = stage!
    const order = [home?.sky, subject?.sky, home?.objects, ball?.element, ground?.element, home?.chrome, subject?.controls, home?.dock, subject?.dock]
    let last = world.firstElementChild!
    for (const element of order) {
      if (!element) continue
      // What is where it belongs is not touched: put in again, its own animations would begin again.
      if (last.nextElementSibling !== element) last.after(element)
      last = element
    }
  }

  function setHorizon(horizon: Place['horizon']) {
    const same = ground && (['cx', 'cy', 'r'] as const).every((key) => Math.abs(horizon[key] - place.horizon[key]) < 0.5)
    place = { ...place, horizon }
    if (same) return
    ball?.element.remove()
    ground?.element.remove()
    ball = createBall(body, place, home?.dim)
    ground = createGround(body, place)
  }

  function playOn(plan: FilmPlan<Clocks>, onEnd?: () => void) {
    const parts = [...(home?.parts ?? []), ...(ball?.parts ?? []), ...(ground?.parts ?? []), ...(subject?.parts ?? [])]
    film.play(parts, { length: plan.length, clocks: (ms) => camera(place, times, plan.clocks(ms)) }, onEnd)
  }

  const there = () => (goal === 1 ? subject !== null : home !== null)

  /** The ground is much to draw: it comes once the first frame is on the screen, and before the page that will keep the browser busy. */
  function groundSoon() {
    toGround = afterPaint(() => {
      toGround = null
      if (!stage || ground) return
      ground = createGround(body, place)
      if (!ground) return
      arrange()
      film.join(ground.parts)
    })
  }

  /** Off from where it is now, as far as it can go. */
  function go(start: Clocks = now()) {
    clearTimeout(patience)
    finished = false
    const before = speed
    const pace = goal === 1 ? 1 : fromRest ? 1 : mode === 'short' ? SHORT_BACK : LANDING_TURNS.back
    speed = goal === 1 ? pace : -pace
    const plan = hurried
      ? planHurry(times, start, goal, there())
      : goal === 1
        ? planIn(times, start, there(), before || speed)
        : planOut(times, start, there(), { speed: pace, from: before || speed })
    playOn(plan, there() ? ended : undefined)
    if (!there()) patience = setTimeout(giveUp, plan.length + (hurried ? PATIENCE.hurried : PATIENCE.calm))
  }
  /** The last picture is on the screen: it is the page, once that is there as well. */
  function ended() {
    finished = true
    if (!(goal === 1 ? ready.subject : ready.home)) {
      patience = setTimeout(giveUp, hurried ? PATIENCE.hurried : PATIENCE.calm)
      return
    }
    const done = arrived
    arrived = null
    done?.()
  }

  /** Once what `find` finds stands still from one frame to the next. */
  function settled(find: () => HTMLElement | null, layout: (element: HTMLElement) => string, then: (element: HTMLElement) => void) {
    cancelAnimationFrame(looking)
    const since = performance.now()
    let before = ''
    const look = () => {
      const element = find()
      const is = element ? layout(element) : ''
      if (element && ((is === before && is !== '') || performance.now() - since > SETTLES)) {
        then(element)
        return
      }
      before = is
      looking = requestAnimationFrame(look)
    }
    look()
  }

  function onSubject(element: HTMLElement) {
    ready.subject = true
    if (goal !== 1 || !stage) return
    if (subject) {
      // A copy from before has come that far by itself.
      if (finished) ended()
      return
    }
    subject = takeSubject(element, home?.sky ?? stage.world.firstElementChild!)
    if (!subject) {
      giveUp()
      return
    }
    setHorizon(subject.horizon)
    arrange()
    go({ ...now(), skySince: 1 })
  }

  function onHome(element: HTMLElement) {
    ready.home = true
    if (goal !== 0 || !stage) return
    if (home) {
      if (finished) ended()
      return
    }
    home = takeHome(element, subjectId)
    if (!home) {
      giveUp()
      return
    }
    place = { ...place, start: home.start }
    arrange()
    go({ ...now(), homeSince: 1 })
  }

  // While it plays. A press, a key or the wheel: the rest at once. Escape: back.
  const inPage = (target: EventTarget | null) => target instanceof Element && target.closest('[data-solar-home], [data-starmap-frame]') !== null
  const wayBack = (target: EventTarget | null) => target instanceof Element && target.closest('[data-starmap-galaxy-link]') !== null
  const onInput = (event: Event) => {
    if (event instanceof KeyboardEvent) {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return
      if (event.key === 'Escape' && goal === 1) {
        event.preventDefault()
        event.stopPropagation()
        goBack()
        return
      }
    } else if (event.type === 'pointerdown' && goal === 1 && wayBack(event.target)) return
    if (hurried) return
    hurried = true
    go()
  }
  // What is under it is not what is seen: nothing there is chosen by chance, and the focus stays where it is.
  const onClick = (event: Event) => {
    if (!inPage(event.target) || (goal === 1 && wayBack(event.target))) return
    event.preventDefault()
    event.stopPropagation()
  }
  const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const
  let listening = false
  function listen(on: boolean) {
    if (listening === on) return
    listening = on
    const change = on ? 'addEventListener' : 'removeEventListener'
    for (const input of INPUTS) window[change](input, onInput, { capture: true, passive: input !== 'keydown' } as AddEventListenerOptions)
    window[change]('mousedown', onClick, true)
    window[change]('click', onClick, true)
  }

  function clear() {
    listen(false)
    clearTimeout(patience)
    cancelAnimationFrame(looking)
    toGround?.()
    film.clear()
    above.hidden = true
    above.style.opacity = ''
    above.replaceChildren()
    stage = null
    home = subject = ball = ground = null
    fading = null
    hurried = false
    speed = 0
    fromRest = false
  }

  const phone = first!.dataset.solarHome === 'phone' || host.width < PHONE_BELOW
  place = { width: host.width, height: host.bottom, phone, start: from.start, horizon: horizonIn(page), roll: landOf(body)!.roll }

  /** Under reduced motion: the page as it is, over the plain sky, goes; then that, from the page there. */
  function fadeFrom(element: HTMLElement, end: PassageEnd) {
    const own = element.closest<HTMLElement>('[data-ask-page]')
    const copy = own && copyPage(own, true)
    if (!copy) return false
    build()
    copy.place(stage!.world)
    fading = { copy: copy.root, end }
    return true
  }

  if (still()) {
    if (!fadeFrom(first!, 0)) return null
  } else {
    build()
    home = from
    ball = createBall(body, place, home.dim)
    arrange()
    groundSoon()
  }
  opened.add(subjectId)
  listen(true)
  ready = { home: true, subject: false }

  return {
    name: LANDING,
    film: {
      play(end, done) {
        goal = end
        arrived = done
        hurried = false
        listen(true)
        go()
      },
      pause: () => film.pause(),
    },
    endAt(path) {
      const { pathname } = new URL(path, window.location.origin)
      if (pathname === '/') return 0
      if (pathname === subjectPath(subjectId)) return 1
      return pathname.startsWith(`${subjectPath(subjectId)}/`) ? 'aside' : null
    },
    reach: (end) => ((end === 1 ? ready.subject : homeShown(subjectId) !== null) ? end : 0.5),
    there: () => true,
    patience: () => PATIENCE.calm,
    frame(progress, presence) {
      if (!fading) return
      const leaving = progress === fading.end
      fading.copy.style.opacity = leaving ? String(presence) : '0'
      above.style.opacity = leaving ? '1' : String(1 - presence)
    },
    fade: (amount) => void (above.style.opacity = String(1 - amount)),
    wake(end) {
      if (end !== 0) return false
      const element = subjectShown()
      const box = element?.closest('[data-ask-page]')?.getBoundingClientRect()
      if (!element || !box || box.width !== page.width || box.height !== page.height) return false
      goal = 0
      ready.home = false
      if (still()) {
        listen(true)
        return fadeFrom(element, 1)
      }
      // A short way there is a short way back.
      times = mode === 'short' ? LANDING_ROLES.short : LANDING_ROLES.back
      clocks = atSubject(times)
      fromRest = true
      build()
      subject = takeSubject(element, stage!.world.firstElementChild!)
      if (!subject) {
        clear()
        return false
      }
      place = { ...place, horizon: subject.horizon }
      ball = createBall(body, place)
      ground = createGround(body, place)
      arrange()
      return true
    },
    rest(end) {
      if (end === 0) home?.handOver()
      clear()
    },
    aside: () => {},
    drop: clear,
    page(name) {
      if (!stage || fading) {
        if (name === SUBJECT_MAP) ready.subject = true
      } else if (name === SUBJECT_MAP) {
        if (goal === 1 && !ready.subject) settled(subjectShown, layoutOf, onSubject)
      } else if (name === SUBJECT_OTHER) {
        if (goal === 1) giveUp()
      } else if (name === HOME_PAGE && goal === 0 && !ready.home) settled(() => homeShown(subjectId), () => 'there', onHome)
    },
    leaving(name) {
      if (name === HOME_PAGE) ready.home = false
      if (name === SUBJECT_MAP) ready.subject = false
    },
  }
}

