/*
 * Murmi's guide on the map page (#787): what each step points at there, what
 * Next does for the student where a step is done by doing it, and Murmi
 * between the stages (`GuideTalk`).
 *
 *   - The star map (stage `map`): the tree's planets, the next one, its card;
 *     the constellation's lit star, its card, the way back; the lighthouses.
 *   - Asking (`ask`): Ask's field, microphone, "+" and its menu, on the docked
 *     bar or in Ask once it is open.
 *   - A teacher (`classroom`), reviews (`advanced`): "Ask a teacher" under the
 *     latest answer, the two ways a teacher helps, the review chip -- each a
 *     still picture in the bubble while it is not on screen, never made up --
 *     then the way into the demo classroom.
 *
 * Everything pointed at is an element of the page, found by its marker. Where
 * the student is and what they pick is `useMapGuide`'s; the rest of what they
 * do is heard here (`useDoings`): only listened to, nothing done for them.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { DEMO_CLASSROOM_PATH } from '@/app/router/routeManifest'
import type { GuideTarget } from '@/features/guide/GuideBubble'
import { ReviewButtonFigure, ReviewReminderFigure, TeacherButtonFigure, TeacherWaysFigure } from '@/features/guide/GuideFigures'
import { currentStep, isOn, type GuideAction } from '@/features/guide/guideModel'
import { boxesOf, docksHere, drawnAll, type Dock } from '@/features/guide/guidePlace'
import { GuideStep } from '@/features/guide/GuideStep'
import { GuideTalk } from '@/features/guide/GuideTalk'
import type { MapGuideState, MapPlace } from '@/features/guide/useMapGuide'
import type { GuideRoom } from '@/features/starmap/components/StarMapView'
import type { Box } from '@/features/starmap/fold/edgeHints'
import { liveMap } from '@/features/starmap/liveMap'
import { onPageVisibility, pageHidden } from '@/lib/attention'
import { useGuideStore } from '@/store/guideStore'

const NODE = '[data-tree-node]'
/** A star's own ways off to learning: on its card or sheet, or its island on the planet's map. */
const START = '[data-star-primary], [data-star-review], [data-star-quiz-take], a[data-island]'
const BACK = '[data-starmap-map-link]'

/** A planet's name, kept clear of with the planet. */
const nameOf = (node: HTMLElement): Box[] => boxesOf(drawnAll(`[data-tree-name="${CSS.escape(node.dataset.treeNode ?? '')}"]`))

/** The planets nearest the ground: the tree's lowest row. */
function lowestRow(): HTMLElement[] {
  const nodes = drawnAll(NODE)
  const middle = (node: HTMLElement) => {
    const box = node.getBoundingClientRect()
    return box.top + box.height / 2
  }
  const lowest = Math.max(...nodes.map(middle))
  return nodes.filter((node) => middle(node) > lowest - node.getBoundingClientRect().height / 2)
}

/** The planet the ship flies to, else the first there is. */
function nextNode(): HTMLElement | undefined {
  return drawnAll(`${NODE}[aria-current="step"]`)[0] ?? lowestRow()[0]
}

/** A star's link where the star is drawn now: `starBox` has the star in the middle of its height, 40 from its left. */
function tapBox(star: Box | null, link: HTMLElement): Box | null {
  if (!star) return null
  const { width, height } = link.getBoundingClientRect()
  return { left: star.left + 40 - width / 2, top: star.top + star.height / 2 - height / 2, width, height }
}

/** Ask's controls, in Ask once it is open, else on the docked bar. */
function askControl(selector: string): HTMLElement[] {
  const open = drawnAll(`[data-ask-surface] ${selector}`)
  return (open.length > 0 ? open : drawnAll(`[data-ask-docked] ${selector}`)).slice(0, 1)
}

const some = (els: HTMLElement[], clear?: Box[]): GuideTarget | null => (els.length > 0 ? { els, clear } : null)

