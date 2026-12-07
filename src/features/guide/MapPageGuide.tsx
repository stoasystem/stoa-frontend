/*
 * Murmi's guide around the star map (#787): the steps drawn over the map page
 * rather than on its sky (`surface: 'ask'` in `guideModel.ts`) --
 *
 *   - asking (stage 3): Ask's field, its microphone, its "+" and the menu it
 *     opens (a photo, a file, from the phone), on the docked bar or in Ask
 *     once it is open;
 *   - a teacher (stage 4): "Ask a teacher" under the latest answer and the two
 *     ways a teacher helps -- each a still picture in Murmi's bubble while no
 *     answer is on screen, never a made-up answer -- then the way into the
 *     demo classroom;
 *   - reviews (stage 5): the review reminder in the map's corner (its picture
 *     with none due), where mistakes come back (a star's "Review"), then the
 *     way into the demo classroom for the whiteboard's tools.
 *
 * What the student does on Ask's bar moves a step on (`useAskGuideActions`):
 * a tap or typing in the field, the microphone pressed, the "+" menu open.
 * Murmi never does any of it: nothing is sent, nothing recorded, no file
 * picker opened. A device with no microphone passes its step.
 */
import { useEffect, useMemo, type ReactNode } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { DEMO_CLASSROOM_PATH } from '@/app/router/routeManifest'
import { ReviewButtonFigure, ReviewReminderFigure, TeacherButtonFigure, TeacherWaysFigure } from '@/features/guide/GuideFigures'
import { currentStep, screenOf, stageOf, type GuideAction, type GuideRun } from '@/features/guide/guideModel'
import { drawnAll, PageGuideStep, type PageTarget } from '@/features/guide/PageGuideStep'
import { useGuideStore } from '@/store/guideStore'

/** Ask's controls, in Ask once it is open, else on the docked bar. */
function askControl(selector: string): HTMLElement[] {
  const open = drawnAll(`[data-ask-surface] ${selector}`)
  if (open.length > 0) return open.slice(0, 1)
  return drawnAll(`[data-ask-docked] ${selector}`).slice(0, 1)
}

/** Ask's bar, or its composer once open: Murmi stands by it when a step has nothing else to point at. */
function askBar(): HTMLElement | null {
  return drawnAll('[data-ask-surface] [data-ask-composer-area]')[0] ?? drawnAll('[data-ask-docked]')[0] ?? null
}

/** What each step over the map page points at. */
export function mapPageTarget(stageId: string, stepId: string): PageTarget {
  switch (`${stageId}.${stepId}`) {
    case 'ask.field':
      return { els: askControl('[data-composer-field]') }
    case 'ask.mic':
      return { els: askControl('[data-composer-mic]') }
    case 'ask.add':
      return { els: askControl('[data-composer-add]:not(:disabled)') }
    case 'ask.sources': {
      const menu = drawnAll('[data-composer-menu]')
      return { els: menu.length > 0 ? menu : askControl('[data-composer-add]:not(:disabled)') }
    }
    case 'classroom.teacher':
      return { els: drawnAll('[data-help-action]:not([data-help-blocked]) button').slice(-1), near: askBar() }
    case 'classroom.ways':
      return { els: drawnAll('[data-help-mode-choice]').slice(-1), near: askBar() }
    case 'advanced.review':
      return { els: drawnAll('[data-review-reminder] [data-starmap-overlay]').slice(0, 1) }
    default:
      return { els: [] }
  }
}

/** Steps passed where the device has nothing to point at. */
const PASSES = new Set(['ask.mic', 'ask.add'])

/** The still picture for a step, while its control is not on screen. */
function figureFor(stageId: string, stepId: string): ((found: boolean) => ReactNode) | undefined {
  switch (`${stageId}.${stepId}`) {
    case 'classroom.teacher':
      return (found) => (found ? null : <TeacherButtonFigure />)
    case 'classroom.ways':
      return (found) => (found ? null : <TeacherWaysFigure />)
    case 'advanced.review':
      return (found) => (found ? null : <ReviewReminderFigure />)
    case 'advanced.mistakes':
      return () => <ReviewButtonFigure />
    default:
      return undefined
  }
}

/**
 * The student's own doings on Ask's bar, while a step over the map page is
 * up: a tap or a key in the field, the microphone pressed, the "+" menu open.
 * Only listened to: nothing is prevented, nothing done for them.
 */
export function useAskGuideActions(active: boolean, act: (action: GuideAction) => void) {
  useEffect(() => {
    if (!active) return
    const inField = (target: EventTarget | null) => target instanceof Element && target.closest('[data-composer-field]') !== null
    const field = (event: Event) => {
      if (inField(event.target)) act('askField')
    }
    const click = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[data-composer-mic]')) act('askMic')
    }
    let menuOpen = document.querySelector('[data-composer-menu]') !== null
    const observer =
      typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            const now = document.querySelector('[data-composer-menu]') !== null
            if (now && !menuOpen) act('askAdd')
            menuOpen = now
          })
        : null
    observer?.observe(document.body, { childList: true, subtree: true })
    document.addEventListener('pointerdown', field, true)
    document.addEventListener('keydown', field, true)
    document.addEventListener('input', field, true)
    document.addEventListener('click', click, true)
    return () => {
      observer?.disconnect()
      document.removeEventListener('pointerdown', field, true)
      document.removeEventListener('keydown', field, true)
      document.removeEventListener('input', field, true)
      document.removeEventListener('click', click, true)
    }
  }, [active, act])
}

/** The step over the map page now, if one is on: drawn, its ways on wired, the student's doings heard. */
export function MapPageGuide({ run, hidden }: { run: GuideRun | null; hidden: boolean }) {
  const guideDo = useGuideStore((state) => state.dispatch)
  const carryOver = useGuideStore((state) => state.carryOver)
  const navigate = useNavigate()
  const location = useLocation()
  const step = currentStep(run)
  const up = !hidden && run?.phase === 'step' && step?.surface === 'ask' ? { run, step } : null
  const act = useMemo(() => (action: GuideAction) => guideDo({ type: 'act', action }), [guideDo])
  useAskGuideActions(up !== null, act)
  if (!up) return null
  const { run: on, step: def } = up
  const steps = stageOf(on.stage).steps
  const before = steps[on.index - 1]
  const onNext = () => {
    // Into the demo classroom: Next takes the student there, and the guide goes along.
    if (def.nextPerforms === 'openClassroom') {
      guideDo({ type: 'act', action: 'openClassroom' })
      carryOver()
      navigate(DEMO_CLASSROOM_PATH, { state: { from: location } })
      return
    }
    guideDo({ type: 'next' })
  }
  return (
    <PageGuideStep
      key={`${on.stage}.${def.id}`}
      stageId={on.stage}
      stepId={def.id}
      index={on.index}
      count={steps.length}
      canBack={before !== undefined && screenOf(before.surface) === 'map'}
      find={() => mapPageTarget(on.stage, def.id)}
      figure={figureFor(on.stage, def.id)}
      absentPasses={PASSES.has(`${on.stage}.${def.id}`)}
      onNext={onNext}
      onBack={() => guideDo({ type: 'back' })}
      onSkip={() => guideDo({ type: 'skip' })}
      onAbsent={() => guideDo({ type: 'absent' })}
    />
  )
}