/** What a step points at on the page now. `next`: the star to learn next; `chosen`: where the chosen star is drawn. */
function targetOf(stage: string, step: string, next: string | null, chosen: () => Box | null): GuideTarget | null {
  switch (`${stage}.${step}`) {
    case 'map.tree': {
      const row = lowestRow()
      return some(row, row.flatMap(nameOf))
    }
    case 'map.next': {
      const node = nextNode()
      return node ? some([node], nameOf(node)) : null
    }
    case 'map.card': {
      const card = drawnAll('[data-tree-card]')[0]
      const node = card ? drawnAll(`${NODE}[data-tree-node="${CSS.escape(card.dataset.treeCard ?? '')}"]`)[0] : undefined
      return card ? some(drawnAll('[data-tree-open]').slice(0, 1), boxesOf(node ? [card, node] : [card]).concat(node ? nameOf(node) : [])) : null
    }
    case 'map.light':
      return next ? some(drawnAll(`[data-starmap-stage] [data-unit="${CSS.escape(next)}"]`).slice(0, 1)) : null
    case 'map.star': {
      const star = chosen()
      return some(drawnAll('[data-star-primary]').slice(0, 1), star ? [star] : [])
    }
    case 'map.back':
      return some(drawnAll(BACK).slice(0, 1))
    case 'map.lighthouse':
      return some(drawnAll('[data-lighthouse-toggle]'))
    case 'ask.field':
      return some(askControl('[data-composer-field]'))
    case 'ask.mic':
      return some(askControl('[data-composer-mic]'))
    case 'ask.add':
      return some(askControl('[data-composer-add]:not(:disabled)'))
    case 'ask.sources':
      return some(drawnAll('[data-composer-menu]')) ?? some(askControl('[data-composer-add]:not(:disabled)'))
    case 'classroom.teacher':
      return { els: drawnAll('[data-help-action]:not([data-help-blocked]) button').slice(-1) }
    case 'classroom.ways':
      return { els: drawnAll('[data-help-mode-choice]').slice(-1) }
    case 'advanced.review':
      return { els: drawnAll('[data-review-reminder-open]').slice(0, 1) }
    default:
      return { els: [] }
  }
}

/** A step's one place on a phone, and Ask's on a wide screen too; the others stand over Ask's bar, unless what they point at is on screen elsewhere. */
const DOCKS: Record<string, Dock> = {
  'map.tree': 'header',
  'map.next': 'header',
  'map.card': 'header',
  'map.light': 'composer',
  'map.star': 'sheet',
  'map.back': 'header',
  'map.lighthouse': 'above',
  'ask.field': 'composer',
  'ask.mic': 'composer',
  'ask.add': 'composer',
  'ask.sources': 'composer',
}

/** Steps passed where there is nothing to point at: no microphone on this device, no lighthouses for this student. */
const PASSES = new Set(['ask.mic', 'ask.add', 'map.lighthouse'])

/** The still picture for a step, while its control is not on screen. */
const FIGURES: Record<string, (found: boolean) => ReactNode> = {
  'classroom.teacher': (found) => (found ? null : <TeacherButtonFigure />),
  'classroom.ways': (found) => (found ? null : <TeacherWaysFigure />),
  'advanced.review': (found) => (found ? null : <ReviewReminderFigure />),
  'advanced.mistakes': () => <ReviewButtonFigure />,
}

/** A press for a step on another screen has led nowhere after this long with the address still the same and the map at rest, ms. */
const LED_NOWHERE_MS = 4000
/** On its way there, the screen is only slow to come (a slow device takes up to ten seconds): waited for this many times as long, no longer; and put off for the student's returns as many times as long. */
const SLOW_TIMES = 5
/** How often it is looked at, ms; what one look adds to the time waited, however long ago the last one was. */
const LOOK_MS = 500
/** Back from another tab, the map has this long to draw its first frame, which may be the one that arrives, before the press is given up, ms. At rest it has no such frame to come: once, all told. */
const BACK_GRACE_MS = 1000

/** What the open card has, as the name of the body that speaks of it; null with none open. */
function cardVariant(): string | null {
  const card = document.querySelector('[data-tree-card]:not([data-motion-copy] *)')
  return card && `${card.querySelector('[data-tree-needs]') ? 'Needs' : ''}${card.querySelector('[data-tree-leads]') ? 'Leads' : ''}`
}
/** The one of the last card open: Back goes to it, and says so before it is there. */
let lastCard = ''

/** What the student does on the page, while a step is up. */
function useDoings(active: boolean) {
  useEffect(() => {
    if (!active) return
    const act = (action: GuideAction) => useGuideStore.getState().dispatch({ type: 'act', action })
    const on = (event: Event, selector: string) => event.target instanceof Element && event.target.closest(selector) !== null
    const field = (event: Event) => {
      if (on(event, '[data-composer-field]')) act('askField')
    }
    const click = (event: MouseEvent) => {
      if (on(event, '[data-composer-mic]')) act('askMic')
      if (on(event, '[data-lighthouse-toggle]')) act('openLighthouse')
      if (on(event, START)) act('startStar')
    }
    let menuOpen = document.querySelector('[data-composer-menu]') !== null
    const observer = new MutationObserver(() => {
      const now = document.querySelector('[data-composer-menu]') !== null
      if (now && !menuOpen) act('askAdd')
      menuOpen = now
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const events = ['pointerdown', 'keydown', 'input'] as const
    for (const event of events) document.addEventListener(event, field, true)
    document.addEventListener('click', click, true)
    return () => {
      observer.disconnect()
      for (const event of events) document.removeEventListener(event, field, true)
      document.removeEventListener('click', click, true)
    }
  }, [active])
}

export type MapGuideProps = {
  guide: MapGuideState
  place: MapPlace
  /** Something of the map's own has the stage (a lighting moment): Murmi waits. */
  hidden?: boolean
  /** The name on the way back to the tree. */
  subjectName: string
  /** The star to learn next in the constellation the student is in. */
  nextStar: string | null
  /** Where a star is drawn, its name with it, in the window's px. */
  starBox: (unitId: string) => Box | null
  /** The constellation's stars. */
  stars: readonly string[]
  onChooseStar: (unitId: string) => void
  /** Closes the star's card, staying in the constellation. */
  onCloseStar: () => void
  /** Lets the picked constellation go. */
  onUnpick: () => void
  /** The constellation the student is in is picked on the tree once they are back there. */
  onPickOnTree: () => void
  /** Into the constellation the student was last in, on the star they had chosen. */
  onLastConstellation: () => void
  /** What the bubble takes of a phone's constellation, for the route to lay itself out clear of; null: nothing. */
  onRoom?: (room: GuideRoom | null) => void
}

export function MapGuide({ guide, place, hidden = false, subjectName, nextStar, starBox, stars, onChooseStar, onCloseStar, onUnpick, onPickOnTree, onLastConstellation, onRoom }: MapGuideProps) {
  const { t } = useTranslation('starmap')
  const { run } = guide
  const dispatch = useGuideStore((state) => state.dispatch)
  const navigate = useNavigate()
  const location = useLocation()
  const here = currentStep(run)
  useDoings(here !== null && isOn(here.surface, place.screen))
  // Pressed for a step on another screen: that one's words already, until the student is there.
  const coming = useGuideStore((state) => state.coming)
  const expect = useGuideStore((state) => state.expect)
  const press = useGuideStore((state) => state.press)
  const pending = coming !== null && run?.phase === 'step' && coming !== run.index
  const shown = pending ? { ...run, index: coming } : run
  const step = currentStep(shown)
  const on = pending || (step !== null && isOn(step.surface, place.screen))
  useEffect(() => {
    if (!pending) return
    // The time the student has had the page before them; since they were last back; and put off for that, all told.
    let seen = 0
    let back = Infinity
    let putOff = 0
    const look = () => {
      // Behind another tab the map gets no frame and nobody reads the words: that time does not count.
      if (pageHidden()) {
        back = 0
        return
      }
      // By the look, not by the clock: the first after a tab was asleep adds no more than any other.
      seen += LOOK_MS
      back += LOOK_MS
      // The address is new at once; the screen it is for, only when React has it ready. Where the address stays (a path
      // found is on screen, and the student close to its stars), the map flies there first.
      const onItsWay = window.location.pathname !== useGuideStore.getState().comingFrom || liveMap()?.moving()
      const times = onItsWay ? SLOW_TIMES : 1
      if (seen < times * LED_NOWHERE_MS) return
      // A look may come right after the return: only past the grace has all of it gone by. On its way, the map needs that
      // after every return: gone again before a frame, it is no further. But leaving again and again does not put it off
      // for ever: four seconds on the page and one more at rest, twenty and five more on its way.
      if (back <= BACK_GRACE_MS && putOff < times * BACK_GRACE_MS) {
        putOff += LOOK_MS
        return
      }
      // The press led nowhere after all: back to what is so. What was pressed meanwhile was not for that step.
      press(null)
      expect(null)
    }
    // The timer goes on while the student is away: a page thawed or out of the back/forward cache may never hear that
    // they are back. What it hears only tells of a time away too short for a look.
    const timer = window.setInterval(look, LOOK_MS)
    const unwatch = onPageVisibility(() => {
      back = 0
    })
    return () => {
      unwatch()
      window.clearInterval(timer)
    }
  }, [pending, coming, expect, press])
  const find = () => {
    const target = targetOf(run?.stage ?? '', step?.id ?? '', nextStar, () => (place.star ? starBox(place.star) : null))
    if (!target || place.screen !== 'zone') return target
    // A place on a constellation's ground is its own button, or its island; on the canvas a link stands in for the star.
    if (step?.id === 'light' && nextStar && target.els[0].matches('a:not([data-island])')) target.at = tapBox(starBox(nextStar), target.els[0])
    return { ...target, stars: stars.flatMap((unitId) => starBox(unitId) ?? []) }
  }
  const id = run?.phase === 'step' && step && on ? `${run.stage}.${step.id}` : null
  useEffect(() => {
    const variant = id === 'map.card' ? cardVariant() : null
    if (variant !== null) lastCard = variant
  })
  const talks = run !== null && run.phase !== 'step'
  const at = hidden || place.screen !== 'zone' ? null : talks ? (place.star ? 'sheet' : 'help') : id === 'map.light' ? 'composer' : id === 'map.star' ? 'sheet' : id === 'map.back' ? 'header' : id && !place.star ? 'composer' : null
  // The route makes room as the bubble sets out for its place there, and has it all back once that is elsewhere.
  const onSetOff = (height: number) => onRoom?.(at && height > 0 && docksHere() ? { at, height } : null)
  const over = run === null || hidden
  useEffect(() => {
    if (over) onRoom?.(null)
  }, [onRoom, over])
  const next = () => dispatch({ type: 'next' })
  const onNext = () => {
    if (run?.phase !== 'step' || !step) return
    if (pending) return press('next')
    if (step.nextPerforms) expect(run.index + 1)
    switch (step.nextPerforms) {
      case 'pickConstellation':
        return place.picked ? next() : nextNode()?.click()
      case 'openConstellation':
        return drawnAll('[data-tree-open]')[0]?.click()
      case 'pickStar':
        return place.star || !nextStar ? next() : onChooseStar(nextStar)
      case 'backToTree':
        return drawnAll(BACK)[0]?.click()
      case 'openClassroom':
        return void navigate(DEMO_CLASSROOM_PATH, { state: { from: location } })
      default:
        return next()
    }
  }
  // Back shows the step before as it was: the card open or not, the tree or the constellation.
  const onBack = () => {
    if (run?.phase !== 'step') return
    if (pending) return press('back')
    if (id === 'map.light' || id === 'map.lighthouse') expect(run.index - 1)
    if (id === 'map.light') {
      onPickOnTree()
      return drawnAll(BACK)[0]?.click()
    }
    if (id === 'map.lighthouse') return onLastConstellation()
    if (id === 'map.card') onUnpick()
    if (id === 'map.star') onCloseStar()
    dispatch({ type: 'back' })
  }
  // What was pressed on the way here, now that the step is.
  const ways = useRef({ next: onNext, back: onBack })
  useLayoutEffect(() => {
    ways.current = { next: onNext, back: onBack }
  })
  useEffect(() => {
    const { after } = useGuideStore.getState()
    if (!after || pending || id === null || (id === 'map.card' && cardVariant() === null)) return
    press(null)
    if (performance.now() - after.at < LED_NOWHERE_MS) ways.current[after.way]()
  })
  if (!run || hidden) return null
  if (run.phase !== 'step') {
    return <GuideTalk key={run.phase} run={run} onSetOff={onSetOff} onAnswer={(yes) => dispatch({ type: 'answer', yes })} onClose={() => dispatch({ type: 'close' })} />
  }
  if (!id || !step || shown?.phase !== 'step') return null

  // The card says only what it has: a first chapter builds on nothing.
  const variant = id === 'map.card' ? (cardVariant() ?? lastCard) : ''
  return (
    <GuideStep
      run={shown}
      pending={pending}
      find={find}
      figure={FIGURES[id]}
      reveal={id === 'map.tree' || id === 'map.next'}
      dock={(found) => (docksHere() || run.stage === 'ask' ? DOCKS[id] : undefined) ?? (found ? null : 'composer')}
      onSetOff={onSetOff}
      words={{ subject: subjectName, needs: t('tree.buildsOn'), leads: t('tree.leadsTo') }}
      variant={variant}
      onNext={onNext}
      onBack={onBack}
      onSkip={() => dispatch({ type: 'skip' })}
      onAbsent={PASSES.has(id) ? () => dispatch({ type: 'absent' }) : undefined}
    />
  )
}
